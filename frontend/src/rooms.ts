import { climateOf, heats, setsTemperature, type Climate } from "./climate";
import { fanOf, type FanDevice } from "./fans";
import { playerOf, type Player } from "./players";
import { kindOf, plugOf, type OnOffKind, type Plug } from "./plugs";
import { WARM, type Glow } from "./model";
import { readingsOf, type Readings } from "./readings";
import { isShade, shadeOf, type Shade } from "./shades";
import type { EntityState, Hass } from "./types";

export interface Light {
  id: string;
  name: string;
  available: boolean;
  on: boolean;
  /** 0 to 100; a light that cannot be dimmed is 0 or 100. */
  level: number;
  dims: boolean;
  color: string;
  colors: boolean;
  /** The range of whites in kelvin, or null. */
  whites: [number, number] | null;
}

/** A window or a door with a sensor. */
export interface Opening {
  id: string;
  name: string;
  door: boolean;
  /** Null when the sensor does not answer. */
  open: boolean | null;
}

/** A sensor of motion or presence. */
export interface Motion {
  id: string;
  name: string;
  /** Null when the sensor does not answer. */
  seen: boolean | null;
}

export interface Room {
  /** The id of the area, or "" for the lights without one. */
  id: string;
  name: string;
  icon: string | null;
  temperature: number | null;
  lights: Light[];
  plugs: Plug[];
  climates: Climate[];
  players: Player[];
  shades: Shade[];
  fans: FanDevice[];
  /** The open ones first. */
  openings: Opening[];
  motions: Motion[];
  /** A thermostat is heating it now, its own or that of its zone. */
  warmed: boolean;
  readings: Readings;
}

/** What Duskhouse keeps about rooms: only what the areas of Home Assistant cannot say. */
export interface OwnRooms {
  /** An area, for a device without a registry entry; "" for no room; null to hide it. */
  entities: Record<string, string | null>;
  /** The switches that are shown, such as those on the wall. Missing until someone was asked. */
  lights?: string[];
  /** Whether something is a light or a socket, where the guess is wrong. */
  kinds?: Record<string, OnOffKind>;
  /** The other areas that a thermostat heats, beside its own. */
  zones?: Record<string, string[]>;
  /** The areas in the order of their cards; the others follow. */
  order?: string[];
  /** The areas from before the last change. */
  undo?: {
    entities: Record<string, string | null>;
    devices: Record<string, string | null>;
    own: Record<string, string | null>;
    lights?: string[];
  };
}

const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

function lightOf(state: EntityState): Light {
  const { attributes } = state;
  const modes = Array.isArray(attributes.supported_color_modes) ? attributes.supported_color_modes.map(String) : [];
  const on = state.state === "on";
  const brightness = number(attributes.brightness);
  const rgb = attributes.rgb_color;
  return {
    id: state.entity_id,
    name: String(attributes.friendly_name ?? state.entity_id),
    available: on || state.state === "off",
    on,
    level: !on ? 0 : brightness === null ? 100 : Math.max(1, Math.round((brightness / 255) * 100)),
    dims: modes.some((mode) => mode !== "onoff" && mode !== "unknown"),
    color: Array.isArray(rgb) ? `rgb(${rgb.join(", ")})` : WARM,
    colors: modes.some((mode) => ["hs", "xy", "rgb", "rgbw", "rgbww"].includes(mode)),
    whites: modes.includes("color_temp")
      ? [number(attributes.min_color_temp_kelvin) ?? 2700, number(attributes.max_color_temp_kelvin) ?? 6500]
      : null,
  };
}

const KINDS = ["light.", "climate.", "switch.", "media_player.", "fan."];
export const isSwitch = (id: string): boolean => id.startsWith("switch.");

const OPENINGS = ["window", "door", "opening", "garage_door"];
const isOpening = ({ entity_id: id, attributes }: EntityState): boolean =>
  id.startsWith("binary_sensor.") && OPENINGS.includes(String(attributes.device_class));

const MOTIONS = ["motion", "occupancy", "presence"];
const isMotion = ({ entity_id: id, attributes }: EntityState): boolean =>
  id.startsWith("binary_sensor.") && MOTIONS.includes(String(attributes.device_class));
const motionOf = ({ entity_id: id, state, attributes }: EntityState): Motion => ({
  id,
  name: String(attributes.friendly_name ?? id),
  seen: state === "on" ? true : state === "off" ? false : null,
});

function openingOf({ entity_id: id, state, attributes }: EntityState): Opening {
  return {
    id,
    name: String(attributes.friendly_name ?? id),
    door: attributes.device_class === "door" || attributes.device_class === "garage_door",
    open: state === "on" ? true : state === "off" ? false : null,
  };
}

