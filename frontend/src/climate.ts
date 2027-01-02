import type { Call } from "./rooms";
import type { EntityState, Hass } from "./types";

export interface Choice {
  id: string;
  name: string;
}

export interface Thermostat {
  kind: "thermostat";
  id: string;
  name: string;
  available: boolean;
  on: boolean;
  /** What it is doing, such as "heating", if it says so. */
  action: string | null;
  current: number | null;
  target: number | null;
  /** For those that keep between two temperatures; shown, not changed here. */
  range: [number, number] | null;
  min: number;
  max: number;
  step: number;
  mode: string;
  modes: Choice[];
  /** Such as "away", if it has any. */
  preset: string | null;
  presets: Choice[];
}

export interface Ventilation {
  kind: "ventilation";
  id: string;
  name: string;
  available: boolean;
  on: boolean;
  humidity: number | null;
  air: string | null;
  mode: string | null;
  modes: Choice[];
  speed: string | null;
  speeds: Choice[];
  /** The path of the panel of its own integration, for schedules and history. */
  panel: string | null;
  /** Present when the filter must be cleaned; `reset` is the button that says it was. */
  filter: { reset: string | null } | null;
}

export type Climate = Thermostat | Ventilation;

/** Climate features, as Home Assistant numbers them. */
const TARGET = 1;
const RANGE = 2;

const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

export const setsTemperature = (state: EntityState): boolean =>
  (Number(state.attributes.supported_features ?? 0) & (TARGET | RANGE)) !== 0;
/** Ventilation is a climate device that only moves air. */
const onlyMovesAir = (state: EntityState): boolean =>
  !setsTemperature(state) &&
  // One that is gone may not say what it can do.
  strings(state.attributes.hvac_modes).length > 0 &&
  strings(state.attributes.hvac_modes).every((mode) => mode === "off" || mode === "fan_only");

export function climateOf(hass: Hass, state: EntityState): Climate {
  const { entity_id: id, attributes } = state;
  const base = {
    id,
    name: String(attributes.friendly_name ?? id),
    available: state.state !== "unavailable" && state.state !== "unknown",
    on: !["off", "unavailable", "unknown"].includes(state.state),
  };
  const choices = (attribute: string, of: string) =>
    strings(attributes[of]).map((value) => ({
      id: value,
      name: hass.formatEntityAttributeValue?.(state, attribute, value) ?? value,
    }));

  if (onlyMovesAir(state)) {
    const entry = hass.entities[id];
    const platform = entry?.platform;
    // The parts of the same unit, which only a known integration names reliably.
    const part = (domain: string, key: string) =>
      platform === "ambientika" && entry?.device_id
        ? Object.values(hass.entities).find(
            (other) =>
              other.device_id === entry.device_id &&
              other.translation_key === key &&
              other.entity_id.startsWith(`${domain}.`),
          )?.entity_id
        : undefined;
    const air = hass.states[part("sensor", "air_quality") ?? ""];
    const filter = hass.states[part("sensor", "filter_status") ?? ""];
    return {
      ...base,
      kind: "ventilation",
      humidity: number(attributes.current_humidity),
      air: air && !["unknown", "unavailable"].includes(air.state) ? (hass.formatEntityState?.(air) ?? air.state) : null,
      mode: typeof attributes.preset_mode === "string" ? attributes.preset_mode : null,
      modes: choices("preset_mode", "preset_modes").filter((mode) => mode.id.toLowerCase() !== "off"),
      speed: typeof attributes.fan_mode === "string" ? attributes.fan_mode : null,
      speeds: choices("fan_mode", "fan_modes"),
      panel: platform && hass.panels?.[platform] ? `/${platform}` : null,
      filter: filter?.state === "bad" ? { reset: part("button", "filter_reset") ?? null } : null,
    };
  }
  const low = number(attributes.target_temp_low);
  const high = number(attributes.target_temp_high);
  const target = number(attributes.temperature);
  return {
    ...base,
    kind: "thermostat",
    action: typeof attributes.hvac_action === "string" ? attributes.hvac_action : null,
    current: number(attributes.current_temperature),
    target,
    range: target === null && low !== null && high !== null ? [low, high] : null,
    min: number(attributes.min_temp) ?? 7,
    max: number(attributes.max_temp) ?? 35,
    step: number(attributes.target_temp_step) ?? (hass.config.unit_system.temperature === "°F" ? 1 : 0.5),
    mode: state.state,
    preset: typeof attributes.preset_mode === "string" ? attributes.preset_mode : null,
    presets: choices("preset_mode", "preset_modes"),
    modes: strings(attributes.hvac_modes).map((mode) => ({
      id: mode,
      name: hass.formatEntityState?.(state, mode) ?? mode,
    })),
  };
}

/** Whether it warms the room now; one that does not say what it does is judged by its temperatures. */
export const heats = (climate: Climate): boolean =>
  climate.kind === "thermostat" &&
  climate.available &&
  (climate.action !== null
    ? climate.action === "heating" || climate.action === "preheating"
    : climate.mode === "heat" && climate.current !== null && climate.target !== null && climate.current < climate.target);

/** The next target, on the steps the thermostat knows and within its limits. */
export function stepped({ min, max, step }: Thermostat, target: number, by: 1 | -1): number {
  const next = Math.round((target + by * step) / step) * step;
  return Number(Math.min(max, Math.max(min, next)).toFixed(2));
}

const call = (service: string, id: string, data: Record<string, unknown>): Call => ({
  domain: "climate",
  service,
  data,
  ids: [id],
});
export const setTarget = (id: string, temperature: number): Call => call("set_temperature", id, { temperature });
export const setMode = (id: string, hvac_mode: string): Call => call("set_hvac_mode", id, { hvac_mode });
export const setPreset = (id: string, preset_mode: string): Call => call("set_preset_mode", id, { preset_mode });
export const setSpeed = (id: string, fan_mode: string): Call => call("set_fan_mode", id, { fan_mode });
export const pressButton = (id: string): Call => ({ domain: "button", service: "press", data: {}, ids: [id] });
