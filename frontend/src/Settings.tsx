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
  onMusic?: () => void;
  onWeather?: () => void;
  onShades?: () => void;
  onAlarm?: () => void;
  onRooms?: () => void;
  onScenes?: () => void;
  onOrder?: () => void;
  onGuide?: () => void;
}

export function Settings({ hass, t, trial, onTrial, onClose, onOptions, onCustomize, onAlerts, onWeather, onMusic, onShades, onAlarm, onRooms, onScenes, onOrder, onGuide }: Props) {
  const chip = (on: boolean) =>
    `min-h-12 rounded-2xl px-2 text-[15px] font-semibold ${on ? "bg-white text-ink" : "bg-white/18"}`;

  return (
    <Sheet title={t.settings} t={t} onClose={onClose}>
        <HomeButton hass={hass} t={t} />
        {onCustomize && (
          <button
            onClick={onCustomize}
            className="mt-4 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.customize}
          </button>
        )}
        <button
          onClick={onAlerts}
          className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
        >
          {t.alerts}
        </button>
        {onWeather && (
          <button
            onClick={onWeather}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.weather}
          </button>
        )}
        {onMusic && (
          <button
            onClick={onMusic}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.music}
          </button>
        )}
        {onShades && (
          <button
            onClick={onShades}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.shades}
          </button>
        )}
        {onAlarm && (
          <button
            onClick={onAlarm}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.alarm}
          </button>
        )}
        {onScenes && (
          <button
            onClick={onScenes}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.scenes}
          </button>
        )}
        {onRooms && (
          <button
            onClick={onRooms}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.roomSetup}
          </button>
        )}
        {onOrder && (
          <button
            onClick={onOrder}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.roomOrder}
          </button>
        )}
        {onOptions && (
          <button
            onClick={onOptions}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.options}
          </button>
        )}
        {onGuide && (
          <button
            onClick={onGuide}
            className="mt-2 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.guide}
          </button>
        )}
        <h2 className="mt-6 px-1.5 text-base font-semibold">{t.effects}</h2>
        <p className="mt-1 mb-3 px-1.5 text-[15px]">{t.effectsHint}</p>
        <div className="grid grid-cols-3 gap-2">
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
