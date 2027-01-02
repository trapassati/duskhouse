import { useMost } from "./columns";
import { HomeButton } from "./HomeButton";
import type { Strings } from "./i18n";
import { CONDITIONS, type Condition } from "./model";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

interface Props {
  hass: Hass;
  t: Strings;
  trial: Condition | null;
  onTrial: (condition: Condition | null) => void;
  onClose: () => void;
  /** Opens the options of the integration; absent for people who cannot change them. */
  onOptions?: () => void;
  onCustomize?: () => void;
  onAlerts: () => void;
  onNotifications?: () => void;
  onMusic?: () => void;
  onWeather?: () => void;
  onShades?: () => void;
  onAlarm?: () => void;
  onRooms?: () => void;
  onScenes?: () => void;
  onOrder?: () => void;
  onZones?: () => void;
  onGuide?: () => void;
}

export function Settings({ hass, t, trial, onTrial, onClose, onOptions, onCustomize, onAlerts, onNotifications, onWeather, onMusic, onShades, onAlarm, onRooms, onScenes, onOrder, onZones, onGuide }: Props) {
  const chip = (on: boolean) =>
    `min-h-12 rounded-2xl px-2 text-[15px] font-semibold ${on ? "bg-white text-ink" : "bg-white/18"}`;

  const most = useMost();
  const entries: [string, (() => void) | undefined][] = [
    [t.customize, onCustomize],
    [t.alerts, onAlerts],
    [t.notifications, onNotifications],
    [t.weather, onWeather],
    [t.music, onMusic],
    [t.shades, onShades],
    [t.alarm, onAlarm],
    [t.scenes, onScenes],
    [t.roomSetup, onRooms],
    [t.roomOrder, onOrder],
    [t.zones, onZones],
    [t.options, onOptions],
    [t.guide, onGuide],
  ];

  return (
    <Sheet title={t.settings} t={t} onClose={onClose} columns={2}>
        <HomeButton hass={hass} t={t} />
        <div className={`mt-4 grid gap-2 ${most > 1 ? "grid-cols-2" : ""}`}>
          {entries.map(
            ([label, open]) =>
              open && (
                <button key={label} onClick={open} className="min-h-13 rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold">
                  {label}
                </button>
              ),
          )}
        </div>
        <h2 className="mt-6 px-1.5 text-base font-semibold">{t.effects}</h2>
        <p className="mt-1 mb-3 px-1.5 text-[15px]">{t.effectsHint}</p>
        <div className={`grid gap-2 ${most > 1 ? "grid-cols-5" : "grid-cols-3"}`}>
          <button aria-pressed={!trial} onClick={() => onTrial(null)} className={chip(!trial)}>
            {t.realWeather}
          </button>
          {CONDITIONS.map((condition) => (
            <button
              key={condition}
              aria-pressed={trial === condition}
              onClick={() => onTrial(condition)}
              className={chip(trial === condition)}
            >
              {t.condition[condition]}
            </button>
          ))}
        </div>
    </Sheet>
  );
}
