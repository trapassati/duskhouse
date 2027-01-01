import { memo } from "react";
import { Dog } from "./Dog";
import { windowGlows, type Glow, type Moment } from "./model";

interface Tones {
  /** Walls in the light, from the top, and in the shade. */
  wall: [string, string];
  side: [string, string];
  roof: [string, string];
  edge: string;
  glass: [string, string];
  frame: string;
  leaf: [string, string];
  far: [string, string];
  ground: string;
}

const TONES: Record<Moment, Tones> = {
  day: {
    wall: ["#F4F7FF", "#C3D2F5"], side: ["#C6D4F6", "#93ABE4"], roof: ["#4A68C4", "#2C449C"], edge: "#8EA8EE",
    glass: ["#7FA2E6", "#3F62B8"], frame: "#FFFFFF", leaf: ["#5F8EE0", "#2A52A8"], far: ["#86ACEC", "#5C86D6"], ground: "#3A62BE",
  },
  dusk: {
    wall: ["#A9B6F0", "#6A78CC"], side: ["#7482D2", "#4A57AE"], roof: ["#3A479F", "#232C78"], edge: "#8593E4",
    glass: ["#3C4AA2", "#232D78"], frame: "#C3CDF8", leaf: ["#4A5CBA", "#252F80"], far: ["#6C7ED2", "#4858B2"], ground: "#2C388C",
  },
  night: {
    wall: ["#5A69B8", "#35428C"], side: ["#3C4994", "#262F70"], roof: ["#222B6A", "#131A4C"], edge: "#5E6DBE",
    glass: ["#1E2766", "#121944"], frame: "#8290D6", leaf: ["#2C387E", "#151C50"], far: ["#3A4792", "#262F72"], ground: "#161D54",
  },
};

interface Pane {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Bars across and down. */
  bars: [number, number];
  door?: boolean;
}

/** The top of the chimney, where the smoke comes from. */
const CHIMNEY = { x: 391, y: 84 };

/** The windows and the door; each lights up for some rooms. */
const PANES: Pane[] = [
  { x: 458, y: 276, width: 86, height: 54, bars: [2, 0] },
  { x: 220, y: 284, width: 54, height: 48, bars: [1, 1] },
  { x: 322, y: 196, width: 46, height: 52, bars: [1, 1] },
  { x: 252, y: 196, width: 46, height: 52, bars: [1, 1] },
  { x: 293, y: 284, width: 34, height: 80, bars: [0, 0], door: true },
  { x: 346, y: 284, width: 54, height: 48, bars: [1, 1] },
];

const Fade = ({ id, of: [from, to], angle = 90 }: { id: string; of: [string, string]; angle?: number }) => (
  <linearGradient id={id} gradientTransform={`rotate(${angle} 0.5 0.5)`}>
    <stop offset="0" stopColor={from} />
    <stop offset="1" stopColor={to} />
  </linearGradient>
);

interface Place {
  x: number;
  y: number;
  /** How wide and how high. */
  size: string;
}
/** The near tree is almost as high as the roof. */
const NEAR: Place = { x: 76, y: 368, size: "1.34 1.62" };
const FAR: Place = { x: 138, y: 362, size: "1 1.22" };
const placed = ({ x, y, size }: Place) => `translate(${x} ${y}) scale(${size})`;

const Tree = ({ at, fill }: { at: Place; fill: string }) => (
  <g transform={placed(at)}>
    <path d="M-4 0L-2.5 -62H2.5L4 0Z" fill="url(#trunk)" />
    <path d="M0 -40L14 -56M0 -50L-12 -64" stroke="url(#trunk)" strokeWidth="3" strokeLinecap="round" />
    <path
      d="M0 -150C26 -150 42 -132 42 -112C54 -104 58 -88 50 -74C44 -60 26 -54 0 -54C-26 -54 -44 -60 -50 -74C-58 -88 -54 -104 -42 -112C-42 -132 -26 -150 0 -150Z"
      fill={fill}
    />
  </g>
);

