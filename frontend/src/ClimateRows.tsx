import { Columns } from "./Blocks";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  pressButton,
  setMode,
  setPreset,
  setSpeed,
  setTarget,
  stepped,
  type Choice,
  type Climate,
  type Thermostat,
  type Ventilation,
} from "./climate";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import type { Call, Room } from "./rooms";
import { Sheet } from "./Sheet";

export const THERMOMETER = "M14 14.5V5a2 2 0 0 0-4 0v9.5a4 4 0 1 0 4 0z";
export const WARNING = "M12 4L2.8 20h18.4zM12 10v4.5M12 17.3v.01";
const BLADE = "M12 12C8.6 8.6 9 3 13 2.6C17 3 16 8.4 12 12Z";

/** Some devices answer through the cloud of their maker. */
const PATIENCE = 12_000;
/** Taps on plus and minus are sent together. */
const PAUSE = 800;

/** Shows what was asked until the device says something new. */
export function useWanted<T>(value: T): [T, (wanted: T) => void] {
  const [wanted, setWanted] = useState<{ value: T } | null>(null);
  useEffect(() => setWanted(null), [value]);
  useEffect(() => {
    if (!wanted) return;
    const timer = setTimeout(() => setWanted(null), PATIENCE);
    return () => clearTimeout(timer);
  }, [wanted]);
  return [wanted ? wanted.value : value, (value) => setWanted({ value })];
}

/** Turns faster at higher speeds. */
export function Fan({ unit, size }: { unit: Ventilation; size: number }) {
  const speed = unit.speeds.findIndex(({ id }) => id === unit.speed);
  return <Spinner on={unit.on} share={speed < 0 || unit.speeds.length < 2 ? 0.5 : speed / (unit.speeds.length - 1)} size={size} />;
}

/** `share` is how fast it goes, from 0 to 1. */
export function Spinner({ on, share, size }: { on: boolean; share: number; size: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      className="shrink-0"
      style={{ animation: on ? `spin ${7 - share * 5.1}s linear infinite` : "none" }}
    >
      {[0, 90, 180, 270].map((angle) => (
        <path key={angle} d={BLADE} transform={`rotate(${angle} 12 12)`} />
      ))}
    </svg>
  );
}

const format = (value: number, language: string) =>
  `${value.toLocaleString(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}°`;

interface ModeProps {
  label: string;
  value: string | null;
  choices: Choice[];
  onPick: (id: string) => void;
  /** What to say when none is chosen. */
  empty?: string;
  children: (button: ReactNode) => ReactNode;
}

