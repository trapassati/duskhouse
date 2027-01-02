/** On or off, for what takes effect at once. */
export function Switch({ label, on, disabled, onClick }: { label: string; on: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} className="grid h-14 w-16 shrink-0 place-items-center disabled:opacity-40">
      <span className={`flex h-7 w-12 items-center rounded-full p-0.5 ${on ? "bg-white" : "bg-[#100f3c]/50"}`}>
        <span className={`size-6 rounded-full transition-transform ${on ? "translate-x-5 bg-[#4b46c8]" : "bg-white/80"}`} />
      </span>
    </button>
  );
}
