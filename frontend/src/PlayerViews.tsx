import { memo, useEffect, useRef, useState } from "react";
import { useWanted } from "./ClimateRows";
import { Columns } from "./Blocks";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { inUse, mainAction, nowOn, playerCall, type Player } from "./players";
import type { Call, Room } from "./rooms";
import { Sheet } from "./Sheet";

export const NOTE = "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M20 16a3 3 0 1 1-6 0a3 3 0 1 1 6 0";
const PLAY = "M8 5l11 7-11 7z";
const PAUSE = "M8 5v14M16 5v14";
const STOP = "M7 7h10v10H7z";
const PREVIOUS = "M18 6l-9 6 9 6zM6 6v12";
const NEXT = "M6 6l9 6-9 6zM18 6v12";
const POWER = "M12 4v8M7.5 7a7 7 0 1 0 9 0";
const SPEAKER = "M4 10v4h3l5 4V6l-5 4z";
const LOUD = `${SPEAKER}M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11`;
const MUTED = `${SPEAKER}M16 9.5l5 5M21 9.5l-5 5`;

/** How often the volume follows the finger. */
const PACE = 250;

function Cover({ player, size }: { player: Player; size: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <span className={`grid ${size} shrink-0 place-items-center overflow-hidden rounded-2xl bg-white/16`}>
      {player.picture && player.picture !== broken ? (
        <img src={player.picture} alt="" onError={() => setBroken(player.picture)} className="size-full object-cover" />
      ) : (
        <Icon path={NOTE} size={22} />
      )}
    </span>
  );
}

function MainButton({ player, t, onCall, className }: { player: Player; t: Strings; onCall: (calls: Call[]) => void; className: string }) {
  const action = mainAction(player);
  if (!action) return null;
  return (
    <button
      aria-label={`${t.playerDo[action]}, ${player.name}`}
      onClick={() => onCall([playerCall(player.id, action)])}
      className={`grid shrink-0 place-items-center rounded-full bg-white text-ink text-shadow-none ${className}`}
    >
      <Icon path={action === "media_play" ? PLAY : action === "media_pause" ? PAUSE : STOP} size={22} />
    </button>
  );
}

