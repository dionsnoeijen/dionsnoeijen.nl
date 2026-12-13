"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GAAS_HEX } from "./kleuren";

type V3 = [number, number, number];

// De wieken van de molen op het Hollandse plateau: vier roeden met een hekwerk, langzaam draaiend.
function bouwWieken() {
  const wieken = new THREE.Group();
  const vul = new THREE.MeshBasicMaterial({ color: 0x08080a, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const lijn = new THREE.LineBasicMaterial({ color: GAAS_HEX, transparent: true, opacity: 0.75 });
  const kubus = new THREE.BoxGeometry(1, 1, 1), rand = new THREE.EdgesGeometry(kubus);
  const blok = (ouder: THREE.Object3D, maat: V3, pos: V3) => {
    const m = new THREE.Mesh(kubus, vul);
    m.scale.set(...maat);
    m.position.set(...pos);
    m.add(new THREE.LineSegments(rand, lijn));
    ouder.add(m);
  };
  blok(wieken, [0.5, 0.5, 0.5], [0, 0, 0]);
  for (let k = 0; k < 4; k++) {
    const roe = new THREE.Group();
    roe.rotation.z = (k / 4) * Math.PI * 2;
    wieken.add(roe);
    blok(roe, [0.14, 6.2, 0.14], [0, 3.1, 0]);
    // Het hekwerk aan één kant van de roe: latten dwars, twee langsribben.
    const pts: number[] = [];
    const x0 = 0.12, x1 = 1.15, y0 = 1.1, y1 = 6.0;
    for (const x of [x0, x1]) pts.push(x, y0, 0, x, y1, 0);
    for (let y = y0; y <= y1 + 1e-3; y += 0.35) pts.push(x0, y, 0, x1, y, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    roe.add(new THREE.LineSegments(g, lijn));
    const doek = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshBasicMaterial({ color: 0x0c0c10, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    doek.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.02);
    roe.add(doek);
  }
  return wieken;
}

export default function Molen({ pos, rotY }: { pos: V3; rotY: number }) {
  const groep = useRef<THREE.Group>(null);
  const wieken = useRef<THREE.Group | null>(null);
  useEffect(() => {
    const w = bouwWieken();
    wieken.current = w;
    groep.current?.add(w);
    return () => { w.removeFromParent(); };
  }, []);
  useFrame((_, dt) => {
    if (wieken.current) wieken.current.rotation.z -= Math.min(dt, 0.1) * 0.55;
  });
  // Iets kleiner dan de bouwmaat, zodat de wieken vrij van de bergwand en de koepels draaien.
  return <group ref={groep} position={pos} rotation={[0, rotY, 0]} scale={0.8} />;
}
