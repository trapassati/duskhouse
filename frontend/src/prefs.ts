import type { Hass } from "./types";

/** The parts of the page under the greeting, in their usual order. */
export const BLOCKS = ["weather", "scenes", "music", "rooms", "cameras"] as const;
export type Block = (typeof BLOCKS)[number];
/** What can be hidden. The rooms stay, as the alerts are beside them; each can be hidden by itself. */
export type Part = "people" | "energy" | "alarm" | "dog" | "gates" | Exclude<Block, "rooms"> | "effects";

/** What the bar at the bottom can open, in the usual order. More is always at its end. */
export const BUTTONS = ["cameras", "gates", "lights", "climate", "energy", "music", "shades", "alarm", "people", "weather", "alerts"] as const;
export type BarButton = (typeof BUTTONS)[number];
/** More would not be readable on a phone. */
export const MOST_BUTTONS = 4;

/** How a person wants the page. Only what differs from the usual is kept. */
export interface HomePrefs {
  hidden?: Part[];
  order?: Block[];
  /** The buttons of the bar, in order. */
  bar?: BarButton[];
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

/** Brings what changed on this page over what another device may have saved in the meantime. */
export const mergeHome = (saved: HomePrefs = {}, before: HomePrefs, after: HomePrefs): HomePrefs => ({
  ...saved,
  ...Object.fromEntries(
    (Object.keys({ ...before, ...after }) as (keyof HomePrefs)[])
      .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
      .map((key) => [key, after[key]]),
  ),
});

/** All the blocks in the chosen order; one that is new since then goes to the end, the weather to the top. */
export function orderOf(home: HomePrefs): Block[] {
  const chosen = (home.order ?? []).filter((block, i, all) => BLOCKS.includes(block) && all.indexOf(block) === i);
  const missing = BLOCKS.filter((block) => !chosen.includes(block));
  return [...missing.filter((block) => block === "weather"), ...chosen, ...missing.filter((block) => block !== "weather")];
}

/** The buttons of the bar that this home can use. */
export const barOf = (home: HomePrefs, has: BarButton[]): BarButton[] =>
  [...new Set(home.bar ?? BUTTONS)].filter((id) => has.includes(id)).slice(0, MOST_BUTTONS);

/** What to keep when the shown buttons change: one whose device is missing for now comes back with it. */
export const barWith = (home: HomePrefs, has: BarButton[], shown: BarButton[]): BarButton[] => [
  ...shown,
  ...(home.bar ?? []).filter((id) => !has.includes(id) && BUTTONS.includes(id)),
];

export const toggled = <T,>(list: T[] = [], item: T): T[] =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
