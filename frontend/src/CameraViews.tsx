import { memo, useEffect, useRef, useState } from "react";
import { goLive, motionJpeg, type Camera } from "./cameras";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

export const CAMERA = "M3 7h12v10H3zM15 11l6-3v8l-6-3";
const REFRESH = 10_000;

const frame = "relative block overflow-hidden rounded-[22px] bg-[#1b2159]";

/** How much wider than high the picture of each camera is, once one was seen: a camera then opens in its shape. */
const shapes = new Map<string, number>();
const USUAL = 16 / 9;
/** The height that a panel leaves to a picture. */
const ROOM = "(100cqh - var(--top) - var(--bottom) - 214px)";
const tag = "absolute top-2.5 left-2.5 rounded-xl bg-[#14124a]/80 px-3 py-1 text-[15px] font-semibold";

/** The latest still, asked again every few seconds while the page is in view. */
function Still({ camera, still = false, onShape }: { camera: Camera; still?: boolean; onShape?: (width: number, height: number) => void }) {
  const [turn, setTurn] = useState(() => Date.now());
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (still) return;
    const refresh = () => !document.hidden && setTurn(Date.now());
    const timer = setInterval(refresh, REFRESH);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [still]);
  const src = camera.available && camera.still ? `${camera.still}&time=${turn}` : undefined;
  return (
    <>
      <span className="absolute inset-0 grid place-items-center text-white/60">
        <Icon path={CAMERA} size={36} />
      </span>
      {src && (
        <img
          src={src}
          alt=""
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
            setBroken(false);
            if (onShape) onShape(naturalWidth, naturalHeight);
            else if (naturalHeight) shapes.set(camera.id, naturalWidth / naturalHeight);
          }}
          onError={() => setBroken(true)}
          className={`absolute inset-0 size-full object-cover ${broken ? "opacity-0" : ""}`}
        />
      )}
    </>
  );
}

interface ListProps {
  cameras: Camera[];
  t: Strings;
  onOpen: (id: string) => void;
}

/** The cameras in the page: stills only, which spare battery and network. */
export const Cameras = memo(function Cameras({ cameras, t, onOpen }: ListProps) {
  return (
    <section aria-label={t.cameras} className="cameras">
      <h2 className="mb-3 text-[19px] font-semibold">{t.cameras}</h2>
      <div className="grid gap-2.5 @min-[600px]:grid-cols-2 @min-[600px]:gap-3.5 @min-[1100px]:grid-cols-1">
        {cameras.map((camera) => (
          <button key={camera.id} aria-label={t.watch(camera.name)} onClick={() => onOpen(camera.id)} className={`${frame} aspect-video w-full`}>
            <Still camera={camera} />
            <span className={tag}>{camera.name}</span>
            {!camera.available && <span className="absolute inset-x-0 bottom-3 text-[15px]">{t.unavailable}</span>}
          </button>
        ))}
      </div>
    </section>
  );
});

type FullScreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

interface LiveProps {
  camera: Camera;
  t: Strings;
  getHass: () => Hass;
  /** Alone, its name is the title of the panel. */
  alone: boolean;
  shape: number;
  onShape: (width: number, height: number) => void;
}

/** One camera live, in the shape of its picture. It stops when it scrolls away or the page is hidden. */
function Live({ camera, t, getHass, alone, shape, onShape }: LiveProps) {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<FullScreenVideo>(null);
  const [near, setNear] = useState(false);
  const [shown, setShown] = useState(!document.hidden);
  const [mode, setMode] = useState<"starting" | "video" | "pictures">("starting");
  const [pictures, setPictures] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const { id, available } = camera;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting));
    if (box.current) observer.observe(box.current);
    const update = () => setShown(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!near || !shown || !available || !video.current) return;
    const controller = new AbortController();
    setMode("starting");
    goLive(getHass(), id, video.current, controller.signal, () => {
      if (!controller.signal.aborted) setAttempt((n) => n + 1);
    }).then(
      (found) => {
        if (controller.signal.aborted) return;
        // The key of the address changes now and then, and must not restart it.
        const still = getHass().states[id]?.attributes.entity_picture;
        if (found === "pictures") setPictures(typeof still === "string" ? motionJpeg(still) : undefined);
        setMode(found);
      },
      () => undefined,
    );
    return () => {
      controller.abort();
      setPictures(undefined);
    };
  }, [near, shown, available, id, attempt, getHass]);

  const enlarge = () => {
    const element = video.current;
    if (element?.requestFullscreen) element.requestFullscreen().catch(() => undefined);
    else element?.webkitEnterFullscreen?.();
  };

  return (
    <div ref={box} className={`${frame} mx-auto w-full`} style={{ aspectRatio: shape, maxWidth: `calc(${ROOM} * ${shape})` }}>
      {/* The video can have another shape: the still must not show beside it. */}
      <div className={`transition-opacity duration-300 ${mode === "video" ? "opacity-0" : ""}`}>
        <Still camera={camera} still onShape={onShape} />
      </div>
      {pictures && <img src={pictures} alt={camera.name} className="absolute inset-0 size-full object-contain" />}
      <video
        ref={video}
        aria-label={camera.name}
        muted
        autoPlay
        playsInline
        onResize={({ currentTarget: { videoWidth, videoHeight } }) => onShape(videoWidth, videoHeight)}
        className={`absolute inset-0 size-full object-contain transition-opacity duration-300 ${mode === "video" ? "" : "opacity-0"}`}
      />
      {!alone && <span className={tag}>{camera.name}</span>}
      <span role="status" className="absolute bottom-2.5 left-2.5 rounded-xl bg-[#14124a]/80 px-3 py-1 text-[15px]">
        {!available ? t.unavailable : mode === "video" ? t.live : mode === "pictures" ? t.slowLive : t.starting}
      </span>
      {mode === "video" && (
        <button
          aria-label={t.fullScreen(camera.name)}
          onClick={enlarge}
          className="absolute right-2 bottom-2 grid size-12 place-items-center rounded-2xl bg-[#14124a]/80"
        >
          <Icon path="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" size={22} />
        </button>
      )}
    </div>
  );
}

interface SheetProps {
  cameras: Camera[];
  t: Strings;
  getHass: () => Hass;
  onClose: () => void;
}

export function CameraSheet({ cameras, t, getHass, onClose }: SheetProps) {
  const pairs = useMost() === 3 && cameras.length > 1;
  const alone = cameras.length === 1;
  const [, redraw] = useState(0);
  const shapeOf = (id: string) => shapes.get(id) ?? USUAL;
  const learn = (id: string, width: number, height: number) => {
    if (!width || !height || shapes.get(id) === width / height) return;
    shapes.set(id, width / height);
    redraw((n) => n + 1);
  };
  return (
    <Sheet title={alone ? cameras[0].name : t.cameras}
      t={t}
      onClose={onClose}
      columns={3}
      // As wide as its picture, and 17px more at each side.
      width={pairs ? undefined : alone ? `min(860px, 100% - 40px, max(380px, ${ROOM} * ${shapeOf(cameras[0].id)} + 34px))` : "min(860px, 100% - 40px)"}
    >
      <div className={`grid items-start gap-3 ${pairs ? "grid-cols-2" : ""}`}>
        {cameras.map((camera) => (
          <Live
            key={camera.id}
            camera={camera}
            t={t}
            getHass={getHass}
            alone={alone}
            shape={shapeOf(camera.id)}
            onShape={(width, height) => learn(camera.id, width, height)}
          />
        ))}
      </div>
    </Sheet>
  );
}
