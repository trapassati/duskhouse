import { useEffect, useState } from "react";
import { conditionOf, toCelsius, weatherOf, type Condition, type Moment, momentFrom } from "./model";
import type { Hass, PanelConfig } from "./types";

/** One entry of a forecast, as Home Assistant sends it. */
export interface Entry {
  datetime: string;
  condition?: string | null;
  temperature?: number | null;
  templow?: number | null;
  precipitation_probability?: number | null;
  precipitation?: number | null;
  is_daytime?: boolean | null;
}

export interface Hour {
  /** In milliseconds. */
  at: number;
  condition: Condition | null;
  temperature: number | null;
  /** How likely, in percent, or how much; empty when it stays dry. */
  wet: string;
}
export interface Day extends Hour {
  low: number | null;
}
export interface Forecast {
  hours: Hour[];
  days: Day[];
}

const DAILY = 1;
const HOURLY = 2;
const HALVES = 4;
const HOUR = 3_600_000;

const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

function wetOf({ precipitation_probability: chance, precipitation: much }: Entry, unit: string, language: string): string {
  if (typeof chance === "number") return chance >= 10 ? `${Math.round(chance)}%` : "";
  return typeof much === "number" && much >= 0.1
    ? `${much.toLocaleString(language, { maximumFractionDigits: 1 })} ${unit}`
    : "";
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/** The coming day, hour by hour; what is already under way is told by the weather of now. */
export function hoursFrom(entries: Entry[], now: number, unit: string, language: string): Hour[] {
  return entries
    .map((entry) => ({
      at: Date.parse(entry.datetime),
      condition: conditionOf(entry.condition),
      temperature: number(entry.temperature),
      wet: wetOf(entry, unit, language),
    }))
    .filter(({ at }) => at > now && at <= now + 24 * HOUR)
    .sort((a, b) => a.at - b.at);
}

/** The days from today. Some services tell days and nights apart: the night has the lowest temperature. */
export function daysFrom(entries: Entry[], now: number, unit: string, language: string): Day[] {
  const days: Day[] = [];
  for (const entry of entries) {
    const at = Date.parse(entry.datetime);
    if (!Number.isFinite(at) || (at < now && !sameDay(at, now))) continue;
    const before = days.find((day) => sameDay(day.at, at));
    const night = entry.is_daytime === false;
    if (before) {
      if (night) before.low = number(entry.temperature);
      // After midnight the list starts with the rest of the night.
      else if (before.temperature === null)
        Object.assign(before, {
          condition: conditionOf(entry.condition),
          temperature: number(entry.temperature),
          wet: wetOf(entry, unit, language),
        });
      continue;
    }
    days.push({
      at,
      condition: conditionOf(entry.condition),
      temperature: night ? null : number(entry.temperature),
      low: night ? number(entry.temperature) : number(entry.templow),
      wet: wetOf(entry, unit, language),
    });
  }
  return days;
}

/** The weather service and the forecasts it has; null without any. */
export function forecasterOf(hass: Hass, config: PanelConfig): { id: string; features: number } | null {
  const features = (id: string) => Number(hass.states[id]?.attributes.supported_features ?? 0) & (DAILY | HOURLY | HALVES);
  const first = weatherOf(hass, config)?.entity_id;
  const id = [...(first ? [first] : []), ...Object.keys(hass.states).filter((id) => id.startsWith("weather.")).sort()].find(features);
  return id ? { id, features: features(id) } : null;
}

/** How long to wait before asking again, in milliseconds; then it gives up. */
const AGAIN = [5_000, 30_000, 120_000];

/** Follows the forecasts of a service while they are wanted. */
export function useForecast(getHass: () => Hass, id: string | undefined, features: number, wanted: boolean, now: number): Forecast {
  const [entries, setEntries] = useState<{ id?: string; hourly: Entry[]; daily: Entry[] }>({ hourly: [], daily: [] });
  useEffect(() => {
    if (!id || !wanted) return;
    let gone = false;
    const ends: (() => Promise<void>)[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    setEntries((before) => (before.id === id ? before : { id, hourly: [], daily: [] }));
    const follow = (kind: "hourly" | "daily", type: string, failures = 0): Promise<void> =>
      getHass()
        .connection.subscribeMessage<{ forecast: Entry[] | null }>(
          ({ forecast }) => !gone && setEntries((before) => ({ ...before, [kind]: forecast ?? [] })),
          { type: "weather/subscribe_forecast", entity_id: id, forecast_type: type },
        )
        .then(
          (end) => (gone ? void end().catch(() => undefined) : void ends.push(end)),
          () => {
            if (!gone && failures < AGAIN.length)
              timers.push(setTimeout(() => void follow(kind, type, failures + 1), AGAIN[failures]));
          },
        );
    if (features & HOURLY) void follow("hourly", "hourly");
    if (features & (DAILY | HALVES)) void follow("daily", features & DAILY ? "daily" : "twice_daily");
    return () => {
      gone = true;
      timers.forEach(clearTimeout);
      for (const end of ends) end().catch(() => undefined);
    };
  }, [id, features, wanted]);
  const { language, states } = getHass();
  const unit = String((id && states[id]?.attributes.precipitation_unit) || "mm");
  return {
    hours: hoursFrom(entries.hourly, now, unit, language),
    days: daysFrom(entries.daily, now, unit, language),
  };
}

export const celsiusAt = (hass: Hass, id: string, { temperature }: Hour): number | null =>
  temperature === null ? null : toCelsius(temperature, String(hass.states[id]?.attributes.temperature_unit ?? hass.config.unit_system.temperature));

/** Day, dusk or night at another hour, from where the home is. Right to about a degree. */
export function momentAt({ config: { latitude, longitude } }: Hass, at: number): Moment {
  if (latitude === undefined || longitude === undefined) return momentFrom(null, new Date(at).getHours());
  const rad = Math.PI / 180;
  const days = at / 86_400_000 - 10_957.5;
  const mean = (357.529 + 0.98560028 * days) * rad;
  const along = (280.459 + 0.98564736 * days + 1.915 * Math.sin(mean) + 0.02 * Math.sin(2 * mean)) * rad;
  const tilt = 23.439 * rad;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(along));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(along), Math.cos(along));
  const turn = (280.46062 + 360.98564737 * days + longitude) * rad - ascension;
  const height = Math.asin(
    Math.sin(latitude * rad) * Math.sin(declination) + Math.cos(latitude * rad) * Math.cos(declination) * Math.cos(turn),
  );
  return momentFrom(height / rad, 0);
}
