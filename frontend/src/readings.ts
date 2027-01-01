import { setsTemperature } from "./climate";
import { areaOf } from "./rooms";
import type { EntityState, Hass } from "./types";

export const MEASURES = ["temperature", "humidity", "co2"] as const;
export type Measure = (typeof MEASURES)[number];

/** Where a measure of a room comes from. */
export interface Reading {
  id: string;
  /** For climate devices, which keep what they measure in an attribute. */
  attribute: string | null;
  value: number | null;
}
export type Readings = Partial<Record<Measure, Reading>>;

const CLASSES: Record<string, Measure | undefined> = { temperature: "temperature", humidity: "humidity", carbon_dioxide: "co2" };
/** Dew point, perceived heat and the like: Home Assistant calls them temperatures too. */
const DERIVED = ["thermal_comfort"];

const finite = (value: unknown): number | null => {
  const number = typeof value === "number" ? value : typeof value === "string" ? Number.parseFloat(value) : Number.NaN;
  return Number.isFinite(number) ? number : null;
};

/**
 * What measures the air of each room. The sensors chosen in the area come first,
 * then the thermostat, then a device that measures more things, as those for the
 * air do. A thermometer alone is trusted only if its device does nothing else:
 * otherwise it may be that of a fridge. `climates` are those placed in each room.
 */
export function readingsOf(hass: Hass, climates: Map<string, EntityState[]>): (room: string) => Readings {
  interface Sensor {
    state: EntityState;
    measure: Measure;
    device: string;
  }
  const rooms = new Map<string, Sensor[]>();
  const measured = new Map<string, Measure[]>();
  // Duskhouse can move a unit to a room without its sensors, which then follow it.
  const moved = new Map<string, string>();
  for (const [room, states] of climates)
    for (const { entity_id: id } of states) {
      const device = hass.entities[id]?.device_id;
      if (device) moved.set(device, room);
    }
  for (const id of Object.keys(hass.states)) {
    if (!id.startsWith("sensor.")) continue;
    const state = hass.states[id];
    const measure = CLASSES[String(state.attributes.device_class)];
    const entry = hass.entities[id];
    if (!measure || entry?.hidden || entry?.entity_category || DERIVED.includes(entry?.platform ?? "")) continue;
    const device = entry?.device_id ?? "";
    const room = (entry?.area_id && hass.areas[entry.area_id] ? entry.area_id : moved.get(device)) ?? areaOf(hass, id);
    if (!room) continue;
    rooms.set(room, [...(rooms.get(room) ?? []), { state, measure, device }]);
    if (device) measured.set(device, [...(measured.get(device) ?? []), measure]);
  }

  let busy: Set<string> | undefined;
  /** The devices that do more than measure. */
  const busyDevices = () =>
    (busy ??= new Set(
      Object.values(hass.entities)
        .filter(
          ({ entity_id: id, entity_category }) =>
            !entity_category &&
            (!/^(sensor|binary_sensor|button|event|update)\./.test(id) ||
              ["power", "energy"].includes(String(hass.states[id]?.attributes.device_class))),
        )
        .map(({ device_id }) => device_id ?? ""),
    ));
  const alone = ({ device }: Sensor) =>
    !device ||
    (measured.get(device)!.filter((measure) => measure === "temperature").length === 1 && !busyDevices().has(device));

  return (room) => {
    const area = hass.areas[room];
    if (!area) return {};
    const sensors = rooms.get(room) ?? [];
    const units = climates.get(room) ?? [];
    const pick = (measure: Measure, chosen: string | null | undefined, attribute: string | null): Reading | undefined => {
      const found: (Reading & { rank: number })[] = [];
      if (chosen && hass.states[chosen])
        found.push({ id: chosen, attribute: null, value: finite(hass.states[chosen].state), rank: 0 });
      for (const sensor of sensors) {
        if (sensor.measure !== measure) continue;
        const kinds = measured.get(sensor.device) ?? [];
        const rank = moved.has(sensor.device) ? 4 : kinds.includes("co2") ? 2 : new Set(kinds).size > 1 ? 3 : 6;
        if (rank === 6 && measure === "temperature" && !alone(sensor)) continue;
        found.push({ id: sensor.state.entity_id, attribute: null, value: finite(sensor.state.state), rank });
      }
      if (attribute)
        for (const unit of units) {
          const value = finite(unit.attributes[attribute]);
          const thermostat = measure === "temperature" && setsTemperature(unit);
          if (value !== null || thermostat) found.push({ id: unit.entity_id, attribute, value, rank: thermostat ? 1 : 5 });
        }
      // One that answers is better than a silent one, whatever their rank.
      const silent = (reading: Reading) => (reading.value === null ? 1 : 0);
      found.sort((a, b) => silent(a) - silent(b) || a.rank - b.rank || a.id.length - b.id.length || a.id.localeCompare(b.id));
      const [first] = found;
      return first && { id: first.id, attribute: first.attribute, value: first.value };
    };
    const readings: Readings = {
      temperature: pick("temperature", area.temperature_entity_id, "current_temperature"),
      humidity: pick("humidity", area.humidity_entity_id, "current_humidity"),
      co2: pick("co2", null, null),
    };
    for (const measure of MEASURES) if (!readings[measure]) delete readings[measure];
    return readings;
  };
}

