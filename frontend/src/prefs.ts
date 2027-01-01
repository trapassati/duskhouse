import type { Hass } from "./types";

/** The parts of the page under the greeting, in their usual order. */
export const BLOCKS = ["scenes", "music", "rooms", "cameras"] as const;
export type Block = (typeof BLOCKS)[number];
/** What can be hidden. The rooms stay, as the alerts are beside them; each can be hidden by itself. */
export type Part = "people" | "energy" | "alarm" | "dog" | "gates" | Exclude<Block, "rooms"> | "effects";

/** How a person wants the page. Only what differs from the usual is kept. */
export interface HomePrefs {
  hidden?: Part[];
  order?: Block[];
  /** The areas whose cards are not shown. */
  rooms?: string[];
  /** The light that the card of an area shows and switches, instead of all of them. */
  lights?: Record<string, string>;
  /** The people who are not shown. */
  people?: string[];
}

export interface Prefs {
  hidden_alerts?: string[];
  home?: HomePrefs;
}

/** In the preferences of the user in Home Assistant, so on all the devices of that person. */
const KEY = "duskhouse";

export const readPrefs = async (hass: Hass): Promise<Prefs> =>
  (await hass.callWS<{ value: Prefs | null }>({ type: "frontend/get_user_data", key: KEY })).value ?? {};

/** Writes follow one another, so that each starts from what the one before wrote. */
let last: Promise<unknown> = Promise.resolve();

/** Changes the newest preferences, which another device may have changed in the meantime. */
export function changePrefs(hass: Hass, change: (prefs: Prefs) => Prefs): Promise<Prefs> {
  const next = last.then(async () => {
    const prefs = change(await readPrefs(hass));
    await hass.callWS({ type: "frontend/set_user_data", key: KEY, value: prefs });
    return prefs;
  });
  last = next.catch(() => undefined);
  return next;
}

/** All the blocks in the chosen order; one that is new since then goes to its usual place at the end. */
export function orderOf(home: HomePrefs): Block[] {
  const chosen = (home.order ?? []).filter((block, i, all) => BLOCKS.includes(block) && all.indexOf(block) === i);
  return [...chosen, ...BLOCKS.filter((block) => !chosen.includes(block))];
}

export const toggled = <T,>(list: T[] = [], item: T): T[] =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
