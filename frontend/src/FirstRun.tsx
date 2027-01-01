import { useMemo, useState } from "react";
import { openersOf, saveGates, type GateKind } from "./gates";
import { HomeButton } from "./HomeButton";
import type { Strings } from "./i18n";
import { RoomSetup } from "./RoomSetup";
import type { OwnRooms } from "./rooms";
import { Sheet } from "./Sheet";
import type { Hass, PanelConfig } from "./types";

interface Props {
  hass: Hass;
  own: OwnRooms | null;
  config: PanelConfig;
  t: Strings;
  onKept: (own: OwnRooms) => void;
  onClose: () => void;
}

/** The entity of each gate, or "". */
type Chosen = Record<GateKind, string>;

const STEPS = 3;

/** The rooms, the gates and the home page, one after the other. Each can be skipped. */
export function FirstRun({ hass, own, config, t, onKept, onClose }: Props) {
  const [step, setStep] = useState(1);
  const before: Chosen = { car: config.gate ?? "", ped: config.pedestrian_gate ?? "" };
  const [chosen, setChosen] = useState(before);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Home Assistant gives the new gates only to a page that starts again, so they are saved last.
  const finish = async () => {
    const same = chosen.car === before.car && chosen.ped === before.ped;
    if (same || failed) return onClose();
    setBusy(true);
    try {
      await saveGates(hass, chosen.car || null, chosen.ped || null);
      onClose();
      location.reload();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  const label = t.step(step, STEPS);
  const next = () => setStep(step + 1);
  const gates = [config.gate, config.pedestrian_gate].filter((id) => id !== undefined);
  if (step === 1)
    return (
      <RoomSetup hass={hass} own={own} gates={gates} t={t} onKept={onKept} onClose={onClose} step={{ label, onNext: next }} />
    );
  if (step === 2)
    return <GateStep hass={hass} chosen={chosen} onChoose={setChosen} t={t} label={label} onNext={next} onClose={finish} />;
  return (
    <Sheet key="home" title={t.homeTitle} subtitle={label} t={t} onClose={finish}>
      <HomeButton hass={hass} t={t} />
      <p role="status" className="mt-3 px-1.5 text-[15px] font-semibold empty:hidden">
        {failed && t.gatesNotSaved}
      </p>
      <button disabled={busy} onClick={finish} className="mt-4 min-h-14 w-full rounded-[20px] bg-[#100f3c]/50 text-base font-semibold">
        {t.finish}
      </button>
    </Sheet>
  );
}

interface GateProps extends Pick<Props, "hass" | "t" | "onClose"> {
  chosen: Chosen;
  onChoose: (chosen: Chosen) => void;
  label: string;
  onNext: () => void;
}

function GateStep({ hass, chosen, onChoose, t, label, onNext, onClose }: GateProps) {
  // Read once: the list must not move under the finger.
  const openers = useMemo(() => openersOf(hass), []);
  const group = (title: string, likely: boolean) => (
    <optgroup label={title} className="bg-white text-ink">
      {openers
        .filter((opener) => opener.likely === likely)
        .map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
    </optgroup>
  );
  return (
    <Sheet key="gates" title={t.gates} subtitle={label} t={t} onClose={onClose}>
      <p className="px-1.5 text-[15px]">{t.gatesHint}</p>
      {(["car", "ped"] as const).map((kind) => (
        <label key={kind} className="mt-4 block">
          <span className="px-1.5 text-base font-semibold">{t.gate[kind]}</span>
          <select
            value={chosen[kind]}
            onChange={({ target }) => onChoose({ ...chosen, [kind]: target.value })}
            className="mt-2 h-14 w-full rounded-[20px] bg-[#100f3c]/50 px-4 text-base text-white"
          >
            <option value="" className="bg-white text-ink">
              {t.noGate}
            </option>
            {group(t.likelyGates, true)}
            {group(t.otherGates, false)}
          </select>
        </label>
      ))}
      <button
        onClick={onNext}
        className="mt-5 min-h-14 w-full rounded-[20px] bg-white text-base font-semibold text-ink"
      >
        {t.next}
      </button>
    </Sheet>
  );
}
