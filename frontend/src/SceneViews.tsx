import { memo, useRef, useState } from "react";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { roomName } from "./RoomCards";
import type { Room } from "./rooms";
import { defaultWant, modesOf, SCENES, wantOf, type Device, type SceneConfig, type SceneKind } from "./scenes";
import { Sheet } from "./Sheet";

const ICONS: Record<SceneKind, string> = {
  night: "M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z",
  away: "M11 4H5v16h6M15 8l4 4-4 4M19 12h-9",
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5M9 14.5l2.2 2.2L15 12.8",
};
const SPARK = "M12 4v4M12 16v4M4 12h4M16 12h4M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2";

interface ButtonsProps {
  kinds: SceneKind[];
  /** Those of Home Assistant. */
  others: { id: string; name: string }[];
  t: Strings;
  onScene: (scene: SceneKind | { id: string; name: string }) => void;
}

/** One button for each scene, above the rooms. */
export const SceneButtons = memo(function SceneButtons({ kinds, others, t, onScene }: ButtonsProps) {
  const button = (key: string, icon: string, name: string, onClick: () => void) => (
    <button
      key={key}
      onClick={onClick}
      className="flex h-16 min-w-0 flex-[1_1_104px] flex-col items-center justify-center gap-1 rounded-[20px] border border-white/24 bg-white/14 px-2 text-[15px] font-medium transition-transform active:scale-95 @min-[600px]:h-13 @min-[600px]:max-w-[220px] @min-[600px]:flex-row @min-[600px]:gap-2.5"
    >
      <Icon path={icon} size={22} />
      <span className="max-w-full truncate">{name}</span>
    </button>
  );
  if (kinds.length + others.length === 0) return null;
  return (
    <section aria-label={t.scenes} className="mb-5 flex flex-wrap gap-2.5">
      {kinds.map((kind) => button(kind, ICONS[kind], t.scene[kind], () => onScene(kind)))}
      {others.map((scene) => button(scene.id, SPARK, scene.name, () => onScene(scene)))}
    </section>
  );
});

export interface Notice {
  text: string;
  onUndo?: () => void;
}

