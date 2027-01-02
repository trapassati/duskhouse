import { useState } from "react";
import { canHide, isDanger, type Alert } from "./alerts";
import { WARNING } from "./ClimateRows";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

export const look = (danger: boolean) => (danger ? "bg-[#ffc2b8] text-[#3b0a04]" : "bg-[#ffe0b8] text-[#2b1a05]");

interface PillProps {
  alerts: Alert[];
  t: Strings;
  onOpen: () => void;
}

/** On the page: the alert itself, or how many there are. */
export function AlertPill({ alerts, t, onOpen }: PillProps) {
  const [first, ...others] = alerts;
  // A danger is always named, even among others.
  const text =
    first &&
    (others.length === 0 || isDanger(first.kind)
      ? `${t.alert[first.kind]}, ${first.place || first.name}${others.length ? ` +${others.length}` : ""}`
      : t.alertCount(alerts.length));
  return (
    // Always there, so that a new alert is read out.
    <div role="status" className="max-w-full min-w-0">
      {first && (
        <button
          onClick={onOpen}
          className={`flex min-h-11 max-w-full items-center gap-2 rounded-full pr-3 pl-3.5 text-[15px] font-semibold text-shadow-none ${look(isDanger(first.kind))}`}
        >
          <Icon path={WARNING} size={20} />
          <span className="min-w-0 truncate">{text}</span>
          <Icon path="M9 6l6 6-6 6" size={16} />
        </button>
      )}
    </div>
  );
}

interface Props {
  alerts: Alert[];
  /** The devices whose alerts are not shown, with their names. */
  hidden: { id: string; name: string }[];
  /** The rooms that can be opened. */
  rooms: string[];
  t: Strings;
  language: string;
  onRoom: (id: string) => void;
  onHide: (id: string, hide: boolean) => Promise<void>;
  onClose: () => void;
}

export function AlertsSheet({ alerts, hidden, rooms, t, language, onRoom, onHide, onClose }: Props) {
  const [failed, setFailed] = useState(false);
  const hide = (id: string, hide: boolean) => {
    setFailed(false);
    onHide(id, hide).catch(() => setFailed(true));
  };
  const button = "min-h-11 rounded-2xl bg-[#100f3c]/50 px-4 text-[15px] font-semibold";
  return (
    <Sheet title={t.alerts} t={t} onClose={onClose}>
      {alerts.length === 0 && <p className="px-1.5 text-base font-semibold">{t.noAlerts}</p>}
      <ul className="flex flex-col gap-2.5 empty:hidden">
        {alerts.map(({ id, kind, room, place, name, value }) => (
          <li key={id} className="rounded-[20px] bg-white/12 p-3">
            <div className="flex items-center gap-3">
              <span className={`grid size-11 shrink-0 place-items-center rounded-full ${look(isDanger(kind))}`}>
                <Icon path={WARNING} size={22} />
              </span>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className="text-base font-semibold">
                  {t.alert[kind]}
                  {place && `, ${place}`}
                </p>
                <p className="text-[15px]">
                  {[(!place || kind !== "air") && name, t.alertSays(kind, value?.toLocaleString(language) ?? null)]
                    .filter(Boolean)
                    .join(". ")}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
              {/* Where something can be done: the ventilation, its filter and the thermostat. */}
              {(kind === "air" || kind === "heat" || kind === "filter") && place && rooms.includes(room) && (
                <button onClick={() => onRoom(room)} className={button}>
                  {t.open(place)}
                </button>
              )}
              {canHide(kind) && (
                <button onClick={() => hide(id, true)} className={button}>
                  {t.hideAlert}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {failed && (
        <p role="alert" className="mt-3 px-1.5 text-[15px]">
          {t.alertNotSaved}
        </p>
      )}
      <p className="mt-4 px-1.5 text-[15px]">{t.alertsHint}</p>
      {hidden.length > 0 && (
        <section>
          <h2 className="mt-5 mb-2 px-1.5 text-base font-semibold">{t.hiddenAlerts}</h2>
          <ul className="flex flex-col gap-2">
            {hidden.map(({ id, name }) => (
              <li key={id} className="flex items-center justify-between gap-3 pl-1.5">
                <span className="min-w-0 text-[15px] [overflow-wrap:anywhere]">{name}</span>
                <button onClick={() => hide(id, false)} className={`${button} shrink-0`}>
                  {t.showAlert}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  );
}
