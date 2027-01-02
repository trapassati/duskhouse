import { useEffect, useMemo, useState } from "react";
import { saveRooms, undoRooms } from "./areas";
import { likelySwitches, plain, readDashboards, roomsFrom, type Dashboard } from "./dashboard";
import type { Strings } from "./i18n";
import { canBePlug, guessKind, kindOf, type OnOffKind } from "./plugs";
import { isSwitch, placeable, roomOf, type OwnRooms } from "./rooms";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

const HIDDEN = "hidden";
const NEW = "new";

interface Props {
  hass: Hass;
  own: OwnRooms | null;
  /** Devices that open something: never a light. */
  gates: string[];
  t: Strings;
  onKept: (own: OwnRooms) => void;
  onClose: () => void;
  /** Present in the first run, where this is one step. */
  step?: { label: string; onNext: () => void };
}

/** Puts every device in its room, starting from what a dashboard says. */
export function RoomSetup({ hass, own, gates, t, onKept, onClose, step }: Props) {
  const devices = useMemo(
    () =>
      placeable(hass)
        .filter(({ entity_id }) => !gates.includes(entity_id))
        .map(({ entity_id: id, attributes }) => ({ id, name: String(attributes.friendly_name ?? id) })),
    // Read once: the list must not move under the finger.
    [],
  );
  const [dashboards, setDashboards] = useState<Dashboard[] | null>(null);
  const [newRooms, setNewRooms] = useState<Record<string, { name: string }>>({});
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(devices.map(({ id }): [string, string | null] => [id, roomOf(hass, own, id)])),
  );
  const [kinds, setKinds] = useState<Record<string, OnOffKind>>(own?.kinds ?? {});
  const wasKind = (id: string) => kindOf(hass.states[id] ?? { entity_id: id, state: "", attributes: {} }, own?.kinds);
  const isKind = (id: string) => kindOf(hass.states[id] ?? { entity_id: id, state: "", attributes: {} }, kinds);
  /** The device whose new room is being named. */
  const [naming, setNaming] = useState<{ id: string; name: string } | null>(null);
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);

  const nameOf = (room: string) => hass.areas[room]?.name ?? newRooms[room]?.name ?? "";
  const nowIn = (room: string | null) => (room === null ? t.notShown : nameOf(room) || t.noRoom);
  const titleOf = (dashboard: Dashboard) => dashboard.title ?? t.mainDashboard;
  const readFrom = (dashboard: Dashboard, onlySwitches = false): number => {
    const ids = devices.map(({ id }) => id);
    const switches = likelySwitches(hass, ids);
    const readable = onlySwitches ? switches : [...ids.filter((id) => !isSwitch(id)), ...switches];
    const found = roomsFrom(dashboard.config, readable, hass);
    const count = Object.keys(found.entities).length;
    setNewRooms((before) => ({ ...before, ...found.rooms }));
    // What was hidden on purpose stays hidden.
    setDraft((before) => ({
      ...before,
      ...Object.fromEntries(Object.entries(found.entities).filter(([id]) => isSwitch(id) || before[id] !== null)),
    }));
    setMessage(count ? t.foundIn(count, titleOf(dashboard)) : t.foundNone(titleOf(dashboard)));
    return count;
  };

  useEffect(() => {
    let gone = false;
    readDashboards(hass).then((read) => {
      if (gone) return;
      setDashboards(read);
      // Who set the rooms before switches could be lights has not been asked about those.
      if (own?.lights) return;
      if (own) read.some((dashboard) => readFrom(dashboard, true));
      else if (!read.length) setMessage(t.noDashboard);
      // The first dashboard that knows the rooms makes the proposal.
      else if (!read.some((dashboard) => readFrom(dashboard))) setMessage(t.noDashboard);
    });
    return () => {
      gone = true;
    };
  }, []);

  const addRoom = () => {
    const name = naming?.name.trim();
    if (!naming || !name) return;
    const same = choices.find((choice) => plain(choice.name) === plain(name));
    const room = same?.id ?? `room:${plain(name)}`;
    if (!same) setNewRooms((before) => ({ ...before, [room]: { name } }));
    setDraft((before) => ({ ...before, [naming.id]: room }));
    setNaming(null);
  };
  const changed = devices.filter(({ id }) => draft[id] !== roomOf(hass, own, id) || (draft[id] !== null && isKind(id) !== wasKind(id))).length;
  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
      (step?.onNext ?? onClose)();
    } catch {
      setMessage(t.roomsNotSaved);
      setBusy(false);
    }
  };

  const choices = [...Object.keys(hass.areas), ...Object.keys(newRooms)]
    .map((id) => ({ id, name: nameOf(id) }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const sorted = devices
    .map((device) => ({ ...device, room: draft[device.id] }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const groups = [
    ...choices.map(({ id, name }) => ({ key: id as string | null, name })),
    { key: "", name: t.noRoom },
    { key: null, name: t.notShown },
  ]
    .map((group) => ({ ...group, devices: sorted.filter(({ room }) => room === group.key) }))
    .filter((group) => group.devices.length > 0);

  const secondary = "min-h-13 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base font-semibold disabled:opacity-50";
  return (
    <Sheet title={t.roomSetup} subtitle={step?.label} t={t} onClose={onClose}>
      <p className="px-1.5 text-[15px]">{devices.length ? t.roomSetupHint : t.noRooms}</p>
      <p role="status" className="mt-3 px-1.5 text-[15px] font-semibold">
        {devices.length > 0 && (message ?? (dashboards ? "" : t.reading))}
      </p>
      {dashboards && dashboards.length > 0 && (own || dashboards.length > 1) && (
        <div className="mt-3 flex flex-col gap-2">
          {dashboards.map((dashboard) => (
            <button key={dashboard.path} className={secondary} onClick={() => readFrom(dashboard)}>
              {t.readFrom(titleOf(dashboard))}
            </button>
          ))}
        </div>
      )}
      {groups.map((group) => {
        // Those not shown are many where there are switches: they stay folded.
        const folded = group.key === null;
        const Group = folded ? "details" : "section";
        const Title = folded ? "summary" : "h2";
        return (
        <Group key={group.key ?? HIDDEN} aria-label={group.name}>
          <Title className="mt-5 mb-2 min-h-6 px-1.5 text-base font-semibold">
            {folded ? t.notShownCount(group.devices.length) : group.name}
          </Title>
          <ul className="flex flex-col gap-2">
            {group.devices.map(({ id, name, room }) => (
              <li key={id} className="flex min-h-14 flex-wrap items-center gap-3 rounded-[20px] bg-white/12 py-1.5 pr-1.5 pl-4">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="block text-base font-medium">{name}</span>
                  {room !== roomOf(hass, own, id) && (
                    <span className="block text-sm">{t.roomWas(nowIn(roomOf(hass, own, id)))}</span>
                  )}
                </span>
                <select
                  aria-label={t.roomFor(name)}
                  value={naming?.id === id ? NEW : (room ?? HIDDEN)}
                  onChange={({ target: { value } }) => {
                    setNaming(value === NEW ? { id, name: "" } : null);
                    if (value !== NEW) setDraft((before) => ({ ...before, [id]: value === HIDDEN ? null : value }));
                  }}
                  className="h-11 w-36 shrink-0 rounded-2xl bg-[#100f3c]/50 px-3 text-base text-white"
                >
                  {choices.map((choice) => (
                    <option key={choice.id} value={choice.id} className="bg-white text-ink">
                      {choice.name}
                    </option>
                  ))}
                  <option value="" className="bg-white text-ink">
                    {t.noRoom}
                  </option>
                  <option value={HIDDEN} className="bg-white text-ink">
                    {t.notShown}
                  </option>
                  <option value={NEW} className="bg-white text-ink">
                    {t.newRoom}
                  </option>
                </select>
                {room !== null && hass.states[id] && canBePlug(hass.states[id]) && (
                  <label className="flex w-full items-center gap-3 text-[15px]">
                    <span className="min-w-0 flex-1">{t.shownAs}</span>
                    <select
                      aria-label={t.shownAsOf(name)}
                      value={isKind(id)}
                      onChange={({ target: { value } }) =>
                        setKinds(({ [id]: _, ...others }) =>
                          value === guessKind(hass.states[id]) ? others : { ...others, [id]: value as OnOffKind },
                        )
                      }
                      className="h-11 w-36 shrink-0 rounded-2xl bg-[#100f3c]/50 px-3 text-base text-white"
                    >
                      {(["light", "plug"] as const).map((kind) => (
                        <option key={kind} value={kind} className="bg-white text-ink">
                          {t.onOffKinds[kind]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {naming?.id === id && (
                  <form
                    className="flex w-full gap-2 pb-1"
                    onSubmit={(event) => {
                      event.preventDefault();
                      addRoom();
                    }}
                  >
                    <input
                      autoFocus
                      aria-label={t.newRoomName}
                      placeholder={t.newRoomName}
                      value={naming.name}
                      onChange={({ target }) => setNaming({ id, name: target.value })}
                      className="h-11 min-w-0 flex-1 rounded-2xl bg-white px-3 text-base text-ink placeholder:text-ink/60"
                    />
                    <button disabled={!naming.name.trim()} className="min-h-11 rounded-2xl bg-[#100f3c]/50 px-4 text-[15px] font-semibold disabled:opacity-50">
                      {t.addRoom}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </Group>
        );
      })}
      <div className="sticky bottom-0 mt-5 flex gap-2">
        <button
          disabled={busy || !dashboards || (changed === 0 && !step)}
          onClick={() =>
            changed === 0 ? step?.onNext() : attempt(() => saveRooms(hass, own, draft, newRooms, onKept, kinds))
          }
          className="min-h-14 flex-1 rounded-[20px] bg-white text-base font-semibold text-ink shadow-lg disabled:bg-white/60"
        >
          {changed === 0 && step ? t.next : t.saveRooms(changed)}
        </button>
        {step && changed > 0 && (
          <button disabled={busy} onClick={step.onNext} className="min-h-14 rounded-[20px] bg-[#1c1a5c] px-6 text-base font-semibold shadow-lg">
            {t.skip}
          </button>
        )}
      </div>
      {own?.undo && (
        <button
          disabled={busy}
          className={`mt-2 ${secondary}`}
          onClick={() => attempt(() => undoRooms(hass, own, onKept))}
        >
          {t.undoRooms}
        </button>
      )}
    </Sheet>
  );
}
