import { memo, useEffect, useState } from "react";
import type { Moment } from "./model";

/** The coat in each light: white, its shade, and black. */
const COAT: Record<Moment, [string, string, string]> = {
  day: ["#FFFFFF", "#CCD7F2", "#1C2145"],
  dusk: ["#E9EDFF", "#AAB6E6", "#14183C"],
  night: ["#BCC7F0", "#7C89C4", "#0A0D2A"],
};
const WOOD: Record<Moment, { wall: string; front: string; roof: string; edge: string }> = {
  day: { wall: "#A9BEF0", front: "#C9D7F8", roof: "#3A57B4", edge: "#8EA8EE" },
  dusk: { wall: "#6573C6", front: "#8592DE", roof: "#2B3686", edge: "#8593E4" },
  night: { wall: "#323E84", front: "#414E9C", roof: "#182057", edge: "#5E6DBE" },
};

/** Where the dog stands, in the units of the picture: in the kennel, at the back of it, and at the end of the walk. */
const REST = 100;
const BACK = 75;
const FAR = 480;
/** Seconds of each part of a walk, in order. */
const WALK = [
  ["up", 0.7],
  ["out", 12],
  ["look", 3.5],
  ["turn", 0.5],
  ["home", 12.9],
  ["in", 0.5],
  ["down", 1.2],
] as const;
type Part = (typeof WALK)[number][0] | "rest";

/** The first walk, and then one every few minutes. */
const FIRST = 6_000;
const EVERY = 200_000;

const Leg = ({
  x,
  back,
  far,
  phase,
  color,
  shade,
}: {
  x: number;
  back?: boolean;
  far?: boolean;
  phase: number;
  color: string;
  shade: string;
}) => (
  <g transform={`translate(${x} 27) scale(1.25 1)`}>
    <g className="leg" style={{ animationDelay: `-${phase}s` }}>
      <path
        d={
          back
            ? "M-6 -5C-8 2 -2 5 -3.4 9.5L-4.4 16.5Q-4.6 19 -2.4 19H1.6Q2 17 0 16.4L1 11C2.4 6.5 6 4 5.4 -3Z"
            : "M-4.4 -4C-4 4 -2.8 9 -2.6 17Q-2.6 19 -0.6 19H3.2Q3.6 17 1.4 16.4C1.6 10 4.2 4 4 -4Z"
        }
        fill={far ? shade : color}
      />
    </g>
  </g>
);

interface Props {
  moment: Moment;
  /** In the rain and in the snow it stays in. */
  stays: boolean;
}

