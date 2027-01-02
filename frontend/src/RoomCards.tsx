import { createElement, memo, useRef, useState } from "react";
import { isDanger, type Alert } from "./alerts";
import { AlertPill, look } from "./AlertsSheet";
import { Columns, type Block } from "./Blocks";
import { ClimateRows, Fan, PanelLinks, Spinner } from "./ClimateRows";
import { Charts } from "./Charts";
import { heats } from "./climate";
import { runsOf, useMost } from "./columns";
import { FanRow, PlugRow, ShadeRow } from "./DeviceRows";
import { Dimmer, DRAGGABLE, Level, useDimmer } from "./Dimmer";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { NOTE, PlayerCard } from "./PlayerViews";
import { cardLights, colorCall, colorOf, controlsOf, swatchesFor, type Call, type Light, type Motion, type Opening, type Room } from "./rooms";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

export const BULB =
  "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z";
const WINDOW = { open: "M4 4h16v15H4zM4 4l6 3.5v14L4 19M20 4l-6 3.5v14l6-2.5", closed: "M5 3h14v18H5zM12 3v18M5 12h14" };
const DOOR = { open: "M5 21V3h8M5 21h8M13 3l6 2.5V21l-6-1.5zM15.8 12v1.5", closed: "M6 21V3h12v18M3 21h18M14.8 12v1.5" };
const WALKER = "M14.5 4a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0M12.5 8.5l-1.2 6 3.2 2.5 1 4.5M11.3 14.5L8 21M12.5 8.5L8.5 10.5 7.5 13.5M12.5 8.5l2.5 3 3 .8";
const FLAME = "M12 3c1 3.5 5.5 5.5 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2 1-3.5 2.3-4.5.2 1.5.9 2.3 1.7 2.5C10 8.5 10.5 5 12 3z";
const HOME = "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5";
/** For areas without an icon of their own, a guess from the name. */
const GUESSES: [RegExp, string][] = [
  [/kitchen|dining|cucina|pranzo/i, "M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zM2 12h3M19 12h3M9 6V4M12 7V4M15 6V4"],
  [/bath|toilet|bagno/i, "M3 12h18v2a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM6 12V6a2 2 0 0 1 4 0M7 19v2M17 19v2"],
  [/bed|nursery|camera|letto/i, "M3 19v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5M3 17h18M5 12V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v5M9 12V9.5h6V12"],
  [/living|lounge|soggiorno|salotto|sala/i, "M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3zM6 18v2M18 18v2"],
  [/study|office|studio|ufficio/i, "M5 5h14v10H5zM2.5 19h19"],
  [/entr|hall|ingresso|corridoio/i, "M6 21V4h12v17M3 21h18M14.5 12.5v.01"],
  [/stair|scal[ae]/i, "M3 20h5v-5h5v-5h5V5h3"],
  [/garden|yard|porch|patio|terrace|balcon|giardino|cortile|portico|terrazz/i, "M12 21v-7M12 14a5 5 0 0 1-5-5 5 5 0 0 1 10 0 5 5 0 0 1-5 5zM5 21h14"],
  [/wardrobe|closet|armadi|guardaroba|cabina/i, "M5 3h14v16H5zM12 3v16M9.5 10v2M14.5 10v2M7 19v2M17 19v2"],
  [/laundry|utility|lavander/i, "M5 3h14v18H5zM12 9a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9zM8 6h.01M11 6h.01"],
];

export function RoomIcon({ room }: { room: Room }) {
  // Home Assistant draws the icons chosen there.
  if (room.icon && customElements.get("ha-icon"))
    return createElement("ha-icon", { icon: room.icon, style: { "--mdc-icon-size": "22px", display: "flex" } });
  const guess = GUESSES.find(([name]) => name.test(room.name))?.[1];
  return <Icon path={room.id ? (guess ?? HOME) : BULB} size={22} />;
}

export const roomName = (room: Room, t: Strings): string => (room.id ? room.name : t.noRoom);
const degrees = (room: Room, language: string): string =>
  room.temperature === null
    ? ""
    : `${room.temperature.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°`;

interface ListProps {
  rooms: Room[];
  /** True when the home has no room at all, rather than only hidden ones. */
  empty: boolean;
  /** The light that a card shows, by room. */
  chosen?: Record<string, string>;
  alerts: Alert[];
  onAlerts: () => void;
  t: Strings;
  language: string;
  onCall: (calls: Call[]) => void;
  onOpen: (id: string) => void;
}

