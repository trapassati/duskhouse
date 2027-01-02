const DAY = 86_400_000;
const HOUR = 3_600_000;
const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);

/**
 * How far the moon is from the sun in the sky, in degrees: 0 is new, 90 the
 * first quarter, 180 full, 270 the last quarter. Right to about half a degree,
 * an hour of its way (Meeus, Astronomical Algorithms, chapter 48).
 */
export function moonAt(at: number): number {
  const t = (at / DAY - 10_957.5) / 36_525;
  const far = 297.8501921 + 445_267.1114034 * t;
  const sun = 357.5291092 + 35_999.0502909 * t;
  const moon = 134.9633964 + 477_198.8675055 * t;
  const angle =
    far + 6.289 * sin(moon) - 2.1 * sin(sun) + 1.274 * sin(2 * far - moon) + 0.658 * sin(2 * far) + 0.214 * sin(2 * moon) + 0.11 * sin(far);
  return ((angle % 360) + 360) % 360;
}

/** How much of it is lit, in percent. */
export const litOf = (angle: number): number => Math.round(50 * (1 + sin(angle - 90)));

export const PHASES = ["new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent"] as const;
export type Phase = (typeof PHASES)[number];

/** Its name: the four exact ones last about a day, the way between them the rest. */
export function phaseOf(angle: number): Phase {
  const quarter = Math.round(angle / 90);
  if (Math.abs(angle - quarter * 90) <= 6.1) return PHASES[(quarter % 4) * 2];
  return PHASES[Math.floor(angle / 90) * 2 + 1];
}

/** When it is next at an angle, in milliseconds. */
export function nextMoon(angle: number, from: number): number {
  const left = (at: number) => (angle - moonAt(at) + 360) % 360;
  let at = from;
  // It comes nearer every hour, and jumps back to 360 once it is past.
  while (left(at + 6 * HOUR) < left(at)) at += 6 * HOUR;
  let [before, after] = [at, at + 6 * HOUR];
  while (after - before > 60_000) {
    const middle = (before + after) / 2;
    if (left(middle) <= left(before)) before = middle;
    else after = middle;
  }
  return before;
}

/** The outline of the lit part, for a moon with its centre in 0 0. Seen from the south it is the other way round. */
export function litPath(angle: number, radius: number, south = false): string {
  const grows = angle < 180;
  const gone = grows ? angle : 360 - angle;
  const width = Math.abs(sin(gone - 90)) * radius;
  const right = grows !== south ? 1 : 0;
  const back = gone < 90 ? 1 - right : right;
  const n = (value: number) => Number(value.toFixed(2));
  return `M0 ${-radius}A${radius} ${radius} 0 0 ${right} 0 ${radius}A${n(width)} ${radius} 0 0 ${back} 0 ${-radius}Z`;
}
