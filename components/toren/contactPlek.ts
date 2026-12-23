import * as THREE from "three";
import { POSES } from "./camera";

// De twee contactkaders zweven voor de camera van de laatste stop: links de foto, rechts de gegevens.
// Op een staand scherm (telefoon) staan ze groter onder elkaar, anders is de tekst onleesbaar klein.
export const CONTACT_KADERS = [
  { code: "C.A", w: 2.15, h: 2.7, x: -2.6, y: -0.75, staand: { x: 0, y: 3.3, s: 1.7 } },
  { code: "C.B", w: 3.3, h: 2.25, x: 1.75, y: -0.975, staand: { x: 0, y: -2.3, s: 2.35 } },
];
export const isStaand = (aspect: number) => aspect < 0.9;
const AFSTAND = 10;

export function contactPlek(i: number, staand = false) {
  const p = POSES[POSES.length - 1];
  const oog = new THREE.Vector3(Math.sin(p.hoek) * p.r, p.y, Math.cos(p.hoek) * p.r);
  const doel = new THREE.Vector3(0, p.kijkY, 0);
  const vooruit = doel.clone().sub(oog).normalize();
  const rechts = new THREE.Vector3().crossVectors(vooruit, new THREE.Vector3(0, 1, 0)).normalize();
  const boven = new THREE.Vector3().crossVectors(rechts, vooruit);
  const k = CONTACT_KADERS[i];
  const x = staand ? k.staand.x : k.x, y = staand ? k.staand.y : k.y;
  const pos = oog.clone().addScaledVector(vooruit, AFSTAND).addScaledVector(rechts, x).addScaledVector(boven, y);
  // Lokale +z wijst naar de camera, net als bij de kaders in de kamers.
  const quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, pos.clone().add(vooruit), boven));
  return { pos: pos.toArray() as [number, number, number], quat, schaal: staand ? k.staand.s : 1 };
}

// Een punt in het contactbeeld: `afstand` voor de camera, x/y in wereldeenheden opzij en omhoog.
export function contactPunt(afstand: number, x: number, y: number) {
  const p = POSES[POSES.length - 1];
  const oog = new THREE.Vector3(Math.sin(p.hoek) * p.r, p.y, Math.cos(p.hoek) * p.r);
  const vooruit = new THREE.Vector3(0, p.kijkY, 0).sub(oog).normalize();
  const rechts = new THREE.Vector3().crossVectors(vooruit, new THREE.Vector3(0, 1, 0)).normalize();
  const boven = new THREE.Vector3().crossVectors(rechts, vooruit);
  return oog.addScaledVector(vooruit, afstand).addScaledVector(rechts, x).addScaledVector(boven, y);
}
