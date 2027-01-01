import { useEffect, useRef, useState } from "react";
import { isHomePage, setHomePage } from "./homepage";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { CONDITIONS, type Condition } from "./model";
import type { Hass } from "./types";

interface Props {
  hass: Hass;
  t: Strings;
  trial: Condition | null;
  onTrial: (condition: Condition | null) => void;
  onClose: () => void;
}

export function Settings({ hass, t, trial, onTrial, onClose }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const [home, setHome] = useState<boolean | null>(null);
  const [message, setMessage] = useState(t.homeHint);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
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
    <div className="absolute inset-0 z-10">
      <div className="absolute inset-0 bg-[#14124a]/40" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={t.settings}
        tabIndex={-1}
        onKeyDown={(event) => event.key === "Escape" && onClose()}
        className="absolute right-2 bottom-[calc(var(--bottom)+8px)] left-2 max-h-[80%] overflow-y-auto rounded-[28px] border border-white/25 p-4 outline-none @min-[600px]:left-auto @min-[600px]:right-[calc(var(--right)+20px)] @min-[600px]:bottom-[calc(var(--bottom)+20px)] @min-[600px]:w-[400px]"
        style={{
          background: "linear-gradient(165deg, rgba(62, 84, 190, 0.96), rgba(92, 56, 178, 0.96))",
          animation: "rise 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        <div className="flex items-center justify-between pl-1.5">
          <h1 className="text-xl font-semibold">{t.settings}</h1>
          <button aria-label={t.close} onClick={onClose} className="grid size-12 place-items-center rounded-full">
            <Icon path="M6 6l12 12M18 6L6 18" />
          </button>
        </div>
        <button
          onClick={toggleHome}
          disabled={busy || home === null}
          className={`mt-2 min-h-14 w-full rounded-[20px] text-base font-semibold disabled:opacity-60 ${home ? "bg-[#100f3c]/70" : "bg-white text-ink"}`}
        >
          {home ? t.dropHome : t.useHome}
        </button>
        <p role="status" className="mt-3 px-1.5 text-[15px]">
          {message}
        </p>
        <h2 className="mt-6 px-1.5 text-base font-semibold">{t.effects}</h2>
        <p className="mt-1 mb-3 px-1.5 text-[15px]">{t.effectsHint}</p>
        <div className="grid grid-cols-3 gap-2">
          <button aria-pressed={!trial} onClick={() => onTrial(null)} className={chip(!trial)}>
            {t.live}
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
      </div>
    </div>
  );
}
