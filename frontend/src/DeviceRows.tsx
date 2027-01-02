import { useEffect, useRef } from "react";
import { Modes, Spinner, useWanted } from "./ClimateRows";
import { fanCall, type FanDevice } from "./fans";
import { Columns } from "./Blocks";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { plugCall, type Plug } from "./plugs";
import type { Call, Room } from "./rooms";
import { Sheet } from "./Sheet";
import { Switch } from "./Switch";
import { allShades, moveShade, shadeCall, tiltShade, type Shade } from "./shades";

interface SliderProps {
  label: string;
  value: number;
  min?: number;
  step?: number;
  onChange: (value: number) => void;
}

/** Sends only where the finger stops: a motor should not follow every movement. */
function Slider({ label, value, min = 0, step = 1, onChange }: SliderProps) {
  const [shown, setShown] = useWanted(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const waiting = useRef<(() => void) | null>(null);
  // Closing the panel must not lose the last movement.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      waiting.current?.();
    },
    [],
  );
  return (
    <div className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={100}
        step={step}
        value={shown}
        aria-label={label}
        aria-valuetext={`${Math.round(shown)}%`}
        onChange={({ target }) => {
          const to = Number(target.value);
          setShown(to);
          clearTimeout(timer.current);
          waiting.current = () => {
            waiting.current = null;
            onChange(Math.round(to));
          };
          timer.current = setTimeout(() => waiting.current?.(), 400);
        }}
        className="h-11 min-w-0 flex-1 cursor-pointer accent-white"
      />
      <span className="w-11 shrink-0 text-right text-[15px]">{Math.round(shown)}%</span>
    </div>
  );
}

interface RowProps {
  t: Strings;
  onCall: (calls: Call[]) => void;
}

const PLUG = "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4";
const ARROWS = { open: "M6 15l6-6 6 6", stop: "M7 7h10v10H7z", close: "M6 9l6 6 6-6" };

export function ShadeRow({ shade, t, onCall }: RowProps & { shade: Shade }) {
  const { id, name, available, state, position, tilt, can, tilts } = shade;
  const says = !available
    ? t.unavailable
    : [state && t.shadeIs[state], state === "open" && position !== null && position < 100 ? `${position}%` : null]
        .filter(Boolean)
        .join(", ");
  return (
    <section aria-label={name} className="rounded-[20px] bg-white/12 p-3 pl-4">
      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p className="text-base font-semibold">{name}</p>
          <p role="status" className="text-[15px]">
            {says}
          </p>
        </div>
        {available &&
          (["open", "stop", "close"] as const).map((action) =>
            action === "stop" && !can.stop ? null : (
              <button
                key={action}
                aria-label={`${t.shadeDo[action]}, ${name}`}
                disabled={!can[action]}
                onClick={() => onCall([shadeCall(shade, action)])}
                className="grid size-12 shrink-0 place-items-center rounded-full bg-white/18 disabled:opacity-40"
              >
                <Icon path={ARROWS[action]} size={action === "stop" ? 18 : 24} />
              </button>
            ),
          )}
      </div>
      {available && can.position && (
        <Slider label={t.positionOf(name)} value={position!} onChange={(to) => onCall([moveShade(id, to)])} />
      )}
      {available && can.tilt && (
        <>
          {!tilts && <p className="mt-1 text-[15px]">{t.tilt}</p>}
          <Slider label={t.tiltOf(name)} value={tilt!} onChange={(to) => onCall([tiltShade(id, to)])} />
        </>
      )}
    </section>
  );
}

/** What is only turned on and off, and is no light. */
export function PlugRow({ plug: { id, name, available, on: isOn }, t, onCall }: RowProps & { plug: Plug }) {
  const [on, setOn] = useWanted(isOn);
  return (
    <li className="flex min-h-15 items-center gap-3 rounded-[20px] bg-white/12 pr-2 pl-5">
      <Icon path={PLUG} size={23} />
      <span className="min-w-0 flex-1 py-2 text-base font-semibold [overflow-wrap:anywhere]">{name}</span>
      <span className="text-[15px]">{!available ? t.unavailable : on ? t.on : t.off}</span>
      <Switch
        label={name}
        on={on}
        disabled={!available}
        onClick={() => {
          setOn(!on);
          onCall([plugCall(id, !on)]);
        }}
      />
    </li>
  );
}

