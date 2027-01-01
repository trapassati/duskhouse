import type { Call } from "./rooms";
import type { EntityState, Hass } from "./types";

export interface Player {
  kind: "player";
  id: string;
  name: string;
  available: boolean;
  on: boolean;
  playing: boolean;
  /** Its state in the language of the person. */
  says: string;
  title: string | null;
  artist: string | null;
  picture: string | null;
  source: string | null;
  sources: string[];
  /** 0 to 100, or null when it does not tell. */
  volume: number | null;
  muted: boolean;
  can: {
    turnOn: boolean;
    turnOff: boolean;
    play: boolean;
    pause: boolean;
    stop: boolean;
    previous: boolean;
    next: boolean;
    volume: boolean;
    steps: boolean;
    mute: boolean;
    browse: boolean;
  };
}

/** Media player features, as Home Assistant numbers them. */
const FEATURES: Record<keyof Player["can"], number> = {
  pause: 1,
  volume: 4,
  mute: 8,
  previous: 16,
  next: 32,
  turnOn: 128,
  turnOff: 256,
  steps: 1024,
  stop: 4096,
  play: 16384,
  browse: 131072,
};

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

export function playerOf(hass: Hass, state: EntityState): Player {
  const { entity_id: id, attributes } = state;
  const features = Number(attributes.supported_features ?? 0);
  const available = state.state !== "unavailable" && state.state !== "unknown";
  const on = available && !["off", "standby"].includes(state.state);
  const volume = attributes.volume_level;
  return {
    kind: "player",
    id,
    name: String(attributes.friendly_name ?? id),
    available,
    on,
    playing: state.state === "playing" || state.state === "buffering",
    says: hass.formatEntityState?.(state) ?? state.state,
    // Some keep the last title when they stop.
    title: on ? text(attributes.media_title) : null,
    artist: on ? (text(attributes.media_artist) ?? text(attributes.media_series_title)) : null,
    picture: on ? text(attributes.entity_picture) : null,
    source: on ? text(attributes.source) : null,
    sources: Array.isArray(attributes.source_list) ? attributes.source_list.map(String) : [],
    volume: typeof volume === "number" ? Math.round(volume * 100) : null,
    muted: attributes.is_volume_muted === true,
    can: Object.fromEntries(Object.entries(FEATURES).map(([name, bit]) => [name, (features & bit) !== 0])) as Player["can"],
  };
}

/** What a player plays, in one line: the title and its artist, or else the source. */
export const nowOn = ({ title, artist, source, says }: Player): string =>
  title ? [title, artist].filter(Boolean).join(", ") : (source ?? says);

/** Those in use, what plays first; one that waits for something to do is not. */
export const inUse = (players: Player[]): Player[] =>
  players
    .filter(({ on, title, source, playing }) => on && (playing || title !== null || source !== null))
    .sort((a, b) => Number(b.playing) - Number(a.playing));

/** What the main button does now, if anything. */
export function mainAction({ playing, can }: Player): "media_pause" | "media_stop" | "media_play" | null {
  if (playing) return can.pause ? "media_pause" : can.stop ? "media_stop" : null;
  return can.play ? "media_play" : null;
}

export const playerCall = (id: string, service: string, data: Record<string, unknown> = {}): Call => ({ service, data, ids: [id] });
