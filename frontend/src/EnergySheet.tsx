import { useEffect, useState } from "react";
import { liveOf, readDay, type Day, type Flow, type Source } from "./energy";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

export const BOLT = "M13 3L5 14h6l-1 7 8-11h-6z";

export const watts = (power: number, language: string): string =>
  Math.abs(power) < 1000
    ? `${Math.round(power)} W`
    : `${(power / 1000).toLocaleString(language, { maximumFractionDigits: 1 })} kW`;
const kwh = (energy: number, language: string): string =>
  `${energy.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: energy < 1 ? 2 : 1 })} kWh`;

interface Props {
  hass: Hass;
  /** Reads the newest `hass`, for what runs later. */
  getHass: () => Hass;
  sources: Source[];
  t: Strings;
  onClose: () => void;
  /** Opens the energy settings; absent for people who cannot change them. */
  onSettings?: () => void;
}

/** What the home uses now and today, and where it comes from. */
export function EnergySheet({ hass, getHass, sources, t, onClose, onSettings }: Props) {
  const [day, setDay] = useState<Day | "failed" | null>(null);
  useEffect(() => {
    let gone = false;
    const read = () =>
      readDay(getHass(), sources, new Date()).then(
        (day) => !gone && setDay(day),
        // A failure later keeps what is shown.
        () => !gone && setDay((before) => before ?? "failed"),
      );
    void read();
    // Home Assistant adds new readings every five minutes.
    const timer = setInterval(read, 300_000);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, []);

  const { language } = hass;
  const live = liveOf(hass, sources);
  const largest = Math.max(1, ...live.flows.map(({ power }) => Math.abs(power)));
  const grid = live.flows.find(({ kind }) => kind === "grid");
  const main = live.home ?? (grid && grid.power >= 0 ? grid.power : null);
  const detail = ({ kind, power }: Flow) =>
    [
      // A few watts either way are only noise.
      Math.abs(power) < 5 ? null : power < 0 ? t.energyInto[kind] : null,
      kind === "battery" && live.charge !== null ? t.charge(live.charge) : null,
    ]
      .filter(Boolean)
      .join(", ");

  const most = useMost();
  return (
    <Sheet title={t.energy} t={t} onClose={onClose} columns={2}>
      <div className={`grid items-start gap-5 ${most > 1 ? "grid-cols-2" : ""}`}>
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex items-end justify-between gap-3 px-1.5">
          {main !== null && (
            <p>
              <span className="block text-[44px] leading-tight font-semibold">{watts(main, language)}</span>
              <span className="text-[15px]">{live.home === null ? t.fromGridNow : t.energyNow}</span>
            </p>
          )}
          {day && day !== "failed" && day.used !== null && (
            <p className={main === null ? "" : "text-right"}>
              <span className="block text-xl font-semibold">{kwh(day.used, language)}</span>
              <span className="text-[15px]">{t.energyToday}</span>
            </p>
          )}
        </div>
        {day === null && <p className="px-1.5 text-[15px]">{t.readingEnergy}</p>}
        {day === "failed" && <p className="px-1.5 text-[15px]">{t.energyFailed}</p>}
        {day && day !== "failed" && day.used !== null && <Hours hours={day.hours} t={t} language={language} />}
      </div>
      <div className="flex min-w-0 flex-col gap-5 empty:hidden">
        {live.flows.length > 0 && (
          <section>
            <h2 className="mb-2.5 px-1.5 text-base font-semibold">{t.energyFlows}</h2>
            <ul className="flex flex-col gap-3">
              {live.flows.map((flow) => (
                <li key={flow.kind} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 px-1.5 text-base">
                  <span>
                    {t.energyKinds[flow.kind]} <span className="text-sm">{detail(flow)}</span>
                  </span>
                  <span className="font-semibold">{watts(Math.abs(flow.power), language)}</span>
                  <span aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-white/16">
                    <span
                      className={`block h-full origin-left rounded-full transition-transform duration-500 ${flow.power < 0 ? "bg-white/50" : "bg-white"}`}
                      style={{ transform: `scaleX(${Math.abs(flow.power) / largest})` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {live.silent.length > 0 && (
          <div className="rounded-[20px] bg-white/12 p-4">
            <p className="text-[15px]">{t.silentSources(live.silent.map((kind) => t.energyKinds[kind].toLowerCase()))}</p>
            {onSettings && (
              <button onClick={onSettings} className="mt-1 flex min-h-11 items-center gap-2 text-[15px] font-semibold">
                {t.energySettings}
                <Icon path="M8 16L17 7M9 7h8v8" size={18} />
              </button>
            )}
          </div>
        )}
        {day && day !== "failed" && (
          <section>
            <h2 className="mb-2 px-1.5 text-base font-semibold">{t.energyOfToday}</h2>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 px-1.5 text-base">
              {(["solar", "fromBattery", "toBattery", "fromGrid", "toGrid"] as const).map((part) => {
                const energy = day[part];
                return (
                  energy !== null && (
                    <div key={part} className="contents">
                      <dt>{t.energyParts[part]}</dt>
                      <dd className="text-right font-semibold">{kwh(energy, language)}</dd>
                    </div>
                  )
                );
              })}
            </dl>
          </section>
        )}
      </div>
      </div>
    </Sheet>
  );
}

/** The use of each hour; a tap or the pointer on a bar tells its value. */
function Hours({ hours, t, language }: { hours: number[]; t: Strings; language: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const top = Math.max(0.1, ...hours);
  const tell = (hour: number) => t.energyHour(hour, kwh(hours[hour], language));
  return (
    <section>
      <p aria-live="polite" className="mb-2 px-1.5 text-[15px]">
        {picked === null || picked >= hours.length ? t.pickHour : tell(picked)}
      </p>
      <div
        role="group"
        aria-label={t.energyHours}
        onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
        className="grid h-[120px] grid-cols-[repeat(24,minmax(0,1fr))] border-b border-white/40"
      >
        {hours.map((energy, hour) => (
          <button
            key={hour}
            aria-label={tell(hour)}
            aria-pressed={picked === hour}
            onClick={() => setPicked(hour)}
            onPointerEnter={(event) => event.pointerType === "mouse" && setPicked(hour)}
            className="flex h-full items-end px-px"
          >
            <span
              className={`w-full rounded-t-[4px] bg-white transition-opacity ${picked === null || picked === hour ? "" : "opacity-50"}`}
              style={{ height: `${Math.max(energy > 0 ? 2 : 0, (energy / top) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 grid grid-cols-4 text-sm">
        {[0, 6, 12, 18].map((hour) => (
          <span key={hour}>{hour}:00</span>
        ))}
      </div>
    </section>
  );
}