/** One card for each room. */
export const Rooms = memo(function Rooms({ rooms, empty, chosen, alerts, onAlerts, t, language, onCall, onOpen }: ListProps) {
  return (
    <section aria-label={t.rooms}>
      <div className="mb-3 flex min-h-7 flex-wrap items-center justify-between gap-2">
        <h2 className="text-[19px] font-semibold">{t.rooms}</h2>
        <AlertPill alerts={alerts} t={t} onOpen={onAlerts} />
      </div>
      {empty && <p>{t.noRooms}</p>}
      <div className="grid grid-cols-2 gap-2.5 @min-[600px]:grid-cols-3 @min-[600px]:gap-3.5 @min-[1200px]:grid-cols-4">
        {rooms.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            lights={cardLights(room, chosen)}
            alert={alerts.find((alert) => alert.room === room.id && room.id !== "")}
            wastes={alerts.some((alert) => alert.kind === "heat" && alert.room === room.id)}
            t={t}
            language={language}
            onCall={onCall}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
  );
});

interface CardProps extends Pick<ListProps, "t" | "language" | "onCall" | "onOpen"> {
  room: Room;
  /** Those that the card shows and switches. */
  lights: Light[];
  alert?: Alert;
  /** A window is open while it is heated. */
  wastes: boolean;
}

/** The icon switches the lights, a drag dims them, and a tap anywhere else opens the room. */
function RoomCard({ room, lights, alert, wastes, t, language, onCall, onOpen }: CardProps) {
  const card = useRef<HTMLDivElement>(null);
  const { shown, dragging, wasDrag, drag, control } = useDimmer(lights, onCall, card);
  const name = roomName(room, t);
  const dims = lights.some((light) => light.dims);
  const fan = room.climates.find((climate) => climate.kind === "ventilation" && climate.on);
  const blows = room.fans.find(({ on }) => on);
  const open = room.openings.find(({ open }) => open);
  const moving = room.motions.some(({ seen }) => seen);
  const others = shown === 0 && room.lights.some((light) => light.on && !lights.includes(light));
  const lit = lights.length === 1 && room.lights.length > 1 ? `${name}, ${lights[0].name}` : name;
  const icon = (
    <span
      className="relative grid size-[42px] place-items-center rounded-full"
      style={{
        background: shown ? colorOf(lights) : "rgba(255, 255, 255, 0.18)",
        color: shown ? "#0a0d1f" : undefined,
      }}
    >
      <RoomIcon room={room} />
      {alert && (
        <span className={`absolute -top-1 -right-1 grid size-5 place-items-center rounded-full ${look(isDanger(alert.kind))}`}>
          <Icon path="M12 4v10M12 19.5v.01" size={14} />
        </span>
      )}
    </span>
  );
  // The icon keeps its place while what can be touched around it is larger.
  const corner = "absolute top-0 left-0 grid h-[66px] w-[62px] place-items-center rounded-[24px] @min-[600px]:w-[72px]";
  return (
    <div ref={card} className="relative h-[118px] overflow-hidden @min-[900px]:h-[104px] rounded-[24px] border border-white/24 bg-white/14">
      <Level shown={shown} dragging={dragging} />
      <button
        aria-label={[t.open(name), open && t.somethingOpen, moving && t.someoneThere, alert && t.alert[alert.kind], wastes && alert?.kind !== "heat" && t.alert.heat, others && t.othersOn].filter(Boolean).join(", ")}
        {...drag}
        onClick={() => wasDrag() || onOpen(room.id)}
        className={`absolute inset-0 flex w-full flex-col justify-between rounded-[24px] px-3.5 py-3 @min-[600px]:px-[18px] @min-[900px]:pb-2.5 ${DRAGGABLE}`}
      >
        <span className="flex h-[42px] items-center justify-between pl-[52px]">
          <span className="text-[19px] font-medium">{degrees(room, language)}</span>
          <Icon path="M9 5l7 7-7 7" size={20} />
        </span>
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[17px] font-medium">{name}</span>
          <span className="flex shrink-0 items-center gap-1.5 text-[15px]">
            {wastes ? (
              <span className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-shadow-none ${look(false)}`}>
                <Icon path={WINDOW.open} size={17} />
                <Icon path={FLAME} size={17} />
              </span>
            ) : (
              open && <Icon path={(open.door ? DOOR : WINDOW).open} size={18} />
            )}
            {moving && <Icon path={WALKER} size={18} />}
            {room.players.some(({ playing }) => playing) && <Icon path={NOTE} size={18} />}
            {fan?.kind === "ventilation" && <Fan unit={fan} size={19} />}
            {!fan && blows && <Spinner on share={(blows.speed ?? 50) / 100} size={19} />}
            {others && <Icon path={BULB} size={18} />}
            {shown > 0 && dims ? `${shown}%` : ""}
          </span>
        </span>
      </button>
      {lights.length > 0 ? (
        <button
          aria-label={dims ? t.brightnessOf(lit) : t.lightOf(lit)}
          {...drag}
          {...control}
          className={`${corner} ${DRAGGABLE} disabled:opacity-60`}
        >
          {icon}
        </button>
      ) : (
        <span className={`${corner} pointer-events-none`}>{icon}</span>
      )}
    </div>
  );
}

function LightRow({ light, t, onCall }: { light: Light; t: Strings; onCall: (calls: Call[]) => void }) {
  const [open, setOpen] = useState(false);
  const swatches = light.available ? swatchesFor(light) : [];
  return (
    <li>
      <div className="relative flex min-h-15 overflow-hidden rounded-[20px] bg-white/12">
        <Dimmer
          lights={[light]}
          label={light.dims ? t.brightnessOf(light.name) : light.name}
          onCall={onCall}
          className="relative flex min-w-0 flex-1 items-center gap-3 rounded-[20px] py-2 pr-4 pl-5"
        >
          {(level) => (
            <>
              <Icon path={BULB} size={23} />
              <span className={`min-w-0 flex-1 text-base font-semibold [overflow-wrap:anywhere] ${swatches.length ? "pr-10" : ""}`}>{light.name}</span>
              {/* As wide for every light, so that the colours are in a column. */}
              <span className="min-w-14 text-right text-[15px]">
                {!light.available ? t.unavailable : !level ? t.off : light.dims ? `${level}%` : t.on}
              </span>
            </>
          )}
        </Dimmer>
        {swatches.length > 0 && (
          <button
            aria-label={t.colorOf(light.name)}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="absolute inset-y-0 right-[72px] grid w-12 place-items-center rounded-[20px]"
          >
            <span className="size-6 rounded-full ring-3 ring-white/35" style={{ background: light.color }} />
          </button>
        )}
      </div>
      {open && swatches.length > 0 && (
        <div className="mt-1.5 grid grid-cols-8">
          {swatches.map((swatch) => (
            <button
              key={swatch.id}
              aria-label={t.color[swatch.id]}
              onClick={() => onCall([colorCall(light, swatch)])}
              className="grid h-11 place-items-center rounded-full"
            >
              <span className="size-8 rounded-full" style={{ background: swatch.css }} />
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

/** Which light the card of the room shows and switches. */
function CardLight({ lights, chosen, t, onChoose }: { lights: Light[]; chosen?: string; t: Strings; onChoose: RoomSheetProps["onChoose"] }) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <label className="mt-3 flex min-h-12 items-center gap-3 px-1.5 text-[15px]">
        <span className="shrink-0">{t.onTheCard}</span>
        <select
          value={lights.some(({ id }) => id === chosen) ? chosen : ""}
          onChange={({ target }) =>
            onChoose(target.value || null).then(
              () => setFailed(false),
              () => setFailed(true),
            )
          }
          className="h-12 min-w-0 flex-1 rounded-[18px] bg-[#100f3c]/50 px-3.5 text-base text-white"
        >
          <option value="" className="bg-white text-ink">{t.everyLight}</option>
          {lights.map(({ id, name }) => (
            <option key={id} value={id} className="bg-white text-ink">
              {name}
            </option>
          ))}
        </select>
      </label>
      <p role="alert" className="px-1.5 text-[15px] font-semibold empty:hidden">
        {failed && t.alertNotSaved}
      </p>
    </>
  );
}

function OpeningRow({ opening: { name, door, open }, t }: { opening: Opening; t: Strings }) {
  return (
    <li className="flex min-h-13 items-center gap-3 rounded-[20px] bg-white/12 py-2 pr-4 pl-5">
      <Icon path={(door ? DOOR : WINDOW)[open ? "open" : "closed"]} size={23} />
      <span className="min-w-0 flex-1 text-base font-semibold [overflow-wrap:anywhere]">{name}</span>
      <span className={`text-[15px] ${open ? "rounded-full bg-white px-3 py-1 font-semibold text-ink" : ""}`}>
        {open === null ? t.unavailable : open ? t.isOpen : t.isClosed}
      </span>
    </li>
  );
}

function MotionRow({ motion: { name, seen }, t }: { motion: Motion; t: Strings }) {
  return (
    <li className="flex min-h-13 items-center gap-3 rounded-[20px] bg-white/12 py-2 pr-4 pl-5">
      <Icon path={WALKER} size={23} />
      <span className="min-w-0 flex-1 text-base font-semibold [overflow-wrap:anywhere]">{name}</span>
      <span className={`text-[15px] ${seen ? "rounded-full bg-white px-3 py-1 font-semibold text-ink" : ""}`}>
        {seen === null ? t.unavailable : seen ? t.seen : t.notSeen}
      </span>
    </li>
  );
}

const secondary = "mt-3 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold";

interface SheetProps {
  t: Strings;
  onCall: (calls: Call[]) => void;
  onClose: () => void;
  /** Opens the setup of the rooms; absent for people who cannot change it. */
  onSetup?: () => void;
  onVisit: (path: string) => void;
}

interface RoomSheetProps extends SheetProps {
  room: Room;
  language: string;
  getHass: () => Hass;
  /** The light that the card shows; absent for all of them. */
  chosen?: string;
  /** Fails when Home Assistant does not save it. */
  onChoose: (light: string | null) => Promise<unknown>;
}

export function RoomSheet({ room, language, getHass, chosen, onChoose, t, onCall, onClose, onSetup, onVisit }: RoomSheetProps) {
  const most = useMost() || 1;
  const charts = Object.keys(room.readings).length;
  const bare = controlsOf(room) + room.openings.length + room.motions.length + charts === 0;
  const on = room.lights.filter((light) => light.on).length;
  const name = roomName(room, t);

  const blocksWith = (lists: number): Block[] => [
    ...runsOf(room.lights, lists).map((lights, i, all) => ({
      key: `lights ${i}`,
      height: lights.length * 70 + (i === all.length - 1 && room.lights.length > 1 ? 60 : 0),
      content: (
        <>
          <ul className="flex flex-col gap-2.5">
            {lights.map((light) => (
              <LightRow key={light.id} light={light} t={t} onCall={onCall} />
            ))}
          </ul>
          {i === all.length - 1 && room.lights.length > 1 && <CardLight lights={room.lights} chosen={chosen} t={t} onChoose={onChoose} />}
        </>
      ),
    })),
    ...(room.plugs.length > 0
      ? [
          {
            key: "plugs",
            height: 32 + room.plugs.length * 70,
            content: (
              <section aria-label={t.plugs}>
                <h2 className="mb-2 px-1.5 text-base font-semibold">{t.plugs}</h2>
                <ul className="flex flex-col gap-2.5">
                  {room.plugs.map((plug) => (
                    <PlugRow key={plug.id} plug={plug} t={t} onCall={onCall} />
                  ))}
                </ul>
              </section>
            ),
          },
        ]
      : []),
    ...room.climates.map((climate, i) => ({
      key: climate.id,
      height: climate.kind === "thermostat" ? 180 : 330,
      content: (
        <div className="flex flex-col gap-5">
          <ClimateRows
            climates={[climate]}
            nameOf={() =>
              room.climates.filter(({ kind }) => kind === climate.kind).length > 1
                ? climate.name
                : climate.kind === "thermostat"
                  ? t.thermostat
                  : t.ventilation
            }
            t={t}
            language={language}
            onCall={onCall}
          />
          {i === room.climates.length - 1 && <PanelLinks climates={room.climates} t={t} onVisit={onVisit} />}
        </div>
      ),
    })),
    ...(room.shades.length + room.fans.length > 0
      ? [
          {
            key: "shades",
            height: room.shades.length * 150 + room.fans.length * 70,
            content: (
              <div className="flex flex-col gap-2.5">
                {room.shades.map((shade) => (
                  <ShadeRow key={shade.id} shade={shade} t={t} onCall={onCall} />
                ))}
                {room.fans.map((fan) => (
                  <FanRow key={fan.id} fan={fan} t={t} onCall={onCall} />
                ))}
              </div>
            ),
          },
        ]
      : []),
    ...room.players.map((player) => ({
      key: player.id,
      height: 250,
      content: <PlayerCard player={player} t={t} onCall={onCall} onVisit={onVisit} />,
    })),
    ...(room.openings.length > 0
      ? [
          {
            key: "openings",
            height: 32 + room.openings.length * 62,
            content: (
              <section aria-label={t.openings}>
                <h2 className="mb-2 px-1.5 text-base font-semibold">{t.openings}</h2>
                <ul className="flex flex-col gap-2.5">
                  {room.openings.map((opening) => (
                    <OpeningRow key={opening.id} opening={opening} t={t} />
                  ))}
                </ul>
                {room.climates.some(heats) && room.openings.some(({ id, open }) => open && getHass().states[id]?.attributes.device_class === "window") && (
                  <p className="mt-2 px-1.5 text-[15px] font-semibold">{t.alertSays("heat", null)}</p>
                )}
              </section>
            ),
          },
        ]
      : []),
    ...(room.motions.length > 0
      ? [
          {
            key: "motions",
            height: 32 + room.motions.length * 62,
            content: (
              <section aria-label={t.motions}>
                <h2 className="mb-2 px-1.5 text-base font-semibold">{t.motions}</h2>
                <ul className="flex flex-col gap-2.5">
                  {room.motions.map((motion) => (
                    <MotionRow key={motion.id} motion={motion} t={t} />
                  ))}
                </ul>
              </section>
            ),
          },
        ]
      : []),
  ];
  const chartsIn = (columns: number) => (
    <Charts readings={room.readings} getHass={getHass} t={t} language={language} columns={Math.min(columns, charts)} />
  );

  const whole = blocksWith(1);
  // Lights alone, or many of them, go in more columns.
  const lists = Math.min(most, whole.length === 1 ? room.lights.length : Math.ceil(room.lights.length / 5));
  const blocks = lists > 1 ? blocksWith(lists) : whole;
  // One chart is a block like the others; more of them have a row below.
  const beside = charts === 1 && blocks.length > 0 && blocks.length < most;
  if (beside) blocks.push({ key: "charts", height: 270, content: chartsIn(1) });
  const columns = Math.min(most, Math.max(1, blocks.length, charts));

  return (
    <Sheet
      title={name}
      subtitle={degrees(room, language) && room.lights.length ? `${degrees(room, language)}. ${t.lights(on)}` : degrees(room, language) || (room.lights.length ? t.lights(on) : undefined)}
      t={t}
      onClose={onClose}
      columns={columns}
    >
      <Columns blocks={blocks} columns={columns} />
      {!beside && chartsIn(columns)}
      {!room.id && <p className="mt-4 px-1.5 text-[15px]">{t.noRoomHint}</p>}
      {bare && <p className="px-1.5 text-[15px]">{t.noLights}</p>}
      {onSetup && (!room.id || bare) && (
        <button className={secondary} onClick={onSetup}>
          {t.roomSetup}
        </button>
      )}
    </Sheet>
  );
}

export function LightsSheet({ rooms, t, onCall, onClose }: Omit<SheetProps, "onVisit"> & { rooms: Room[] }) {
  const most = useMost();
  const lit = rooms.filter((room) => room.lights.length > 0);
  const on = lit.flatMap((room) => room.lights).filter((light) => light.on);
  const allOff = (
    <button
      disabled={on.length === 0}
      onClick={() => onCall([{ service: "turn_off", data: {}, ids: on.map((light) => light.id) }])}
      className={`min-h-13 rounded-[20px] bg-white text-base font-semibold text-ink disabled:opacity-50 ${most > 1 ? "px-6" : "mb-5 w-full"}`}
    >
      {t.allOff}
    </button>
  );
  const blocks = lit.map((room) => ({
    key: room.id,
    height: 52 + room.lights.length * 70,
    content: (
      <section aria-label={roomName(room, t)}>
        <h2 className="mb-2 px-1.5 text-base font-semibold">{roomName(room, t)}</h2>
        <ul className="flex flex-col gap-2.5">
          {room.lights.map((light) => (
            <LightRow key={light.id} light={light} t={t} onCall={onCall} />
          ))}
        </ul>
      </section>
    ),
  }));
  // The button needs the room of two columns beside the title.
  const columns = Math.min(most, Math.max(2, blocks.length));
  return (
    <Sheet title={t.allLights} subtitle={t.lights(on.length)} t={t} onClose={onClose} columns={columns} action={most > 1 && allOff}>
      {most < 2 && allOff}
      <Columns blocks={blocks} columns={columns} />
    </Sheet>
  );
}

