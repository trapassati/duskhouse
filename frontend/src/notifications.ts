import type { Hass } from "./types";

/** What a phone can be told, as in `GROUPS` of `notifications.py`. */
export const TOPICS = ["danger", "air", "window", "filter", "battery"] as const;
export type Topic = (typeof TOPICS)[number];

/** A phone, a tablet or a computer with the Home Assistant app. */
export interface Phone {
  id: string;
  name: string;
  groups: Topic[];
}

export const loadPhones = (hass: Hass) => hass.callWS<Phone[]>({ type: "duskhouse/notifications/get" });

export const savePhone = (hass: Hass, phone: string, groups: Topic[]) =>
  hass.callWS({ type: "duskhouse/notifications/save", phone, groups });

/** Sends a notification that only says it works. */
export const tryPhone = (hass: Hass, phone: string) => hass.callWS({ type: "duskhouse/notifications/test", phone });
