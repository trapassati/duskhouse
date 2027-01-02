import type { Call } from "./rooms";
import type { EntityState } from "./types";

/** A socket, or anything else that is only turned on and off and is no light. */
export interface Plug {
  kind: "plug";
  id: string;
  name: string;
  available: boolean;
  on: boolean;
}

/** What something that is only turned on and off is shown as. */
export type OnOffKind = "light" | "plug";

const LIT = /\b(luc[ei]|lucin[ae]|lamp\p{L}*|farett\p{L}*|led|lights?|lamps?|spots?)\b/iu;
export const namedAsLight = ({ attributes }: EntityState): boolean => LIT.test(String(attributes.friendly_name ?? ""));
export const isOutlet = ({ entity_id: id, attributes }: EntityState): boolean =>
  id.startsWith("switch.") && attributes.device_class === "outlet";

/** Whether it can be either: switches, and the lights that cannot be dimmed, as some sockets say they are. */
export const canBePlug = ({ entity_id: id, attributes: { supported_color_modes: modes } }: EntityState): boolean =>
  id.startsWith("switch.") || (id.startsWith("light.") && Array.isArray(modes) && modes.length > 0 && modes.every((mode) => mode === "onoff"));

/** A socket is a light only if its name says so. */
export const guessKind = (state: EntityState): OnOffKind => (isOutlet(state) && !namedAsLight(state) ? "plug" : "light");
/** What people chose, or else the guess. */
export const kindOf = (state: EntityState, chosen: Record<string, OnOffKind> = {}): OnOffKind =>
  canBePlug(state) ? (chosen[state.entity_id] ?? guessKind(state)) : "light";

export const plugOf = ({ entity_id: id, state, attributes }: EntityState): Plug => ({
  kind: "plug",
  id,
  name: String(attributes.friendly_name ?? id),
  available: state === "on" || state === "off",
  on: state === "on",
});

export const plugCall = (id: string, on: boolean): Call => ({ service: on ? "turn_on" : "turn_off", data: {}, ids: [id] });
