import { createContext, useContext, useLayoutEffect, useState, type RefObject } from "react";

/**
 * Spreads blocks over columns, in reading order, so that the tallest is as short as it can be.
 * Returns for each column the blocks it holds; never an empty column.
 */
export function spread(heights: number[], columns: number): number[][] {
  const count = Math.min(columns, heights.length);
  if (count < 1) return [];
  const fill = (limit: number) => {
    const filled: number[][] = [[]];
    let height = 0;
    heights.forEach((own, i) => {
      const column = filled[filled.length - 1];
      // The blocks left are just enough for the columns left.
      const spare = heights.length - i <= count - filled.length;
      if (column.length && (spare || height + own > limit)) {
        filled.push([i]);
        height = own;
      } else {
        column.push(i);
        height += own;
      }
    });
    return filled;
  };
  // The best limit is the height of some run of blocks.
  const limits = heights.flatMap((_, from) => heights.slice(from).map((_, n) => heights.slice(from, from + n + 1).reduce((a, b) => a + b, 0)));
  const tallest = Math.max(...heights);
  for (const limit of limits.filter((limit) => limit >= tallest).sort((a, b) => a - b)) {
    const filled = fill(limit);
    if (filled.length <= count) return filled;
  }
  return fill(Infinity);
}

/** Splits a list in runs of about the same length, at most `most` of them. */
export function runsOf<T>(items: T[], most: number): T[][] {
  const size = Math.ceil(items.length / Math.max(1, most));
  return Array.from({ length: Math.ceil(items.length / (size || 1)) }, (_, i) => items.slice(i * size, (i + 1) * size));
}

/** How many columns fit in a window of the page: none on phones, whose panels come from the bottom. */
const fitting = (width: number): number => (width >= 1000 ? 3 : width >= 700 ? 2 : width >= 600 ? 1 : 0);

export const Most = createContext(0);
export const useMost = (): number => useContext(Most);

/** The columns that fit in an element, known before the first drawing. */
export function useFitting(element: RefObject<HTMLElement | null>): number {
  const [most, setMost] = useState(0);
  useLayoutEffect(() => {
    const measured = element.current!;
    const read = () => setMost(fitting(measured.offsetWidth));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(measured);
    return () => observer.disconnect();
  }, [element]);
  return most;
}
