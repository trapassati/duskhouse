import { Icon } from "./Icon";

export interface Item {
  id: string;
  icon: string;
  label: string;
}

interface Props {
  label: string;
  items: Item[];
  active: string | null;
  onPick: (id: string) => void;
}

/** The bar at the bottom. It stays in reach while a panel is open. */
export function Bar({ label, items, active, onPick }: Props) {
  return (
    <nav
      aria-label={label}
      className="absolute bottom-[calc(var(--bottom)+12px)] left-1/2 z-20 flex h-[68px] w-[calc(100%-16px)] -translate-x-1/2 gap-1 rounded-[26px] border border-white/24 bg-[#2c2580]/92 p-1.5 @min-[600px]:w-auto"
    >
      {items.map(({ id, icon, label }) => (
        <button
          key={id}
          aria-haspopup="dialog"
          aria-expanded={active === id}
          onClick={() => onPick(id)}
          className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[20px] text-xs font-medium @min-[600px]:flex-none @min-[600px]:flex-row @min-[600px]:gap-2 @min-[600px]:px-5 @min-[600px]:text-base ${active === id ? "bg-white/20" : ""}`}
        >
          <Icon path={icon} />
          <span className="max-w-full truncate">{label}</span>
        </button>
      ))}
    </nav>
  );
}
