import { useEffect, useMemo, useRef, useState } from "react";
import { House } from "./House";
import { stringsFor } from "./i18n";
import { Icon } from "./Icon";
import { momentOf, outdoors, roomGlows, type Condition, type Glow } from "./model";
import { Settings } from "./Settings";
import type { Hass, PanelConfig } from "./types";
import { Sun, Tone, Weather } from "./Weather";

/** Keeps the same array while the glow is the same, so the house is not redrawn. */
function useSteady(glows: Glow[]): Glow[] {
  const key = JSON.stringify(glows);
  return useMemo(() => glows, [key]);
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function useHidden(): boolean {
  const [hidden, setHidden] = useState(document.hidden);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return hidden;
}

interface Props {
  hass: Hass;
  narrow: boolean;
  config: PanelConfig;
}

export function App({ hass, narrow, config }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const now = useNow();
  const hidden = useHidden();
  const [open, setOpen] = useState(false);
  const [trial, setTrial] = useState<Condition | null>(null);

  const t = stringsFor(hass.language);
  const { glows, lightsOn } = roomGlows(hass);
  const weather = outdoors(hass, config);
  const moment = momentOf(hass, now.getHours());
  const condition = trial ?? weather.condition;
  // A tried effect comes with a temperature that suits it.
  const celsius = trial ? (trial === "snow" ? -1 : 15) : weather.celsius;

  const hour = now.getHours();
  const hello = hour < 5 ? t.night : hour < 13 ? t.morning : hour < 18 ? t.afternoon : t.evening;
  const date = now.toLocaleDateString(hass.language, {
    weekday: narrow ? "short" : "long",
    day: "numeric",
    month: "long",
  });
  const time = now.toLocaleTimeString(hass.language, { hour: "numeric", minute: "2-digit" });
  const degrees = weather.temperature?.toLocaleString(hass.language, { maximumFractionDigits: 1 });

  const round = "grid size-12 place-items-center rounded-full border border-white/25 bg-white/14";
  const toggleMenu = () =>
    root.current?.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
  const close = () => {
    setOpen(false);
    settingsButton.current?.focus();
  };

  return (
    <div
      ref={root}
      data-moment={moment}
      data-paused={hidden || undefined}
      className="sky relative h-full overflow-hidden font-sans text-white tabular-nums antialiased"
    >
      <Tone condition={condition} />
      <Sun condition={condition} celsius={celsius} moment={moment} />
      <House
        moment={moment}
        glows={useSteady(glows)}
        snow={condition === "snow"}
        smoke={celsius !== null && celsius < 12}
      />
      <Weather condition={condition} celsius={celsius} moment={moment} />

      <div className="absolute inset-0 flex flex-col justify-between pt-[calc(var(--top)+16px)] pr-[calc(var(--right)+20px)] pb-[calc(var(--bottom)+28px)] pl-[calc(var(--left)+20px)] text-shadow-[0_1px_8px_rgb(20_18_74/0.5)] @min-[900px]:pb-[calc(var(--bottom)+48px)] @min-[900px]:pl-[calc(var(--left)+48px)]">
        <div className="flex items-center gap-3">
          {(narrow || hass.dockedSidebar === "always_hidden") && (
            <button aria-label={t.menu} onClick={toggleMenu} className={round}>
              <Icon path="M4 7h16M4 12h16M4 17h16" />
            </button>
          )}
          <p className="flex-1 text-base first-letter:uppercase @min-[600px]:text-lg">
            {date}, {time}
          </p>
          <button ref={settingsButton} aria-label={t.settings} onClick={() => setOpen(true)} className={round}>
            <Icon path="M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0" />
          </button>
        </div>
        <div>
          <h1 className="text-[44px] leading-tight font-semibold tracking-tight @min-[600px]:text-[64px]">{hello}</h1>
          <p className="mt-1 text-base @min-[600px]:text-lg">{t.lights(lightsOn)}</p>
          {degrees !== undefined && (
            <p className="mt-5">
              <span className="text-[28px] font-semibold">
                {degrees} {weather.unit}
              </span>
              <span className="ml-3 text-base">
                {t.outside}
                {weather.condition && `, ${t.condition[weather.condition].toLowerCase()}`}
              </span>
            </p>
          )}
        </div>
      </div>

      {open && <Settings hass={hass} t={t} trial={trial} onTrial={setTrial} onClose={close} />}
    </div>
  );
}
