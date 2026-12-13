"use client";

import { Environment } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { HexSphere, createWaveDeformation, type GeodesicFace } from "@/components/lab/website2/HexSphere";
import { STOPS } from "./camera";
import { contactPunt } from "./contactPlek";
import { toren } from "./toestand";
import { BOL, VELD_CYCLUS, veldKracht } from "./bolVeld";

// De gouden bol uit het lab, als kern die boven de kaart bij contact zweeft.
const POS = contactPunt(40, -1.2, 7.5);
const SCHAAL = 5;
const SLEUTEL = contactPunt(8, 8, 8);
const LICHT = "#ffa040";
// Standaard de hete lavavariant; ?bol=goud geeft de getemde.
const LAVA = !(typeof window !== "undefined" && new URLSearchParams(location.search).get("bol") === "goud");
const KERN = LAVA ? 400 : 40;
// Ademhaling buiten React: meestal dicht, af en toe opent hij zich even.
const ADEM = { nu: 0.3, doel: 1, cyclus: -1 };

const golf = createWaveDeformation(0.8, 2, 0.08, 0.03);
const vervorm = (face: GeodesicFace, t: number) => {
  const g = golf(face, t);
  const adem = 0.85 + ((Math.sin(t * 0.6) + 1) / 2) * (ADEM.nu - 0.85);
  return { scale: g.scale * (0.7 + adem * 0.3), offset: g.offset, twist: 0 };
};

export default function GoudenBol() {
  const groep = useRef<THREE.Group>(null);
  const kern = useRef<THREE.PointLight>(null);
  const gloed = useRef<THREE.Mesh>(null);
  const [dichtbij, zetDichtbij] = useState(false);

  // Begrens wat de bol schrijft, net als de eigen shaders (schoon): de zon in de HDRI geeft op een echte
  // GPU reflecties boven het half-float-bereik, en dan blaast de bloom het hele beeld wit.
  useEffect(() => {
    if (!dichtbij) return;
    const id = requestAnimationFrame(() => {
      groep.current?.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | undefined;
        if (!m || m.userData.begrensd) return;
        m.userData.begrensd = true;
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace(/}\s*$/, "  gl_FragColor = (gl_FragColor == gl_FragColor) ? clamp(gl_FragColor, 0.0, 16.0) : vec4(0.0, 0.0, 0.0, 1.0);\n}");
        };
        m.needsUpdate = true;
      });
    });
    return () => cancelAnimationFrame(id);
  }, [dichtbij]);

  useFrame(({ clock }, dt) => {
    // Alleen rekenen als contact in de buurt is: de bol vervormt elk frame.
    const bij = toren.u > STOPS - 2.2;
    if (bij !== dichtbij) zetDichtbij(bij);
    BOL.aan = bij;
    if (!groep.current || !bij) return;
    const t = clock.getElapsedTime();
    // In de maat van het veld: bij elke nieuwe golf ademt de bol uit en stuurt hij een ring weg,
    // en zijn licht staat op z'n felst als het veld het hoogst staat.
    const cyclus = Math.floor(t / VELD_CYCLUS), fase = t % VELD_CYCLUS;
    if (cyclus !== ADEM.cyclus && fase < 1) { ADEM.cyclus = cyclus; BOL.golf = t; }
    ADEM.doel = fase < 3 ? 0.5 : 1;
    const veld = veldKracht(t);
    ADEM.nu += (ADEM.doel - ADEM.nu) * Math.min(1, dt * 2);
    groep.current.rotation.y += dt * 0.15;
    groep.current.rotation.x = Math.sin(t * 0.05) * 0.1;
    groep.current.position.set(POS.x, POS.y + Math.sin(t * 0.4) * 0.6, POS.z);
    BOL.pos.copy(groep.current.position);
    BOL.open = (1 - ADEM.nu) / 0.55;
    if (kern.current) kern.current.intensity = KERN * (0.35 + veld * 0.8) * (1 + Math.sin(t * 2) * 0.1);
    if (gloed.current) gloed.current.scale.setScalar(0.11 + veld * 0.03);
  });

  if (!dichtbij) return null;
  return (
    <>
      <Environment files="/syferfontein_1d_clear_puresky_1k.exr" environmentIntensity={0.5} />
      <group ref={groep} position={POS} scale={SCHAAL}>
        <HexSphere radius={0.7} subdivisions={4} color={LAVA ? "#8B7355" : "#c9a25a"} wireframeColor={LICHT} getDeformation={vervorm} showLightRays lightRayColor={LICHT} lightRayIntensity={LAVA ? 4 : 1.5} />
        <mesh ref={gloed} scale={0.14}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshBasicMaterial color={new THREE.Color(LICHT).multiplyScalar(LAVA ? 4 : 2.5)} toneMapped={false} />
        </mesh>
        <pointLight ref={kern} color={LICHT} intensity={KERN} distance={60} decay={2} />
      </group>
      <pointLight position={SLEUTEL} intensity={1500} distance={120} decay={2} color="#fff2dd" />
      <pointLight position={[POS.x - 10, POS.y - 4, POS.z - 10]} intensity={300} distance={40} color="#7a50ff" />
    </>
  );
}
