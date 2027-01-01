import { useEffect, useState } from "react";
import { isHomePage, setHomePage } from "./homepage";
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
  onRooms?: () => void;
}

export function Settings({ hass, t, trial, onTrial, onClose, onOptions, onRooms }: Props) {
  const [home, setHome] = useState<boolean | null>(null);
  const [message, setMessage] = useState(t.homeHint);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    isHomePage(hass).then(
      (on) => {
        setHome(on);
        if (on) setMessage(t.homeDone);
      },
      () => setHome(false),
    );
    // Read once, when the panel opens: `hass` changes at every state change.
  }, []);

  const toggleHome = async () => {
    setBusy(true);
    try {
      await setHomePage(hass, !home);
      setHome(!home);
      setMessage(home ? t.homeHint : t.homeDone);
    } catch {
      setMessage(t.homeError);
    }
    setBusy(false);
  };

  const chip = (on: boolean) =>
    `min-h-12 rounded-2xl px-2 text-[15px] font-semibold ${on ? "bg-white text-ink" : "bg-white/18"}`;

  return (
    <Sheet title={t.settings} t={t} onClose={onClose}>
        <button
          onClick={toggleHome}
          disabled={busy || home === null}
          className={`min-h-14 w-full rounded-[20px] text-base font-semibold disabled:opacity-60 ${home ? "bg-[#100f3c]/70" : "bg-white text-ink"}`}
        >
          {home ? t.dropHome : t.useHome}
        </button>
        <p role="status" className="mt-3 px-1.5 text-[15px]">
          {message}
        </p>
        {onRooms && (
          <button
            onClick={onRooms}
            className="mt-4 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
          >
            {t.roomSetup}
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
