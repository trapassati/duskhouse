import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import type { Strings } from "./i18n";
import { Icon } from "./Icon";

interface Props {
  title: string;
  subtitle?: string;
  t: Strings;
  onClose: () => void;
  /** For pictures, which deserve more room on large screens. */
  wide?: boolean;
  /** A window in the middle on large screens, as wide as its columns need. */
  columns?: number;
  /** The whole area that the panel can use, to measure it. */
  area?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

const MIDDLE = ["", "w-[424px]", "w-[min(780px,100%-40px)]", "w-[min(1120px,100%-40px)]"];

/** A panel over the page: from the bottom on phones, at the right elsewhere. */
export function Sheet({ title, subtitle, t, onClose, wide, columns, area, children }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  return (
    <div ref={area} className="absolute inset-0 z-10">
      <div className="absolute inset-0 bg-[#14124a]/40" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        className={`absolute right-2 bottom-[calc(var(--bottom)+88px)] left-2 max-h-[calc(100%-var(--top)-var(--bottom)-112px)] overflow-y-auto overscroll-contain rounded-[28px] border border-white/25 p-4 outline-none ${
          columns
            ? `mx-auto ${MIDDLE[columns]}`
            : `@min-[600px]:left-auto @min-[600px]:right-[calc(var(--right)+20px)] ${wide ? "@min-[600px]:w-[min(860px,100%-40px)]" : "@min-[600px]:w-[424px]"}`
        }`}
        style={{
          background: "linear-gradient(165deg, rgba(62, 84, 190, 0.96), rgba(92, 56, 178, 0.96))",
          animation: "rise 0.32s cubic-bezier(0.2, 0.8, 0.2, 1)",
        }}
      >
        <div className="mb-3 flex items-center justify-between gap-2 pl-1.5">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold [overflow-wrap:anywhere]">{title}</h1>
            {subtitle && <p className="text-[15px]">{subtitle}</p>}
          </div>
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
