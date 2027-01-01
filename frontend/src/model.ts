import type { EntityState, Hass, PanelConfig } from "./types";

export const CONDITIONS = [
  "clear",
  "cloudy",
  "rain",
  "storm",
  "snow",
  "fog",
  "wind",
  "partly",
] as const;
export type Condition = (typeof CONDITIONS)[number];

const FROM_HA: Record<string, Condition> = {
  sunny: "clear",
  "clear-night": "clear",
  partlycloudy: "partly",
  cloudy: "cloudy",
  fog: "fog",
  rainy: "rain",
  pouring: "rain",
  hail: "rain",
  lightning: "storm",
  "lightning-rainy": "storm",
  snowy: "snow",
  "snowy-rainy": "snow",
  windy: "wind",
  "windy-variant": "wind",
};

export const WARM = "#FFD29A";

/** The glow of one room: 0 is dark, 1 is full brightness. */
export interface Glow {
  level: number;
  color: string;
}

export type Moment = "day" | "dusk" | "night";

const usable = (state?: EntityState): state is EntityState =>
  !!state && state.state !== "unavailable" && state.state !== "unknown";

/**
 * The glow of every room that has lights, in alphabetical order, so a window
 * always belongs to the same room. Lights without an area share the last one.
 */
export function roomGlows(hass: Hass): { glows: Glow[]; lightsOn: number } {
  const rooms = new Map<string, EntityState[]>();
  for (const entry of Object.values(hass.entities)) {
    // Status LEDs and the like carry a category: they do not light a room.
    if (!entry.entity_id.startsWith("light.") || entry.hidden || entry.entity_category) continue;
    const state = hass.states[entry.entity_id];
    if (!usable(state)) continue;
    const area = entry.area_id ?? (entry.device_id && hass.devices[entry.device_id]?.area_id) ?? "";
    const key = area || "";
    rooms.set(key, [...(rooms.get(key) ?? []), state]);
  }
  const name = (id: string) => hass.areas[id]?.name ?? "";
  const order = [...rooms.keys()].sort((a, b) =>
    !a ? 1 : !b ? -1 : name(a).localeCompare(name(b)) || a.localeCompare(b),
  );
  let lightsOn = 0;
  const glows = order.map((key) => {
    const on = (rooms.get(key) ?? []).filter((light) => light.state === "on");
    lightsOn += on.length;
    return glowOf(on);
  });
  return { glows, lightsOn };
}

function glowOf(on: EntityState[]): Glow {
  if (!on.length) return { level: 0, color: WARM };
  const level =
    on.reduce((sum, light) => {
      const brightness = light.attributes.brightness;
      return sum + (typeof brightness === "number" ? brightness / 255 : 1);
    }, 0) / on.length;
  const rgb = on.map((light) => light.attributes.rgb_color).find(Array.isArray);
  return { level, color: rgb ? `rgb(${rgb.join(", ")})` : WARM };
}

/** Shares the rooms out among the windows; with more rooms, windows are shared. */
export function windowGlows(glows: Glow[], windows: number): Glow[] {
  return Array.from({ length: windows }, (_, window) =>
    glows
      .filter((_, room) => room % windows === window)
      .reduce((best, glow) => (glow.level > best.level ? glow : best), { level: 0, color: WARM }),
  );
}

export interface Outdoors {
  condition: Condition | null;
  /** Degrees as Home Assistant shows them, with their unit. */
  temperature: number | null;
  unit: string;
  celsius: number | null;
}

export function outdoors(hass: Hass, config: PanelConfig): Outdoors {
  const weather = config.weather
    ? hass.states[config.weather]
    : Object.keys(hass.states)
        .filter((id) => id.startsWith("weather."))
        .sort()
        .map((id) => hass.states[id])
        .find(usable);
  const sensor = config.outdoor_temperature ? hass.states[config.outdoor_temperature] : undefined;

  let temperature: number | null = null;
  let unit = hass.config.unit_system.temperature;
  const measured = usable(sensor) ? Number.parseFloat(sensor.state) : Number.NaN;
  if (sensor && Number.isFinite(measured)) {
    temperature = measured;
    unit = String(sensor.attributes.unit_of_measurement ?? unit);
  } else if (usable(weather) && typeof weather.attributes.temperature === "number") {
    temperature = weather.attributes.temperature;
    unit = String(weather.attributes.temperature_unit ?? unit);
  }
  return {
    condition: usable(weather) ? (FROM_HA[weather.state] ?? null) : null,
    temperature,
    unit,
    celsius: temperature === null ? null : unit === "°F" ? ((temperature - 32) * 5) / 9 : temperature,
  };
}

/** Day, dusk or night from the height of the sun, or from the clock without it. */
export function momentOf(hass: Hass, hour: number): Moment {
  const elevation = hass.states["sun.sun"]?.attributes.elevation;
  if (typeof elevation === "number") return elevation > 8 ? "day" : elevation > -8 ? "dusk" : "night";
  return hour >= 8 && hour < 17 ? "day" : hour >= 6 && hour < 21 ? "dusk" : "night";
}
