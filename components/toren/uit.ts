import { STOPS } from "./camera";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Hoe ver de toren uiteen is: open bij binnenkomst, dicht in de kamers, aan het eind weer half uiteen.
export const uitVoor = (u: number) => 1 - smooth(0.04, 0.92, u) + 0.45 * smooth(STOPS - 1.85, STOPS - 1, u);
