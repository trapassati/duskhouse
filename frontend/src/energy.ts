import type { Hass } from "./types";

/** A source of the energy dashboard of Home Assistant, which is where people set them. */
export interface Source {
  type: string;
  stat_energy_from?: string | null;
  stat_energy_to?: string | null;
  /** Of a battery measured by direction. */
  stat_energy_from_grid?: string | null;
  stat_energy_from_solar?: string | null;
  stat_energy_to_home?: string | null;
  stat_energy_to_grid?: string | null;
  /** Power: positive when it comes from there. */
  stat_rate?: string | null;
  stat_soc?: string | null;
}

/** The electric sources, or null when nobody set up energy. */
export async function readSources(hass: Hass): Promise<Source[] | null> {
  const prefs = await hass.callWS<{ energy_sources?: Source[] }>({ type: "energy/get_prefs" }).catch(() => null);
  const sources = (prefs?.energy_sources ?? []).filter(({ type }) => ["grid", "solar", "battery", "home"].includes(type));
  return sources.length ? sources : null;
}

const KINDS = ["solar", "battery", "grid"] as const;
export type Kind = (typeof KINDS)[number];

export interface Flow {
  kind: Kind;
  /** In watts; negative when energy goes there. */
  power: number;
}

export interface Live {
  flows: Flow[];
  /** What the home uses, in watts, or null when a source does not say its power. */
  home: number | null;
  /** The charge of the battery in percent. */
  charge: number | null;
  /** The sources without a power sensor. */
  silent: Kind[];
}

const WATTS: Record<string, number> = { mW: 0.001, W: 1, kW: 1000, MW: 1_000_000 };

function powerOf(hass: Hass, id: string | null | undefined): number | null {
  const state = id ? hass.states[id] : undefined;
  const value = Number.parseFloat(state?.state ?? "");
  const factor = WATTS[String(state?.attributes.unit_of_measurement)];
  return Number.isFinite(value) && factor ? value * factor : null;
}

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);

/** What happens now, from the power sensors of the sources. */
export function liveOf(hass: Hass, sources: Source[]): Live {
  const powers = (type: string) =>
    sources.filter((source) => source.type === type).map((source) => powerOf(hass, source.stat_rate));
  const flows: Flow[] = [];
  const silent: Kind[] = [];
  for (const kind of KINDS) {
    const all = powers(kind);
    if (!all.length) continue;
    const known = all.filter((power) => power !== null);
    if (known.length === all.length) flows.push({ kind, power: sum(known) });
    else silent.push(kind);
  }
  const meters = powers("home");
  const metered = meters.filter((power) => power !== null);
  const home =
    meters.length && metered.length === meters.length
      ? sum(metered)
      : flows.length && !silent.length
        ? Math.max(0, sum(flows.map(({ power }) => power)))
        : null;
  const charges = sources
    .map(({ stat_soc }) => Number.parseFloat((stat_soc && hass.states[stat_soc]?.state) || ""))
    .filter(Number.isFinite);
  return { flows, home, charge: charges.length ? Math.round(sum(charges) / charges.length) : null, silent };
}

/** What a day is made of, in kWh. */
const PARTS = ["solar", "fromBattery", "fromGrid", "toBattery", "toGrid", "home"] as const;
type Part = (typeof PARTS)[number];

export interface Day {
  /** What the home used in each hour so far. */
  hours: number[];
  /** What the home used; null without the meters that say it. */
  used: number | null;
  solar: number | null;
  fromBattery: number | null;
  toBattery: number | null;
  fromGrid: number | null;
  toGrid: number | null;
}

/** The meters of each part. */
export function metersOf(sources: Source[]): Record<Part, string[]> {
  const ids = (type: string, ...keys: (keyof Source)[]) => [
    ...new Set(
      sources
        .filter((source) => source.type === type)
        .flatMap((source) => keys.map((key) => source[key]).filter((id): id is string => !!id)),
    ),
  ];
  return {
    solar: ids("solar", "stat_energy_from"),
    fromBattery: ids("battery", "stat_energy_from", "stat_energy_to_home", "stat_energy_to_grid"),
    toBattery: ids("battery", "stat_energy_to", "stat_energy_from_grid", "stat_energy_from_solar"),
    fromGrid: ids("grid", "stat_energy_from"),
    toGrid: ids("grid", "stat_energy_to"),
    home: ids("home", "stat_energy_to"),
  };
}

type Rows = Record<string, { start: number; change?: number | null }[] | undefined>;

/** Puts the readings of today together, hour by hour. */
export function dayFrom(rows: Rows, meters: Record<Part, string[]>, now: Date): Day {
  const perHour = (part: Part): number[] => {
    const hours = Array.from({ length: now.getHours() + 1 }, () => 0);
    for (const id of meters[part])
      for (const { start, change } of rows[id] ?? []) {
        const hour = new Date(start).getHours();
        if (hour < hours.length) hours[hour] += change ?? 0;
      }
    return hours;
  };
  const parts = Object.fromEntries(PARTS.map((part) => [part, perHour(part)])) as Record<Part, number[]>;
  const total = (part: Part) => (meters[part].some((id) => rows[id]?.length) ? Math.max(0, sum(parts[part])) : null);
  const metered = total("home") !== null;
  const hours = parts.home.map((home, i) =>
    Math.max(
      0,
      metered
        ? home
        : parts.solar[i] + parts.fromBattery[i] + parts.fromGrid[i] - parts.toBattery[i] - parts.toGrid[i],
    ),
  );
  const known = metered || total("fromGrid") !== null || total("solar") !== null;
  return {
    hours,
    used: known ? sum(hours) : null,
    solar: total("solar"),
    fromBattery: total("fromBattery"),
    toBattery: total("toBattery"),
    fromGrid: total("fromGrid"),
    toGrid: total("toGrid"),
  };
}

/** Reads today from the statistics. Those of five minutes include the hour that is not over. */
export async function readDay(hass: Hass, sources: Source[], now: Date): Promise<Day> {
  const meters = metersOf(sources);
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const read = (statistic_ids: string[], period: string) =>
    statistic_ids.length
      ? hass.callWS<Rows>({
          type: "recorder/statistics_during_period",
          start_time: midnight,
          statistic_ids,
          period,
          units: { energy: "kWh" },
          types: ["change"],
        })
      : Promise.resolve<Rows>({});
  const ids = [...new Set(Object.values(meters).flat())];
  const fine = await read(ids, "5minute");
  // Meters imported from a supplier only have whole hours.
  const coarse = await read(ids.filter((id) => !fine[id]?.length), "hour");
  return dayFrom({ ...fine, ...coarse }, meters, now);
}
