import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { callsFor, levelOf, type Call, type Light } from "./rooms";

/** Lamps on a radio network cannot follow every movement of a finger. */
const PACE = 250;
/** How long a wanted level is shown while the home has not confirmed it. */
const PATIENCE = 2000;
/** How far a finger goes before it is a drag, so that a clumsy tap stays a tap. */
const SLACK = 12;
const STEP: Record<string, number> = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10 };

/** Lights that a drag dims and a tap may switch; `surface` is as wide as the whole range. */
export function useDimmer(lights: Light[], onCall: (calls: Call[]) => void, surface?: { current: HTMLElement | null }) {
  const level = levelOf(lights);
  const dims = lights.some((light) => light.available && light.dims);
  const [wanted, setWanted] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ x: number; width: number; from: number; to: number; lights: Light[] } | null>(null);
  const dragged = useRef(false);
  const lastSent = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shown = wanted ?? level;

  useEffect(() => {
    if (wanted === null || dragging) return;
    if (Math.abs(wanted - level) <= 1) return setWanted(null);
    const patience = setTimeout(() => setWanted(null), PATIENCE);
    return () => clearTimeout(patience);
  }, [wanted, level, dragging]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const send = (to: number, targets: Light[]) => {
    clearTimeout(timer.current);
    const go = () => {
      lastSent.current = Date.now();
      onCall(callsFor(targets, to));
    };
    const wait = lastSent.current + PACE - Date.now();
    if (wait > 0) timer.current = setTimeout(go, wait);
    else go();
  };

  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || !dims) return;
    const distance = event.clientX - g.x;
    if (!dragged.current) {
      if (Math.abs(distance) < SLACK) return;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    const to = Math.round(Math.max(0, Math.min(100, g.from + (distance / g.width) * 100)));
    if (to === g.to) return;
    g.to = to;
    setWanted(to);
    // Only letting go at the far left turns the lights off.
    send(Math.max(1, to), g.lights);
  };
  const end = (cancelled: boolean) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || !dragged.current) return;
    setDragging(false);
    const to = cancelled ? g.from : g.to < 3 ? 0 : g.to;
    setWanted(to);
    // The lights were on during the drag, whatever they were before it.
    send(to, to === 0 ? g.lights.map((light) => ({ ...light, on: light.on || g.from === 0 })) : g.lights);
  };
  /** Whether the click that just came is only the end of a drag. */
  const wasDrag = () => {
    const was = dragged.current;
    dragged.current = false;
    return was;
  };
  const toggle = () => {
    if (wasDrag()) return;
    clearTimeout(timer.current);
    setWanted(shown > 0 ? 0 : null);
    onCall(callsFor(lights, shown > 0 ? 0 : "on"));
  };

  return {
    shown,
    dragging,
    wasDrag,
    /** For what a drag can start on. */
    drag: {
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        dragged.current = false;
        if (event.button !== 0) return;
        const width = (surface?.current ?? event.currentTarget).clientWidth;
        gesture.current = { x: event.clientX, width, from: shown, to: shown, lights };
      },
      onPointerMove: move,
      onPointerUp: () => end(false),
      onPointerCancel: () => end(true),
    },
    /** For the button that switches the lights. */
    control: {
      ...(dims
        ? { role: "slider", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": shown }
        : { role: "switch", "aria-checked": shown > 0 }),
      disabled: !lights.some((light) => light.available),
      onClick: toggle,
      onKeyDown: (event: KeyboardEvent) => {
        const step = STEP[event.key];
        if (!step || !dims) return;
        event.preventDefault();
        const to = Math.max(0, Math.min(100, shown + step));
        setWanted(to);
        send(to, lights);
      },
    },
  };
}

/** How bright it is, as wide as the surface. */
export const Level = ({ shown, dragging }: { shown: number; dragging: boolean }) => (
  <div
    aria-hidden="true"
    className="absolute inset-0 origin-left bg-white/18"
    style={{
      transform: `scaleX(${shown / 100})`,
      transition: dragging ? "none" : "transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)",
    }}
  />
);

/** What a finger can drag sideways while the page still scrolls. */
export const DRAGGABLE = "touch-pan-y select-none text-left [-webkit-touch-callout:none]";

interface Props {
  lights: Light[];
  label: string;
  onCall: (calls: Call[]) => void;
  className: string;
  children: (level: number) => ReactNode;
}

/** A surface that switches its lights with a tap and dims them with a drag. */
export function Dimmer({ lights, label, onCall, className, children }: Props) {
  const { shown, dragging, drag, control } = useDimmer(lights, onCall);
  return (
    <>
      <Level shown={shown} dragging={dragging} />
      <button aria-label={label} {...drag} {...control} className={`${DRAGGABLE} disabled:opacity-60 ${className}`}>
        {children(shown)}
      </button>
    </>
  );
}
