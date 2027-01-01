import { useEffect, useRef, useState } from "react";
import type { Gate, GateKind } from "./gates";
import type { Strings } from "./i18n";
import { Sheet } from "./Sheet";

/** How long the drawing stays open after an impulse, which has no state. */
const PULSE = 3600;

const swing = "transform 0.9s cubic-bezier(0.3, 0.9, 0.3, 1)";
const slide = "transform 1.6s cubic-bezier(0.4, 0.1, 0.3, 1)";

function Driveway({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 200" className="block w-full rounded-[22px]">
      <path d="M0 0H320V200H0Z" fill="#6F7CCB" />
      <path d="M0 92L60 70L130 88L210 62L320 90V200H0Z" fill="#3D4A9C" />
      <path d="M0 118H320V200H0Z" fill="#283272" />
      <path d="M120 118H200L268 200H52Z" fill="#A7B1E4" />
      <g style={{ transform: open ? "translateX(-84px)" : "none", transition: slide }}>
        <path
          d="M118 124V90M128 124V90M138 124V90M148 124V90M158 124V90M168 124V90M178 124V90M188 124V90M198 124V90M116 96H202M116 120H202"
          stroke="#182133"
          strokeWidth="3"
          fill="none"
        />
      </g>
      <path d="M0 94H114V126H0ZM206 94H320V126H206Z" fill="#5661B2" />
      <circle cx="36" cy="82" r="30" fill="#1B2159" />
      <circle cx="286" cy="78" r="34" fill="#1B2159" />
      <circle cx="108" cy="89" r="5" fill="#FFD29A" />
      <circle cx="212" cy="89" r="5" fill="#FFD29A" />
    </svg>
  );
}

function Path({ open, pulse }: { open: boolean; pulse: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 200" className="block w-full rounded-[22px]">
      <path d="M0 0H320V200H0Z" fill="#6F7CCB" />
      <path d="M0 84L70 58L150 80L230 50L320 78V200H0Z" fill="#3D4A9C" />
      <path d="M0 138H320V200H0Z" fill="#283272" />
      <path d="M150 74L172 58L194 74V112H150Z" fill="#1B2159" />
      <path d="M165 86H178V112H165Z" fill="#FFD29A" />
      <path d="M164 112H180L196 156H124Z" fill="#A7B1E4" />
      <path d="M124 156H196L226 200H94Z" fill="#B7C0EC" />
      <circle cx="54" cy="52" r="30" fill="#1B2159" />
      <g
        style={{
          transformOrigin: "124px 156px",
          transform: open ? "scaleX(0.3) skewY(-14deg)" : "scaleX(1) skewY(0deg)",
          transition: swing,
        }}
      >
        <path
          d="M126 58H194V154H126ZM126 76H194M126 138H194M138 58V154M149 58V154M160 58V154M171 58V154M182 58V154"
          stroke="#10163F"
          strokeWidth="3.4"
          strokeLinejoin="round"
          fill="none"
        />
        <circle cx="187" cy="107" r="3.6" fill="#E3E8FB" />
      </g>
      <path d="M0 72H112V160H0ZM224 72H320V160H224Z" fill="#5661B2" />
      <path d="M108 50H124V160H108ZM196 50H228V160H196Z" fill="#7480CF" />
      <path d="M104 44H128V52H104ZM192 44H232V52H192Z" fill="#98A3E6" />
      <rect x="203" y="84" width="18" height="34" rx="4" fill="#10163F" />
      <circle cx="212" cy="93" r="3.4" fill="#8FA0EA" />
      <circle cx="212" cy="109" r="4" fill={pulse ? "#FFFFFF" : "#FFB45C"} />
      {pulse &&
        [0, 0.35].map((delay) => (
          <circle
            key={delay}
            cx="212"
            cy="109"
            r="5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="0.9"
            style={{ transformOrigin: "212px 109px", opacity: 0, animation: `wave 1s ease-out ${delay}s 2` }}
          />
        ))}
    </svg>
  );
}

type Sending = "sending" | "sent" | "failed" | null;

function GateControl({ gate, t, onGate }: { gate: Gate; t: Strings; onGate: (gate: Gate) => Promise<unknown> }) {
  const [sending, setSending] = useState<Sending>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      clearTimeout(timer.current);
    };
  }, []);

  const go = async () => {
    clearTimeout(timer.current);
    setSending("sending");
    let result: Sending = gate.state === null ? "sent" : null;
    try {
      await onGate(gate);
    } catch {
      result = "failed";
    }
    if (gone.current) return;
    setSending(result);
    if (result) timer.current = setTimeout(() => setSending(null), PULSE);
  };

  const pulse = sending === "sent";
  const open = pulse || gate.state === "open" || gate.state === "opening";
  const label = !gate.available
    ? t.unavailable
    : sending === "sending"
      ? t.sending
      : sending === "sent"
        ? t.sent
        : sending === "failed"
          ? t.notSent
          : gate.action
            ? t.gateDo[gate.action]
            : gate.state && t.gateIs[gate.state];
  // A second tap during an impulse would send another one.
  const busy = sending === "sending" || pulse;
  return (
    <div className="flex flex-col gap-3.5">
      {gate.kind === "car" ? <Driveway open={open} /> : <Path open={open} pulse={pulse} />}
      <button
        onClick={go}
        disabled={!gate.available || !gate.action || busy}
        className={`min-h-[62px] rounded-[20px] text-lg font-semibold ${pulse ? "bg-[#100f3c]/70" : "bg-white text-ink disabled:opacity-60"}`}
      >
        <span aria-live="polite">{label}</span>
      </button>
    </div>
  );
}

interface Props {
  gates: Gate[];
  kind: GateKind;
  onKind: (kind: GateKind) => void;
  t: Strings;
  onGate: (gate: Gate) => Promise<unknown>;
  onClose: () => void;
}

export function GateSheet({ gates, kind, onKind, t, onGate, onClose }: Props) {
  const gate = gates.find((gate) => gate.kind === kind) ?? gates[0];
  return (
    <Sheet
      title={gates.length > 1 ? t.gates : t.gate[gate.kind]}
      subtitle={gate.state ? t.gateIs[gate.state] : undefined}
      t={t}
      onClose={onClose}
    >
      {gates.length > 1 && (
        <div className="mb-3.5 grid grid-cols-2 gap-1 rounded-[18px] bg-[#100f3c]/34 p-1">
          {gates.map((other) => (
            <button
              key={other.kind}
              aria-pressed={other === gate}
              onClick={() => onKind(other.kind)}
              className={`min-h-12 rounded-[14px] px-2 text-base font-semibold ${other === gate ? "bg-white/24" : ""}`}
            >
              {t.gate[other.kind]}
            </button>
          ))}
        </div>
      )}
      <GateControl key={gate.id + gate.kind} gate={gate} t={t} onGate={onGate} />
    </Sheet>
  );
}