function Volume({ player, t, onCall }: { player: Player; t: Strings; onCall: (calls: Call[]) => void }) {
  const { id, name, volume, muted, can } = player;
  const [wanted, setWanted] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef(0);
  const shown = wanted ?? volume ?? 0;
  useEffect(() => {
    if (wanted === null) return;
    // While the finger moves, the answers of the player are late: they are not shown.
    const settle = setTimeout(() => setWanted(null), 2500);
    return () => clearTimeout(settle);
  }, [wanted]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (to: number) => {
    setWanted(to);
    clearTimeout(timer.current);
    const go = () => {
      last.current = Date.now();
      onCall([playerCall(id, "volume_set", { volume_level: to / 100 })]);
    };
    timer.current = setTimeout(go, Math.max(0, last.current + PACE - Date.now()));
  };
  const slider = can.volume && volume !== null;
  if (!slider && !can.steps && !can.mute) return null;
  const round = "grid size-11 shrink-0 place-items-center rounded-full";
  return (
    <div className="mt-2 flex items-center gap-2">
      {can.mute ? (
        <button
          aria-label={t.mute(name)}
          aria-pressed={muted}
          onClick={() => onCall([playerCall(id, "volume_mute", { is_volume_muted: !muted })])}
          className={`${round} ${muted ? "bg-white text-ink" : ""}`}
        >
          <Icon path={muted ? MUTED : LOUD} />
        </button>
      ) : (
        <span className={round}>
          <Icon path={LOUD} />
        </span>
      )}
      {slider ? (
        <>
          <input
            type="range"
            min={0}
            max={100}
            value={shown}
            aria-label={t.volumeOf(name)}
            onChange={({ target }) => change(Number(target.value))}
            className="h-11 min-w-0 flex-1 cursor-pointer accent-white"
          />
          <span className="w-11 shrink-0 text-right text-[15px]">{shown}%</span>
        </>
      ) : (
        can.steps && (
          <>
            <button aria-label={t.lower(t.volumeOf(name))} onClick={() => onCall([playerCall(id, "volume_down")])} className={`${round} bg-white/16`}>
              <Icon path="M5 12h14" />
            </button>
            <button aria-label={t.raise(t.volumeOf(name))} onClick={() => onCall([playerCall(id, "volume_up")])} className={`${round} bg-white/16`}>
              <Icon path="M5 12h14M12 5v14" />
            </button>
          </>
        )
      )}
    </div>
  );
}

interface CardProps {
  player: Player;
  /** Its room, where the card is not already in it. */
  place?: string;
  t: Strings;
  onCall: (calls: Call[]) => void;
  onVisit: (path: string) => void;
}

/** A player with what it can do, and nothing that it cannot. */
export function PlayerCard({ player, place, t, onCall, onVisit }: CardProps) {
  const { id, name, available, sources, can } = player;
  const [on, setOn] = useWanted(player.on);
  const [source, setSource] = useWanted(player.source);
  const does = (service: string, data?: Record<string, unknown>) => onCall([playerCall(id, service, data)]);
  const moves = on && (can.previous || can.next || mainAction(player));
  const round = "grid size-12 place-items-center rounded-full disabled:opacity-40";
  return (
    <section aria-label={name} className="rounded-[20px] bg-white/12 p-3">
      <div className="flex items-center gap-3">
        <Cover player={player} size="size-14" />
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p className="text-base font-semibold">{place ? `${name}, ${place}` : name}</p>
          <p className="text-[15px]">{!available ? t.unavailable : on && player.on ? nowOn(player) : on ? "" : t.climateOff}</p>
        </div>
        {available && (on ? can.turnOff : can.turnOn) && (
          <button
            role="switch"
            aria-checked={on}
            aria-label={name}
            onClick={() => {
              setOn(!on);
              does(on ? "turn_off" : "turn_on");
            }}
            className={`grid size-12 shrink-0 place-items-center rounded-full ${on ? "bg-white text-ink" : "bg-[#100f3c]/50"}`}
          >
            <Icon path={POWER} />
          </button>
        )}
      </div>
      {moves && (
        <div className="mt-2 flex items-center justify-center gap-5">
          {can.previous && (
            <button aria-label={t.previousTrack} onClick={() => does("media_previous_track")} className={round}>
              <Icon path={PREVIOUS} />
            </button>
          )}
          <MainButton player={player} t={t} onCall={onCall} className="size-14" />
          {can.next && (
            <button aria-label={t.nextTrack} onClick={() => does("media_next_track")} className={round}>
              <Icon path={NEXT} />
            </button>
          )}
        </div>
      )}
      {on && <Volume player={player} t={t} onCall={onCall} />}
      {on && sources.length > 1 && (
        <label className="mt-2 flex items-center gap-3 pl-1.5">
          <span className="text-[15px]">{t.source}</span>
          <select
            value={source ?? ""}
            onChange={({ target }) => {
              setSource(target.value);
              does("select_source", { source: target.value });
            }}
            className="h-12 min-w-0 flex-1 rounded-2xl bg-[#100f3c]/50 px-3 text-base text-white"
          >
            {(source === null || !sources.includes(source)) && (
              <option value={source ?? ""} className="bg-white text-ink">
                {source ?? t.noSource}
              </option>
            )}
            {sources.map((name) => (
              <option key={name} value={name} className="bg-white text-ink">
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {on && can.browse && (
        <button
          onClick={() => onVisit(`/media-browser/${id}`)}
          className="mt-2 flex min-h-11 items-center gap-2 pl-1.5 text-[15px] font-semibold"
        >
          {t.browseMedia}
          <Icon path="M8 16L17 7M9 7h8v8" size={18} />
        </button>
      )}
    </section>
  );
}

interface NowProps {
  rooms: Room[];
  t: Strings;
  onCall: (calls: Call[]) => void;
  onOpen: () => void;
}

/** What plays at home, above the rooms. Nothing when all is silent. */
export const NowPlaying = memo(function NowPlaying({ rooms, t, onCall, onOpen }: NowProps) {
  const [player, ...others] = inUse(rooms.flatMap(({ players }) => players));
  if (!player) return null;
  const place = rooms.find(({ players }) => players.includes(player))?.name || player.name;
  return (
    <section aria-label={t.music} className="relative flex items-center gap-3 rounded-[24px] border border-white/24 bg-white/14 p-2 pr-3">
      <button aria-label={t.openMusic} onClick={onOpen} className="absolute inset-0 rounded-[24px]" />
      <Cover player={player} size="size-12" />
      <div className="pointer-events-none min-w-0 flex-1">
        <p className="truncate text-base font-medium">{nowOn(player)}</p>
        <p className="truncate text-[15px]">{others.length ? t.placeAndOthers(place, others.length) : place}</p>
      </div>
      <MainButton player={player} t={t} onCall={onCall} className="relative size-11" />
    </section>
  );
});

interface SheetProps extends Omit<CardProps, "player" | "place"> {
  rooms: Room[];
  onClose: () => void;
}

export function MusicSheet({ rooms, t, onClose, ...rest }: SheetProps) {
  const blocks = rooms.flatMap(({ name, players }) =>
    players.map((player) => ({ key: player.id, height: 250, content: <PlayerCard player={player} place={name} t={t} {...rest} /> })),
  );
  const columns = Math.min(useMost(), blocks.length);
  return (
    <Sheet title={t.music} t={t} onClose={onClose} columns={columns}>
      <Columns blocks={blocks} columns={columns} />
    </Sheet>
  );
}