/** What a scene has just done, above the bar. */
export function Toast({ notice, t }: { notice: Notice | null; t: Strings }) {
  return (
    <div role="status" className="pointer-events-none absolute inset-x-3 bottom-[calc(var(--bottom)+92px)] z-20 flex justify-center">
      {notice && (
        <div
          className="pointer-events-auto flex min-h-14 max-w-[480px] items-center gap-3 rounded-[20px] bg-white py-1.5 pr-2 pl-5 text-[15px] font-medium text-ink shadow-lg"
          style={{ animation: "rise 0.25s cubic-bezier(0.2, 0.8, 0.2, 1)" }}
        >
          <span className="min-w-0 py-1 pr-2 [overflow-wrap:anywhere]">{notice.text}</span>
          {notice.onUndo && (
            <button onClick={notice.onUndo} className="min-h-11 shrink-0 rounded-2xl bg-ink/10 px-4 font-semibold">
              {t.undo}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface SetupProps {
  config: SceneConfig;
  rooms: Room[];
  /** All the scenes and scripts of Home Assistant. */
  others: { id: string; name: string }[];
  t: Strings;
  /** Fails when Home Assistant does not save. */
  onSave: (config: SceneConfig) => Promise<unknown>;
  onClose: () => void;
}

/** Which scenes to show, and what each does with every device. Every choice is saved at once. */
export function SceneSetup({ config: saved, rooms, others, t, onSave, onClose }: SetupProps) {
  const [config, setConfig] = useState(saved);
  const [kind, setKind] = useState<SceneKind | null>(null);
  const [failed, setFailed] = useState(false);
  // Saves follow one another, so that the last choice is the one that stays.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const save = (next: SceneConfig) => {
    setConfig(next);
    saving.current = saving.current.then(() => onSave(next)).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };
  const failure = failed && (
    <p role="alert" className="mb-3 px-1.5 text-[15px] font-semibold">
      {t.scenesNotSaved}
    </p>
  );

  if (kind) {
    const choose = (device: Device, want: string) => {
      const wants = { ...config.wants?.[kind] };
      if (want === defaultWant(kind, device)) delete wants[device.id];
      else wants[device.id] = want;
      save({ ...config, wants: { ...config.wants, [kind]: wants } });
    };
    const row = (device: Device) => {
      const want = wantOf(config, kind, device);
      const choices =
        "dims" in device
          ? [
              ["leave", t.sceneLeave],
              ["off", t.sceneOff],
              ["on", t.sceneOn],
            ]
          : device.kind === "player"
            ? [["leave", t.sceneLeave], ...(device.can.turnOff ? [["off", t.sceneOff]] : [])]
            : [
              ["leave", t.sceneLeave],
              ...modesOf(device).all.map(({ id, name }) => [
                `mode:${id}`,
                (device.kind === "ventilation" && t.ventilationModes[id]) || name,
              ]),
            ];
      if (choices.length === 1) return null;
      return (
        <label key={device.id} className="grid grid-cols-[1fr_150px] items-center gap-3 pl-1.5">
          <span className="min-w-0 text-base [overflow-wrap:anywhere]">{device.name}</span>
          <select
            value={choices.some(([id]) => id === want) ? want : "leave"}
            onChange={({ target }) => choose(device, target.value)}
            className="h-12 w-full rounded-2xl bg-[#100f3c]/50 px-3 text-base text-white"
          >
            {choices.map(([id, name]) => (
              <option key={id} value={id} className="bg-white text-ink">
                {name}
              </option>
            ))}
          </select>
        </label>
      );
    };
    return (
      <Sheet key={kind} title={t.scene[kind]} t={t} onClose={onClose}>
        {failure}
        <p className="px-1.5 text-[15px]">{t.sceneHint}</p>
        {rooms.map((room) => {
          const rows = [...room.lights, ...room.climates, ...room.players].map(row).filter(Boolean);
          return (
            rows.length > 0 && (
              <section key={room.id}>
                <h2 className="mt-5 mb-2 px-1.5 text-base font-semibold">{roomName(room, t)}</h2>
                <div className="flex flex-col gap-2">{rows}</div>
              </section>
            )
          );
        })}
        <button onClick={() => setKind(null)} className="mt-5 min-h-13 w-full rounded-[20px] bg-white text-base font-semibold text-ink">
          {t.allScenes}
        </button>
      </Sheet>
    );
  }

  const toggle = <T extends string>(list: T[] = [], id: T) =>
    list.includes(id) ? list.filter((other) => other !== id) : [...list, id];
  const show = (name: string, on: boolean, onClick: () => void) => (
    <button
      role="switch"
      aria-checked={on}
      aria-label={t.showScene(name)}
      onClick={onClick}
      className="grid h-14 w-16 shrink-0 place-items-center"
    >
      <span className={`flex h-7 w-12 items-center rounded-full p-0.5 ${on ? "bg-white" : "bg-[#100f3c]/50"}`}>
        <span className={`size-6 rounded-full transition-transform ${on ? "translate-x-5 bg-[#4b46c8]" : "bg-white/80"}`} />
      </span>
    </button>
  );
  return (
    <Sheet key="all" title={t.scenes} t={t} onClose={onClose}>
      {failure}
      <p className="mb-3 px-1.5 text-[15px]">{t.scenesHint}</p>
      <ul className="flex flex-col gap-2">
        {SCENES.map((kind) => (
          <li key={kind} className="flex items-center rounded-[20px] bg-white/12">
            <button onClick={() => setKind(kind)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 pl-4 text-left text-base font-semibold">
              <Icon path={ICONS[kind]} size={22} />
              <span className="min-w-0 flex-1">{t.scene[kind]}</span>
              <Icon path="M9 6l6 6-6 6" size={16} />
            </button>
            {show(t.scene[kind], !config.hidden?.includes(kind), () => save({ ...config, hidden: toggle(config.hidden, kind) }))}
          </li>
        ))}
      </ul>
      <h2 className="mt-6 mb-1 px-1.5 text-base font-semibold">{t.haScenes}</h2>
      {others.length === 0 && <p className="px-1.5 text-[15px]">{t.noHaScenes}</p>}
      <ul className="flex flex-col">
        {others.map(({ id, name }) => (
          <li key={id} className="flex items-center gap-3 pl-1.5">
            <span className="min-w-0 flex-1 text-base [overflow-wrap:anywhere]">{name}</span>
            {show(name, !!config.entities?.includes(id), () => save({ ...config, entities: toggle(config.entities, id) }))}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
