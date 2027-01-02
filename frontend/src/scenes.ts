import type { Climate } from "./climate";
import { fanCall, type FanDevice } from "./fans";
import { plugCall, type Plug } from "./plugs";
import { playerCall, type Player } from "./players";
import type { Call, Light, Room } from "./rooms";
import { moveShade, shadeCall, type Shade } from "./shades";
import type { Hass } from "./types";

export const SCENES = ["night", "away", "home"] as const;
export type SceneKind = (typeof SCENES)[number];

export type Device = Light | Climate | Player | Shade | FanDevice | Plug;

/** What a scene does with a device: a climate device can also go to a mode. */
export type Want = "leave" | "on" | "off" | "open" | "close" | `mode:${string}`;

/** What people changed; the rest follows the defaults, also for devices that are added later. */
export interface SceneConfig {
  hidden?: SceneKind[];
  wants?: Partial<Record<SceneKind, Record<string, string>>>;
  /** Scenes and scripts of Home Assistant to show too. */
  entities?: string[];
}

export const readScenes = (hass: Hass): Promise<SceneConfig> =>
  hass.callWS<SceneConfig | null>({ type: "duskhouse/scenes/get" }).then((config) => config ?? {});
export const saveScenes = (hass: Hass, config: SceneConfig): Promise<unknown> =>
  hass.callWS({ type: "duskhouse/scenes/save", config });

/** The modes that suit each scene, the best first, in lower case. */
const MODES: Record<SceneKind, string[]> = {
  night: ["night", "sleep"],
  away: ["awayhome", "away"],
  home: ["smart", "auto", "schedule", "home", "none"],
};

export const modesOf = (climate: Climate) =>
  climate.kind === "ventilation" ? { now: climate.mode, all: climate.modes } : { now: climate.preset, all: climate.presets };

const isLight = (device: Device): device is Light => "dims" in device;

export function defaultWant(kind: SceneKind, device: Device): Want {
  if (isLight(device)) return kind === "home" ? "leave" : "off";
  // Music stops when nobody is there; at night someone may fall asleep with it.
  if (device.kind === "player") return kind === "away" && device.can.turnOff ? "off" : "leave";
  if (device.kind === "fan") return kind === "away" && device.can.turnOff ? "off" : "leave";
  // A socket can feed a fridge.
  if (device.kind === "plug") return "leave";
  // What moves by motor moves only if someone asked for it.
  if (device.kind === "shade") return "leave";
  const { all } = modesOf(device);
  for (const mode of MODES[kind]) {
    const found = all.find(({ id }) => id.toLowerCase() === mode);
    if (found) return `mode:${found.id}`;
  }
  return "leave";
}

export function wantOf(config: SceneConfig, kind: SceneKind, device: Device): Want {
  return (config.wants?.[kind]?.[device.id] as Want | undefined) ?? defaultWant(kind, device);
}

const devicesOf = (rooms: Room[]): Device[] =>
  rooms.flatMap(({ lights, plugs, climates, players, shades, fans }) => [...lights, ...plugs, ...climates, ...players, ...shades, ...fans]);

/** The scenes to show: those that are not hidden and have something to do. */
export const shownScenes = (config: SceneConfig, rooms: Room[]): SceneKind[] =>
  SCENES.filter(
    (kind) => !config.hidden?.includes(kind) && devicesOf(rooms).some((device) => wantOf(config, kind, device) !== "leave"),
  );

/** How many devices a scene changes. */
export interface SceneCount {
  lightsOff: number;
  lightsOn: number;
  climates: number;
  players: number;
  fans: number;
  shades: number;
  plugs: number;
}

export interface ScenePlan extends SceneCount {
  calls: Call[];
  /** Puts back what the calls change. */
  undo: Call[];
}

/**
 * Only what has to change. Climate devices that are off stay off: a scene must
 * not start the ventilation or the heating of someone who turned it off.
 */
export function planScene(config: SceneConfig, kind: SceneKind, rooms: Room[]): ScenePlan {
  const off: Light[] = [];
  const on: Light[] = [];
  const calls: Call[] = [];
  const undo: Call[] = [];
  let climates = 0;
  let players = 0;
  let fans = 0;
  let shades = 0;
  let plugs = 0;
  for (const device of devicesOf(rooms)) {
    const want = wantOf(config, kind, device);
    if (want === "leave" || !device.available) continue;
    if (isLight(device)) {
      if (want === "off" && device.on) off.push(device);
      if (want === "on" && !device.on) on.push(device);
      continue;
    }
    if (device.kind === "plug") {
      if ((want !== "on" && want !== "off") || device.on === (want === "on")) continue;
      plugs += 1;
      calls.push(plugCall(device.id, want === "on"));
      undo.push(plugCall(device.id, device.on));
      continue;
    }
    if (device.kind === "player") {
      if (want !== "off" || !device.on || !device.can.turnOff) continue;
      players += 1;
      calls.push(playerCall(device.id, "turn_off"));
      if (device.can.turnOn) undo.push(playerCall(device.id, "turn_on"));
      continue;
    }
    if (device.kind === "fan") {
      if (want !== "off" || !device.on || !device.can.turnOff) continue;
      fans += 1;
      calls.push(fanCall(device.id, "turn_off"));
      if (device.can.turnOn) undo.push(fanCall(device.id, "turn_on", device.speed ? { percentage: device.speed } : {}));
      continue;
    }
    if (device.kind === "shade") {
      if ((want !== "open" && want !== "close") || !device.can[want]) continue;
      shades += 1;
      calls.push(shadeCall(device, want));
      if (device.can.position && device.position !== null) undo.push(moveShade(device.id, device.position));
      else if (device.state === "open" || device.state === "closed")
        undo.push(shadeCall(device, device.state === "open" ? "open" : "close"));
      continue;
    }
    if (!device.on || !want.startsWith("mode:")) continue;
    const mode = want.slice(5);
    const { now, all } = modesOf(device);
    if (mode === now || !all.some(({ id }) => id === mode)) continue;
    const go = (preset_mode: string): Call => ({
      domain: "climate",
      service: "set_preset_mode",
      data: { preset_mode },
      ids: [device.id],
    });
    climates += 1;
    calls.push(go(mode));
    if (now) undo.push(go(now));
  }
  const ids = (lights: Light[]) => lights.map(({ id }) => id);
  if (off.length) calls.unshift({ service: "turn_off", data: {}, ids: ids(off) });
  if (on.length) {
    calls.unshift({ service: "turn_on", data: {}, ids: ids(on) });
    undo.unshift({ service: "turn_off", data: {}, ids: ids(on) });
  }
  const plain = off.filter(({ dims }) => !dims);
  if (plain.length) undo.unshift({ service: "turn_on", data: {}, ids: ids(plain) });
  for (const light of off.filter(({ dims }) => dims))
    undo.unshift({ service: "turn_on", data: { brightness_pct: light.level }, ids: [light.id] });
  return { calls, undo, lightsOff: off.length, lightsOn: on.length, climates, players, fans, shades, plugs };
}

/** The scenes and scripts of Home Assistant, by name. */
export const ownScenes = (hass: Hass): { id: string; name: string }[] =>
  Object.values(hass.states)
    .filter(({ entity_id: id }) => /^(scene|script)\./.test(id) && !hass.entities[id]?.hidden)
    .map(({ entity_id: id, attributes }) => ({ id, name: String(attributes.friendly_name ?? id) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
