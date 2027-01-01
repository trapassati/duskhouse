import { isSwitch } from "./rooms";
import type { Hass } from "./types";

/**
 * Finds the rooms in a dashboard. People name them in many places: a view, a
 * section, a heading, the title of a card. For each device the titles above it
 * are read from the nearest outwards, and the first that can be a room wins.
 */

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Titles that say what devices are, not where. */
const NOT_ROOMS = new RegExp(
  `^(${[
    "home|casa|overview|panoramica|dashboard|plancia|main|principale|default|generale|general|favou?rites|preferiti|altro|other|misc|varie",
    "luci|luce|lights?|illuminazione|lighting|clima|climate|termostat[oi]|thermostats?|riscaldamento|heating|temperatur[ae]s?|umidit\u00e0|humidity|vmc|ventilazione|ventilation",
    "energia|energy|consum[oi]|fotovoltaico|solar|sicurezza|security|allarme|alarm|telecamer[ae]|cameras?|meteo|weather|media|musica|music|tv",
    "prese|presa|plugs?|switches|interruttori|sensori|sensors?|porte|doors|finestre|windows|tapparelle|covers|batterie|batter(y|ies)|scene|scenes|scenari|automazioni|automations?|script|sistema|system|persone|people|stanze|rooms|dispositivi|devices|controlli|controls|stato|status|info|rete|network",
  ].join("|")})$`,
  "i",
);

export const plain = (name: string): string =>
  name
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
/** Without emoji and other ornaments around the words. */
const tidy = (title: string): string => title.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})]+$/gu, "").trim();

/** The title a card gives to what is inside it, or after it. */
function titleOf(card: Json): string | null {
  const type = String(card.type ?? "");
  const named = type === "custom:bubble-card" && ["pop-up", "separator"].includes(String(card.card_type));
  const title = card.heading ?? card.title ?? (named ? card.name : undefined);
  // Templates are not names.
  return typeof title === "string" && title && !title.includes("{") ? title : null;
}
const isHeading = (card: Json): boolean =>
  ["heading", "custom:mushroom-title-card", "custom:bubble-card"].includes(String(card.type ?? "")) &&
  titleOf(card) !== null;

/** A tab with only an icon may still have a name in its address. */
function viewTitle(view: Json): string | undefined {
  if (typeof view.title === "string" && view.title.trim()) return view.title;
  const path = String(view.path ?? "").replace(/[-_]+/g, " ").trim();
  return /^\p{L}[\p{L} ]+$/u.test(path) ? path[0].toUpperCase() + path.slice(1) : undefined;
}

/** Every device with the titles above it, the nearest first. */
function placesIn(config: Json): Map<string, string[][]> {
  const places = new Map<string, string[][]>();
  const add = (id: unknown, titles: string[]) => {
    if (typeof id !== "string" || !/^[a-z_]+\.[a-z0-9_]+$/.test(id)) return;
    places.set(id, [...(places.get(id) ?? []), titles]);
  };
  const visitAll = (cards: unknown[], titles: string[]) => {
    let under = titles;
    for (const card of cards) {
      if (typeof card === "string") add(card, under);
      if (!isObject(card)) continue;
      if (isHeading(card)) under = [titleOf(card)!, ...titles];
      visit(card, under);
    }
  };
  const visit = (card: Json, titles: string[]) => {
    const title = titleOf(card);
    const under = title && title !== titles[0] ? [title, ...titles] : titles;
    add(card.entity, under);
    add(card.entity_id, under);
    for (const [key, value] of Object.entries(card)) {
      // Actions and conditions name devices that are somewhere else.
      if (/action$|^(visibility|conditions|entity|entity_id)$/.test(key)) continue;
      if (Array.isArray(value)) visitAll(value, under);
      else if (isObject(value)) visit(value, under);
    }
  };
  for (const view of list(config.views)) if (isObject(view)) visit({ ...view, title: viewTitle(view) }, []);
  return places;
}

const LIT = /\b(luc[ei]|lucin[ae]|lamp\p{L}*|farett\p{L}*|led|lights?|lamps?|spots?)\b/iu;

