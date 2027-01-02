import { useState, type CSSProperties } from "react";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import type { Day, Forecast, Hour } from "./forecast";
import type { Condition, Moment, Outdoors } from "./model";
import { Moon } from "./MoonView";
import { litOf, moonAt, nextMoon, phaseOf } from "./moon";
import { Sheet } from "./Sheet";
import type { EntityState } from "./types";

const CLOUD = "M7 14.5a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 6a4.3 4.3 0 0 1 0 8.5z";
const SKY: Record<Condition, string> = {
  clear: "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  partly: "M8 8.5a3.5 3.5 0 0 1 6.5-1M9.5 2.5v1.3M4.3 4.8l1 1M2.8 9.8h1.4M9 19a3.4 3.4 0 0 1-.4-6.8A4.7 4.7 0 0 1 17.6 12a3.6 3.6 0 0 1 0 7z",
  cloudy: "M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 9.5a4.3 4.3 0 0 1 0 8.5z",
  rain: `${CLOUD}M8 17.5l-1 3M12.5 17.5l-1 3M17 17.5l-1 3`,
  storm: `${CLOUD}M13 14.5l-3 4h4l-3 4`,
  snow: `${CLOUD}M8 18v.01M12 20.5v.01M16 18v.01M12 17v.01`,
  fog: "M4 8h16M6.5 12h13M4 16h13M8 20h9",
  wind: "M3 9h11a2.7 2.7 0 1 0-2.6-3.5M3 13h15.5a2.5 2.5 0 1 1-2.4 3.3M3 17h8a2 2 0 1 1-1.9 2.7",
};
const MOON = "M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z";
const CLOUDY_MOON = "M13.5 3.5a5.3 5.3 0 0 0 6.8 6.8M13.5 3.5a6.5 6.5 0 0 0-3.3 3.4M20.3 10.3a6 6 0 0 1-1 2.2M9 20a3.4 3.4 0 0 1-.4-6.8A4.7 4.7 0 0 1 17.6 13a3.6 3.6 0 0 1 0 7z";

/** Some services call a clear night sunny. */
export const skyOf = (condition: Condition | null, moment: Moment = "day"): string =>
  condition === null ? "" : moment === "night" && condition === "clear" ? MOON : moment === "night" && condition === "partly" ? CLOUDY_MOON : SKY[condition];

const short = (temperature: number | null, language: string): string =>
  temperature === null ? "" : `${(Math.round(temperature) || 0).toLocaleString(language)}°`;
const hourOf = (at: number, language: string) => new Date(at).toLocaleTimeString(language, { hour: "numeric" });
const isToday = (at: number) => new Date(at).toDateString() === new Date().toDateString();
const dayName = (at: number, language: string, t: Strings) =>
  isToday(at) ? t.thisDay : new Date(at).toLocaleDateString(language, { weekday: "short" });

/** How warm and how cold today, or tomorrow once today is over. */
export function rangeLine(days: Day[], language: string, t: Strings): string {
  const [day] = days;
  if (!day || (day.temperature === null && day.low === null)) return "";
  return t.highLow(isToday(day.at), short(day.temperature, language), short(day.low, language));
}

export function RangeLine({ days, language, t, onOpen }: { days: Day[]; language: string; t: Strings; onOpen: () => void }) {
  const says = rangeLine(days, language, t);
  if (!says) return null;
  return (
    <button onClick={onOpen} className="-mb-2 flex min-h-11 items-center gap-2 text-base font-medium">
      <Icon path={skyOf(days[0].condition)} size={20} />
      {says}
      <Icon path="M9 6l6 6-6 6" size={16} />
    </button>
  );
}

interface CardProps {
  forecast: Forecast;
  outdoors: Outdoors;
  moment: Moment;
  /** The sky at another hour. */
  momentAt: (at: number) => Moment;
  /** The hour that the house shows, or null for now. */
  ahead: number | null;
  onAhead: (at: number | null) => void;
  onOpen: () => void;
  t: Strings;
  language: string;
}

