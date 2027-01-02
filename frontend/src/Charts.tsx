import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { STALE } from "./alerts";
import type { Strings } from "./i18n";
import { MEASURES, readSeries, scaleOf, type Measure, type Period, type Reading, type Readings, type Series } from "./readings";
import type { Hass } from "./types";

const say = (measure: Measure, value: number, language: string): string => {
  const digits = measure === "temperature" ? 1 : 0;
  const text = value.toLocaleString(language, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return measure === "temperature" ? `${text}°` : measure === "humidity" ? `${text}%` : `${text} ppm`;
};

interface Props {
  readings: Readings;
  /** Reads the newest `hass`, for what runs later. */
  getHass: () => Hass;
  t: Strings;
  language: string;
  /** How many charts go side by side, from 1 to 3. */
  columns?: number;
}

const SIDE = ["", "", "grid-cols-2", "grid-cols-3"];

/** How the air of a room went, one chart for each measure. */
export const Charts = memo(function Charts({ readings, getHass, t, language, columns = 1 }: Props) {
  const [period, setPeriod] = useState<Period>("day");
  const shown = MEASURES.filter((measure) => readings[measure]);
  if (!shown.length) return null;
  return (
    <section aria-label={t.charts} className="mt-5 flex flex-col gap-3 first:mt-0">
      <div className="flex items-center justify-between gap-3 pl-1.5">
        <h2 className="text-base font-semibold">{t.charts}</h2>
        <div role="group" aria-label={t.period} className="grid grid-cols-2 gap-1 rounded-[18px] bg-[#100f3c]/34 p-1">
          {(["day", "week"] as const).map((choice) => (
            <button
              key={choice}
              aria-pressed={choice === period}
              onClick={() => setPeriod(choice)}
              className={`min-h-11 rounded-[14px] px-3.5 text-[15px] font-semibold ${choice === period ? "bg-white/24" : ""}`}
            >
              {t.periods[choice]}
            </button>
          ))}
        </div>
      </div>
      {/* Three in a row are lower, to fit under the controls on a tablet. */}
      <div data-low={columns === 3 || undefined} className={`grid gap-x-5 gap-y-3 ${SIDE[columns]}`}>
        {shown.map((measure, i) => (
          <Chart
            key={`${measure} ${readings[measure]!.id}`}
            measure={measure}
            reading={readings[measure]!}
            period={period}
            getHass={getHass}
            t={t}
            language={language}
            // The last one fills its row.
            wide={columns === 2 && shown.length % 2 === 1 && i === shown.length - 1}
          />
        ))}
      </div>
    </section>
  );
});

interface ChartProps extends Omit<Props, "readings" | "columns"> {
  measure: Measure;
  reading: Reading;
  period: Period;
  wide: boolean;
}

function Chart({ measure, reading, period, getHass, t, language, wide }: ChartProps) {
  const [read, setRead] = useState<{ period: Period; series: Series | "failed" } | null>(null);
  const { id, attribute, value } = reading;
  useEffect(() => {
    let gone = false;
    const update = () =>
      readSeries(getHass(), { id, attribute, value: null }, period, Date.now()).then(
        (series) => !gone && setRead({ period, series }),
        // A failure later keeps what is shown.
        () => !gone && setRead((before) => (before?.period === period ? before : { period, series: "failed" })),
      );
    void update();
    // Home Assistant adds new readings every five minutes.
    const timer = setInterval(update, 300_000);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [id, attribute, period]);

  const series = read?.period === period ? read.series : null;
  const known = series && series !== "failed" ? series.values.filter((value) => value !== null) : [];
  const name = t.measures[measure];
  return (
    <div className={`min-w-0 rounded-[20px] bg-white/12 p-4 in-data-low:py-3 ${wide ? "col-span-2" : ""}`}>
      <p className="flex items-baseline justify-between gap-3">
        <span className="text-base font-medium">{name}</span>
        <span className="text-xl font-semibold">{value === null ? t.unavailable : say(measure, value, language)}</span>
      </p>
      {series && series !== "failed" && known.length > 0 ? (
        <Plot measure={measure} name={name} series={series} known={known} period={period} t={t} language={language} />
      ) : (
        // As tall as the chart, so that nothing moves when it comes.
        <p className="grid h-[156px] in-data-low:h-[136px] place-items-center text-center text-[15px]">
          {series === null ? t.readingChart : series === "failed" ? t.chartFailed : t.chartEmpty}
        </p>
      )}
    </div>
  );
}

interface PlotProps {
  measure: Measure;
  name: string;
  series: Series;
  known: number[];
  period: Period;
  t: Strings;
  language: string;
}

/** The line. A finger, the pointer or the arrow keys read its points. */
function Plot({ measure, name, series: { start, size, values }, known, period, t, language }: PlotProps) {
  const [picked, setPicked] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const [low, high] = scaleOf(measure, known);
  const x = (i: number) => ((i + 0.5) / values.length) * 100;
  const y = (value: number) => 100 - ((value - low) / (high - low)) * 100;

  // A gap in the readings is a gap in the line.
  const runs: [number, number][][] = [];
  values.forEach((value, i) => {
    if (value === null) return;
    if (i === 0 || values[i - 1] === null) runs.push([]);
    runs[runs.length - 1].push([x(i), y(value)]);
  });
  const line = runs.map((run) => `M${run.map((point) => point.join(" ")).join("L")}${run.length === 1 ? "h0" : ""}`).join("");
  const area = runs.map((run) => `M${run[0][0]} 100L${run.map((point) => point.join(" ")).join("L")}L${run[run.length - 1][0]} 100z`).join("");

  const moment = (i: number) =>
    new Date(start + i * size).toLocaleString(language, {
      ...(period === "week" && { weekday: "long" }),
      hour: "2-digit",
      minute: "2-digit",
    });
  const at = picked === null ? null : values[picked];
  const range = t.range(say(measure, Math.min(...known), language), say(measure, Math.max(...known), language));
  const told = picked === null ? range : `${moment(picked)}: ${at === null ? t.notMeasured : say(measure, at!, language)}`;

  const point = (event: PointerEvent) => {
    const { left, width } = plot.current!.getBoundingClientRect();
    setPicked(Math.min(values.length - 1, Math.max(0, Math.floor(((event.clientX - left) / width) * values.length))));
  };
  const step = (event: KeyboardEvent) => {
    const from = picked ?? values.length - 1;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: values.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setPicked(Math.min(values.length - 1, Math.max(0, to)));
  };

  // Midnight, six, noon and eighteen, or the start of each day.
  const ticks = values.flatMap((_, i) => {
    const date = new Date(start + i * size);
    const first = i > 0 && date.getDate() !== new Date(start + (i - 1) * size).getDate();
    const wanted = period === "week" ? first : date.getHours() % 6 === 0 && date.getMinutes() === 0;
    const left = (i / values.length) * 100;
    if (!wanted || left > 97) return [];
    const label = period === "week" ? date.toLocaleDateString(language, { weekday: "short" }) : date.toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" });
    return [{ left, label }];
  });

  return (
    <>
      <p className="text-[15px]">{told}</p>
      <div className="relative mt-3 pr-11 in-data-low:mt-2">
        <div
          ref={plot}
          role="slider"
          tabIndex={0}
          aria-label={t.chartOf(name)}
          aria-valuemin={0}
          aria-valuemax={values.length - 1}
          aria-valuenow={picked ?? values.length - 1}
          aria-valuetext={told}
          onPointerDown={point}
          onPointerMove={(event) => (event.pointerType === "mouse" || event.buttons > 0) && point(event)}
          onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
          onKeyDown={step}
          onBlur={() => setPicked(null)}
          className="relative h-24 in-data-low:h-20 cursor-crosshair touch-pan-y rounded-sm select-none"
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible" fill="none" strokeLinejoin="round" strokeLinecap="round">
            {[0, 100].map((edge) => (
              <path key={edge} d={`M0 ${edge}h100`} stroke="white" strokeOpacity="0.25" vectorEffect="non-scaling-stroke" />
            ))}
            {measure === "co2" && high > STALE && low < STALE && (
              <path d={`M0 ${y(STALE)}h100`} stroke="white" strokeOpacity="0.7" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
            )}
            <path d={area} fill="white" fillOpacity="0.14" />
            <path d={line} stroke="white" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {picked !== null && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-white/70" style={{ left: `${x(picked)}%` }}>
              {at !== null && (
                <span className="absolute left-1/2 size-3 -translate-1/2 rounded-full border-2 border-[#4a4cb8] bg-white" style={{ top: `${y(at!)}%` }} />
              )}
            </span>
          )}
        </div>
        {[high, low].map((edge, i) => (
          <span key={edge} aria-hidden="true" className={`absolute right-0 text-[13px] leading-4 ${i ? "top-[88px] in-data-low:top-[72px]" : "-top-2"}`}>
            {edge.toLocaleString(language)}
            {measure === "temperature" ? "°" : measure === "humidity" ? "%" : ""}
          </span>
        ))}
        <div aria-hidden="true" className="relative mt-1 h-5 text-[13px]">
          {ticks.map(({ left, label }) => (
            <span key={left} className={`absolute whitespace-nowrap ${left > 6 ? "-translate-x-1/2" : ""}`} style={{ left: `${left}%` }}>
              {label}
            </span>
          ))}
        </div>
      </div>
      {measure === "co2" && high > STALE && low < STALE && <p className="mt-1 text-sm">{t.staleLine(say("co2", STALE, language))}</p>}
    </>
  );
}
