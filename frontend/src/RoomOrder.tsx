import { useEffect, useRef, useState } from "react";
import { saveOrder } from "./areas";
import { orderFrom, readDashboards } from "./dashboard";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { RoomIcon } from "./RoomCards";
import type { OwnRooms, Room } from "./rooms";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

/** The height of a row with the gap under it. */
const ROW = 64;

const moved = (ids: string[], from: number, to: number): string[] => {
  const next = ids.filter((_, i) => i !== from);
  next.splice(to, 0, ids[from]);
  return next;
};

interface Props {
  hass: Hass;
  own: OwnRooms | null;
  rooms: Room[];
  t: Strings;
  onKept: (own: OwnRooms) => void;
  onClose: () => void;
}

/** The rooms as a list to drag. Every move is saved at once. */
export function RoomOrder({ hass, own, rooms, t, onKept, onClose }: Props) {
  const sortable = rooms.filter(({ id }) => id);
  const [ids, setIds] = useState(() => sortable.map(({ id }) => id));
  const [drag, setDrag] = useState<{ id: string; from: number; y: number; by: number } | null>(null);
  const [message, setMessage] = useState("");
  const [tabs, setTabs] = useState<string[]>([]);
  // Saves follow one another, each on top of what the one before wrote.
  const saving = useRef(Promise.resolve(own));

  useEffect(() => {
    readDashboards(hass).then((read) => {
      const orders = read.map(({ config }) => orderFrom(config, hass.areas));
      setTabs(orders.sort((a, b) => b.length - a.length)[0] ?? []);
    });
  }, []);

  const save = (next: string[]) => {
    setIds(next);
    setMessage("");
    saving.current = saving.current.then(async (before) => {
      try {
        const kept = await saveOrder(hass, before, next);
        onKept(kept);
        return kept;
      } catch {
        setMessage(t.orderNotSaved);
        return before;
      }
    });
  };

  const to = drag ? Math.min(ids.length - 1, Math.max(0, drag.from + Math.round(drag.by / ROW))) : 0;
  const shown = drag ? moved(ids, drag.from, to) : ids;
  const drop = () => {
    if (drag && to !== drag.from) save(shown);
    setDrag(null);
  };
  const useful = tabs.length > 1;
  return (
    <Sheet title={t.roomOrder} t={t} onClose={onClose}>
      <p className="px-1.5 text-[15px]">{t.roomOrderHint}</p>
      {useful && (
        <button
          onClick={() => save([...tabs.filter((id) => ids.includes(id)), ...ids.filter((id) => !tabs.includes(id))])}
          className="mt-3 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold"
        >
          {t.orderOfDashboard}
        </button>
      )}
      <p role="status" className="mt-3 px-1.5 text-[15px] font-semibold empty:hidden">
        {message}
      </p>
      <ul className="relative mt-3" style={{ height: ids.length * ROW - 8 }}>
        {sortable.map((room) => {
          const at = shown.indexOf(room.id);
          const held = drag?.id === room.id;
          return (
            <li
              key={room.id}
              className={`absolute inset-x-0 top-0 flex h-14 items-center gap-3 rounded-[20px] pl-4 ${held ? "z-10 bg-[#7a7fd8] shadow-lg" : "bg-white/12"}`}
              style={{
                transform: `translateY(${held ? drag.from * ROW + drag.by : at * ROW}px)`,
                transition: held ? "none" : "transform 0.2s",
              }}
            >
              <RoomIcon room={room} />
              <span className="min-w-0 flex-1 truncate text-base font-medium">{room.name}</span>
              <button
                aria-label={t.moveRoom(room.name, at + 1, ids.length)}
                className="grid h-14 w-14 shrink-0 cursor-grab touch-none place-items-center rounded-[20px]"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDrag({ id: room.id, from: at, y: event.clientY, by: 0 });
                }}
                onPointerMove={(event) => held && setDrag({ ...drag, by: event.clientY - drag.y })}
                onPointerUp={drop}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(event) => {
                  const by = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                  if (!by || drag) return;
                  event.preventDefault();
                  if (ids[at + by]) save(moved(ids, at, at + by));
                }}
              >
                <Icon path="M5 9h14M5 15h14" size={20} />
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