/** The devices that can have a room. Those set up in YAML have no entry. */
export function placeable(hass: Hass): EntityState[] {
  const entries = Object.values(hass.entities);
  const players = new Set(entries.flatMap(({ entity_id: id, device_id }) => (device_id && id.startsWith("media_player.") ? [device_id] : [])));
  return Object.keys(hass.states)
    .filter((id) => KINDS.some((kind) => id.startsWith(kind)) || isShade(hass.states[id]) || isOpening(hass.states[id]) || isMotion(hass.states[id]))
    // Status LEDs and the like carry a category: they do not light a room.
    .filter((id) => !hass.entities[id]?.hidden && !hass.entities[id]?.entity_category)
    // The switch of an amplifier or a television is no light.
    .filter((id) => !isSwitch(id) || !players.has(hass.entities[id]?.device_id ?? ""))
    .map((id) => hass.states[id]);
}

/** The area of a device in Home Assistant, or "". */
export function areaOf(hass: Hass, id: string): string {
  const entry = hass.entities[id];
  const area = entry?.area_id || (entry?.device_id && hass.devices[entry.device_id]?.area_id) || "";
  return hass.areas[area] ? area : "";
}

/**
 * The room of a device: what was set here, or else its area. Null is for those
 * not shown, as are the switches that nobody gave a room.
 */
export function roomOf(hass: Hass, own: OwnRooms | null | undefined, id: string): string | null {
  if (isSwitch(id) && !own?.lights?.includes(id)) return null;
  const set = own?.entities[id];
  if (set === null) return null;
  if (set !== undefined && (set === "" || hass.areas[set])) return set;
  return areaOf(hass, id);
}

/**
 * The areas that have devices or measure their air, in the chosen
 * order and then by name, so a window of the house always belongs to the same room. The lights without an
 * area come last, in a room with an empty id, so that none goes missing. `gates` are not among the shades.
 */
export function roomsOf(hass: Hass, own?: OwnRooms | null, gates: string[] = []): Room[] {
  const lights = new Map<string, EntityState[]>();
  const plugs = new Map<string, EntityState[]>();
  const thermal = new Map<string, EntityState[]>();
  const players = new Map<string, EntityState[]>();
  const openings = new Map<string, EntityState[]>();
  const motions = new Map<string, EntityState[]>();
  const shades = new Map<string, EntityState[]>();
  const fans = new Map<string, EntityState[]>();
  const kinds: Record<string, Map<string, EntityState[]>> = {
    climate: thermal,
    media_player: players,
    binary_sensor: openings,
    cover: shades,
    fan: fans,
  };
  for (const state of placeable(hass)) {
    const id = state.entity_id;
    if (gates.includes(id)) continue;
    const kind = isMotion(state) ? motions : kinds[id.split(".")[0]] ?? (kindOf(state, own?.kinds) === "plug" ? plugs : lights);
    const key = roomOf(hass, own, id);
    // Without a device and a room, it is a helper such as "everyone is home".
    if (kind === motions && key === "" && !hass.entities[id]?.device_id) continue;
    // Players come and go, and many are never given a room: those would only be in the way.
    if (kind === players && key === "" && ["unavailable", "unknown"].includes(state.state)) continue;
    if (key !== null) kind.set(key, [...(kind.get(key) ?? []), state]);
  }

  // A group whose members are all listed would count them twice.
  const listed = new Set([lights, shades, fans].flatMap((kind) => [...kind.values()].flat()).map((state) => state.entity_id));
  const isGroup = ({ attributes: { entity_id: members } }: EntityState) =>
    Array.isArray(members) && members.length > 0 && members.every((id) => listed.has(id));

  const warm = new Set(
    Object.entries(own?.zones ?? {}).flatMap(([id, areas]) => (hass.states[id] && heats(climateOf(hass, hass.states[id])) ? areas : [])),
  );
  const readings = readingsOf(hass, thermal);
  const room = (id: string): Room => {
    const area = hass.areas[id];
    const measured = readings(id);
    // A thermostat knows the room better than a fan that also measures the air.
    const aims = (state: EntityState) => (setsTemperature(state) ? 0 : 1);
    const climate = [...(thermal.get(id) ?? [])].sort((a, b) => aims(a) - aims(b));
    const climates = climate.map((state) => climateOf(hass, state));
    return {
      id,
      name: area?.name ?? "",
      icon: area?.icon ?? null,
      temperature:
        measured.temperature?.value ??
        (climate.map((state) => number(state.attributes.current_temperature)).find((t) => t !== null) ?? null),
      lights: (lights.get(id) ?? [])
        .filter((state) => !isGroup(state))
        .map(lightOf)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)),
      plugs: (plugs.get(id) ?? [])
        .map(plugOf)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)),
      climates,
      warmed: warm.has(id) || climates.some(heats),
      players: (players.get(id) ?? [])
        .map((state) => playerOf(hass, state))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)),
      shades: (shades.get(id) ?? [])
        .filter((state) => !isGroup(state))
        .map(shadeOf)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)),
      fans: (fans.get(id) ?? [])
        .filter((state) => !isGroup(state))
        .map((state) => fanOf(hass, state))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)),
      openings: (openings.get(id) ?? [])
        .map(openingOf)
        .sort(
          (a, b) =>
            Number(b.open === true) - Number(a.open === true) ||
            a.name.localeCompare(b.name, undefined, { numeric: true }) ||
            a.id.localeCompare(b.id),
        ),
      motions: (motions.get(id) ?? [])
        .map(motionOf)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)),
      readings: measured,
    };
  };
  const place = (id: string) => {
    const index = own?.order?.indexOf(id) ?? -1;
    return index < 0 ? Number.MAX_SAFE_INTEGER : index;
  };
  return [
    ...Object.keys(hass.areas)
      .map(room)
      .sort((a, b) => place(a.id) - place(b.id) || a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id)),
    room(""),
  ].filter(
    (room) =>
      controlsOf(room) > 0 ||
      // A window or a sensor without a room does not need a card of its own.
      (room.id !== "" && (room.openings.length + room.motions.length > 0 || Object.values(room.readings).some(({ value }) => value !== null))),
  );
}

