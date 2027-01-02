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

export const conditionOf = (state: unknown): Condition | null => FROM_HA[String(state)] ?? null;

export const WARM = "#FFD29A";

/** The glow of one room: 0 is dark, 1 is full brightness. */
export interface Glow {
  level: number;
  color: string;
}

export type Moment = "day" | "dusk" | "night";

const usable = (state?: EntityState): state is EntityState =>
  !!state && state.state !== "unavailable" && state.state !== "unknown";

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

export const toCelsius = (temperature: number, unit: string): number =>
  unit === "°F" ? ((temperature - 32) * 5) / 9 : temperature;

/** The chosen weather service, or the first that answers. */
export const weatherOf = (hass: Hass, config: PanelConfig): EntityState | undefined =>
  config.weather
    ? hass.states[config.weather]
    : Object.keys(hass.states)
        .filter((id) => id.startsWith("weather."))
        .sort()
        .map((id) => hass.states[id])
        .find(usable);

export function outdoors(hass: Hass, config: PanelConfig): Outdoors {
  const weather = weatherOf(hass, config);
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
    condition: usable(weather) ? conditionOf(weather.state) : null,
    temperature,
    unit,
    celsius: temperature === null ? null : toCelsius(temperature, unit),
  };
}

/** Day, dusk or night from the height of the sun, or from the clock without it. */
export function momentOf(hass: Hass, hour: number): Moment {
  const elevation = hass.states["sun.sun"]?.attributes.elevation;
  return momentFrom(elevation, hour);
}

export function momentFrom(elevation: unknown, hour: number): Moment {
  if (typeof elevation === "number") return elevation > 8 ? "day" : elevation > -8 ? "dusk" : "night";
  return hour >= 8 && hour < 17 ? "day" : hour >= 6 && hour < 21 ? "dusk" : "night";
}