/** A button with the current mode, which opens the others under the row. */
export function Modes({ label, value, choices, onPick, empty = "", children }: ModeProps) {
  const [open, setOpen] = useState(false);
  const current = choices.find(({ id }) => id === value)?.name ?? value ?? empty;
  return (
    <>
      {children(
        choices.length > 1 && (
          <button
            aria-label={`${label}, ${current}`}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex min-h-12 max-w-[46%] shrink-0 items-center gap-2 rounded-3xl bg-white/18 pr-3.5 pl-4.5 text-[15px] font-semibold"
          >
            <span className="truncate">{current}</span>
            <span className="transition-transform duration-200" style={{ transform: open ? "rotate(180deg)" : "none" }}>
              <Icon path="M5 9l7 7 7-7" size={16} />
            </span>
          </button>
        ),
      )}
      {open && (
        <div role="group" aria-label={label} className="grid grid-cols-3 gap-2">
          {choices.map(({ id, name }) => (
            <button
              key={id}
              aria-pressed={id === value}
              onClick={() => {
                onPick(id);
                setOpen(false);
              }}
              className={`min-h-12 rounded-2xl px-1.5 py-1 text-sm leading-tight font-semibold [overflow-wrap:anywhere] ${id === value ? "bg-white text-ink" : "bg-white/18"}`}
            >
              {name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

interface RowProps<T> {
  climate: T;
  name: string;
  t: Strings;
  language: string;
  onCall: (calls: Call[]) => void;
}

function ThermostatRow({ climate, name, t, language, onCall }: RowProps<Thermostat>) {
  const { id, available, on, action, current, range } = climate;
  const [target, setWantedTarget] = useWanted(climate.target);
  const [mode, setWantedMode] = useWanted(climate.mode);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const waiting = useRef<(() => void) | null>(null);
  // Closing the panel must not lose the last taps.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      waiting.current?.();
    },
    [],
  );

  const change = (by: 1 | -1) => {
    if (target === null) return;
    const next = stepped(climate, target, by);
    setWantedTarget(next);
    clearTimeout(timer.current);
    waiting.current = () => {
      waiting.current = null;
      onCall([setTarget(id, next)]);
    };
    timer.current = setTimeout(() => waiting.current?.(), PAUSE);
  };

  const does = !available ? t.unavailable : !on ? t.climateOff : ((action && t.climateDoes[action]) ?? t.climateOn);
  const button = "grid size-12 shrink-0 place-items-center rounded-full bg-white/18 disabled:opacity-50";
  return (
    <div className="flex flex-col gap-2.5">
      <Modes
        label={t.modeOf(name)}
        value={mode}
        choices={available ? climate.modes : []}
        onPick={(picked) => {
          setWantedMode(picked);
          onCall([setMode(id, picked)]);
        }}
      >
        {(modes) => (
          <div className="flex items-center justify-between gap-2 pl-1.5">
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-semibold [overflow-wrap:anywhere]">{name}</h3>
              <p className={`text-sm ${action === "heating" ? "text-[#ffe0b8]" : ""}`}>
                {does}
                {current !== null && `, ${t.now(format(current, language))}`}
              </p>
            </div>
            {modes}
          </div>
        )}
      </Modes>
      {available && target !== null && (
        <div className="flex items-center justify-between rounded-3xl bg-[#100f3c]/34 p-1.5">
          <button
            aria-label={t.lower(name)}
            disabled={target <= climate.min}
            onClick={() => change(-1)}
            className={button}
          >
            <Icon path="M5 12h14" size={20} />
          </button>
          <span aria-live="polite" className="text-2xl font-semibold">
            {format(target, language)}
          </span>
          <button
            aria-label={t.raise(name)}
            disabled={target >= climate.max}
            onClick={() => change(1)}
            className={button}
          >
            <Icon path="M5 12h14M12 5v14" size={20} />
          </button>
        </div>
      )}
      {available && range && (
        <p className="px-1.5 text-xl font-semibold">{range.map((value) => format(value, language)).join(" / ")}</p>
      )}
    </div>
  );
}

function VentilationRow({ climate, name, t, onCall }: RowProps<Ventilation>) {
  const { id, available, humidity, air, filter } = climate;
  const [on, setOn] = useWanted(climate.on);
  const [mode, setWantedMode] = useWanted(climate.mode);
  const [speed, setWantedSpeed] = useWanted(climate.speed);
  const [asking, setAsking] = useState(false);
  const facts = [
    !available ? t.unavailable : !on ? t.ventilationOff : null,
    humidity === null ? null : t.humidity(humidity),
    air && t.air(air.toLowerCase()),
  ].filter(Boolean);
  // Its own integration names some modes only in its panel.
  const modes = climate.modes.map((choice) => ({ ...choice, name: t.ventilationModes[choice.id] ?? choice.name }));
  return (
    <div className="flex flex-col gap-2.5">
      <Modes
        label={t.modeOf(name)}
        value={mode}
        choices={available && on ? modes : []}
        onPick={(picked) => {
          setWantedMode(picked);
          onCall([setPreset(id, picked)]);
        }}
      >
        {(button) => (
          <div className="flex items-center gap-3">
            <button
              role="switch"
              aria-checked={on}
              aria-label={name}
              disabled={!available}
              onClick={() => {
                setOn(!on);
                onCall([setMode(id, on ? "off" : "fan_only")]);
              }}
              className={`grid size-[52px] shrink-0 place-items-center rounded-full disabled:opacity-60 ${on ? "bg-white text-[#2a2f8f]" : "bg-white/18"}`}
            >
              <Fan unit={{ ...climate, on, speed }} size={30} />
            </button>
            <div className="min-w-0 flex-1">
              <h3 className="text-base font-semibold [overflow-wrap:anywhere]">{name}</h3>
              <p className="text-sm first-letter:uppercase">{facts.join(", ")}</p>
            </div>
            {button}
          </div>
        )}
      </Modes>
      {available && on && climate.speeds.length > 1 && (
        <div
          role="group"
          aria-label={t.speedOf(name)}
          className="grid auto-cols-fr grid-flow-col gap-1 rounded-[18px] bg-[#100f3c]/34 p-1"
        >
          {climate.speeds.map((choice) => (
            <button
              key={choice.id}
              aria-pressed={choice.id === speed}
              onClick={() => {
                setWantedSpeed(choice.id);
                onCall([setSpeed(id, choice.id)]);
              }}
              className={`min-h-11 min-w-0 rounded-[14px] px-1 text-[15px] font-semibold ${choice.id === speed ? "bg-white/24" : ""}`}
            >
              {choice.name}
            </button>
          ))}
        </div>
      )}
      {filter && (
        <div className="flex items-center gap-3 rounded-[20px] bg-[#ffe0b8] py-2.5 pr-2.5 pl-4 text-[#2b1a05] text-shadow-none">
          <Icon path={WARNING} size={22} />
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">{t.cleanFilter}</p>
            <p aria-live="polite" className="text-sm">
              {asking ? t.filterAsk : t.filterSays}
            </p>
          </div>
          {filter.reset && (
            <button
              onClick={() => {
                if (asking) onCall([pressButton(filter.reset!)]);
                setAsking(!asking);
              }}
              className="min-h-11 shrink-0 rounded-2xl bg-[#2b1a05] px-4 text-[15px] font-semibold text-white"
            >
              {asking ? t.confirm : t.filterCleaned}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface ListProps {
  climates: Climate[];
  nameOf: (climate: Climate) => string;
  t: Strings;
  language: string;
  onCall: (calls: Call[]) => void;
}

export function ClimateRows({ climates, nameOf, ...rest }: ListProps) {
  return climates.map((climate) =>
    climate.kind === "thermostat" ? (
      <ThermostatRow key={climate.id} climate={climate} name={nameOf(climate)} {...rest} />
    ) : (
      <VentilationRow key={climate.id} climate={climate} name={nameOf(climate)} {...rest} />
    ),
  );
}

/** One link for each integration that has a panel of its own. */
export function PanelLinks({ climates, t, onVisit }: { climates: Climate[]; t: Strings; onVisit: (path: string) => void }) {
  const paths = new Set(climates.flatMap((climate) => (climate.kind === "ventilation" && climate.panel) || []));
  return [...paths].map((path) => (
    <button
      key={path}
      onClick={() => onVisit(path)}
      className="flex min-h-14 w-full items-center gap-3 rounded-[20px] bg-white/14 px-4 text-left text-base font-medium"
    >
      <span className="flex-1">{t.ventilationPanel}</span>
      <Icon path="M8 16L17 7M9 7h8v8" size={20} />
    </button>
  ));
}

interface SheetProps {
  rooms: Room[];
  nameOf: (room: Room) => string;
  t: Strings;
  language: string;
  onCall: (calls: Call[]) => void;
  onVisit: (path: string) => void;
  onClose: () => void;
}

export function ClimateSheet({ rooms, nameOf, t, language, onCall, onVisit, onClose }: SheetProps) {
  const all = rooms.flatMap((room) => room.climates);
  const heating = rooms.filter((room) =>
    room.climates.some((climate) => climate.kind === "thermostat" && climate.action === "heating"),
  ).length;
  const blocks = (["thermostat", "ventilation"] as const).flatMap((kind) =>
    rooms.flatMap((room) => {
      const climates = room.climates.filter((climate) => climate.kind === kind);
      return climates.map((climate) => {
        const place = room.id && climates.length === 1 ? nameOf(room) : climate.name;
        return {
          key: climate.id,
          height: kind === "thermostat" ? 130 : 180,
          content: (
            <ClimateRows
              climates={[climate]}
              nameOf={() => (kind === "ventilation" ? t.ventilationIn(place) : place)}
              t={t}
              language={language}
              onCall={onCall}
            />
          ),
        };
      });
    }),
  );
  const links = <PanelLinks climates={all} t={t} onVisit={onVisit} />;
  const columns = Math.min(useMost(), blocks.length);
  return (
    <Sheet
      columns={columns}
      title={t.climate}
      subtitle={all.some(({ kind }) => kind === "thermostat") ? t.heating(heating) : undefined}
      t={t}
      onClose={onClose}
    >
      <Columns blocks={blocks} columns={columns} />
      <div className="mt-5 flex flex-col gap-2.5 empty:hidden">{links}</div>
    </Sheet>
  );
}