/** How many devices of a room can be controlled. */
export const controlsOf = ({ lights, plugs, climates, players, shades, fans }: Room): number =>
  lights.length + plugs.length + climates.length + players.length + shades.length + fans.length;

/** The brightness of some lights together: dimmable ones decide, if any is on. */
export function levelOf(lights: Light[]): number {
  const on = lights.filter((light) => light.on);
  const dimmed = on.filter((light) => light.dims);
  const counted = dimmed.length ? dimmed : on;
  return counted.length ? Math.round(counted.reduce((sum, light) => sum + light.level, 0) / counted.length) : 0;
}

export const colorOf = (lights: Light[]): string =>
  (lights.find((light) => light.on && light.color !== WARM) ?? lights.find((light) => light.on))?.color ?? WARM;

/** The lights that the card of a room stands for: the one chosen, while it is there, or all of them. */
export function cardLights({ id, lights }: Room, chosen: Record<string, string> = {}): Light[] {
  const light = lights.find((light) => light.id === chosen[id]);
  return light ? [light] : lights;
}

export const lightsOn = (rooms: Room[]): number =>
  rooms.reduce((sum, room) => sum + room.lights.filter((light) => light.on).length, 0);

/** One glow for each room that has lights. */
export const glowsOf = (rooms: Room[]): Glow[] =>
  rooms
    .filter((room) => room.lights.length > 0)
    .map(({ lights }) => ({ level: levelOf(lights) / 100, color: colorOf(lights) }));

export interface Call {
  /** That of each device, unless it says otherwise. */
  domain?: string;
  service: string;
  data: Record<string, unknown>;
  ids: string[];
}

/** The same calls with a domain: some lights of a room can be switches. */
export const withDomain = (calls: Call[]): (Call & { domain: string })[] =>
  calls.flatMap((call) =>
    [...new Set(call.ids.map((id) => call.domain ?? id.split(".")[0]))].map((domain) => ({
      ...call,
      domain,
      ids: call.domain ? call.ids : call.ids.filter((id) => id.startsWith(`${domain}.`)),
    })),
  );

/**
 * What to ask for when some lights go to a level. If a few are already on,
 * only those change: dimming a room must not turn on its other lights.
 */
export function callsFor(lights: Light[], to: number | "on"): Call[] {
  const usable = lights.filter((light) => light.available);
  const ids = (some: Light[]) => some.map((light) => light.id);
  const on = usable.filter((light) => light.on);
  let calls: Call[];
  if (to === "on") calls = [{ service: "turn_on", data: {}, ids: ids(usable) }];
  else if (to <= 0) calls = [{ service: "turn_off", data: {}, ids: ids(on) }];
  else {
    const wanted = on.length ? on : usable;
    calls = [
      { service: "turn_on", data: { brightness_pct: Math.min(100, to) }, ids: ids(wanted.filter((l) => l.dims)) },
      { service: "turn_on", data: {}, ids: ids(wanted.filter((l) => !l.dims && !l.on)) },
    ];
  }
  return calls.filter((call) => call.ids.length > 0);
}

export const SWATCHES = [
  { id: "candle", css: "#FFB45C", kelvin: 2200 },
  { id: "warm", css: "#FFD29A", kelvin: 2700 },
  { id: "neutral", css: "#FFF0DC", kelvin: 4000 },
  { id: "cold", css: "#DCE8FF", kelvin: 6000 },
  { id: "coral", css: "#FF7A66", rgb: [255, 90, 64] },
  { id: "violet", css: "#B88CFF", rgb: [150, 80, 255] },
  { id: "blue", css: "#6FA2FF", rgb: [50, 110, 255] },
  { id: "green", css: "#7FD6A0", rgb: [60, 220, 120] },
] as const;
export type Swatch = (typeof SWATCHES)[number];

/** The colours a light can take. */
export const swatchesFor = (light: Light): Swatch[] =>
  SWATCHES.filter((swatch) => light.colors || ("kelvin" in swatch && light.whites));

export function colorCall(light: Light, swatch: Swatch): Call {
  const hex = (at: number) => Number.parseInt(swatch.css.slice(at, at + 2), 16);
  const data =
    "rgb" in swatch
      ? { rgb_color: [...swatch.rgb] }
      : light.whites
        ? { color_temp_kelvin: Math.min(light.whites[1], Math.max(light.whites[0], swatch.kelvin)) }
        : { rgb_color: [hex(1), hex(3), hex(5)] };
  return { service: "turn_on", data, ids: [light.id] };
}
