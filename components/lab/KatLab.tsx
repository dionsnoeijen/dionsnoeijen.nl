"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { bouwKat, nieuweKat, poseer, type Delen, type Modus } from "@/components/toren/Kat";

// De kat van dichtbij, op een loopband: lopen, rennen, springen, zitten, steeds opnieuw.
const ROOSTER: [Modus, number, number][] = [["loop", 0.85, 5], ["ren", 2.4, 4], ["loop", 0.85, 2], ["sprong", 0, 0.7], ["zit", 0, 5]];
const k = nieuweKat();
k.pos.set(0.5, 0, 0);

function Loopband() {
  const groep = useRef<THREE.Group>(null);
  const delen = useRef<Delen | null>(null);
  const klok = useRef({ i: 0, t: 0 });
  useEffect(() => {
    const d = bouwKat();
    d.wortel.scale.setScalar(2.5);
    delen.current = d;
    groep.current?.add(d.wortel);
    return () => { d.wortel.removeFromParent(); };
  }, []);
  useFrame(({ clock, camera }, dt) => {
    const d = delen.current;
    if (!d) return;
    const c = klok.current;
    c.t += dt;
    if (c.t > ROOSTER[c.i][2]) { c.t = 0; c.i = (c.i + 1) % ROOSTER.length; }
    const [modus, v, duur] = ROOSTER[c.i];
    k.modus = modus;
    k.snelheid += (v - k.snelheid) * Math.min(1, dt * 3);
    k.sprongF = modus === "sprong" ? c.t / duur : 0;
    k.kop = Math.PI / 2;
    poseer(d, k, clock.getElapsedTime(), dt, camera);
    d.wortel.position.y = modus === "sprong" ? Math.sin(k.sprongF * Math.PI) * 0.5 : 0;
  });
  return <group ref={groep} />;
}

export function KatLab() {
  return (
    <div className="h-screen w-screen bg-black">
      <Canvas camera={{ position: [0.9, 0.9, 2.6], fov: 35 }}>
        <gridHelper args={[6, 24, "#333", "#1a1a1a"]} />
        <Loopband />
        <OrbitControls target={[0.5, 0.35, 0]} />
      </Canvas>
    </div>
  );
}
