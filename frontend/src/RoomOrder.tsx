import { useEffect, useRef, useState } from "react";
import { saveOrder } from "./areas";
import { orderFrom, readDashboards } from "./dashboard";
import type { Strings } from "./i18n";
import { RoomIcon } from "./RoomCards";
import type { OwnRooms, Room } from "./rooms";
import { Sheet } from "./Sheet";
import { Sortable } from "./Sortable";
import type { Hass } from "./types";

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

  const nameOf = (id: string) => sortable.find((room) => room.id === id)?.name ?? "";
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
      <div className="mt-3">
        <Sortable ids={ids} labelOf={(id, at) => t.moveRoom(nameOf(id), at, ids.length)} onMove={save}>
          {(id) => {
            const room = sortable.find((room) => room.id === id);
            return (
              <>
                {room && <RoomIcon room={room} />}
                <span className="min-w-0 flex-1 truncate text-base font-medium">{nameOf(id)}</span>
              </>
            );
          }}
        </Sortable>
      </div>
    </Sheet>
  );
}