/** All of them together, room by room. */
export function ShadesSheet({ rooms, nameOf, t, onCall, onClose }: RowProps & { rooms: Room[]; nameOf: (room: Room) => string; onClose: () => void }) {
  const all = rooms.flatMap(({ shades }) => shades);
  const most = useMost();
  const everyone = (["open", "close"] as const).map((action) => {
    const calls = allShades(all, action);
    return (
      <button
        key={action}
        disabled={calls.length === 0}
        onClick={() => onCall(calls)}
        className={`min-h-13 rounded-[20px] bg-white text-base font-semibold text-ink disabled:opacity-50 ${most > 1 ? "px-6" : "px-2"}`}
      >
        {t.allShades[action]}
      </button>
    );
  });
  const blocks = rooms
    .filter(({ shades }) => shades.length > 0)
    .map((room) => ({
      key: room.id,
      height: 52 + room.shades.length * 130,
      content: (
        <section aria-label={nameOf(room)}>
          <h2 className="mb-2 px-1.5 text-base font-semibold">{nameOf(room)}</h2>
          <div className="flex flex-col gap-2.5">
            {room.shades.map((shade) => (
              <ShadeRow key={shade.id} shade={shade} t={t} onCall={onCall} />
            ))}
          </div>
        </section>
      ),
    }));
  const columns = Math.min(most, Math.max(2, blocks.length));
  return (
    <Sheet title={t.shades} t={t} onClose={onClose} columns={columns} action={most > 1 && everyone}>
      {most < 2 && <div className="mb-5 grid grid-cols-2 gap-2">{everyone}</div>}
      <Columns blocks={blocks} columns={columns} />
    </Sheet>
  );
}

export function FanRow({ fan, t, onCall }: RowProps & { fan: FanDevice }) {
  const { id, name, available, speed, step, modes, swings, direction, can } = fan;
  const [on, setOn] = useWanted(fan.on);
  const [mode, setMode] = useWanted(fan.mode);
  const does = (service: string, data?: Record<string, unknown>) => onCall([fanCall(id, service, data)]);
  const extra = "min-h-11 rounded-2xl px-4 text-[15px] font-semibold";
  return (
    <section aria-label={name} className="flex flex-col gap-2 rounded-[20px] bg-white/12 p-3">
      <Modes
        label={t.modeOf(name)}
        value={mode}
        choices={available && on ? modes : []}
        empty={t.noMode}
        onPick={(picked) => {
          setMode(picked);
          does("set_preset_mode", { preset_mode: picked });
        }}
      >
        {(button) => (
          <div className="flex items-center gap-3">
            <button
              role="switch"
              aria-checked={on}
              aria-label={name}
              disabled={!available || !(on ? can.turnOff : can.turnOn)}
              onClick={() => {
                setOn(!on);
                does(on ? "turn_off" : "turn_on");
              }}
              className={`grid size-[52px] shrink-0 place-items-center rounded-full disabled:opacity-60 ${on ? "bg-white text-[#2a2f8f]" : "bg-white/18"}`}
            >
              <Spinner on={on} share={(speed ?? 50) / 100} size={30} />
            </button>
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p className="text-base font-semibold">{name}</p>
              <p className="text-[15px]">{!available ? t.unavailable : on ? t.climateOn : t.climateOff}</p>
            </div>
            {button}
          </div>
        )}
      </Modes>
      {available && on && speed !== null && (
        <Slider
          label={t.speedOf(name)}
          value={speed}
          // Its switch turns it off, not a slip of the finger.
          min={step}
          step={step}
          onChange={(percentage) => does("set_percentage", { percentage })}
        />
      )}
      {available && on && (swings !== null || direction !== null) && (
        <div className="flex flex-wrap gap-2">
          {swings !== null && (
            <button
              aria-pressed={swings}
              onClick={() => does("oscillate", { oscillating: !swings })}
              className={`${extra} ${swings ? "bg-white text-ink" : "bg-white/18"}`}
            >
              {t.swings}
            </button>
          )}
          {direction !== null && (
            <button
              aria-pressed={direction === "reverse"}
              onClick={() => does("set_direction", { direction: direction === "reverse" ? "forward" : "reverse" })}
              className={`${extra} ${direction === "reverse" ? "bg-white text-ink" : "bg-white/18"}`}
            >
              {t.reversed}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
