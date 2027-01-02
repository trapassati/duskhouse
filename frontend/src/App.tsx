import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AlarmSheet, alarmSays, shieldOf } from "./AlarmSheet";
import { alarmsOf } from "./alarms";
import { alertsOf, canHide, hideAlert } from "./alerts";
import { AlertsSheet } from "./AlertsSheet";
import { HeatingZones } from "./HeatingZones";
import { NotificationsSheet } from "./NotificationsSheet";
import { readOwnRooms, skipRooms } from "./areas";
import { Bar, type Item } from "./Bar";
import { CAMERA, Cameras, CameraSheet } from "./CameraViews";
import { camerasOf } from "./cameras";
import { ClimateSheet, THERMOMETER, WARNING } from "./ClimateRows";
import { liveOf, readSources, type Source } from "./energy";
import { Customize } from "./Customize";
import { ShadesSheet } from "./DeviceRows";
import { BOLT, EnergySheet, watts } from "./EnergySheet";
import { FirstRun } from "./FirstRun";
import { celsiusAt, forecasterOf, momentAt, useForecast } from "./forecast";
import { Most, useFitting } from "./columns";
import { ForecastCard, ForecastSheet, RangeLine, skyOf } from "./ForecastViews";
import { GateSheet } from "./GateSheet";
import { gateService, gatesOf, type Gate, type GateKind } from "./gates";
import { House } from "./House";
import { stringsFor } from "./i18n";
import { Icon } from "./Icon";
import { momentOf, outdoors, type Condition } from "./model";
import { peopleOf } from "./people";
import { PeopleLine, PeopleSheet } from "./PeopleViews";
import { inUse } from "./players";
import { MusicSheet, NOTE, NowPlaying } from "./PlayerViews";
import { insist } from "./insist";
import { moonAt } from "./moon";
import { barOf, changePrefs, mergeHome, orderOf, readPrefs, type BarButton, type Block, type HomePrefs, type Part, type Prefs } from "./prefs";
import { RoomOrder } from "./RoomOrder";
import { RoomSetup } from "./RoomSetup";
import { glowsOf, lightsOn, roomsOf, withDomain, type Call, type OwnRooms } from "./rooms";
import { BULB, LightsSheet, roomName, Rooms, RoomSheet } from "./RoomCards";
import { SceneButtons, SceneSetup, Toast, type Notice } from "./SceneViews";
import { ownScenes, planScene, readScenes, saveScenes, shownScenes, type SceneConfig, type SceneKind } from "./scenes";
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

type Open =
  | { panel: "settings" | "lights" | "cameras" | "climate" | "energy" | "alerts" | "notifications" | "customize" | "music" | "shades" | "alarm" | "people" | "weather" | "scenes" | "setup" | "order" | "zones" | "guide" }
  | { panel: "gates"; kind: GateKind }
  | { panel: "camera" | "room"; id: string }
  | null;

const GATE = "M3 20V6M21 20V6M3 9h18M3 17h18M7.5 17V9M12 17V9M16.5 17V9";
const DOOR = "M7 21V4h10v17M4 21h16M10.5 4v17M14 4v17M7 9h10M7 17h10";
const BLIND = "M4 4h16M6 4v13h12V4M6 8.5h12M6 12.5h12M12 17v3.5";
const PEOPLE = "M12.5 8a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0M2.5 20c0-4 2.7-6 6.5-6s6.5 2 6.5 6M15.5 4.8a3.5 3.5 0 0 1 0 6.4M17.5 14.5c2.6.7 4 2.6 4 5.5";
const TUNE = "M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0";

/** The space at the sides of the page. */
const SIDES =
  "pr-[calc(var(--right)+16px)] pl-[calc(var(--left)+16px)] @min-[600px]:pr-[calc(var(--right)+32px)] @min-[600px]:pl-[calc(var(--left)+32px)] @min-[900px]:pl-[calc(var(--left)+40px)]";

interface Props {
  hass: Hass;
  narrow: boolean;
  config: PanelConfig;
}