export type Period = "day" | "week";
const MINUTE = 60_000;
/** How long each point lasts, and how many there are. */
const GRID: Record<Period, { size: number; count: number }> = {
  day: { size: 15 * MINUTE, count: 96 },
  week: { size: 120 * MINUTE, count: 84 },
};

export interface Series {
  /** When the first point starts, and how long each lasts, in milliseconds. */
  start: number;
  size: number;
  /** The mean of each point; null where nothing was measured. */
  values: (number | null)[];
}

/** One value that held from a moment to the next. */
interface Span {
  from: number;
  to: number;
  value: number | null;
}

/** The mean of every point, in which each value counts for how long it held. */
export function seriesFrom(spans: Span[], period: Period, now: number): Series {
  const { size, count } = GRID[period];
  const start = (Math.floor(now / size) + 1 - count) * size;
  const sums = new Array<number>(count).fill(0);
  const times = new Array<number>(count).fill(0);
  for (const { from, to, value } of spans) {
    if (value === null) continue;
    const end = Math.min(to, now);
    for (let i = Math.max(0, Math.floor((from - start) / size)); i < count && start + i * size < end; i++) {
      const time = Math.min(end, start + (i + 1) * size) - Math.max(from, start + i * size);
      if (time <= 0) continue;
      sums[i] += value * time;
      times[i] += time;
    }
  }
  return { start, size, values: sums.map((sum, i) => (times[i] ? sum / times[i] : null)) };
}

type Means = Record<string, { start: number; end: number; mean?: number | null }[] | undefined>;
type Changes = Record<string, { s: string; a?: Record<string, unknown>; lu: number }[] | undefined>;

/** Reads how a measure went. Statistics are light; what has none is read from the history. */
export async function readSeries(hass: Hass, { id, attribute }: Reading, period: Period, now: number): Promise<Series> {
  const { size, count } = GRID[period];
  const start_time = new Date((Math.floor(now / size) + 1 - count) * size).toISOString();
  if (!attribute && hass.states[id]?.attributes.state_class) {
    const rows = await hass.callWS<Means>({
      type: "recorder/statistics_during_period",
      start_time,
      statistic_ids: [id],
      period: period === "day" ? "5minute" : "hour",
      types: ["mean"],
    });
    const spans = (rows[id] ?? []).map(({ start, end, mean }) => ({ from: start, to: end, value: mean ?? null }));
    if (spans.length) return seriesFrom(spans, period, now);
  }
  const changes = await hass.callWS<Changes>({
    type: "history/history_during_period",
    start_time,
    entity_ids: [id],
    minimal_response: !attribute,
    no_attributes: !attribute,
  });
  const rows = changes[id] ?? [];
  const spans = rows.map(({ s, a, lu }, i) => ({
    from: lu * 1000,
    to: i + 1 < rows.length ? rows[i + 1].lu * 1000 : now,
    value: attribute ? (s === "unavailable" ? null : finite(a?.[attribute])) : finite(s),
  }));
  return seriesFrom(spans, period, now);
}

/** The steps of each scale, and the least it covers, so that small changes do not look large. */
const SCALES: Record<Measure, { step: number; least: number }> = {
  temperature: { step: 1, least: 4 },
  humidity: { step: 5, least: 20 },
  co2: { step: 100, least: 400 },
};

/** The bottom and the top of the scale for some values. */
export function scaleOf(measure: Measure, values: number[]): [number, number] {
  const { step, least } = SCALES[measure];
  let low = Math.floor(Math.min(...values) / step) * step;
  let high = Math.ceil(Math.max(...values) / step) * step;
  for (let up = true; high - low < least; up = !up) up ? (high += step) : (low -= step);
  if (measure === "humidity") {
    if (high > 100) [low, high] = [Math.max(0, low - (high - 100)), 100];
    if (low < 0) [low, high] = [0, high - low];
  }
  return measure === "co2" && low < 0 ? [0, high - low] : [low, high];
}
