import { useEffect, useRef, type ReactNode } from "react";
import { useMost } from "./columns";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";

interface Props {
  title: string;
  subtitle?: string;
  t: Strings;
  onClose: () => void;
  /** Another width on large screens, for pictures. */
  width?: string;
  /** How many columns it has on large screens, where it is as wide as they need. */
  columns?: number;
  /** What goes beside the title, where there is room. */
  action?: ReactNode;
  children: ReactNode;
}

const MIDDLE = ["", "w-[424px]", "w-[min(780px,100%-40px)]", "w-[min(1120px,100%-40px)]"];

/** A panel over the page: from the bottom on phones, a window in the middle elsewhere. */
export function Sheet({ title, subtitle, t, onClose, width, columns = 1, action, children }: Props) {
  const most = useMost();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  return (
    <div className="absolute inset-0 z-10">
      <div className="absolute inset-0 bg-[#14124a]/40" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        className={`absolute right-2 bottom-[calc(var(--bottom)+88px)] left-2 max-h-[calc(100%-var(--top)-var(--bottom)-112px)] overflow-y-auto overscroll-contain rounded-[28px] border border-white/25 p-4 outline-none ${
          !most ? "" : width ? "mx-auto" : `mx-auto ${MIDDLE[Math.max(1, Math.min(columns, most))]}`
        }`}
        style={{
          width: most ? width : undefined,
          background: "linear-gradient(165deg, rgba(62, 84, 190, 0.96), rgba(92, 56, 178, 0.96))",
          animation: "rise 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        <div className="mb-3 flex items-center justify-between gap-2 pl-1.5">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold [overflow-wrap:anywhere]">{title}</h1>
            {subtitle && <p className="text-[15px]">{subtitle}</p>}
          </div>
          {action}
          <button
            aria-label={t.close}
            onClick={onClose}
            className="grid size-12 shrink-0 place-items-center rounded-full"
          >
            <Icon path="M6 6l12 12M18 6L6 18" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