/** A kennel under the trees, and a pit bull that now and then takes a walk in front of the house. */
export const Dog = memo(function Dog({ moment, stays }: Props) {
  const [part, setPart] = useState<Part>("rest");
  useEffect(() => {
    if (stays || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const walk = () => {
      let at = 0;
      for (const [part, seconds] of WALK) {
        timers.push(setTimeout(() => setPart(part), at * 1000));
        at += seconds;
      }
      timers.push(setTimeout(() => setPart("rest"), at * 1000));
    };
    // Nobody sees it in a hidden page.
    const first = setTimeout(() => !document.hidden && walk(), FIRST);
    const every = setInterval(() => {
      timers.length = 0;
      if (!document.hidden) walk();
    }, EVERY);
    return () => {
      clearTimeout(first);
      clearInterval(every);
      timers.forEach(clearTimeout);
      setPart("rest");
    };
  }, [stays]);

  const [white, shade, black] = COAT[moment];
  const wood = WOOD[moment];
  const seconds = WALK.find(([name]) => name === part)?.[1] ?? 0;
  const away = part === "out" || part === "look" || part === "turn";
  const left = part === "turn" || part === "home" || part === "in";
  const x = away ? FAR : part === "home" || part === "in" ? BACK : REST;
  const lying = part === "rest" || part === "down";
  // In the kennel it is a little further back; it steps back there at the end of the way home.
  const inside = !away;
  const moving = part === "out" || part === "home";
  return (
    <svg
      viewBox="0 0 600 400"
      preserveAspectRatio="xMaxYMax"
      className={moving ? "dog walks" : part === "look" || part === "rest" ? "dog wags" : "dog"}
    >
      <defs>
        {/* Lying down, the legs are under the dog and not in the ground. */}
        <clipPath id="dog-ground">
          <path d="M-40 -60H110V46.4H-40Z" />
        </clipPath>
        {/* It comes out of the door: what has not passed its left side is still inside. */}
        <clipPath id="dog-door">
          <path d="M131 380V337Q131 324 144 324V280H640V380Z" />
        </clipPath>
        <clipPath id="dog-body">
          <path
            id="dog-shape"
            d="M9.5 22.5C9.5 16 16 14.5 24 16C31 17 37 13.5 42 11C51 9 56 17 54.5 26C53 34 47 37.5 40 36.5C33 35 28 29 22 29.5C14 31.5 9 29.5 9.5 22.5Z"
          />
        </clipPath>
        <clipPath id="dog-head">
          <path
            id="dog-skull"
            d="M43 11C42 3 48 -0.5 54 0C57.5 0.3 59.5 2.6 60.4 5.6L65.4 6.4C67.8 6.9 68.2 8.6 68 11.5C67.8 15 66.4 16.6 63.6 16.8L59.5 18.4C52 21.8 44 19 43 11Z"
          />
        </clipPath>
      </defs>
      {/* Small enough for the trees. */}
      <g transform="translate(20 44) scale(0.88)">
        <path d="M82 324H124V368H82Z" fill={wood.wall} />
        <path d="M82 339H122M82 353.5H122" stroke={wood.edge} strokeOpacity="0.35" strokeWidth="1.5" />
        <path d="M122 368V310L136 299.5H145L168 325V368Z" fill={wood.front} />
        <path d="M131 368V337Q131 324 144 324Q157 324 157 337V368Z" fill="#0A0E36" />
        <path d="M73 327L97 298H145L120 327Q119 329 116 329H75Q72 329 73 327Z" fill={wood.roof} />
        <path d="M145 300.5L170 326.5" stroke={wood.roof} strokeWidth="6" strokeLinecap="round" />
        <path
          d="M73 327L97 298H145L172 325"
          fill="none"
          stroke={wood.edge}
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <g clipPath="url(#dog-door)">
          <g
            style={{
              transform: `translateX(${x}px)`,
              transition:
                part === "out" || part === "home"
                  ? `transform ${seconds}s linear`
                  : part === "down"
                    ? "transform 0.9s ease-in-out"
                    : "none",
            }}
          >
            <g
              style={{
                transform: `translateY(${inside ? 0 : 3}px)`,
                transition: `transform 1.6s ease-in-out ${part === "home" ? 10.2 : 0}s`,
              }}
            >
              <g transform="translate(0 331.2) scale(0.8)" clipPath="url(#dog-ground)">
                {!lying && <ellipse cx="32" cy="46.5" rx="26" ry="2.4" fill="#0A1048" opacity="0.28" />}
                <g style={{ transform: `translateX(${left ? 64 : 0}px) scaleX(${left ? -1 : 1})` }}>
                  <g style={{ transform: `translateY(${lying ? 11 : 0}px)`, transition: "transform 0.6s ease-in-out" }}>
                    <g className="body">
                      <g transform="translate(12 20.5)">
                        <path className="tail" d="M1.5 -2C-4 -3.5 -7.5 -7 -9.5 -12.5C-8 -6 -5 0 1 2.6Z" fill={black} />
                      </g>
                      <Leg x={18.5} back far phase={0.3} color={white} shade={shade} />
                      <Leg x={45} far phase={0} color={white} shade={shade} />
                      <use href="#dog-shape" fill={white} />
                      <g clipPath="url(#dog-body)">
                        <path d="M5 10H20C25 15 23 23 17 25C12 26.5 8 25 5 26Z" fill={black} />
                        <path d="M27 10H43C44 19 40 25.5 35 24.5C30 23.5 27 18 27 10Z" fill={black} />
                        <path d="M10 27C20 33 26 26 36 32C42 35.5 50 34 55 26V40H10Z" fill={shade} opacity="0.55" />
                      </g>
                      <Leg x={16} back phase={0} color={white} shade={shade} />
                      <Leg x={43} phase={0.3} color={white} shade={shade} />
                      <g className="head">
                        <path d="M35 16C37 8 43 4 50 4L59 17C56.5 21 55.5 25 54.6 29Z" fill={white} />
                        <path d="M39.2 13.6L53 25" stroke="#FFB45C" strokeWidth="3" strokeLinecap="round" />
                        <use href="#dog-skull" fill={white} />
                        <g clipPath="url(#dog-head)">
                          <path d="M42 -2H56C60.6 3 60 9.5 56 11.5C50 13.5 48.5 21 41 19Z" fill={black} />
                          <path d="M55 19C59 16.2 64 16.2 69 14V22H55Z" fill={shade} opacity="0.8" />
                        </g>
                        <path
                          d="M58.6 13.2Q63.4 15.9 67.6 13"
                          fill="none"
                          stroke={black}
                          strokeWidth="0.9"
                          strokeLinecap="round"
                        />
                        <path d="M64.6 6.1C66.6 5.8 68.8 6.6 68.6 8.4C68.4 10 65.6 9.6 64.6 6.1Z" fill={black} />
                        <circle cx="57.2" cy="6.3" r="1.2" fill={white} />
                        <circle cx="57.4" cy="6.4" r="0.75" fill="#3A2412" />
                        <path
                          d="M50.6 0.4C47 -2.8 43 -2.8 41.4 -0.4C43.6 0.6 44.2 4 47.4 5.8C50.8 5.8 52.6 2.8 50.6 0.4Z"
                          fill={black}
                          stroke={shade}
                          strokeWidth="0.7"
                        />
                      </g>
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
});
