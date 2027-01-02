import { memo, type CSSProperties } from "react";
import type { Condition, Moment } from "./model";
import { Moon } from "./MoonView";
import { litOf } from "./moon";

/** Repeatable scatter: the same drop is always in the same place. */
const scatter = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const many = (n: number, style: (i: number) => CSSProperties) => Array.from({ length: n }, (_, i) => style(i));

const drops = (n: number, pace: number) =>
  many(n, (i) => ({
    left: `${scatter(i, 1) * 104 - 2}%`,
    top: `${scatter(i, 2) * 90}%`,
    width: 1.5,
    height: 18 + scatter(i, 3) * 26,
    background: "linear-gradient(transparent, rgba(255, 255, 255, 0.75))",
    animation: `fall ${pace * (1.1 + scatter(i, 4) * 0.7)}s linear -${scatter(i, 5) * 3}s infinite`,
  }));

const flakes = (n: number) =>
  many(n, (i) => {
    const size = 2.5 + scatter(i, 8) * 5;
    return {
      left: `${scatter(i, 6) * 102 - 1}%`,
      top: `${scatter(i, 7) * 90}%`,
      width: size,
      height: size,
      borderRadius: "50%",
      background: "#FFFFFF",
      opacity: 0.5 + scatter(i, 9) * 0.45,
      animation: `flutter ${11 + scatter(i, 10) * 10}s linear -${scatter(i, 11) * 20}s infinite`,
    };
  });

/** Blurred by their gradient: a CSS blur on a moving layer is slow on phones. */
const cloud = (left: number, top: number, width: number, height: number, seconds: number, color: string) => ({
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
  background: `radial-gradient(closest-side, ${color}, transparent)`,
  animation: `drift ${seconds}s ease-in-out infinite alternate`,
});
const clouds = (color: string, n = 4) =>
  (
    [
      [-20, -2, 84, 20, 15],
      [26, -6, 94, 24, 21],
      [48, 9, 72, 18, 17],
      [-6, 12, 66, 15, 24],
    ] as const
  )
    .slice(0, n)
    .map(([x, y, w, h, t]) => cloud(x, y, w, h, t, color));
const FOG = (
  [
    [-25, 18, 140, 22, 16],
    [-15, 32, 140, 24, 22],
    [-30, 46, 150, 22, 19],
  ] as const
).map(([x, y, w, h, t]) => cloud(x, y, w, h, t, "rgba(226, 233, 250, 0.75)"));
const WIND = many(9, (i) => ({
  left: `${scatter(i, 12) * 90 - 20}%`,
  top: `${8 + i * 7}%`,
  width: `${40 + scatter(i, 13) * 50}%`,
  height: 3,
  background: "linear-gradient(90deg, transparent, rgba(240, 245, 255, 0.6), transparent)",
  animation: `gust ${2 + scatter(i, 14) * 2}s linear -${scatter(i, 15) * 4}s infinite`,
}));

const CLOUDS: Record<Condition, CSSProperties[]> = {
  clear: [],
  partly: clouds("rgba(240, 244, 255, 0.7)", 2),
  cloudy: clouds("rgba(214, 222, 246, 0.65)"),
  rain: clouds("rgba(70, 82, 134, 0.9)"),
  storm: clouds("rgba(34, 40, 84, 0.95)"),
  snow: clouds("rgba(190, 200, 236, 0.3)", 3),
  fog: FOG,
  wind: WIND,
};
const DROPS: Partial<Record<Condition, CSSProperties[]>> = { rain: drops(90, 1), storm: drops(130, 0.75) };
const FLAKES = flakes(80);

/** How much grey each condition lays over the sky. */
const TONE: Record<Condition, number> = {
  clear: 0, partly: 0.12, wind: 0.14, cloudy: 0.36, fog: 0.42, rain: 0.5, snow: 0.5, storm: 0.68,
};

interface Props {
  condition: Condition | null;
  celsius: number | null;
  moment: Moment;
}

export const Tone = memo(function Tone({ condition }: Pick<Props, "condition">) {
  const pale = condition === "snow" || condition === "fog";
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{
        background: pale ? "#56659C" : "#1F2A58",
        opacity: condition ? TONE[condition] : 0,
        transition: "opacity 0.8s, background 0.8s",
      }}
    />
  );
});

interface SunProps extends Props {
  /** How far the moon is from the sun, in degrees. */
  moon: number;
  south: boolean;
}

/** The sun, or the moon at night. Sits behind the house. */
export const Sun = memo(function Sun({ condition, moment, moon, south }: SunProps) {
  if (condition !== "clear" && condition !== "partly" && condition !== "wind") return null;
  if (moment === "night")
    return (
      <div aria-hidden="true" className="sun absolute aspect-square">
        {/* A thin moon gives little light. */}
        <div className="absolute inset-0" style={{ opacity: 0.15 + (litOf(moon) / 100) * 0.85 }}>
          <div
            className="size-full rounded-full"
            style={{
              background: "radial-gradient(closest-side, rgba(220, 230, 255, 0.5) 30%, rgba(220, 230, 255, 0))",
              animation: "breathe 5s ease-in-out infinite alternate",
            }}
          />
        </div>
        <div className="absolute inset-[29%]">
          <Moon angle={moon} south={south} />
        </div>
      </div>
    );
  return (
    <div
      aria-hidden="true"
      className="sun absolute aspect-square rounded-full"
      style={{
        background: "radial-gradient(circle, #FFF 0%, #FFE9BD 21%, rgba(255, 226, 170, 0.45) 23%, rgba(255, 226, 170, 0) 68%)",
        animation: "breathe 5s ease-in-out infinite alternate",
      }}
    />
  );
});

/** Sits in front of the house. */
export const Weather = memo(function Weather({ condition, celsius }: Props) {
  return (
    <div aria-hidden="true" className="effects pointer-events-none absolute inset-0 overflow-hidden">
      {celsius !== null && celsius >= 30 && (
        <div
          className="top-[12%] right-[-10%] left-[20%] h-[50%]"
          style={{
            background: "radial-gradient(closest-side, rgba(255, 158, 92, 0.6), transparent)",
            animation: "shimmer 2.6s ease-in-out infinite alternate",
          }}
        />
      )}
      {condition && CLOUDS[condition].map((style, i) => <div key={condition + i} style={style} />)}
      {condition && DROPS[condition]?.map((style, i) => <div key={i} data-falling style={style} />)}
      {condition === "snow" && FLAKES.map((style, i) => <div key={i} data-falling style={style} />)}
      {condition === "storm" && (
        <>
          <div
            data-flash
            className="inset-0"
            style={{
              background: "radial-gradient(70% 80% at 74% 10%, #F2F4FF, rgba(200, 210, 255, 0.1))",
              opacity: 0,
              animation: "flash 8s linear infinite",
            }}
          />
          <svg
            data-flash
            viewBox="0 0 60 120"
            className="top-0 left-[78%] h-[38%]"
            style={{ opacity: 0, animation: "flash 8s linear infinite" }}
          >
            <path d="M38 0L16 50H32L14 118L50 40H33L48 0Z" fill="#FFF" />
          </svg>
        </>
      )}
      {celsius !== null && celsius <= 3 && (
        <div
          className="inset-0"
          style={{ background: "radial-gradient(75% 90% at 50% 50%, transparent 55%, rgba(225, 238, 255, 0.24))" }}
        />
      )}
    </div>
  );
});
