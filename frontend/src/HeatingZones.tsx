import { useRef, useState } from "react";
import { saveZones } from "./areas";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { toggled } from "./prefs";
import type { OwnRooms, Room } from "./rooms";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

interface Props {
  getHass: () => Hass;
  own: OwnRooms | null;
  rooms: Room[];
  t: Strings;
  onKept: (own: OwnRooms) => void;
  onClose: () => void;
}

/** The rooms that each thermostat heats. Every touch is saved at once. */
export function HeatingZones({ getHass, own, rooms, t, onKept, onClose }: Props) {
  const [zones, setZones] = useState(own?.zones ?? {});
  const [failed, setFailed] = useState(false);
  const shown = useRef(zones);
  // Saves follow one another, each on top of what the one before wrote.
  const saving = useRef(Promise.resolve(own));
  const wide = useMost() > 1;
  const show = (next: Record<string, string[]>) => {
    shown.current = next;
    setZones(next);
  };
  const choose = (thermostat: string, room: string) => {
    const next = { ...shown.current, [thermostat]: toggled(shown.current[thermostat], room) };
    show(next);
    setFailed(false);
    saving.current = saving.current.then(async (before) => {
      try {
        const kept = await saveZones(getHass(), before, next);
        onKept(kept);
        return kept;
      } catch {
        show(before?.zones ?? {});
        setFailed(true);
        return before;
      }
    });
  };

  const places = rooms.filter(({ id }) => id);
  return (
    <Sheet title={t.zones} t={t} onClose={onClose} columns={2}>
      <p className="px-1.5 text-[15px]">{t.zonesHint}</p>
      <p role="alert" className="mt-3 px-1.5 text-[15px] font-semibold empty:hidden">
        {failed && t.scenesNotSaved}
      </p>
      <ul className={`mt-4 grid gap-2.5 ${wide ? "grid-cols-2" : ""}`}>
        {rooms.flatMap((home) =>
          home.climates
            .filter(({ kind }) => kind === "thermostat")
            .map(({ id, name }) => (
              <li key={id} className="rounded-[20px] bg-white/12 p-3.5">
                <h2 className="text-base font-semibold [overflow-wrap:anywhere]">{t.thermostatOf(name)}</h2>
                <div role="group" aria-label={name} className="mt-3 flex flex-wrap gap-2">
                  {[...places].sort((a, b) => Number(b.id === home.id) - Number(a.id === home.id)).map((room) => {
                    // Its own room is always heated.
                    const fixed = room.id === home.id;
                    const on = fixed || !!zones[id]?.includes(room.id);
                    return (
                      <button
                        key={room.id}
                        aria-pressed={on}
                        disabled={fixed}
                        onClick={() => choose(id, room.id)}
                        className={`min-h-11 max-w-full truncate rounded-2xl px-3.5 text-[15px] font-semibold ${on ? "bg-white text-ink" : "bg-white/18"} disabled:opacity-65`}
                      >
                        {room.name}
                      </button>
                    );
                  })}
                </div>
              </li>
            )),
        )}
      </ul>
    </Sheet>
  );
}
