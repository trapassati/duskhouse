import { areaOf, isSwitch, roomOf, type OwnRooms } from "./rooms";
import type { Hass } from "./types";

/** Null when nobody set the rooms yet. An error is not that: the version before may still be running. */
export const readOwnRooms = (hass: Hass): Promise<OwnRooms | null> =>
  hass.callWS<OwnRooms | null>({ type: "duskhouse/rooms/get" }).catch(() => ({ entities: {} }));
/** Saves that the first run was seen, without any choice. */
export const skipRooms = (hass: Hass): Promise<unknown> => keep(hass, { entities: {} });
const keep = (hass: Hass, config: OwnRooms): Promise<unknown> =>
  hass.callWS({ type: "duskhouse/rooms/save", config });

type Areas = Record<string, string | null>;

export interface Plan {
  /** What to write in the registries, by entity and by device. */
  entities: Areas;
  devices: Areas;
  own: Areas;
  lights: string[];
}

/** Saves the order of the cards, and nothing else. */
export async function saveOrder(hass: Hass, own: OwnRooms | null, order: string[]): Promise<OwnRooms> {
  const next = { ...(own ?? { entities: {} }), order };
  await keep(hass, next);
  return next;
}

/**
 * The fewest changes that put every device in the wanted room. A device with no
 * area takes one as a whole, so that its sensors follow; if it already has one,
 * or its lights are in different rooms, only the single entity changes. Home
 * Assistant refuses that for the nameless, the main entities of a device: they
 * move with their device, or are kept here if the device is in two rooms.
 */
export function planFor(hass: Hass, own: OwnRooms | null, wanted: Areas, nameless = new Set<string>()): Plan {
  const lights = new Set(own?.lights);
  const plan: Plan = { entities: {}, devices: {}, own: { ...own?.entities }, lights: [] };
  const siblings = new Map<string, Set<string | null>>();
  for (const [id, room] of Object.entries(wanted)) {
    const device = hass.entities[id]?.device_id;
    if (device && room !== null) siblings.set(device, (siblings.get(device) ?? new Set()).add(room));
  }
  for (const [id, room] of Object.entries(wanted)) {
    if (room === roomOf(hass, own, id)) continue;
    delete plan.own[id];
    if (isSwitch(id)) {
      if (room === null) {
        lights.delete(id);
        continue;
      }
      lights.add(id);
    }
    const entry = hass.entities[id];
    if (room === null || !entry) {
      plan.own[id] = room;
      continue;
    }
    if (room === areaOf(hass, id)) continue;
    const device = entry.device_id ? hass.devices[entry.device_id] : undefined;
    if (room === "") {
      if (entry.area_id) plan.entities[id] = null;
      if (device?.area_id) plan.own[id] = "";
      continue;
    }
    const together = device && !entry.area_id && siblings.get(entry.device_id!)?.size === 1;
    if (together && (!device.area_id || nameless.has(id))) plan.devices[entry.device_id!] = room;
    else if (nameless.has(id)) plan.own[id] = room;
    else plan.entities[id] = room;
  }
  plan.lights = [...lights];
  return plan;
}

const write = async (hass: Hass, { entities, devices }: Pick<Plan, "entities" | "devices">): Promise<void> => {
  for (const [device_id, area_id] of Object.entries(devices))
    await hass.callWS({ type: "config/device_registry/update", device_id, area_id });
  for (const [entity_id, area_id] of Object.entries(entities))
    await hass.callWS({ type: "config/entity_registry/update", entity_id, area_id });
};

/**
 * Creates the missing areas and writes the rooms. What was there before is
 * saved first, so that it can be put back even if a write fails halfway.
 */
export async function saveRooms(
  hass: Hass,
  own: OwnRooms | null,
  wanted: Areas,
  newRooms: Record<string, { name: string }>,
  onKept: (own: OwnRooms) => void,
): Promise<void> {
  const created: Record<string, string> = {};
  for (const room of new Set(Object.values(wanted))) {
    if (!room || !newRooms[room]) continue;
    const { area_id } = await hass.callWS<{ area_id: string }>({
      type: "config/area_registry/create",
      name: newRooms[room].name,
    });
    created[room] = area_id;
  }
  const entries = await hass.callWS<
    { entity_id: string; device_id?: string | null; name?: string | null; original_name?: string | null }[]
  >({ type: "config/entity_registry/list" });
  const nameless = entries.filter((entry) => entry.device_id && !(entry.name ?? entry.original_name));
  const plan = planFor(
    hass,
    own,
    Object.fromEntries(Object.entries(wanted).map(([id, room]) => [id, (room && created[room]) ?? room])),
    new Set(nameless.map(({ entity_id }) => entity_id)),
  );
  const before = (ids: string[], of: Record<string, { area_id?: string | null }>): Areas =>
    Object.fromEntries(ids.map((id) => [id, of[id]?.area_id ?? null]));
  const next: OwnRooms = {
    entities: plan.own,
    lights: plan.lights,
    ...(own?.order && { order: own.order }),
    undo: {
      entities: before(Object.keys(plan.entities), hass.entities),
      devices: before(Object.keys(plan.devices), hass.devices),
      own: { ...own?.entities },
      lights: own?.lights ?? [],
    },
  };
  await keep(hass, next);
  onKept(next);
  await write(hass, plan);
}

/** Puts the areas back as they were. New areas stay, empty. */
export async function undoRooms(hass: Hass, own: OwnRooms, onKept: (own: OwnRooms) => void): Promise<void> {
  if (!own.undo) return;
  await write(hass, own.undo);
  const next = {
    entities: own.undo.own,
    lights: own.undo.lights ?? [],
    ...(own.order && { order: own.order }),
  };
  await keep(hass, next);
  onKept(next);
}
