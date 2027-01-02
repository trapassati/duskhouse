import { memo, useId } from "react";
import { litOf, litPath } from "./moon";

const SEAS = [
  [-6, -6, 5.5, 4.5],
  [3.5, -7.5, 3.6, 3],
  [7.5, -2, 3.4, 3.8],
  [-8, 2.5, 4, 5.5],
  [-1.5, 7.5, 3, 2.2],
  [9.5, 4.5, 2, 2.4],
];

interface Props {
  /** How far it is from the sun, in degrees. */
  angle: number;
  /** Whether the home is in the southern half of the world. */
  south: boolean;
}

/** The moon as it is tonight. Its dark side is barely there, as in the sky. */
export const Moon = memo(function Moon({ angle, south }: Props) {
  const id = useId();
  const lit = litPath(angle, 18, south);
  return (
    <svg aria-hidden="true" viewBox="-20 -20 40 40" className="size-full">
      <defs>
        <clipPath id={id}>
          <path d={lit} />
        </clipPath>
      </defs>
      <circle r="18" fill="#8FA0E6" opacity="0.2" />
      {litOf(angle) > 0 && (
        <g clipPath={`url(#${id})`}>
          <circle r="18" fill="#F1F4FF" />
          {SEAS.map(([x, y, width, height]) => (
            <ellipse key={`${x} ${y}`} cx={south ? -x : x} cy={south ? -y : y} rx={width} ry={height} fill="#B9C4EC" opacity="0.55" />
          ))}
        </g>
      )}
    </svg>
  );
});
