import type { Hass } from "./types";

/**
 * Home Assistant opens the panel named in the `default_panel` preference of
 * the user. Its own picker lists only built-in dashboards, so Duskhouse writes
 * the preference itself. The other preferences under the key are kept.
 */
const KEY = "core";
const PANEL = "duskhouse";

type Core = Record<string, unknown> & { default_panel?: string };

async function read(hass: Hass): Promise<Core> {
  const result = await hass.callWS<{ value: Core | null }>({ type: "frontend/get_user_data", key: KEY });
  return result.value ?? {};
}

export async function isHomePage(hass: Hass): Promise<boolean> {
  return (await read(hass)).default_panel === PANEL;
}

export async function setHomePage(hass: Hass, on: boolean): Promise<void> {
  const { default_panel: current, ...others } = await read(hass);
  // Turning it off must not undo a choice made elsewhere in the meantime.
  if (!on && current !== PANEL) return;
  const value: Core = on ? { ...others, default_panel: PANEL } : others;
  await hass.callWS({ type: "frontend/set_user_data", key: KEY, value });
}
