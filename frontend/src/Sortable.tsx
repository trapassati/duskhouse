import { useState, type ReactNode } from "react";
import { Icon } from "./Icon";

/** The height of a row with the gap under it. */
const ROW = 64;

const moved = <T,>(ids: T[], from: number, to: number): T[] => {
  const next = ids.filter((_, i) => i !== from);
  next.splice(to, 0, ids[from]);
  return next;
};

interface Props<T extends string> {
  ids: T[];
  /** What the handle says; `at` counts from 1. */
  labelOf: (id: T, at: number) => string;
  onMove: (ids: T[]) => void;
  /** Those without a place in the order: they have no handle. */
  fixed?: (id: T) => boolean;
  children: (id: T) => ReactNode;
}

/** A list to put in order by dragging the handles, or with the arrow keys on them. */
export function Sortable<T extends string>({ ids, labelOf, onMove, fixed, children }: Props<T>) {
  const [drag, setDrag] = useState<{ id: T; from: number; y: number; by: number } | null>(null);
  // The page keeps the first order, so that the handle in use does not lose the focus.
  const [first] = useState(ids);
  const to = drag ? Math.min(ids.length - 1, Math.max(0, drag.from + Math.round(drag.by / ROW))) : 0;
  const shown = drag ? moved(ids, drag.from, to) : ids;
  const drop = () => {
    if (drag && to !== drag.from) onMove(shown);
    setDrag(null);
  };
  return (
    <ul className="relative" style={{ height: ids.length * ROW - 8 }}>
      {[...first.filter((id) => ids.includes(id)), ...ids.filter((id) => !first.includes(id))].map((id) => {
        const at = shown.indexOf(id);
        const held = drag?.id === id;
        return (
          <li
            key={id}
            className={`absolute inset-x-0 top-0 flex h-14 items-center gap-3 rounded-[20px] pl-4 ${held ? "z-10 bg-[#7a7fd8] shadow-lg" : "bg-white/12"}`}
            style={{
              transform: `translateY(${held ? drag.from * ROW + drag.by : at * ROW}px)`,
              transition: held ? "none" : "transform 0.2s",
            }}
          >
            {children(id)}
            {fixed?.(id) ? (
              <span className="w-14 shrink-0" />
            ) : (
              <button
                aria-label={labelOf(id, at + 1)}
                className="grid h-14 w-14 shrink-0 cursor-grab touch-none place-items-center rounded-[20px]"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDrag({ id, from: at, y: event.clientY, by: 0 });
                }}
                onPointerMove={(event) => held && setDrag({ ...drag, by: event.clientY - drag.y })}
                onPointerUp={drop}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(event) => {
                  const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                  if (!by || drag) return;
                  event.preventDefault();
                  if (ids[at + by]) onMove(moved(ids, at, at + by));
                }}
              >
                <Icon path="M5 9h14M5 15h14" size={20} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
