import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { House } from "./House";
import { stringsFor } from "./i18n";
import { Icon } from "./Icon";
import { momentOf, outdoors, type Condition } from "./model";
import { glowsOf, lightsOn, roomsOf, type Call } from "./rooms";
import { BULB, LightsSheet, Rooms, RoomSheet } from "./RoomCards";
import { Settings } from "./Settings";
import type { Hass, PanelConfig } from "./types";
import { Sun, Tone, Weather } from "./Weather";

/** Keeps the same object while its content is the same, so nothing is redrawn. */
function useSteady<T>(value: T): T {
  const key = JSON.stringify(value);
  return useMemo(() => value, [key]);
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

type Open = "settings" | "lights" | { room: string } | null;

interface Props {
  hass: Hass;
  narrow: boolean;
  config: PanelConfig;
}

export function App({ hass, narrow, config }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const latest = useRef(hass);
  latest.current = hass;
  const now = useNow();
  const hidden = useHidden();
  const [open, setOpen] = useState<Open>(null);
  const [trial, setTrial] = useState<Condition | null>(null);

  const t = stringsFor(hass.language);
  const rooms = useSteady(roomsOf(hass));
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
  const show = useCallback((next: Open) => {
    opener.current = (root.current?.getRootNode() as ShadowRoot).activeElement;
    setOpen(next);
  }, []);
  const openRoom = useCallback((room: string) => show({ room }), []);
  const close = () => {
    setOpen(null);
    // The page is inert until the panel is gone.
    requestAnimationFrame(() => (opener.current as HTMLElement | null)?.focus({ preventScroll: true }));
  };
  const call = useCallback((calls: Call[]) => {
    for (const { service, data, ids } of calls)
      latest.current.callService("light", service, data, { entity_id: ids }).catch(() => undefined);
  }, []);
  const openAreas = (area: string) => {
    history.pushState(null, "", area ? `/config/areas/area/${area}` : "/config/areas/dashboard");
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  };
  const room = open && typeof open === "object" ? rooms.find(({ id }) => id === open.room) : undefined;
  const sheet = { t, onCall: call, onClose: close, onAreas: hass.user?.is_admin ? openAreas : undefined };

  return (
    <div
      ref={root}
      data-moment={moment}
      data-paused={hidden || undefined}
      className="sky relative h-full overflow-hidden font-sans text-white tabular-nums antialiased"
    >
      <Tone condition={condition} />
      <div
        inert={open !== null}
        className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain text-shadow-[0_1px_8px_rgb(20_18_74/0.5)]"
      >
        <div className="scene">
          <Sun condition={condition} celsius={celsius} moment={moment} />
          <House
            moment={moment}
            glows={useSteady(glowsOf(rooms))}
            snow={condition === "snow"}
            smoke={celsius !== null && celsius < 12}
          />
          <Weather condition={condition} celsius={celsius} moment={moment} />
        </div>
        <div className="relative pr-[calc(var(--right)+16px)] pb-[calc(var(--bottom)+24px)] pl-[calc(var(--left)+16px)] @min-[600px]:pr-[calc(var(--right)+32px)] @min-[600px]:pl-[calc(var(--left)+32px)] @min-[900px]:pl-[calc(var(--left)+40px)]">
          <div className="hero">
            <div className="flex items-center gap-3">
              {(narrow || hass.dockedSidebar === "always_hidden") && (
                <button aria-label={t.menu} onClick={toggleMenu} className={round}>
                  <Icon path="M4 7h16M4 12h16M4 17h16" />
                </button>
              )}
              <p className="flex-1 text-base first-letter:uppercase @min-[600px]:text-lg">
                {date}, {time}
              </p>
              <button aria-label={t.settings} onClick={() => show("settings")} className={round}>
                <Icon path="M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0" />
              </button>
            </div>
            <div>
              <h1 className="text-[44px] leading-tight font-semibold tracking-tight @min-[600px]:text-[64px]">{hello}</h1>
              {degrees !== undefined && (
                <p className="mt-1">
                  <span className="text-2xl font-semibold">
                    {degrees} {weather.unit}
                  </span>
                  <span className="ml-3 text-base">
                    {t.outside}
                    {weather.condition && `, ${t.condition[weather.condition].toLowerCase()}`}
                  </span>
                </p>
              )}
              {rooms.some(({ lights }) => lights.length > 0) && (
                <button
                  onClick={() => show("lights")}
                  className="mt-4 flex min-h-12 items-center gap-2.5 rounded-full border border-white/25 bg-white/14 pr-4 pl-4 text-base font-semibold"
                >
                  <Icon path={BULB} size={22} />
                  {t.lights(lightsOn(rooms)).replace(/\.$/, "")}
                  <Icon path="M9 6l6 6-6 6" size={18} />
                </button>
              )}
            </div>
          </div>
          <Rooms rooms={rooms} t={t} language={hass.language} onCall={call} onOpen={openRoom} />
        </div>
      </div>

      {open === "settings" && <Settings hass={hass} t={t} trial={trial} onTrial={setTrial} onClose={close} />}
      {open === "lights" && <LightsSheet rooms={rooms} {...sheet} />}
      {room && <RoomSheet room={room} language={hass.language} {...sheet} />}
    </div>
  );
}
