import type { Moment } from "./model";

type Pair = [string, string];

interface Soil {
  /** The hill with the house, from where it meets the sky to the front. */
  lawn: Pair;
  /** Those behind it, paler. */
  hills: Pair;
  path: Pair;
  blade: string;
  snow: Pair;
}

const SOIL: Record<Moment, Soil> = {
  day: { lawn: ["#6FB0DC", "#2F6DB8"], hills: ["#8DB9EE", "#4F88D6"], path: ["#DCE7FC", "#A9C0EE"], blade: "#2A62A8", snow: ["#F8FAFF", "#C9D8F6"] },
  dusk: { lawn: ["#5474BE", "#2B4192"], hills: ["#7F8FDC", "#4C5DB6"], path: ["#A7B4EC", "#6C7BCB"], blade: "#233580", snow: ["#E4EAFF", "#98A7E2"] },
  night: { lawn: ["#31478E", "#18245F"], hills: ["#35448F", "#222E72"], path: ["#5E6DB6", "#37458C"], blade: "#131C50", snow: ["#B9C6F0", "#5D6DB4"] },
};

/** Far wider than the house, for the widest screens: the page cuts what it does not need. */
const HILL = "M-3000 470C-1500 440 -700 436 -300 404C-120 388 40 354 190 352C330 349 460 350 580 358C740 370 900 408 1200 420C1800 440 2400 430 3000 450V500H-3000Z";
const HILLS = "M-3000 420C-1800 330 -1100 400 -640 372C-420 352 -260 318 -60 330C140 344 300 352 470 340C640 322 760 306 960 330C1300 372 1900 300 3000 400V500H-3000Z";

/** Grass where walls and trunks meet the lawn, and a little around: x, y and size. */
const AT_THE_FOOT = [-6, 30, 62, 92, 128, 158, 190, 208, 236, 262, 352, 384, 410, 440, 470, 494, 590, 620].map((x, i) => [x, 368 + ((i * 7) % 5), 0.8 + ((i * 3) % 4) * 0.15]);
const AROUND = [[20, 388], [110, 392], [180, 386], [236, 393], [392, 390], [452, 384], [520, 392], [572, 384]].map(([x, y]) => [x, y, 0.7]);

const Grass = ({ tufts }: { tufts: number[][] }) =>
  tufts.map(([x, y, size]) => (
    <path key={x} transform={`translate(${x} ${y}) scale(${size})`} d="M-6 0Q-6 -6 -9 -9Q-4 -7 -3 -2Q-2 -9 0 -12Q2 -8 2 -2Q4 -7 9 -8Q6 -5 6 0Z" />
  ));

/** It dissolves towards the front, where the page goes on. */
const Falling = ({ id, of: [from, to], top, bottom }: { id: string; of: Pair; top: number; bottom: number }) => (
  <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={top} y2={bottom}>
    <stop offset="0" stopColor={from} />
    <stop offset="0.45" stopColor={to} />
    <stop offset="1" stopColor={to} stopOpacity="0" />
  </linearGradient>
);

interface Props {
  moment: Moment;
  snow: boolean;
}

const shown = (is: boolean, most = 1) => ({ opacity: is ? most : 0, transition: "opacity 1.4s" });

/** What the house stands on. */
export function Ground({ moment, snow }: Props) {
  const soil = SOIL[moment];
  return (
    <>
      <defs>
        <Falling id="lawn" of={soil.lawn} top={350} bottom={485} />
        <Falling id="hills" of={soil.hills} top={310} bottom={450} />
        {/* Shorter, or the white text over it could not be read. */}
        <Falling id="snow" of={soil.snow} top={350} bottom={440} />
        <linearGradient id="path" x2="0" y2="1">
          <stop offset="0" stopColor={soil.path[0]} />
          <stop offset="1" stopColor={soil.path[1]} stopOpacity="0" />
        </linearGradient>
        <radialGradient id="shade">
          <stop offset="0.3" stopColor="#0A1048" stopOpacity="0.5" />
          <stop offset="1" stopColor="#0A1048" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={HILLS} fill="url(#hills)" opacity="0.75" />
      <path d={HILL} fill="url(#lawn)" />
      <path d={HILL} fill="url(#snow)" style={shown(snow)} />
      {/* The way to the door. */}
      <path d="M291 366H329C334 384 362 396 420 412C470 428 480 440 470 480H330C350 440 330 428 306 410C290 396 288 380 291 366Z" fill="url(#path)" opacity={snow ? 0.55 : 0.85} />
      {/* The shade ties things to the lawn. */}
      <g fill="url(#shade)" opacity={snow ? 0.6 : 1}>
        <ellipse cx="322" cy="367" rx="150" ry="9" />
        <ellipse cx="506" cy="367" rx="104" ry="8" />
        <ellipse cx="92" cy="370" rx="62" ry="6" />
        <ellipse cx="150" cy="364" rx="44" ry="5" />
      </g>
      <g fill={soil.blade} style={shown(!snow, 0.5)}>
        <Grass tufts={AROUND} />
      </g>
    </>
  );
}

/** In front of the walls: the step of the door, and the grass or the snow that covers their foot. */
export function Foot({ moment, snow }: Props) {
  const soil = SOIL[moment];
  return (
    <>
      <path d="M287 362h46v4h-46z" fill={soil.path[0]} />
      <path d="M283 366h54v4h-54z" fill={soil.path[1]} />
      <g fill={soil.blade} style={shown(!snow)}>
        <Grass tufts={AT_THE_FOOT} />
      </g>
      <path
        d="M186 368Q190 358 214 360Q240 354 262 361Q284 360 286 368ZM336 368Q340 359 364 360Q396 354 424 361Q470 356 500 361Q548 356 568 368Z"
        fill={soil.snow[0]}
        style={shown(snow)}
      />
    </>
  );
}
