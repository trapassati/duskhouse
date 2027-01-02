import { useEffect, useRef, useState } from "react";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { loadPhones, savePhone, TOPICS, tryPhone, type Phone, type Topic } from "./notifications";
import { toggled } from "./prefs";
import { Sheet } from "./Sheet";
import type { Hass } from "./types";

interface Props {
  getHass: () => Hass;
  t: Strings;
  onClose: () => void;
}

/** Which alerts reach which phone, also with Duskhouse closed. */
export function NotificationsSheet({ getHass, t, onClose }: Props) {
  const [phones, setPhones] = useState<Phone[] | null>(null);
  const [failed, setFailed] = useState<"load" | "save" | null>(null);
  const [tried, setTried] = useState<{ id: string; how: "sending" | "sent" | "lost" } | null>(null);
  const shown = useRef<Phone[]>([]);
  const show = (next: Phone[]) => {
    shown.current = next;
    setPhones(next);
  };
  const wide = useMost() > 1;

  useEffect(() => {
    let gone = false;
    loadPhones(getHass()).then(
      (found) => !gone && show(found),
      () => !gone && setFailed("load"),
    );
    return () => {
      gone = true;
    };
  }, [getHass]);

  const choose = async (id: string, topic: Topic) => {
    const flip = (phone: Phone) => (phone.id === id ? { ...phone, groups: toggled(phone.groups, topic) } : phone);
    show(shown.current.map(flip));
    setFailed(null);
    try {
      await savePhone(getHass(), id, shown.current.find((phone) => phone.id === id)!.groups);
    } catch {
      // Shows what Home Assistant really kept.
      await loadPhones(getHass()).then(show, () => show(shown.current.map(flip)));
      setFailed("save");
    }
  };
  const attempt = (id: string) => {
    setTried({ id, how: "sending" });
    const says = (how: "sent" | "lost") => () => setTried((now) => (now?.id === id ? { id, how } : now));
    tryPhone(getHass(), id).then(says("sent"), says("lost"));
  };

  return (
    <Sheet title={t.notifications} t={t} onClose={onClose} columns={2}>
      <p className="px-1.5 text-[15px]">{t.notificationsHint}</p>
      {failed && (
        <p role="alert" className="mt-3 px-1.5 text-[15px] font-semibold">
          {failed === "load" ? t.notificationsNotFound : t.alertNotSaved}
        </p>
      )}
      {phones?.length === 0 && <p className="mt-4 px-1.5 text-base font-semibold">{t.noPhones}</p>}
      <ul className={`mt-4 grid gap-2.5 empty:hidden ${wide ? "grid-cols-2" : ""}`}>
        {phones?.map(({ id, name, groups }) => (
          <li key={id} className="rounded-[20px] bg-white/12 p-3.5">
            <h2 className="text-base font-semibold [overflow-wrap:anywhere]">{name}</h2>
            <div role="group" aria-label={name} className="mt-3 flex flex-wrap gap-2">
              {TOPICS.map((topic) => (
                <button
                  key={topic}
                  aria-pressed={groups.includes(topic)}
                  onClick={() => choose(id, topic)}
                  className={`min-h-11 rounded-2xl px-3.5 text-[15px] font-semibold ${groups.includes(topic) ? "bg-white text-ink" : "bg-white/18"}`}
                >
                  {t.topic[topic]}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <button
                onClick={() => attempt(id)}
                disabled={tried?.id === id && tried.how === "sending"}
                aria-label={t.tryPhone(name)}
                className="min-h-11 rounded-2xl bg-[#100f3c]/50 px-4 text-[15px] font-semibold disabled:opacity-60"
              >
                {t.sendTry}
              </button>
              <span role="status" className="text-[15px]">
                {tried?.id === id && tried.how !== "sending" && (tried.how === "sent" ? t.trySent : t.tryLost)}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <ul className="mt-5 flex flex-col gap-2 px-1.5 text-[15px]">
        {TOPICS.map((topic) => (
          <li key={topic}>
            <b className="font-semibold">{t.topic[topic]}</b>: {t.topicSays[topic]}
          </li>
        ))}
      </ul>
      <p className="mt-4 px-1.5 text-[15px]">{t.nightHint}</p>
    </Sheet>
  );
}