/** The coming hours on a slider: the house shows the weather of the chosen one. */
export function ForecastCard({ forecast: { hours, days }, outdoors, moment, momentAt, ahead, onAhead, onOpen, t, language }: CardProps) {
  const box = "rounded-[24px] border border-white/24 bg-white/14";
  if (hours.length < 2)
    return (
      <section aria-label={t.forecast}>
        <button onClick={onOpen} className={`flex w-full justify-around px-2 py-3 text-[15px] ${box}`}>
          {days.slice(0, 5).map((day) => (
            <span key={day.at} className="flex flex-col items-center gap-1">
              <span className="font-semibold first-letter:uppercase">{dayName(day.at, language, t)}</span>
              <Icon path={skyOf(day.condition)} size={26} />
              <span>
                <span className="font-semibold">{short(day.temperature, language)}</span> {short(day.low, language)}
              </span>
            </span>
          ))}
        </button>
      </section>
    );
  const last = hours.length;
  const found = hours.findIndex(({ at }) => at === ahead);
  const index = found + 1;
  const now: Hour = { at: 0, condition: outdoors.condition, temperature: outdoors.temperature, wet: "" };
  const all = [now, ...hours];
  const { at, condition, temperature, wet } = all[index];
  const falls = condition === "rain" || condition === "storm" || condition === "snow";
  const says = [
    condition && `${t.condition[condition].toLowerCase()} ${falls ? wet : ""}`.trim(),
    short(temperature, language),
    wet && !falls && t.rainOf(wet),
  ]
    .filter(Boolean)
    .join(", ");
  const when = index === 0 ? t.atPresent : t.atHour(isToday(at), new Date(at).getHours(), hourOf(at, language));
  const step = Math.max(1, Math.ceil(last / 6));
  const ticks = all.map((hour, i) => ({ ...hour, i })).filter(({ i }) => i % step === 0);
  return (
    <section aria-label={t.forecast} className={`px-3.5 pt-1.5 pb-3 @min-[600px]:px-[18px] @min-[700px]:grid @min-[700px]:grid-cols-[240px_minmax(0,1fr)] @min-[700px]:items-center @min-[700px]:gap-5 @min-[700px]:py-2.5 @min-[700px]:pr-7 ${box}`}>
      {/* On large screens it is a low band: what it says at the left, the hours at the right. */}
      <div className="flex min-h-11 items-center justify-between gap-3 @min-[700px]:items-start @min-[700px]:gap-2 @min-[700px]:whitespace-nowrap">
        <p className="min-w-0 text-base font-semibold">
          {when}
          <span className="@min-[700px]:hidden">: </span>
          <span className="whitespace-nowrap first-letter:uppercase @min-[700px]:block @min-[700px]:w-[240px] @min-[700px]:truncate @min-[700px]:text-[15px] @min-[700px]:font-normal">{says}</span>
        </p>
        <button onClick={index ? () => onAhead(null) : onOpen} className="relative flex min-h-11 shrink-0 items-center gap-1 text-[15px] font-medium after:absolute after:-inset-x-2 after:-inset-y-2.5 @min-[700px]:min-h-6">
          {index ? t.backToNow : t.details}
          {!index && <Icon path="M9 6l6 6-6 6" size={16} />}
        </button>
      </div>
      <div>
      <input
        type="range"
        min={0}
        max={last}
        value={index}
        aria-label={t.forecastHour}
        aria-valuetext={`${when}: ${says}`}
        onChange={({ target }) => onAhead(Number(target.value) ? hours[Number(target.value) - 1].at : null)}
        className="hours block h-9 w-full cursor-pointer @min-[700px]:h-8"
        style={{ "--at": index / last } as CSSProperties}
      />
      <div aria-hidden="true" className="relative mx-[13px] h-[46px] text-[13px] @min-[700px]:h-[22px]">
        {ticks.map(({ i, at, condition }) => (
          <span
            key={i}
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center gap-0.5 whitespace-nowrap @min-[700px]:flex-row @min-[700px]:gap-1"
            style={{ left: `${(i / last) * 100}%` }}
          >
            <Icon path={skyOf(condition, i ? momentAt(at) : moment)} size={22} />
            {i ? hourOf(at, language) : t.atPresent}
          </span>
        ))}
      </div>
      </div>
    </section>
  );
}

