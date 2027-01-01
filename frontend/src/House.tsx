import { memo } from "react";
import { windowGlows, type Glow, type Moment } from "./model";

const WALLS: Record<Moment, [string, string]> = {
  day: ["#2B62CF", "#0B2A7E"],
  dusk: ["#2A49C4", "#0A1257"],
  night: ["#141C63", "#04061F"],
};

const WINDOWS = [
  { x: 456, y: 272, width: 84, height: 56 },
  { x: 218, y: 286, width: 58, height: 44 },
  { x: 322, y: 200, width: 46, height: 48 },
  { x: 252, y: 200, width: 46, height: 48 },
  { x: 296, y: 286, width: 32, height: 74 },
  { x: 350, y: 286, width: 50, height: 44 },
];

/** Smears a shape sideways, like a reflection on water. */
function Smear({ id }: { id: string }) {
  return (
    <filter id={id} x="-20%" y="-10%" width="140%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.0015 0.11" numOctaves={2} seed={4} result="n" />
      <feColorMatrix in="n" type="matrix" values="1 0 0 0 0  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 1" result="m" />
      <feDisplacementMap in="SourceGraphic" in2="m" scale={36} xChannelSelector="R" yChannelSelector="G" result="d" />
      <feGaussianBlur in="d" stdDeviation="9 1.4" />
    </filter>
  );
}

interface Props {
  moment: Moment;
  glows: Glow[];
  snow: boolean;
  smoke: boolean;
}

/**
 * The house is drawn in layers. The smeared ones are costly to draw, so they
 * are kept apart from the windows, which change, and from the smoke, which moves.
 */
export const House = memo(function House({ moment, glows, snow, smoke }: Props) {
  const [light, dark] = WALLS[moment];
  return (
    <div className="house" aria-hidden="true">
      <svg viewBox="0 0 600 400" preserveAspectRatio="xMaxYMax">
        <radialGradient id="puff">
          <stop offset="0.3" stopColor="#E6ECFF" />
          <stop offset="1" stopColor="#E6ECFF" stopOpacity="0" />
        </radialGradient>
        {smoke &&
          [0, 1, 2, 3, 4].map((n) => (
            <circle
              key={n}
              cx="391"
              cy="82"
              r="17"
              fill="url(#puff)"
              style={{ transformOrigin: "391px 82px", opacity: 0, animation: `smoke 5s linear -${n}s infinite` }}
            />
          ))}
      </svg>
      <svg viewBox="0 0 600 400" preserveAspectRatio="xMaxYMax">
        <defs>
          <Smear id="smear" />
          <linearGradient id="walls" gradientUnits="userSpaceOnUse" x1="0" y1="70" x2="0" y2="372">
            <stop offset="0" stopColor={light} />
            <stop offset="0.5" stopColor={dark} />
            <stop offset="1" stopColor={light} />
          </linearGradient>
        </defs>
        <g fill="url(#walls)" filter="url(#smear)">
          <path d="M190 362V190L310 88L430 190V362Z" />
          <path d="M162 208L310 76L458 208L442 224L310 108L178 224Z" />
          <path d="M376 92h28v62h-28z" />
          <path d="M430 244H566V362H430Z M418 228H584V246H418Z" />
          <circle cx="108" cy="214" r="60" />
          <circle cx="70" cy="262" r="42" />
          <circle cx="148" cy="262" r="46" />
          <path d="M100 250h16v114h-16z" />
          <path d="M10 356H596V372H10Z" />
        </g>
      </svg>
      <svg viewBox="0 0 600 400" preserveAspectRatio="xMaxYMax" style={{ opacity: snow ? 0.92 : 0, transition: "opacity 1.4s" }}>
        <defs>
          <Smear id="smear-snow" />
        </defs>
        <g fill="#EEF3FF" filter="url(#smear-snow)">
          <path d="M158 212L310 70L462 212L446 220C420 196 400 190 384 168C360 150 340 132 310 106C280 132 262 150 240 168C220 192 196 200 176 222Z" />
          <path d="M416 232C424 216 440 218 470 217C510 215 560 216 586 232V238C560 232 540 242 510 236C480 232 450 242 416 238Z" />
          <path d="M374 96C380 84 400 84 406 96V102H374Z" />
          <path d="M54 196C66 142 150 142 162 196C140 176 124 190 108 180C92 190 74 176 54 196Z" />
          <path d="M30 254C36 224 60 220 76 226C66 238 50 234 30 254Z" />
          <path d="M6 366C80 346 150 358 230 352C330 360 470 346 598 364V374H6Z" />
        </g>
      </svg>
      <svg viewBox="0 0 600 400" preserveAspectRatio="xMaxYMax">
        <defs>
          <filter id="glow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="15" />
          </filter>
          <filter id="pane" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.8" />
          </filter>
        </defs>
        {windowGlows(glows, WINDOWS.length).map(({ level, color }, i) => (
          <g key={i} style={{ opacity: level ? 0.45 + level * 0.55 : 0, transition: "opacity 0.35s" }}>
            <rect {...WINDOWS[i]} fill={color} filter="url(#glow)" />
            <rect {...WINDOWS[i]} rx="3" fill={color} filter="url(#pane)" />
          </g>
        ))}
      </svg>
    </div>
  );
});
