"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GAAS_HEX } from "./kleuren";
import { KLOOF_AS } from "./geometrie";

// Leven in de kloof: een paar drones die langs de kloof vliegen, met knipperende navigatielichten.
const AANTAL = 5;
// De drones leven buiten React: ze bewegen elk frame.
let DRONES: Drone[] = [];
const AS = new THREE.Vector3(Math.sin(KLOOF_AS), 0, Math.cos(KLOOF_AS));
const DWARS = new THREE.Vector3(Math.cos(KLOOF_AS), 0, -Math.sin(KLOOF_AS));

interface Drone { groep: THREE.Group; rood: THREE.Mesh; groen: THREE.Mesh; flits: THREE.Mesh; snel: number; fase: number; baan: number; hoogte: number; richting: number }

function bouw(i: number): Drone {
  const groep = new THREE.Group();
  const vul = new THREE.MeshBasicMaterial({ color: 0x060608 });
  const lijn = new THREE.LineBasicMaterial({ color: GAAS_HEX, transparent: true, opacity: 0.7 });
  const kubus = new THREE.BoxGeometry(1, 1, 1), rand = new THREE.EdgesGeometry(kubus);
  const blok = (maat: [number, number, number], pos: [number, number, number]) => {
    const m = new THREE.Mesh(kubus, vul);
    m.scale.set(...maat);
    m.position.set(...pos);
    m.add(new THREE.LineSegments(rand, lijn));
    groep.add(m);
  };
  // Romp met vier armen en rotoren.
  blok([0.5, 0.18, 0.7], [0, 0, 0]);
  for (const [x, z] of [[-0.55, -0.5], [0.55, -0.5], [-0.55, 0.5], [0.55, 0.5]]) {
    blok([0.6, 0.05, 0.06], [x / 2, 0, z]);
    blok([0.5, 0.02, 0.5], [x, 0.08, z]);
  }
  // Lichtjes boven 1, zodat de bloom ze laat gloeien.
  const lampje = (kleur: [number, number, number], pos: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(...kleur), toneMapped: false }));
    m.position.set(...pos);
    groep.add(m);
    return m;
  };
  const rood = lampje([4, 0.3, 0.3], [-0.85, 0.02, 0]);
  const groen = lampje([0.3, 4, 0.6], [0.85, 0.02, 0]);
  const flits = lampje([5, 5, 5], [0, -0.12, 0]);
  const r = (n: number) => { const x = Math.sin(i * 91.7 + n * 13.3) * 43758.5; return x - Math.floor(x); };
  return { groep, rood, groen, flits, snel: 4 + r(1) * 5, fase: r(2) * 200, baan: (r(3) - 0.5) * 34, hoogte: -40 + r(4) * 55, richting: r(5) > 0.5 ? 1 : -1 };
}

export default function Vliegers() {
  const groep = useRef<THREE.Group>(null);

  useEffect(() => {
    const ds = Array.from({ length: AANTAL }, (_, i) => bouw(i));
    DRONES = ds;
    ds.forEach((d) => groep.current?.add(d.groep));
    return () => ds.forEach((d) => d.groep.removeFromParent());
  }, []);


  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    for (const d of DRONES) {
      // Heen en weer langs de kloof, met een zachte slinger opzij en op en neer.
      const lengte = 200;
      const s = ((t * d.snel + d.fase) % lengte) * d.richting;
      const a = d.richting > 0 ? -120 + (s % lengte) : 80 + (s % lengte);
      const p = d.baan + Math.sin(t * 0.3 + d.fase) * 6;
      const y = d.hoogte + Math.sin(t * 0.5 + d.fase * 2) * 2.5;
      const vorig = d.groep.position.clone();
      d.groep.position.copy(AS).multiplyScalar(a).addScaledVector(DWARS, p).setY(y);
      const v = d.groep.position.clone().sub(vorig);
      if (v.lengthSq() > 1e-6) d.groep.rotation.y = Math.atan2(v.x, v.z);
      d.groep.rotation.z = Math.sin(t * 0.3 + d.fase) * 0.15;
      d.groep.scale.setScalar(1.6);
      const knip = (Math.sin(t * 6 + d.fase) > 0.2 ? 1 : 0.15);
      d.rood.visible = d.groen.visible = knip > 0.5;
      d.flits.visible = (t * 1.3 + d.fase) % 1 < 0.06;
    }
  });

  return <group ref={groep} />;
}
