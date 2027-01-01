import { useEffect, useState } from "react";
import { knowsCode, setAlarm, type Alarm, type ArmMode } from "./alarms";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

export const SHIELD = "M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V6z";
const LOCKED = `${SHIELD}M8.8 12l2.3 2.3 4.2-4.6`;
export const shieldOf = ({ state }: Alarm): string => (state === "disarmed" || state === null ? SHIELD : LOCKED);
export const alarmSays = ({ state }: Alarm, t: Strings): string => (state ? t.alarmIs[state] : t.unavailable);

interface Props {
  alarms: Alarm[];
  getHass: () => Hass;
  t: Strings;
  onClose: () => void;
}

export function AlarmSheet({ alarms, getHass, t, onClose }: Props) {
  return (
    <Sheet title={alarms.length === 1 ? alarms[0].name : t.alarm} t={t} onClose={onClose}>
      <div className="flex flex-col gap-6">
        {alarms.map((alarm) => (
          <AlarmPanel key={alarm.id} alarm={alarm} named={alarms.length > 1} getHass={getHass} t={t} />
        ))}
      </div>
    </Sheet>
  );
}

function AlarmPanel({ alarm, named, getHass, t }: { alarm: Alarm; named: boolean; getHass: () => Hass; t: Strings }) {
  const { id, name, state, modes } = alarm;
  const [code, setCode] = useState("");
  const [known, setKnown] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    void knowsCode(getHass(), id).then((known) => !gone && setKnown(known));
    return () => {
      gone = true;
    };
  }, [id]);

  const disarmed = state === "disarmed";
  const asks = state !== null && known === false && alarm.code !== null && (!disarmed || alarm.codeToArm);
  const act = async (to: ArmMode | "disarm") => {
    setBusy(true);
    setFailed(false);
    try {
      await setAlarm(getHass(), id, to, asks ? code : "");
    } catch {
      setFailed(true);
    }
    setCode("");
    setBusy(false);
  };
  const ready = !busy && known !== undefined && (!asks || code !== "");
  const main = "min-h-14 rounded-[20px] bg-white px-3 text-base font-semibold text-ink disabled:opacity-50";
  const key = "min-h-13 rounded-[18px] bg-white/16 text-xl font-semibold active:bg-white/30";
  return (
    <section aria-label={name}>
      {named && <h2 className="mb-2 px-1.5 text-base font-semibold">{name}</h2>}
      <p role="status" className="flex items-center gap-3 px-1.5 text-xl font-semibold">
        <Icon path={shieldOf(alarm)} size={28} />
        {alarmSays(alarm, t)}
      </p>
      <p role="alert" className="mt-2 px-1.5 text-[15px] font-semibold empty:hidden">
        {failed && (asks ? t.alarmRefusedCode : t.alarmRefused)}
      </p>
      {asks && (
        <div className="mt-4">
          <input
            type="password"
            // The keys below take the place of the keyboard of the phone.
            inputMode={alarm.code === "number" ? "none" : "text"}
            autoComplete="off"
            aria-label={t.alarmCode}
            placeholder={t.alarmCode}
            value={code}
            onChange={({ target }) => setCode(alarm.code === "number" ? target.value.replace(/\D/g, "") : target.value)}
            onKeyDown={(event) => event.key === "Enter" && !disarmed && ready && act("disarm")}
            className="h-13 w-full rounded-[18px] bg-[#100f3c]/50 px-4 text-center text-xl text-white placeholder:text-base placeholder:text-white/80"
          />
          {alarm.code === "number" && (
            <div className="mt-2 grid grid-cols-3 gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                <button key={digit} onClick={() => setCode((before) => before + digit)} className={key}>
                  {digit}
                </button>
              ))}
              <span />
              <button onClick={() => setCode((before) => before + 0)} className={key}>
                0
              </button>
              <button aria-label={t.eraseDigit} disabled={!code} onClick={() => setCode((before) => before.slice(0, -1))} className={`${key} grid place-items-center disabled:opacity-40`}>
                <Icon path="M9 6h11v12H9l-5-6zM12 9.5l5 5M17 9.5l-5 5" />
              </button>
            </div>
          )}
        </div>
      )}
      {state !== null && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {disarmed ? (
            modes.map((mode) => (
              <button key={mode} disabled={!ready} onClick={() => act(mode)} className={`${main} last:odd:col-span-2`}>
                {t.armTo[mode]}
              </button>
            ))
          ) : (
            <button disabled={!ready} onClick={() => act("disarm")} className={`${main} col-span-2`}>
              {t.disarm}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
