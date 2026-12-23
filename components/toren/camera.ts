import { BODEM, KAMER_HOEKEN, kamerY } from "./geometrie";

export interface Pose { hoek: number; r: number; y: number; kijkY: number; fov: number }

export const POSES: Pose[] = [
  { hoek: 0.35, r: 112, y: -18, kijkY: -18, fov: 36 },
  ...KAMER_HOEKEN.map((hoek, i) => ({ hoek, r: 15, y: kamerY(i) + 2.2, kijkY: kamerY(i) + 1.3, fov: 40 })),
  // Contact: onder de toren, schuin naar beneden op de kaart in de kloofbodem.
  { hoek: 7.0, r: 30, y: BODEM - 4, kijkY: -112, fov: 40 },
];

export const STOPS = POSES.length;
// Scrollafstand tussen twee stops, in svh.
export const STOP_SVH = 90;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const klem = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function pose(u: number): Pose {
  const k = klem(u, 0, STOPS - 1);
  const i = Math.min(Math.floor(k), STOPS - 2);
  const t = klem((k - i - 0.12) / 0.76, 0, 1); // korte rust bij elke stop
  const e = t * t * t * (t * (t * 6 - 15) + 10);
  const a = POSES[i], b = POSES[i + 1];
  const tussenKamers = i > 0 && i < STOPS - 2;
  return {
    hoek: lerp(a.hoek, b.hoek, e),
    r: Math.exp(lerp(Math.log(a.r), Math.log(b.r), e)) + (tussenKamers ? 10 * Math.sin(Math.PI * e) : 0),
    y: lerp(a.y, b.y, e),
    kijkY: lerp(a.kijkY, b.kijkY, e),
    fov: lerp(a.fov, b.fov, e),
  };
}
