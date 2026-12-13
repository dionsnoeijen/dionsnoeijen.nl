import * as THREE from "three";
import { KADER_MAAT, kaderPlek } from "./geometrie";
import { kaderLijst } from "./kaders";
import { toren } from "./toestand";

// Een geopend kader wordt een lang paneel; de bovenrand blijft waar het kader zat.
export const OPEN_H = 5.4;
const VULLING = 0.8;

// Hoogte van het paneel tijdens het openen: eerst naar voren, dan naar beneden uitschuiven.
export function paneelHoogte(openF: number) {
  const e = openF * openF * (3 - 2 * openF);
  const uit = Math.min(1, Math.max(0, (e - 0.35) / 0.65));
  return KADER_MAAT[1] + (toren.paneelH - KADER_MAAT[1]) * uit * uit * (3 - 2 * uit);
} // deel van de schermbreedte dat het paneel inneemt

const _n = new THREE.Vector3();

export function leesStand(index: number, fov: number, aspect: number, lees: number) {
  const { pos, rotY } = kaderPlek(kaderLijst[index].kamer, kaderLijst[index].j);
  const [w, h] = KADER_MAAT;
  const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  // Afstand waarop het paneel het gewenste deel van de breedte vult, of de hoogte bij een smal scherm.
  const d = Math.max(w / VULLING / (2 * tan * aspect), h / 0.9 / (2 * tan));
  const zichtH = 2 * d * tan;
  const marge = (zichtH - h) / 2 > 0.3 ? 0.3 : Math.max(0.1, (zichtH - h) / 2);
  const boven = pos[1] + h / 2;
  const max = Math.max(0, toren.paneelH + 2 * marge - zichtH);
  const y = boven + marge - zichtH / 2 - Math.min(lees, max);
  _n.set(Math.sin(rotY), 0, Math.cos(rotY));
  const kijk = new THREE.Vector3(pos[0], y, pos[2]);
  const oog = kijk.clone().addScaledVector(_n, d);
  return { oog, kijk, max };
}
