import type { Hass } from "./types";

export interface Camera {
  id: string;
  name: string;
  available: boolean;
  /** The address of the latest still, which carries its own short-lived key. */
  still: string | null;
}

export function camerasOf(hass: Hass): Camera[] {
  // Those set up in YAML have no entry in the registry.
  return Object.values(hass.states)
    .filter(({ entity_id: id }) => id.startsWith("camera.") && !hass.entities[id]?.hidden && !hass.entities[id]?.entity_category)
    .map(({ entity_id: id, state, attributes }) => ({
      id,
      name: String(attributes.friendly_name ?? id),
      available: state !== "unavailable",
      still: typeof attributes.entity_picture === "string" ? attributes.entity_picture : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id));
}

/** The moving pictures every camera has, as a last resort. */
export const motionJpeg = (still: string): string => still.replace("/camera_proxy/", "/camera_proxy_stream/");

/** How long a kind of video may take before the next one is tried. */
const PATIENCE = 8000;

type Stop = () => void;

/** Resolves when the first picture is there. */
function firstPicture(video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("No picture in time")), PATIENCE);
    const done = (finish: () => void) => () => {
      clearTimeout(timer);
      finish();
    };
    video.addEventListener("loadeddata", done(resolve), { once: true, signal });
    video.addEventListener("error", done(() => reject(new Error("The video failed"))), { once: true, signal });
    signal.addEventListener("abort", done(() => reject(new Error("Stopped"))), { once: true });
  });
}

type WebRtcEvent =
  | { type: "session"; session_id: string }
  | { type: "answer"; answer: string }
  | { type: "candidate"; candidate: RTCIceCandidateInit }
  | { type: "error"; message: string };

/** The quickest video, straight from the camera: less than a second behind. */
async function webRtc(hass: Hass, entity_id: string, video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
  const { configuration, dataChannel } = await hass.callWS<{ configuration: RTCConfiguration; dataChannel?: string }>({
    type: "camera/webrtc/get_client_config",
    entity_id,
  });
  signal.throwIfAborted();
  const peer = new RTCPeerConnection(configuration);
  let unsubscribe: (() => Promise<void>) | undefined;
  signal.addEventListener("abort", () => {
    peer.close();
    video.srcObject = null;
    unsubscribe?.().catch(() => undefined);
  });
  if (dataChannel) peer.createDataChannel(dataChannel);
  peer.addTransceiver("video", { direction: "recvonly" });
  peer.addTransceiver("audio", { direction: "recvonly" });
  const stream = new MediaStream();
  peer.ontrack = ({ track }) => {
    stream.addTrack(track);
    video.srcObject = stream;
  };

  // Candidates can come before what they depend on, in both directions.
  let session: string | undefined;
  const ours: RTCIceCandidate[] = [];
  const theirs: RTCIceCandidateInit[] = [];
  const tell = (candidate: RTCIceCandidate) =>
    hass
      .callWS({ type: "camera/webrtc/candidate", entity_id, session_id: session, candidate: candidate.toJSON() })
      .catch(() => undefined);
  const hear = (candidate: RTCIceCandidateInit) => peer.addIceCandidate(candidate).catch(() => undefined);
  peer.onicecandidate = ({ candidate }) => {
    if (!candidate?.candidate) return;
    if (session) tell(candidate);
    else ours.push(candidate);
  };

  const offer = await peer.createOffer();
  await peer.setLocalDescription(offer);
  const refused = new Promise<never>((_, reject) => {
    peer.onconnectionstatechange = () => {
      if (peer.connectionState !== "failed") return;
      reject(new Error("No way to the camera"));
      // After a good start, this is how the component learns of a lost link.
      video.dispatchEvent(new Event("error"));
    };
    hass.connection
      .subscribeMessage<WebRtcEvent>(
        async (event) => {
          if (signal.aborted) return;
          if (event.type === "session") {
            session = event.session_id;
            ours.splice(0).forEach(tell);
          } else if (event.type === "answer") {
            await peer.setRemoteDescription({ type: "answer", sdp: event.answer }).catch(reject);
            theirs.splice(0).forEach(hear);
          } else if (event.type === "candidate") {
            if (peer.remoteDescription) hear(event.candidate);
            else theirs.push(event.candidate);
          } else reject(new Error(event.message));
        },
        { type: "camera/webrtc/offer", entity_id, offer: offer.sdp },
      )
      .then((stop) => {
        unsubscribe = stop;
        if (signal.aborted) stop().catch(() => undefined);
      }, reject);
  });
  await Promise.race([firstPicture(video, signal), refused]);
}

/** A few seconds behind, but it goes wherever Home Assistant goes. */
async function hls(hass: Hass, entity_id: string, video: HTMLVideoElement, signal: AbortSignal): Promise<void> {
  if (!video.canPlayType("application/vnd.apple.mpegurl")) throw new Error("This browser cannot play it");
  const { url } = await hass.callWS<{ url: string }>({ type: "camera/stream", entity_id });
  signal.throwIfAborted();
  signal.addEventListener("abort", () => {
    video.removeAttribute("src");
    video.load();
  });
  video.src = url;
  await firstPicture(video, signal);
}

/**
 * Starts the best video that works here: "video" when it plays in the element,
 * "pictures" when only moving pictures are left. `onLost` is for later trouble.
 */
export async function goLive(
  hass: Hass,
  entity_id: string,
  video: HTMLVideoElement,
  signal: AbortSignal,
  onLost: () => void,
): Promise<"video" | "pictures"> {
  const { frontend_stream_types: kinds } = await hass
    .callWS<{ frontend_stream_types: string[] }>({ type: "camera/capabilities", entity_id })
    .catch(() => ({ frontend_stream_types: [] as string[] }));
  const ways = [
    ...(kinds.includes("web_rtc") && "RTCPeerConnection" in window ? [webRtc] : []),
    ...(kinds.includes("hls") ? [hls] : []),
  ];
  for (const way of ways) {
    signal.throwIfAborted();
    const attempt = new AbortController();
    const stop: Stop = () => attempt.abort();
    signal.addEventListener("abort", stop, { once: true });
    try {
      await way(hass, entity_id, video, attempt.signal);
      video.addEventListener("error", onLost, { once: true, signal });
      return "video";
    } catch {
      stop();
    }
  }
  signal.throwIfAborted();
  return "pictures";
}
