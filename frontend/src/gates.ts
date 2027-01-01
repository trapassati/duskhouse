import type { Hass, PanelConfig } from "./types";

export type GateKind = "car" | "ped";

export interface Gate {
  id: string;
  kind: GateKind;
  available: boolean;
  /** Only covers know where they are; anything else just sends an impulse. */
  state: "open" | "closed" | "opening" | "closing" | null;
  /** What the button does now, or null when it can do nothing. */
  action: "open" | "close" | "stop" | null;
}

/** What a cover or a lock can do, as Home Assistant numbers it. */
const COVER_CLOSE = 2;
const COVER_STOP = 8;
const LOCK_OPEN = 1;

const STATES = ["open", "closed", "opening", "closing"] as const;

function gateOf(hass: Hass, kind: GateKind, id: string): Gate {
  const entity = hass.states[id];
  const can = (feature: number) => (Number(entity?.attributes.supported_features ?? 0) & feature) !== 0;
  // A button that was never pressed is "unknown", and can be pressed.
  const available = !!entity && entity.state !== "unavailable";
  if (!id.startsWith("cover.")) return { id, kind, available, state: null, action: "open" };
  const state = STATES.find((known) => known === entity?.state) ?? null;
  const moving = state === "opening" || state === "closing";
  const action = moving ? (can(COVER_STOP) ? "stop" : null) : state !== "open" ? "open" : can(COVER_CLOSE) ? "close" : null;
  return { id, kind, available, state, action };
}

const OPENERS = ["cover", "lock", "button", "input_button", "switch", "script"];
const GATELIKE = /gate|door|garage|intercom|cancell|porta|portone|citofon|carraio|pedonal|ingresso|serratur/i;

export interface Opener {
  id: string;
  name: string;
  likely: boolean;
}

/** What could open a gate, by name. */
export const openersOf = (hass: Hass): Opener[] =>
  Object.values(hass.states)
    .filter(({ entity_id: id }) => OPENERS.includes(id.split(".")[0]))
    .filter(({ entity_id: id }) => !hass.entities[id]?.hidden && !hass.entities[id]?.entity_category)
    .map(({ entity_id: id, attributes }) => {
      const name = String(attributes.friendly_name ?? id);
      const likely =
        id.startsWith("lock.") ||
        ["gate", "garage", "door"].includes(String(attributes.device_class)) ||
        (!id.startsWith("script.") && GATELIKE.test(name));
      return { id, name, likely };
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

/** Writes the gates in the options of the integration. */
export const saveGates = (hass: Hass, gate: string | null, pedestrian_gate: string | null): Promise<unknown> =>
  hass.callWS({ type: "duskhouse/gates/save", gate, pedestrian_gate });

/** The gates chosen in the options, the driveway one first. */
export const gatesOf = (hass: Hass, config: PanelConfig): Gate[] => [
  ...(config.gate ? [gateOf(hass, "car", config.gate)] : []),
  ...(config.pedestrian_gate ? [gateOf(hass, "ped", config.pedestrian_gate)] : []),
];

/** The service that does the action of a gate. */
export function gateService(hass: Hass, gate: Gate): { domain: string; service: string } | null {
  if (!gate.available || !gate.action) return null;
  const domain = gate.id.split(".")[0];
  if (domain === "cover") return { domain, service: `${gate.action}_cover` };
  if (domain === "lock") {
    const features = Number(hass.states[gate.id]?.attributes.supported_features ?? 0);
    return { domain, service: features & LOCK_OPEN ? "open" : "unlock" };
  }
  return { domain, service: domain === "button" || domain === "input_button" ? "press" : "turn_on" };
}
