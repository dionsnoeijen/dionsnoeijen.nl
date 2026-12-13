import * as THREE from "three";

// Gedeeld tussen de lavabol en de kaart, zodat ze in hetzelfde ritme ademen.
export const BOL = { pos: new THREE.Vector3(), open: 0, golf: -99, aan: false };
export const VELD_CYCLUS = 13;

// Hoe hoog het veld staat (0..1), dezelfde curve als de golf in de kaartshader, rond het midden.
export function veldKracht(t: number) {
  const f = (t % VELD_CYCLUS) - 0.5;
  const op = Math.min(1, Math.max(0, f));
  const omhoog = op * op * (3 - 2 * op);
  const neer = Math.min(1, Math.max(0, (f - 6.5) / 2));
  return omhoog * Math.pow(1 - neer * neer * (3 - 2 * neer), 1.5);
}
