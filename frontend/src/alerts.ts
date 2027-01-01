import type { Condition } from "./model";
import { areaOf, type Room } from "./rooms";
import type { EntityState, Hass } from "./types";

export type AlertKind = "smoke" | "monoxide" | "gas" | "water" | "air" | "window" | "filter" | "battery";

export interface Alert {
  /** The device that says it. */
  id: string;
  kind: AlertKind;
  /** The area, or "" without one. */
  room: string;
  place: string;
  name: string;
  /** CO2 in ppm, or the charge in percent. */
  value: number | null;
}

/** From the most urgent. */
const ORDER: AlertKind[] = ["smoke", "monoxide", "gas", "water", "air", "window", "filter", "battery"];
export const isDanger = (kind: AlertKind): boolean => ORDER.indexOf(kind) < 4;
/** Nobody should silence these for good. */
export const canHide = (kind: AlertKind): boolean => ORDER.indexOf(kind) > 2;

/** CO2 in ppm from which the air of a room is stale. */
const STALE = 1500;
/** Percent at which a battery should be changed. */
const LOW = 15;
const WET: (Condition | null)[] = ["rain", "storm", "snow"];

const ON: Record<string, AlertKind> = {
  smoke: "smoke",
  carbon_monoxide: "monoxide",
  gas: "gas",
  moisture: "water",
  window: "window",
  battery: "battery",
};

/** Phones, vacuums, cars and home batteries charge by themselves or by habit: they need no new battery. */
function recharges(hass: Hass, id: string): boolean {
  const { platform, device_id } = hass.entities[id] ?? {};
  if (platform === "mobile_app") return true;
  return (
    !!device_id &&
    Object.values(hass.entities).some(
      (other) =>
        other.device_id === device_id &&
        (/^(vacuum|lawn_mower|device_tracker)\./.test(other.entity_id) ||
          ["power", "energy", "energy_storage", "current"].includes(
            String(hass.states[other.entity_id]?.attributes.device_class),
          )),
    )
  );
}

function kindOf(state: EntityState, condition: Condition | null): AlertKind | null {
  const { entity_id: id, attributes } = state;
  const type = String(attributes.device_class);
  if (id.startsWith("binary_sensor.")) {
    const kind = state.state === "on" ? ON[type] : undefined;
    return !kind || (kind === "window" && !WET.includes(condition)) ? null : kind;
  }
  if (!id.startsWith("sensor.")) return null;
  const value = Number.parseFloat(state.state);
  if (type === "carbon_dioxide") return value >= STALE ? "air" : null;
  return type === "battery" && attributes.unit_of_measurement === "%" && value <= LOW ? "battery" : null;
}

/** What needs attention at home, the most urgent first. `condition` is the real weather. */
export function alertsOf(hass: Hass, rooms: Room[], condition: Condition | null): Alert[] {
  const alerts: Alert[] = [];
  for (const state of Object.values(hass.states)) {
    const kind = kindOf(state, condition);
    const { entity_id: id, attributes } = state;
    if (!kind || hass.entities[id]?.hidden || (kind === "battery" && recharges(hass, id))) continue;
    const device = hass.devices[hass.entities[id]?.device_id ?? ""];
    const room = areaOf(hass, id);
    alerts.push({
      id,
      kind,
      room,
      place: hass.areas[room]?.name ?? "",
      name: device?.name_by_user || device?.name || String(attributes.friendly_name ?? id),
      value: id.startsWith("sensor.") ? Math.round(Number.parseFloat(state.state)) : null,
    });
  }
  for (const { id: room, name: place, climates } of rooms)
    for (const climate of climates)
      if (climate.kind === "ventilation" && climate.filter)
        alerts.push({ id: climate.id, kind: "filter", room, place, name: climate.name, value: null });

  // Many devices tell their charge twice: as a number, which says more, and as a yes or no.
  const told = new Set(
    alerts.filter(({ kind, value }) => kind === "battery" && value !== null).map(({ id }) => hass.entities[id]?.device_id),
  );
  return alerts
    .filter(
      ({ id, kind, value }) =>
        kind !== "battery" || value !== null || !hass.entities[id]?.device_id || !told.has(hass.entities[id].device_id),
    )
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.id.localeCompare(b.id));
}

/** The alerts a person does not want to see, kept with their preferences in Home Assistant. */
const KEY = "duskhouse";
type Kept = Record<string, unknown> & { hidden_alerts?: string[] };

const read = async (hass: Hass): Promise<Kept> =>
  (await hass.callWS<{ value: Kept | null }>({ type: "frontend/get_user_data", key: KEY })).value ?? {};

export const readHidden = async (hass: Hass): Promise<string[]> => (await read(hass)).hidden_alerts ?? [];

/** Hides the alert of a device or shows it again, and returns all the hidden ones. */
export async function hideAlert(hass: Hass, id: string, hide: boolean): Promise<string[]> {
  const kept = await read(hass);
  const others = (kept.hidden_alerts ?? []).filter((other) => other !== id);
  const hidden_alerts = hide ? [...others, id] : others;
  await hass.callWS({ type: "frontend/set_user_data", key: KEY, value: { ...kept, hidden_alerts } });
  return hidden_alerts;
}
