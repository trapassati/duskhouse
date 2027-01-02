import type { ReactNode } from "react";
import { spread } from "./columns";

/** A part of a panel, with about how tall it is: what it shows now does not count, or it would move at a touch. */
export interface Block {
  key: string;
  height: number;
  content: ReactNode;
}

const GRID = ["", "", "grid-cols-2", "grid-cols-3"];

/** Parts side by side, in reading order from the top of the first column. */
export function Columns({ blocks, columns }: { blocks: Block[]; columns: number }) {
  const filled = spread(
    blocks.map(({ height }) => height),
    Math.max(1, columns),
  );
  return (
    <div className={`grid items-start gap-5 empty:hidden ${GRID[filled.length] ?? ""}`}>
      {filled.map((column, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-5">
          {column.map((block) => (
            <div key={blocks[block].key}>{blocks[block].content}</div>
          ))}
        </div>
      ))}
    </div>
  );
}