/**
 * The switches that most likely turn on a light: those named as one, and those
 * that are all a device does, like the relay behind a wall switch. Sockets can
 * feed anything, and the switches of a device with many are its settings.
 */
export function likelyLights(hass: Hass, ids: string[]): string[] {
  const perDevice = new Map<string, number>();
  for (const { entity_id: id, device_id: device } of Object.values(hass.entities))
    if (device && isSwitch(id)) perDevice.set(device, (perDevice.get(device) ?? 0) + 1);
  return ids.filter((id) => {
    if (!isSwitch(id)) return false;
    const device = hass.entities[id]?.device_id;
    if (device && perDevice.get(device) !== 1) return false;
    const { friendly_name, device_class } = hass.states[id].attributes;
    return LIT.test(String(friendly_name ?? "")) || device_class !== "outlet";
  });
}

export interface Found {
  /** Rooms that are not areas, by the id they get. */
  rooms: Record<string, { name: string }>;
  entities: Record<string, string>;
}

/**
 * Where a dashboard puts some devices. Rooms with the name of an area become
 * that area. A device can be in more tabs, such as the light of the hallway in
 * that of the garden: the tab that has its name is its room.
 */
export function roomsFrom(config: unknown, ids: string[], { areas, states }: Pick<Hass, "areas" | "states">): Found {
  const found: Found = { rooms: {}, entities: {} };
  if (!isObject(config)) return found;
  const byName = new Map(Object.values(areas).map((area) => [plain(area.name), area.area_id]));
  const places = placesIn(config);
  const tabs = new Map<string, string>();
  for (const view of list(config.views)) {
    const title = tidy((isObject(view) && viewTitle(view)) || "");
    if (plain(title) && !NOT_ROOMS.test(plain(title))) tabs.set(plain(title), title);
  }
  const put = (id: string, name: string) => {
    const area = byName.get(plain(name));
    const room = area ?? `room:${plain(name)}`;
    if (!area) found.rooms[room] ??= { name };
    found.entities[id] = room;
  };
  for (const id of ids) {
    if (!places.has(id)) continue;
    const called = plain(String(states[id]?.attributes.friendly_name ?? ""));
    if (tabs.has(called)) {
      put(id, tabs.get(called)!);
      continue;
    }
    const titles = (places.get(id) ?? []).map((above) => above.map(tidy).filter((title) => plain(title)));
    const above = titles.flat();
    const named = above.find((title) => tabs.has(plain(title)) && ` ${called} `.includes(` ${plain(title)} `));
    const area = above.find((title) => byName.has(plain(title)));
    const name = named ?? area ?? titles.map((above) => above.find((title) => !NOT_ROOMS.test(plain(title)))).find(Boolean);
    if (name) put(id, name);
  }
  return found;
}

/** The areas in the order of the tabs that have their name. */
export function orderFrom(config: unknown, areas: Hass["areas"]): string[] {
  if (!isObject(config)) return [];
  const byName = new Map(Object.values(areas).map((area) => [plain(area.name), area.area_id]));
  const ids = list(config.views).map((view) => isObject(view) && byName.get(plain(viewTitle(view) ?? "")));
  return [...new Set(ids.filter((id) => typeof id === "string"))];
}

export interface Dashboard {
  /** Null is the one Home Assistant shows at first. */
  path: string | null;
  title: string | null;
  config: unknown;
}

/** The dashboards this person can read. Automatic ones have no cards to read. */
export async function readDashboards(hass: Hass): Promise<Dashboard[]> {
  const others = await hass
    .callWS<{ url_path: string; title: string }[]>({ type: "lovelace/dashboards/list" })
    .catch(() => []);
  const all = [{ url_path: null, title: null }, ...others.filter(({ url_path }) => url_path !== "lovelace")];
  const read = await Promise.all(
    all.map(async ({ url_path, title }) => ({
      path: url_path,
      title,
      config: await hass.callWS<unknown>({ type: "lovelace/config", url_path, force: false }).catch(() => null),
    })),
  );
  return read.filter(({ config }) => isObject(config) && Array.isArray(config.views));
}