function Walls() {
  return (
    <>
      <path d="M376 92h30v90h-30z" fill="url(#side)" />
      <path d="M371 84h40v10h-40z" fill="url(#roof)" />
      <path d="M420 246H562V364H420Z" fill="url(#side)" />
      <path d="M420 246H562V262H420Z" fill="#0A1048" opacity="0.22" />
      <path d="M412 234H574Q578 234 578 238V246H412Z" fill="url(#roof)" />
      <path d="M414 234.7H575" stroke="url(#edge)" strokeWidth="1.5" />
      <path d="M194 364V196L310 90L426 196V364Z" fill="url(#wall)" />
      {/* The shade of the eaves. */}
      <path d="M194 206L310 100L426 206V226L310 122L194 226Z" fill="#0A1048" opacity="0.2" />
      <path d="M194 352H426V364H194Z" fill="#0A1048" opacity="0.14" />
      <path d="M166 212L304 83Q310 78 316 83L454 212L442 224L310 102L178 224Z" fill="url(#roof)" />
      <path d="M166 212L304 83Q310 78 316 83L454 212" fill="none" stroke="url(#edge)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="310" cy="156" r="12" fill="url(#glass)" stroke="url(#frame)" strokeWidth="3" />
    </>
  );
}

interface Props {
  moment: Moment;
  glows: Glow[];
  snow: boolean;
  smoke: boolean;
  /** Undefined without a dog, and otherwise whether it stays in its kennel. */
  dog?: "walks" | "stays";
}

/** The house in layers, so that the smoke moves and the windows change without drawing the rest again. */
export const House = memo(function House({ moment, glows, snow, smoke, dog }: Props) {
  const tones = TONES[moment];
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
              cx={CHIMNEY.x}
              cy={CHIMNEY.y}
              r="17"
              fill="url(#puff)"
              style={{ transformOrigin: `${CHIMNEY.x}px ${CHIMNEY.y}px`, opacity: 0, animation: `smoke 5s linear -${n}s infinite` }}
            />
          ))}
      </svg>
      <svg viewBox="0 0 600 400" preserveAspectRatio="xMaxYMax">
        <defs>
          <Fade id="wall" of={tones.wall} />
          <Fade id="side" of={tones.side} />
          <Fade id="roof" of={tones.roof} />
          <Fade id="glass" of={tones.glass} angle={60} />
          <Fade id="leaf" of={tones.leaf} angle={65} />
          <Fade id="far" of={tones.far} angle={65} />
          <linearGradient id="edge" gradientUnits="userSpaceOnUse" x1="140" x2="580">
            <stop offset="0" stopColor={tones.edge} />
            <stop offset="1" stopColor={tones.edge} stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id="frame" gradientUnits="userSpaceOnUse" x1="0" x2="600">
            <stop offset="0" stopColor={tones.frame} />
            <stop offset="1" stopColor={tones.frame} />
          </linearGradient>
          <linearGradient id="trunk" gradientUnits="userSpaceOnUse" x1="-4" x2="4">
            <stop offset="0" stopColor={tones.leaf[1]} />
            <stop offset="1" stopColor={tones.roof[1]} />
          </linearGradient>
          <radialGradient id="ground">
            <stop offset="0.35" stopColor={tones.ground} />
            <stop offset="1" stopColor={tones.ground} stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx="306" cy="368" rx="306" ry="24" fill="url(#ground)" />
        <Tree at={FAR} fill="url(#far)" />
        <Walls />
        <Tree at={NEAR} fill="url(#leaf)" />
        <path d="M500 366Q502 350 518 350Q526 340 540 346Q556 338 566 350Q584 350 584 366Z" fill="url(#leaf)" />
        {PANES.map(({ x, y, width, height, door }, i) => (
          <rect key={i} x={x} y={y} width={width} height={height} rx="2" fill={door ? "url(#roof)" : "url(#glass)"} />
        ))}
      </svg>
      <svg viewBox="0 0 600 400" preserveAspectRatio="xMaxYMax">
        {windowGlows(glows, PANES.length).map(({ level, color }, i) => {
          const { x, y, width, height, door } = PANES[i];
          const halo = { cx: x + width / 2, cy: y + height / 2, rx: width / 2 + 44, ry: height / 2 + 40 };
          return (
            <g key={i} style={{ opacity: level ? 0.45 + level * 0.55 : 0, transition: "opacity 0.35s" }}>
              <radialGradient id={`halo-${i}`}>
                <stop offset="0.25" stopColor={color} stopOpacity="0.5" />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </radialGradient>
              <linearGradient id={`light-${i}`} x2="0" y2="1">
                <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.5" />
                <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
              <ellipse {...halo} fill={`url(#halo-${i})`} />
              {y > 260 && <ellipse cx={halo.cx} cy="370" rx={width * 0.8} ry={door ? 12 : 9} fill={`url(#halo-${i})`} />}
              <rect x={x} y={y} width={width} height={height} rx="2" fill={color} />
              <rect x={x} y={y} width={width} height={height} rx="2" fill={`url(#light-${i})`} />
            </g>
          );
        })}
        {/* Over the light: the frames and their bars. */}
        <g fill="none" stroke={tones.frame} strokeWidth="2">
          {PANES.map(({ x, y, width, height, bars: [down, across], door }, i) => (
            <g key={i}>
              <rect x={x} y={y} width={width} height={height} rx="2" strokeWidth="3" />
              {Array.from({ length: down }, (_, n) => (
                <path key={`d${n}`} d={`M${x + (width * (n + 1)) / (down + 1)} ${y}v${height}`} />
              ))}
              {Array.from({ length: across }, (_, n) => (
                <path key={`a${n}`} d={`M${x} ${y + (height * (n + 1)) / (across + 1)}h${width}`} />
              ))}
              {door ? (
                <path d={`M${x + width - 8} ${y + height / 2}v9`} strokeWidth="3" strokeLinecap="round" />
              ) : (
                <path d={`M${x - 4} ${y + height + 3}h${width + 8}`} strokeWidth="4" strokeLinecap="round" />
              )}
            </g>
          ))}
        </g>
      </svg>
      {dog && <Dog moment={moment} stays={dog === "stays"} />}
      <svg
        viewBox="0 0 600 400"
        preserveAspectRatio="xMaxYMax"
        fill={moment === "night" ? "#CFD9FA" : "#F3F6FF"}
        style={{ opacity: snow ? 1 : 0, transition: "opacity 1.4s" }}
      >
        <path d="M164 213L303 80Q310 74 317 80L456 213Q452 219 446 213L432 202Q424 202 418 189L384 158Q376 158 370 146L338 117Q330 116 310 97Q292 116 284 119L250 148Q244 158 236 160L202 190Q196 202 188 203L174 215Q168 219 164 213Z" />
        <path d="M411 236Q412 227 424 228Q490 222 566 228Q579 228 579 237Q572 243 564 238Q548 236 540 241Q528 244 518 238H466Q456 244 446 239Q426 237 411 236Z" />
        <path d="M369 86Q370 76 391 76Q412 76 413 86Q402 91 391 87Q380 91 369 86Z" />
        <path transform={`${placed(NEAR)} translate(-70 -368)`} d="M30 246Q36 219 70 217Q104 219 110 246Q104 262 94 250Q84 244 76 254Q64 262 56 250Q42 246 30 246Z" />
        <path transform={`${placed(FAR)} scale(1.39) translate(-132 -362)`} d="M103 277Q107 255 132 254Q157 255 161 277Q152 284 146 277Q134 274 128 281Q116 286 103 277Z" />
        <path d="M0 372Q60 358 150 363Q300 356 440 363Q560 358 600 372Q520 384 300 384Q80 384 0 372Z" />
      </svg>
    </div>
  );
});
