import { useState } from "react";
import { Columns, type Block } from "./Blocks";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import type { Person } from "./people";
import { Face } from "./PeopleViews";
import { barOf, barWith, BLOCKS, MOST_BUTTONS, orderOf, toggled, type BarButton, type HomePrefs, type Part } from "./prefs";
import { RoomIcon, roomName } from "./RoomCards";
import type { Room } from "./rooms";
import type { Item } from "./Bar";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import { Sortable } from "./Sortable";
import { Switch } from "./Switch";

interface Props {
  home: HomePrefs;
  rooms: Room[];
  people: Person[];
  /** What this home has: the rest is not worth a switch. */
  has: Part[];
  /** All that the bar could open here. */
  buttons: (Item & { id: BarButton })[];
  t: Strings;
  /** Shows the change at once, and fails when Home Assistant does not save it. */
  onChange: (home: HomePrefs) => Promise<unknown>;
  onClose: () => void;
}

/** What a person sees on the page, and in which order. */
export function Customize({ home, rooms, people, has, buttons, t, onChange, onClose }: Props) {
  const [failed, setFailed] = useState(false);
  const save = (next: HomePrefs) =>
    onChange(next).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  const part = (id: Part) => (
    <Switch
      label={t.showScene(t.parts[id])}
      on={!home.hidden?.includes(id)}
      onClick={() => save({ ...home, hidden: toggled(home.hidden, id) })}
    />
  );
  const nameOf = (id: BarButton) => buttons.find((button) => button.id === id)!.label;
  const title = "mb-2 px-1.5 text-base font-semibold";
  const blocks = orderOf(home).filter((block) => block === "rooms" || has.includes(block));
  const can = buttons.map(({ id }) => id);
  const bar = barOf(home, can);
  const setBar = (shown: BarButton[]) => save({ ...home, bar: barWith(home, can, shown) });
  const usual = !home.hidden?.length && !home.rooms?.length && !home.people?.length && !home.bar && !Object.keys(home.lights ?? {}).length && orderOf(home).join() === BLOCKS.join();
  const sections: Block[] = [
    {
      key: "top",
      height: 68 * 6,
      content: (
        <>
      <h2 className={title}>{t.topOfPage}</h2>
      <ul className="flex flex-col gap-2">
        {(["people", "energy", "alarm", "gates", "effects", "dog"] as const)
          .filter((id) => has.includes(id))
          .map((id) => (
            <li key={id} className="flex min-h-14 items-center rounded-[20px] bg-white/12 pl-4">
              <span className="min-w-0 flex-1 text-base font-medium">{t.parts[id]}</span>
              {part(id)}
            </li>
          ))}
      </ul>
        </>
      ),
    },
    ...(people.length > 1 ? [{
      key: "people",
      height: 90 + 64 * people.length,
      content: (
        <>
      <h2 className={title}>{t.people}</h2>
          <p className="mb-3 px-1.5 text-[15px]">{t.peopleHint}</p>
          <ul className="flex flex-col gap-2">
            {people.map((person) => (
              <li key={person.id} className="flex min-h-14 items-center gap-3 rounded-[20px] bg-white/12 pl-4">
                <Face person={person} size={32} />
                <span className="min-w-0 flex-1 truncate text-base font-medium">{person.name}</span>
                <Switch
                  label={t.showScene(person.name)}
                  on={!home.people?.includes(person.id)}
                  onClick={() => save({ ...home, people: toggled(home.people, person.id) })}
                />
              </li>
            ))}
          </ul>
        </>
      ),
    }] : []),
    {
      key: "blocks",
      height: 100 + 64 * blocks.length,
      content: (
        <>
      <h2 className={title}>{t.blocks}</h2>
      <p className="mb-3 px-1.5 text-[15px]">{t.blocksHint}</p>
      <Sortable
        ids={blocks}
        labelOf={(id, at) => t.moveRoom(id === "rooms" ? t.rooms : t.parts[id], at, blocks.length)}
        onMove={(order) => save({ ...home, order: [...order, ...BLOCKS.filter((block) => !order.includes(block))] })}
      >
        {(id) => (
          <>
            <span className="min-w-0 flex-1 truncate text-base font-medium">{id === "rooms" ? t.rooms : t.parts[id]}</span>
            {id !== "rooms" && part(id)}
          </>
        )}
      </Sortable>
        </>
      ),
    },
    {
      key: "bar",
      height: 100 + 64 * can.length,
      content: (
        <>
      <h2 className={title}>{t.bar}</h2>
      <p className="mb-3 px-1.5 text-[15px]">{t.barHint(MOST_BUTTONS)}</p>
      <Sortable
        ids={[...bar, ...can.filter((id) => !bar.includes(id))]}
        fixed={(id) => !bar.includes(id)}
        labelOf={(id, at) => t.moveRoom(nameOf(id), at, bar.length)}
        onMove={(ids) => setBar(ids.filter((id) => bar.includes(id)))}
      >
        {(id) => (
          <>
            <Icon path={buttons.find((button) => button.id === id)!.icon} size={22} />
            <span className="min-w-0 flex-1 truncate text-base font-medium">{nameOf(id)}</span>
            <Switch
              label={t.inBar(nameOf(id))}
              on={bar.includes(id)}
              disabled={!bar.includes(id) && bar.length >= MOST_BUTTONS}
              onClick={() => setBar(toggled(bar, id))}
            />
          </>
        )}
      </Sortable>
        </>
      ),
    },
    {
      key: "rooms",
      height: 90 + 64 * rooms.length,
      content: (
        <>
      <h2 className={title}>{t.rooms}</h2>
      <p className="mb-3 px-1.5 text-[15px]">{t.hideRoomHint}</p>
      <ul className="flex flex-col gap-2">
        {rooms.map((room) => (
          <li key={room.id} className="flex min-h-14 items-center gap-3 rounded-[20px] bg-white/12 pl-4">
            <RoomIcon room={room} />
            <span className="min-w-0 flex-1 truncate text-base font-medium">{roomName(room, t)}</span>
            <Switch
              label={t.showScene(roomName(room, t))}
              on={!home.rooms?.includes(room.id)}
              onClick={() => save({ ...home, rooms: toggled(home.rooms, room.id) })}
            />
          </li>
        ))}
      </ul>
        </>
      ),
    },
  ];
  const columns = useMost();
  return (
    <Sheet title={t.customize} t={t} onClose={onClose} columns={columns}>
      <p className="px-1.5 text-[15px]">{t.customizeHint}</p>
      <p role="alert" className="mt-3 px-1.5 text-[15px] font-semibold empty:hidden">
        {failed && t.alertNotSaved}
      </p>
      <div className="mt-5">
        <Columns blocks={sections} columns={columns} />
      </div>
      {!usual && (
        <button onClick={() => save({})} className="mt-5 min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold">
          {t.asUsual}
        </button>
      )}
    </Sheet>
  );
}