export function App({ hass, narrow, config }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const most = useFitting(root);
  const latest = useRef(hass);
  latest.current = hass;
  const now = useNow();
  const hidden = useHidden();
  const [open, setOpen] = useState<Open>(null);
  /** Whether the open panel was chosen in More, where closing it leads back. */
  const [fromMore, setFromMore] = useState(false);
  const [trial, setTrial] = useState<Condition | null>(null);

  const t = stringsFor(hass.language);
  // Undefined until Home Assistant answers, so that no device shows up in the wrong room.
  const [own, setOwn] = useState<OwnRooms | null>();
  useEffect(() => {
    insist(() => readOwnRooms(latest.current), { entities: {} }).then((own) => {
      setOwn(own);
      if (own === null && latest.current.user?.is_admin) setOpen({ panel: "guide" });
    });
  }, []);
  const [sources, setSources] = useState<Source[] | null>(null);
  const live = sources && liveOf(hass, sources);
  const grid = live?.flows.find(({ kind }) => kind === "grid");
  const cameras = useSteady(camerasOf(hass));
  const gates = gatesOf(hass, config);
  // A switch that opens a gate must never go with the lights.
  const lights = own?.lights?.filter((id) => !gates.some((gate) => gate.id === id));
  // Only `hass` changes them: the clock and the panels must not go through every device again.
  const rooms = useSteady(
    useMemo(
      () => (own === undefined ? [] : roomsOf(hass, own && { ...own, lights }, gates.map(({ id }) => id))),
      [hass, own, config],
    ),
  );
  const alarms = alarmsOf(hass);
  const weather = outdoors(hass, config);
  // Undefined until Home Assistant answers, so that nothing hidden flashes.
  const [prefs, setPrefs] = useState<Prefs>();
  useEffect(() => {
    insist(() => readPrefs(latest.current), {}).then(setPrefs);
  }, []);
  const unwanted = prefs?.hidden_alerts ?? [];
  const home = prefs?.home ?? {};
  const shows = (part: Part) => !home.hidden?.includes(part);
  const everyone = peopleOf(hass);
  // Nobody until the preferences are here, so that a hidden person does not flash.
  const people = prefs ? everyone.filter(({ id }) => !home.people?.includes(id)) : [];
  const everyAlert = useMemo(() => alertsOf(hass, rooms, weather.condition), [hass, rooms, weather.condition]);
  const alerts = useSteady(
    prefs === undefined || own === undefined
      ? []
      : everyAlert.filter(({ id, kind }) => !canHide(kind) || !unwanted.includes(id)),
  );
  const forecaster = forecasterOf(hass, config);
  const forecast = useForecast(
    () => latest.current,
    forecaster?.id,
    forecaster?.features ?? 0,
    open?.panel === "weather" || (prefs !== undefined && shows("weather")),
    now.getTime(),
  );
  const [ahead, setAhead] = useState<number | null>(null);
  // The house must not keep showing a weather that is not there.
  useEffect(() => {
    if (ahead === null) return;
    const timer = setTimeout(() => setAhead(null), 30_000);
    return () => clearTimeout(timer);
  }, [ahead]);
  const coming = forecast.hours.find(({ at }) => at === ahead);
  const [scenes, setScenes] = useState<SceneConfig>();
  useEffect(() => {
    insist(() => readScenes(latest.current), {}).then(setScenes);
  }, []);
  /** Counts what was changed here, which is newer than any answer still on its way. */
  const edits = useRef(0);
  const inMore = open?.panel === "settings";
  // Another device may have changed what they share while this page stayed open.
  useEffect(() => {
    if (hidden || (open && !inMore)) return;
    const before = edits.current;
    const fresh =
      <T,>(set: (value: T) => void) =>
      (value: T) => {
        if (edits.current === before) set(value);
      };
    const hass = latest.current;
    readSources(hass).then((sources) => sources && setSources(sources));
    // Those not read yet are on their way already.
    if (own) readOwnRooms(hass).then(fresh((own) => own && setOwn(own)), () => undefined);
    if (prefs) readPrefs(hass).then(fresh(setPrefs), () => undefined);
    if (scenes) readScenes(hass).then(fresh(setScenes), () => undefined);
  }, [hidden, inMore]);
  const keepOwn = (own: OwnRooms) => {
    edits.current += 1;
    setOwn(own);
  };
  const sceneKinds = useSteady(scenes ? shownScenes(scenes, rooms) : []);
  const otherScenes = useSteady(scenes?.entities?.length ? ownScenes(hass).filter(({ id }) => scenes.entities!.includes(id)) : []);
  const cards = useSteady(rooms.filter(({ id }) => !home.rooms?.includes(id)));
  const present: Record<Block, boolean> = {
    weather: forecast.hours.length > 1 || forecast.days.length > 0,
    scenes: sceneKinds.length + otherScenes.length > 0,
    music: inUse(rooms.flatMap(({ players }) => players)).length > 0,
    rooms: true,
    cameras: cameras.length > 0,
  };
  const blocks =
    own === undefined || prefs === undefined
      ? []
      : orderOf(home).filter((block) => present[block] && (block === "rooms" || shows(block)));
  const has: Part[] = [
    ...(everyone.length ? (["people"] as const) : []),
    ...(live ? (["energy"] as const) : []),
    ...(alarms.length ? (["alarm"] as const) : []),
    ...(gates.length ? (["gates"] as const) : []),
    ...(forecaster ? (["weather"] as const) : []),
    ...(present.scenes ? (["scenes"] as const) : []),
    ...(rooms.some(({ players }) => players.length > 0) ? (["music"] as const) : []),
    ...(present.cameras ? (["cameras"] as const) : []),
    ...(weather.condition || weather.celsius !== null ? (["effects"] as const) : []),
    "dog",
  ];
  const setHome = (next: HomePrefs) => {
    edits.current += 1;
    setPrefs((before) => ({ ...before, home: next }));
    return changePrefs(latest.current, (prefs) => ({ ...prefs, home: mergeHome(prefs.home, home, next) }));
  };
  const moment = momentOf(hass, now.getHours());
  const shownMoment = coming ? momentAt(hass, coming.at) : moment;
  // The moon changes too slowly to be drawn again more than once an hour.
  const moonHour = Math.floor((coming?.at ?? now.getTime()) / 3_600_000) * 3_600_000;
  const south = (hass.config.latitude ?? 0) < 0;
  // The sky follows the hour even without effects.
  const effects = trial !== null || shows("effects");
  const condition = coming ? coming.condition : trial ?? (effects ? weather.condition : null);
  // A tried effect comes with a temperature that suits it.
  const celsius = coming ? celsiusAt(hass, forecaster!.id, coming) : trial ? (trial === "snow" ? -1 : 15) : effects ? weather.celsius : null;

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
  const focused = () => (root.current?.getRootNode() as ShadowRoot).activeElement;
  const show = useCallback((next: Open) => {
    opener.current = focused();
    setFromMore(false);
    setOpen(next);
  }, []);
  const chosen = useRef<Element | null>(null);
  const deeper = (next: Open) => {
    chosen.current = focused();
    setFromMore(true);
    setOpen(next);
  };
  const openRoom = useCallback((id: string) => show({ panel: "room", id }), []);
  const openAlerts = useCallback(() => show({ panel: "alerts" }), []);
  const openMusic = useCallback(() => show({ panel: "music" }), []);
  const openCamera = useCallback((id: string) => show({ panel: "camera", id }), []);
  const close = () => {
    if (open?.panel === "guide" && !own) {
      setOwn({ entities: {} });
      skipRooms(latest.current).catch(() => undefined);
    }
    const back = fromMore && open?.panel !== "settings";
    setFromMore(false);
    setOpen(back ? { panel: "settings" } : null);
    // The page is inert until the panel is gone.
    requestAnimationFrame(() => ((back ? chosen : opener).current as HTMLElement | null)?.focus({ preventScroll: true }));
  };
  const call = useCallback((calls: Call[]) => {
    for (const { domain, service, data, ids } of withDomain(calls))
      latest.current.callService(domain, service, data, { entity_id: ids }).catch(() => undefined);
  }, []);
  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.onUndo ? 10_000 : 4_000);
    return () => clearTimeout(timer);
  }, [notice]);
  const ready = useRef({ rooms, scenes, t });
  ready.current = { rooms, scenes, t };
  const runScene = useCallback(async (scene: SceneKind | { id: string; name: string }) => {
    const { rooms, scenes, t } = ready.current;
    // Home Assistant shows the reason of a failure by itself.
    const send = async (calls: Call[]) =>
      (
        await Promise.allSettled(
          withDomain(calls).map(({ domain, service, data, ids }) =>
            latest.current.callService(domain, service, data, { entity_id: ids }),
          ),
        )
      ).every(({ status }) => status === "fulfilled");
    if (typeof scene === "object") {
      const ok = await send([{ service: "turn_on", data: {}, ids: [scene.id] }]);
      return setNotice({ text: (ok ? t.sceneStarted : t.sceneFailed)(scene.name) });
    }
    const { calls, undo, ...count } = planScene(scenes ?? {}, scene, rooms);
    const name = t.scene[scene];
    const ok = await send(calls);
    setNotice({
      text: ok ? t.sceneDone(name, count) : t.sceneFailed(name),
      onUndo: undo.length
        ? async () => {
            setNotice(null);
            setNotice({ text: (await send(undo)) ? t.undone : t.sceneFailed(t.undo) });
          }
        : undefined,
    });
  }, []);
  const getHass = useCallback(() => latest.current, []);
  const openGate = async (gate: Gate) => {
    const ask = gateService(latest.current, gate);
    if (!ask) throw new Error("The gate cannot do that now");
    await latest.current.callService(ask.domain, ask.service, {}, { entity_id: [gate.id] });
  };
  const visit = (path: string) => {
    history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  };
  const openSetup = hass.user?.is_admin ? () => setOpen({ panel: "setup" }) : undefined;
  const openOptions = () => visit("/config/integrations/integration/duskhouse");

  const hasLights = rooms.some(({ lights }) => lights.length > 0);
  const buttons: (Item & { id: BarButton })[] = [
    ...(cameras.length ? [{ id: "cameras" as const, icon: CAMERA, label: t.cameras }] : []),
    ...(gates.length
      ? [
          {
            id: "gates" as const,
            icon: gates[0].kind === "car" ? GATE : DOOR,
            label: gates.length > 1 ? t.gates : t.gate[gates[0].kind],
          },
        ]
      : []),
    ...(hasLights ? [{ id: "lights" as const, icon: BULB, label: t.allLights }] : []),
    ...(rooms.some(({ climates }) => climates.length > 0)
      ? [{ id: "climate" as const, icon: THERMOMETER, label: t.climate }]
      : []),
    ...(live ? [{ id: "energy" as const, icon: BOLT, label: t.energy }] : []),
    ...(rooms.some(({ players }) => players.length > 0) ? [{ id: "music" as const, icon: NOTE, label: t.music }] : []),
    ...(rooms.some(({ shades }) => shades.length > 0) ? [{ id: "shades" as const, icon: BLIND, label: t.shadesShort }] : []),
    ...(alarms.length ? [{ id: "alarm" as const, icon: shieldOf(alarms[0]), label: t.alarm }] : []),
    ...(people.length ? [{ id: "people" as const, icon: PEOPLE, label: t.peopleShort }] : []),
    ...(forecaster ? [{ id: "weather" as const, icon: skyOf("partly"), label: t.weather }] : []),
    { id: "alerts", icon: WARNING, label: t.alerts },
  ];
  // The bar waits for the preferences, so that no button changes under the finger.
  const items: Item[] = [
    ...(prefs ? barOf(home, buttons.map(({ id }) => id)) : []).map((id) => buttons.find((button) => button.id === id)!),
    { id: "settings", icon: TUNE, label: t.more },
  ];
  const pick = (id: string) => {
    if (open?.panel === id) close();
    else if (id === "gates") show({ panel: id, kind: gates[0].kind });
    else show({ panel: id as "settings" | Exclude<BarButton, "gates"> });
  };
  const room = open?.panel === "room" ? rooms.find(({ id }) => id === open.id) : undefined;
  const watched = open?.panel === "cameras" ? cameras : open?.panel === "camera" ? cameras.filter(({ id }) => id === open.id) : [];
  // What a panel shows can go away, as when a device is removed: the page must not stay locked behind nothing.
  const lost =
    (open?.panel === "room" && !room) ||
    ((open?.panel === "cameras" || open?.panel === "camera") && watched.length === 0) ||
    (open?.panel === "alarm" && alarms.length === 0) ||
    (open?.panel === "people" && people.length === 0) ||
    (open?.panel === "weather" && !forecaster);
  useEffect(() => {
    if (lost) close();
  }, [lost]);
  const sheet = { t, onCall: call, onClose: close, onSetup: openSetup, onVisit: visit };

  return (
    <Most value={most}>
    <div
      ref={root}
      data-moment={shownMoment}
      data-paused={hidden || undefined}
      data-cameras={blocks.includes("cameras") || undefined}
      onKeyDown={(event) => event.key === "Escape" && open && open.panel !== "guide" && close()}
      className="sky relative h-full overflow-hidden font-sans text-white tabular-nums antialiased"
    >
      <Tone condition={condition} />
      <div
        inert={open !== null}
        className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain text-shadow-[0_1px_8px_rgb(20_18_74/0.5)]"
      >
        <div className="page">
          <div className="stage">
        <div className="scene">
          <Sun condition={condition} celsius={celsius} moment={shownMoment} moon={moonAt(moonHour)} south={south} />
          <House
            moment={shownMoment}
            glows={useSteady(glowsOf(rooms))}
            snow={condition === "snow"}
            dog={shows("dog") ? (condition === "rain" || condition === "storm" || condition === "snow" ? "stays" : "walks") : undefined}
            smoke={celsius !== null && celsius < 12}
          />
          <Weather condition={condition} celsius={celsius} moment={shownMoment} />
        </div>
          <div className={`hero ${SIDES}`}>
            <div className="flex items-center gap-3">
              {(narrow || hass.dockedSidebar === "always_hidden") && (
                <button aria-label={t.menu} onClick={toggleMenu} className={round}>
                  <Icon path="M4 7h16M4 12h16M4 17h16" />
                </button>
              )}
              <p className="flex-1 text-base first-letter:uppercase @min-[600px]:text-lg">
                {date}, {time}
              </p>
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
              {hasLights && <p className="mt-1 text-base">{t.lights(lightsOn(rooms))}</p>}
              {shows("weather") && (
                <RangeLine days={forecast.days} language={hass.language} t={t} onOpen={() => show({ panel: "weather" })} />
              )}
              {people.length > 0 && shows("people") && <PeopleLine people={people} t={t} onOpen={() => show({ panel: "people" })} />}
              {live && shows("energy") && (
                <button
                  onClick={() => show({ panel: "energy" })}
                  className="-mb-2 flex min-h-11 items-center gap-2 text-base font-medium"
                >
                  <Icon path={BOLT} size={18} />
                  {live.home !== null
                    ? t.usesNow(watts(live.home, hass.language))
                    : grid && grid.power >= 0
                      ? t.takesNow(watts(grid.power, hass.language))
                      : t.energy}
                  <Icon path="M9 6l6 6-6 6" size={16} />
                </button>
              )}
              {alarms.length > 0 && shows("alarm") && (
                <button
                  onClick={() => show({ panel: "alarm" })}
                  className="-mb-2 flex min-h-11 items-center gap-2 text-base font-medium"
                >
                  <Icon path={shieldOf(alarms[0])} size={18} />
                  {t.alarmLine(alarmSays(alarms[0], t))}
                  <Icon path="M9 6l6 6-6 6" size={16} />
                </button>
              )}
              {gates.length > 0 && shows("gates") && (
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {gates.map(({ kind }, i) => (
                    <button
                      key={kind}
                      onClick={() => show({ panel: "gates", kind })}
                      className={`flex min-h-14 items-center gap-2.5 rounded-[20px] px-5 text-base font-semibold text-shadow-none ${i === 0 ? "bg-white text-ink" : "border border-white/25 bg-white/14"}`}
                    >
                      {i === 0 && <Icon path={kind === "car" ? GATE : DOOR} />}
                      {i === 0 ? t.openGate[kind] : t.gate[kind]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
          <div
            className={`columns ${SIDES} pb-[calc(var(--bottom)+100px)]`}
            style={{ "--blocks": blocks.length - 1 } as CSSProperties}
          >
            {blocks.map((block) => block === "weather" ? (
              <ForecastCard
                key={block}
                forecast={forecast}
                outdoors={weather}
                moment={moment}
                momentAt={(at) => momentAt(hass, at)}
                ahead={ahead}
                onAhead={setAhead}
                onOpen={() => show({ panel: "weather" })}
                t={t}
                language={hass.language}
              />
            ) : block === "scenes" ? (
              <SceneButtons key={block} kinds={sceneKinds} others={otherScenes} t={t} onScene={runScene} />
            ) : block === "music" ? (
              <NowPlaying key={block} rooms={rooms} t={t} onCall={call} onOpen={openMusic} />
            ) : block === "rooms" ? (
              <Rooms
                key={block}
                rooms={cards}
                chosen={home.lights}
                empty={rooms.length === 0}
                alerts={alerts}
                onAlerts={openAlerts}
                t={t}
                language={hass.language}
                onCall={call}
                onOpen={openRoom}
              />
            ) : (
              <Cameras key={block} cameras={cameras} t={t} onOpen={openCamera} />
            ))}
          </div>
        </div>
      </div>

      {/* It waits behind what it opened, where the person left it. */}
      {(open?.panel === "settings" || (open && fromMore)) && (
        <div className={open.panel === "settings" ? "" : "invisible"}>
          <Settings
          hass={hass}
          t={t}
          trial={trial}
          onTrial={setTrial}
          onClose={close}
          onOptions={hass.user?.is_admin ? openOptions : undefined}
          onCustomize={prefs && (() => deeper({ panel: "customize" }))}
          onAlerts={() => deeper({ panel: "alerts" })}
          onNotifications={hass.user?.is_admin ? () => deeper({ panel: "notifications" }) : undefined}
          onRooms={hass.user?.is_admin ? () => deeper({ panel: "setup" }) : undefined}
          onWeather={forecaster ? () => deeper({ panel: "weather" }) : undefined}
          onMusic={rooms.some(({ players }) => players.length > 0) ? () => deeper({ panel: "music" }) : undefined}
          onShades={rooms.some(({ shades }) => shades.length > 0) ? () => deeper({ panel: "shades" }) : undefined}
          onAlarm={alarms.length > 0 ? () => deeper({ panel: "alarm" }) : undefined}
          onScenes={hass.user?.is_admin && scenes && (rooms.length > 0 || ownScenes(hass).length > 0) ? () => deeper({ panel: "scenes" }) : undefined}
          onOrder={hass.user?.is_admin && rooms.length > 1 ? () => deeper({ panel: "order" }) : undefined}
          onZones={hass.user?.is_admin && rooms.length > 1 && rooms.some(({ climates }) => climates.some(({ kind }) => kind === "thermostat")) ? () => deeper({ panel: "zones" }) : undefined}
          onGuide={hass.user?.is_admin ? () => deeper({ panel: "guide" }) : undefined}
        />
        </div>
      )}
      {open?.panel === "setup" && <RoomSetup hass={hass} own={own ?? null} gates={gates.map(({ id }) => id)} t={t} onKept={keepOwn} onClose={close} />}
      {open?.panel === "order" && (
        <RoomOrder hass={hass} own={own ?? null} rooms={rooms} t={t} onKept={keepOwn} onClose={close} />
      )}
      {open?.panel === "zones" && <HeatingZones getHass={getHass} own={own ?? null} rooms={rooms} t={t} onKept={keepOwn} onClose={close} />}
      {open?.panel === "guide" && (
        <FirstRun
          hass={hass}
          own={own ?? null}
          config={config}
          t={t}
          onKept={keepOwn}
          onClose={close}
        />
      )}
      {open?.panel === "lights" && <LightsSheet rooms={rooms} {...sheet} />}
      {open?.panel === "climate" && (
        <ClimateSheet
          rooms={rooms}
          nameOf={(room) => roomName(room, t)}
          t={t}
          language={hass.language}
          onCall={call}
          onVisit={visit}
          onClose={close}
        />
      )}
      {open?.panel === "customize" && prefs && (
        <Customize home={home} rooms={rooms} people={everyone} has={has} buttons={buttons} t={t} onChange={setHome} onClose={close} />
      )}
      {open?.panel === "alerts" && (
        <AlertsSheet
          alerts={alerts}
          hidden={unwanted
            .filter((id) => hass.states[id])
            .map((id) => ({ id, name: String(hass.states[id].attributes.friendly_name ?? id) }))}
          rooms={rooms.map(({ id }) => id)}
          t={t}
          language={hass.language}
          onRoom={(id) => setOpen({ panel: "room", id })}
          onHide={(id, hide) => {
            edits.current += 1;
            return hideAlert(latest.current, id, hide).then(({ hidden_alerts }) => setPrefs((before) => ({ ...before, hidden_alerts })));
          }}
          onClose={close}
        />
      )}
      {open?.panel === "notifications" && <NotificationsSheet getHass={getHass} t={t} onClose={close} />}
      {open?.panel === "music" && <MusicSheet rooms={rooms} t={t} onCall={call} onVisit={visit} onClose={close} />}
      {open?.panel === "shades" && (
        <ShadesSheet rooms={rooms} nameOf={(room) => roomName(room, t)} t={t} onCall={call} onClose={close} />
      )}
      {open?.panel === "alarm" && alarms.length > 0 && <AlarmSheet alarms={alarms} getHass={getHass} t={t} onClose={close} />}
      {open?.panel === "weather" && forecaster && (
        <ForecastSheet
          forecast={forecast}
          outdoors={weather}
          moment={moment}
          momentAt={(at) => momentAt(hass, at)}
          state={hass.states[forecaster.id]}
          south={south}
          t={t}
          language={hass.language}
          onClose={close}
        />
      )}
      {open?.panel === "people" && people.length > 0 && <PeopleSheet people={people} t={t} onClose={close} />}
      {open?.panel === "scenes" && scenes && (
        <SceneSetup
          config={scenes}
          rooms={rooms}
          others={ownScenes(hass)}
          t={t}
          onSave={(next) => {
            edits.current += 1;
            return saveScenes(latest.current, next).then(() => setScenes(next));
          }}
          onClose={close}
        />
      )}
      {open?.panel === "energy" && sources && (
        <EnergySheet
          hass={hass}
          getHass={getHass}
          sources={sources}
          t={t}
          onClose={close}
          onSettings={hass.user?.is_admin ? () => visit("/config/energy") : undefined}
        />
      )}
      {open?.panel === "gates" && gates.length > 0 && (
        <GateSheet
          gates={gates}
          kind={open.kind}
          onKind={(kind) => setOpen({ panel: "gates", kind })}
          t={t}
          onGate={openGate}
          onClose={close}
        />
      )}
      {watched.length > 0 && <CameraSheet cameras={watched} t={t} getHass={getHass} onClose={close} />}
      {room && (
        <RoomSheet
          key={room.id}
          room={room}
          language={hass.language}
          getHass={getHass}
          chosen={home.lights?.[room.id]}
          onChoose={(light) => {
            const { [room.id]: _, ...lights } = home.lights ?? {};
            return setHome({ ...home, lights: light ? { ...lights, [room.id]: light } : lights });
          }}
          {...sheet}
        />
      )}
      {/* It would cover the controls of a panel. */}
      <Toast notice={open ? null : notice} t={t} />
      {open?.panel !== "guide" && (
        <Bar label={t.actions} items={items} active={open?.panel ?? null} onPick={pick} />
      )}
    </div>
    </Most>
  );
}
