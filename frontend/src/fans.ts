import type { Choice } from "./climate";
import type { Call } from "./rooms";
import type { EntityState, Hass } from "./types";

export interface FanDevice {
  kind: "fan";
  id: string;
  name: string;
  available: boolean;
  on: boolean;
  /** The speed in percent; null for those without speeds. */
  speed: number | null;
  step: number;
  mode: string | null;
  modes: Choice[];
  /** Null for those that cannot swing. */
  swings: boolean | null;
  /** Which way it turns; null for those that turn one way. */
  direction: "forward" | "reverse" | null;
  can: { turnOn: boolean; turnOff: boolean };
}

const SPEED = 1;
const SWING = 2;
const DIRECTION = 4;
const MODES = 8;
const TURN_OFF = 16;
const TURN_ON = 32;

export function fanOf(hass: Hass, state: EntityState): FanDevice {
  const { entity_id: id, attributes } = state;
  const features = Number(attributes.supported_features ?? 0);
  const has = (bit: number) => (features & bit) !== 0;
  const on = state.state === "on";
  const step = Number(attributes.percentage_step);
  return {
    kind: "fan",
    id,
    name: String(attributes.friendly_name ?? id),
    available: on || state.state === "off",
    on,
    speed: has(SPEED) ? (on ? Number(attributes.percentage ?? 0) || 0 : 0) : null,
    step: step > 0 && step <= 100 ? step : 1,
    mode: typeof attributes.preset_mode === "string" ? attributes.preset_mode : null,
    modes:
      has(MODES) && Array.isArray(attributes.preset_modes)
        ? attributes.preset_modes.map(String).map((mode) => ({
            id: mode,
            name: hass.formatEntityAttributeValue?.(state, "preset_mode", mode) ?? mode,
          }))
        : [],
    swings: has(SWING) ? attributes.oscillating === true : null,
    direction: has(DIRECTION) ? (attributes.direction === "reverse" ? "reverse" : "forward") : null,
    can: { turnOn: has(TURN_ON), turnOff: has(TURN_OFF) },
  };
}

export const fanCall = (id: string, service: string, data: Record<string, unknown> = {}): Call => ({
  domain: "fan",
  service,
  data,
  ids: [id],
});
