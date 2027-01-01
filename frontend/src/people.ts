import type { Hass } from "./types";

export interface Person {
  id: string;
  name: string;
  /** The address of the photo chosen in Home Assistant. */
  picture: string | null;
  /** "home", "away", or null when Home Assistant does not know. */
  where: "home" | "away" | null;
  /** The name of the zone, away from home. */
  zone: string | null;
}

/**
 * The people of the home, by name. Those whom nothing follows are left out: Home Assistant will never know
 * where they are, as with the users made for a service.
 */
export const peopleOf = (hass: Hass): Person[] =>
  Object.keys(hass.states)
    .filter((id) => id.startsWith("person.") && !hass.entities[id]?.hidden)
    .filter((id) => {
      const { state, attributes } = hass.states[id];
      return known(state) || (Array.isArray(attributes.device_trackers) && attributes.device_trackers.length > 0);
    })
    .map((id): Person => {
      const { state, attributes } = hass.states[id];
      return {
        id,
        name: String(attributes.friendly_name ?? id),
        picture: typeof attributes.entity_picture === "string" ? attributes.entity_picture : null,
        where: !known(state) ? null : state === "home" ? "home" : "away",
        zone: known(state) && state !== "home" && state !== "not_home" ? state : null,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
const known = (state: string) => state !== "unknown" && state !== "unavailable";

export type Presence =
  | { kind: "all" }
  | { kind: "none" }
  | { kind: "unknown" }
  /** One or two people by name. */
  | { kind: "names"; names: string[] }
  | { kind: "count"; home: number; of: number };

/** Who is home, in few words. Nobody is said to be out, or in, when it is not known. */
export function presenceOf(people: Person[]): Presence {
  const home = people.filter(({ where }) => where === "home");
  if (home.length === people.length && people.length > 1) return { kind: "all" };
  if (home.length > 2) return { kind: "count", home: home.length, of: people.length };
  if (home.length) return { kind: "names", names: home.map(({ name }) => name) };
  return { kind: people.every(({ where }) => where === "away") ? "none" : "unknown" };
}
