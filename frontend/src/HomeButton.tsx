import { useEffect, useState } from "react";
import { isHomePage, setHomePage } from "./homepage";
import type { Strings } from "./i18n";
import type { Hass } from "./types";

/** Makes Duskhouse the page that Home Assistant opens, or stops it. */
export function HomeButton({ hass, t }: { hass: Hass; t: Strings }) {
  const [home, setHome] = useState<boolean | null>(null);
  const [message, setMessage] = useState(t.homeHint);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    isHomePage(hass).then(
      (on) => {
        setHome(on);
        if (on) setMessage(t.homeDone);
      },
      () => setHome(false),
    );
    // Read once, when the panel opens: `hass` changes at every state change.
  }, []);

  const toggleHome = async () => {
    setBusy(true);
    try {
      await setHomePage(hass, !home);
      setHome(!home);
      setMessage(home ? t.homeHint : t.homeDone);
    } catch {
      setMessage(t.homeError);
    }
    setBusy(false);
  };

  return (
    <>
      <button
        onClick={toggleHome}
        disabled={busy || home === null}
        className={`min-h-14 w-full rounded-[20px] text-base font-semibold disabled:opacity-60 ${home ? "bg-[#100f3c]/70" : "bg-white text-ink"}`}
      >
        {home ? t.dropHome : t.useHome}
      </button>
      <p role="status" className="mt-3 px-1.5 text-[15px]">
        {message}
      </p>
    </>
  );
}
