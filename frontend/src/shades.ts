import type { Call } from "./rooms";
import type { EntityState } from "./types";

/** A shutter, a blind, a curtain, an awning: Home Assistant calls them covers, as it does gates. */
export interface Shade {
  kind: "shade";
  id: string;
  name: string;
  available: boolean;
  state: "open" | "closed" | "opening" | "closing" | null;
  /** 0 is closed and 100 open; null for those that do not know. */
  position: number | null;
  tilt: number | null;
  can: { open: boolean; close: boolean; stop: boolean; position: boolean; tilt: boolean };
  /** Those that only tilt have services of their own. */
  tilts: boolean;
}

const OPEN = 1;
const CLOSE = 2;
const POSITION = 4;
const STOP = 8;
const OPEN_TILT = 16;
const CLOSE_TILT = 32;
const STOP_TILT = 64;
const TILT = 128;
const STATES = ["open", "closed", "opening", "closing"] as const;

/** What opens the way into the home is a gate: it needs its own panel, not a button among the curtains. */
export const isShade = ({ entity_id: id, attributes }: EntityState): boolean =>
  id.startsWith("cover.") && !["gate", "garage", "door"].includes(String(attributes.device_class));

const percent = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null);

export function shadeOf({ entity_id: id, state, attributes }: EntityState): Shade {
  const features = Number(attributes.supported_features ?? 0);
  const has = (bit: number) => (features & bit) !== 0;
  const tilts = !has(OPEN) && !has(CLOSE) && (has(OPEN_TILT) || has(CLOSE_TILT));
  const position = percent(attributes.current_position);
  const tilt = percent(attributes.current_tilt_position);
  const known = STATES.find((known) => known === state) ?? null;
  const moving = known === "opening" || known === "closing";
  // Where it is says what is left to do; some only guess it.
  const guess = attributes.assumed_state === true;
  const at = tilts ? tilt : position;
  const fullyOpen = !guess && at === 100 && !moving;
  const fullyClosed = !guess && known === "closed";
  return {
    kind: "shade",
    id,
    name: String(attributes.friendly_name ?? id),
    available: state !== "unavailable",
    state: known,
    position,
    tilt,
    can: {
      open: has(tilts ? OPEN_TILT : OPEN) && !fullyOpen,
      close: has(tilts ? CLOSE_TILT : CLOSE) && !fullyClosed,
      stop: has(tilts ? STOP_TILT : STOP),
      position: has(POSITION) && position !== null,
      tilt: has(TILT) && tilt !== null,
    },
    tilts,
  };
}

export const shadeCall = ({ id, tilts }: Pick<Shade, "id" | "tilts">, action: "open" | "close" | "stop"): Call => ({
  domain: "cover",
  service: `${action}_cover${tilts ? "_tilt" : ""}`,
  data: {},
  ids: [id],
});
export const moveShade = (id: string, position: number): Call => ({
  domain: "cover",
  service: "set_cover_position",
  data: { position },
  ids: [id],
});
export const tiltShade = (id: string, tilt_position: number): Call => ({
  domain: "cover",
  service: "set_cover_tilt_position",
  data: { tilt_position },
  ids: [id],
});
/** Opens or closes all those that can still move that way. */
export const allShades = (shades: Shade[], action: "open" | "close"): Call[] =>
  shades.filter(({ available, can }) => available && can[action]).map((shade) => shadeCall(shade, action));