const CELL = 54;

interface SheetProps extends Pick<CardProps, "forecast" | "outdoors" | "moment" | "momentAt" | "t" | "language"> {
  /** The weather service, for what only it knows. */
  state?: EntityState;
  south: boolean;
  onClose: () => void;
}

export function ForecastSheet({ forecast: { hours, days }, outdoors, moment, momentAt, state, south, t, language, onClose }: SheetProps) {
  const { condition, temperature, unit } = outdoors;
  const attributes = state?.attributes ?? {};
  const value = (name: string) => (typeof attributes[name] === "number" ? (attributes[name] as number) : null);
  const feels = value("apparent_temperature");
  const wind = value("wind_speed");
  const humidity = value("humidity");
  const cells: Hour[] = [{ at: 0, condition, temperature, wet: "" }, ...hours];
  const known = cells.flatMap(({ temperature }) => (temperature === null ? [] : [temperature]));
  const [cold, warm] = [Math.min(...known), Math.max(...known)];
  const curve = cells
    .map(({ temperature }, i) => (temperature === null ? null : `${i * CELL + CELL / 2},${36 - ((temperature - cold) / Math.max(1, warm - cold)) * 28}`))
    .filter(Boolean)
    .join(" ");
  const span = days.flatMap(({ low, temperature }) => [low, temperature].filter((value) => value !== null));
  const [least, most] = [Math.min(...span), Math.max(...span)];
  const along = (value: number) => ((value - least) / Math.max(1, most - least)) * 100;
  const columns = useMost();
  const title = "mt-5 mb-1 px-1.5 text-base font-semibold";
  return (
    <Sheet title={t.weather} t={t} onClose={onClose} columns={2}>
      <div className="flex items-end justify-between gap-3 px-1.5">
        <div>
          {temperature !== null && (
            <p className="text-[40px] leading-tight font-semibold">
              {temperature.toLocaleString(language, { maximumFractionDigits: 1 })} {unit}
            </p>
          )}
          <p className="text-[15px]">
            {[condition && t.condition[condition], feels !== null && t.feels(short(feels, language))].filter(Boolean).join(", ")}
          </p>
        </div>
        <p className="text-right text-[15px]">
          {wind !== null && t.windSpeed(`${Math.round(wind).toLocaleString(language)} ${String(attributes.wind_speed_unit ?? "")}`)}
          {wind !== null && humidity !== null && <br />}
          {humidity !== null && t.humidityIs(Math.round(humidity))}
        </p>
      </div>
      {hours.length + days.length === 0 && <p className="mt-4 px-1.5 text-[15px]">{t.noForecast}</p>}
      {hours.length > 0 && (
        <section aria-label={t.nextHours}>
          <h2 className={title}>{t.nextHours}</h2>
          <div tabIndex={0} role="group" aria-label={t.nextHours} className="-mx-2 overflow-x-auto overscroll-x-contain rounded-[20px] pb-1">
            <div style={{ width: cells.length * CELL }}>
              <svg aria-hidden="true" width={cells.length * CELL} height="42" className="block">
                <polyline points={curve} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <ol className="flex">
                {cells.map(({ at, condition, temperature, wet }, i) => (
                  <li key={at} className="relative flex shrink-0 flex-col items-center gap-1 text-[13px]" style={{ width: CELL }}>
                    <span className="text-[15px] font-semibold">{short(temperature, language)}</span>
                    <Icon path={skyOf(condition, i ? momentAt(at) : moment)} size={22} />
                    {condition && <span className="sr-only">{t.condition[condition]}</span>}
                    <span className="h-5 whitespace-nowrap">{wet}</span>
                    <span>{i ? hourOf(at, language) : t.atPresent}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      )}
      {days.length > 0 && (
        <section aria-label={t.nextDays}>
          <h2 className={title}>{t.nextDays}</h2>
          {columns > 1 ? (
            <ol className="grid auto-cols-fr grid-flow-col gap-2">
              {days.map(({ at, condition, temperature, low, wet }) => (
                <li key={at} className="relative flex min-w-0 flex-col items-center gap-1.5 rounded-[20px] bg-white/12 px-1 py-3 text-[15px]">
                  <span className="font-semibold first-letter:uppercase">{dayName(at, language, t)}</span>
                  <Icon path={skyOf(condition)} size={26} />
                  {condition && <span className="sr-only">{t.condition[condition]}</span>}
                  <span>
                    <span className="font-semibold">{short(temperature, language)}</span> {short(low, language)}
                  </span>
                  <span className="h-5 text-[13px] whitespace-nowrap">{wet}</span>
                </li>
              ))}
            </ol>
          ) : (
          <ol>
            {days.map(({ at, condition, temperature, low, wet }) => (
              <li key={at} className="relative grid min-h-11 grid-cols-[50px_24px_56px_34px_1fr_34px] items-center gap-1.5 px-1.5 text-[15px]">
                <span className="font-semibold first-letter:uppercase">{dayName(at, language, t)}</span>
                <span>
                  <Icon path={skyOf(condition)} size={22} />
                  {condition && <span className="sr-only">{t.condition[condition]}</span>}
                </span>
                <span className="text-[13px] whitespace-nowrap">{wet}</span>
                <span className="text-right">{short(low, language)}</span>
                <span aria-hidden="true" className="relative h-1.5 rounded-full bg-white/22">
                  {low !== null && temperature !== null && (
                    <span
                      className="absolute inset-y-0 min-w-1.5 rounded-full"
                      style={{ left: `${along(low)}%`, right: `${100 - along(temperature)}%`, background: "linear-gradient(90deg, #9EC5FF, #FFD29A)" }}
                    />
                  )}
                </span>
                <span className="text-right font-semibold">{short(temperature, language)}</span>
              </li>
            ))}
          </ol>
          )}
        </section>
      )}
      <MoonToday south={south} t={t} language={language} />
      {typeof attributes.attribution === "string" && <p className="mt-4 px-1.5 text-[13px]">{attributes.attribution}</p>}
    </Sheet>
  );
}

/** The phase of the moon and the next new and full one. It is worked out here: no service is asked. */
function MoonToday({ south, t, language }: { south: boolean; t: Strings; language: string }) {
  const [now] = useState(() => Date.now());
  const angle = moonAt(now);
  const day = (at: number) => new Date(at).toLocaleDateString(language, { weekday: "long", day: "numeric", month: "long" });
  const next = [
    { at: nextMoon(0, now), says: t.nextNewMoon },
    { at: nextMoon(180, now), says: t.nextFullMoon },
  ].sort((a, b) => a.at - b.at);
  return (
    <section aria-label={t.moon}>
      <h2 className="mt-5 mb-1 px-1.5 text-base font-semibold">{t.moon}</h2>
      <div className="flex items-center gap-4 rounded-[20px] bg-white/12 p-3">
        <span className="size-16 shrink-0">
          <Moon angle={angle} south={south} />
        </span>
        <div className="min-w-0 text-[15px]">
          <p className="text-base font-semibold">{t.phase[phaseOf(angle)]}</p>
          <p>{t.moonLit(litOf(angle))}</p>
          {next.map(({ at, says }) => (
            <p key={says("")}>{says(day(at))}</p>
          ))}
        </div>
      </div>
    </section>
  );
}
