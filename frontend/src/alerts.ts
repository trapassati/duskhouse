import type { Condition } from "./model";
import { changePrefs, type Prefs } from "./prefs";
import { areaOf, type Room } from "./rooms";
import { heats } from "./climate";
import type { EntityState, Hass } from "./types";

export type AlertKind = "intrusion" | "smoke" | "monoxide" | "gas" | "water" | "air" | "window" | "heat" | "filter" | "battery";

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
const ORDER: AlertKind[] = ["intrusion", "smoke", "monoxide", "gas", "water", "air", "window", "heat", "filter", "battery"];
export const isDanger = (kind: AlertKind): boolean => ORDER.indexOf(kind) < 5;
/** Nobody should silence these for good. */
export const canHide = (kind: AlertKind): boolean => ORDER.indexOf(kind) > 3;

/** CO2 in ppm from which the air of a room is stale. */
export const STALE = 1500;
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
function recharging(hass: Hass): (id: string) => boolean {
  // Found once, and only if some battery is low: a home can have thousands of entities.
  let devices: Set<string> | undefined;
  const find = () =>
    new Set(
      Object.values(hass.entities).flatMap(({ entity_id: id, device_id }) =>
        device_id &&
        (/^(vacuum|lawn_mower|device_tracker)\./.test(id) ||
          ["power", "energy", "energy_storage", "current"].includes(String(hass.states[id]?.attributes.device_class)))
          ? [device_id]
          : [],
      ),
    );
  return (id) => {
    const { platform, device_id } = hass.entities[id] ?? {};
    return platform === "mobile_app" || (!!device_id && (devices ??= find()).has(device_id));
  };
}

function kindOf(state: EntityState, condition: Condition | null): AlertKind | null {
  const { entity_id: id, attributes } = state;
  const type = String(attributes.device_class);
  if (id.startsWith("binary_sensor.")) {
    const kind = state.state === "on" ? ON[type] : undefined;
    return !kind || (kind === "window" && !WET.includes(condition)) ? null : kind;
  }
  if (id.startsWith("alarm_control_panel.")) return state.state === "triggered" ? "intrusion" : null;
  if (!id.startsWith("sensor.")) return null;
  const value = Number.parseFloat(state.state);
  if (type === "carbon_dioxide") return value >= STALE ? "air" : null;
  return type === "battery" && attributes.unit_of_measurement === "%" && value <= LOW ? "battery" : null;
}

/** What needs attention at home, the most urgent first. `condition` is the real weather. */
export function alertsOf(hass: Hass, rooms: Room[], condition: Condition | null): Alert[] {
  const alerts: Alert[] = [];
  const recharges = recharging(hass);
  for (const state of Object.values(hass.states)) {
    const kind = kindOf(state, condition);
    const { entity_id: id, attributes } = state;
    if (!kind || hass.entities[id]?.hidden || (kind === "battery" && recharges(id))) continue;
    const device = hass.devices[hass.entities[id]?.device_id ?? ""];
    const room = rooms.find(({ openings }) => openings.some((opening) => opening.id === id))?.id || areaOf(hass, id);
    alerts.push({
      id,
      kind,
      room,
      place: hass.areas[room]?.name ?? "",
      name: device?.name_by_user || device?.name || String(attributes.friendly_name ?? id),
      value: id.startsWith("sensor.") ? Math.round(Number.parseFloat(state.state)) : null,
    });
  }
  // A window open while the thermostat of its room heats, unless the weather was told already.
  for (const { id: room, name: place, climates, openings } of rooms)
    if (room && climates.some(heats))
      for (const { id, name } of openings)
        if (hass.states[id]?.state === "on" && hass.states[id].attributes.device_class === "window" && !alerts.some((alert) => alert.id === id))
          alerts.push({ id, kind: "heat", room, place, name, value: null });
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

/** Hides the alert of a device for this person, or shows it again. */
export const hideAlert = (hass: Hass, id: string, hide: boolean): Promise<Prefs> =>
  changePrefs(hass, (prefs) => {
    const others = (prefs.hidden_alerts ?? []).filter((other) => other !== id);
    return { ...prefs, hidden_alerts: hide ? [...others, id] : others };
  });
