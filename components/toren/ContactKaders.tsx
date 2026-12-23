"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CONTACT } from "@/components/contact";
import { STOPS } from "./camera";
import { CONTACT_KADERS, contactPlek, isStaand } from "./contactPlek";
import { toren } from "./toestand";

const FONT = "/fonts/Geist-Regular.ttf";
type Tekst = { fillOpacity: number };
// Tekstblok met de gegevens: afstand vanaf de bovenrand van het kader, en de hoogte van een regel.
const REGELS_TOP = 0.85, LETTER = 0.12, REGEL = 1.55;

// Contact bij de laatste stop: links de foto, rechts de gegevens, als kaders in de scene
// met dezelfde lichtrand als de kaders in de kamers. Klik op het telefoonnummer belt, de rest opent de mail.
export default function ContactKaders() {
  const plekken = useMemo(() => CONTACT_KADERS.map((_, i) => contactPlek(i)), []);
  const staand = useMemo(() => CONTACT_KADERS.map((_, i) => contactPlek(i, true)), []);
  const kaders = useRef<(THREE.Group | null)[]>([]);
  const groep = useRef<THREE.Group>(null);
  const teksten = useRef<Tekst[]>([]);
  const vlakken = useRef<THREE.MeshBasicMaterial[]>([]);
  const foto = useMemo(() => {
    if (!CONTACT.foto) return null;
    const t = new THREE.TextureLoader().load(CONTACT.foto);
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }, []);
  const mail = CONTACT.regels.find((r) => r.includes("@"));
  const telRij = CONTACT.regels.findIndex((r) => r.startsWith("+"));

  useEffect(() => {
    const ray = new THREE.Raycaster();
    const klik = (e: MouseEvent) => {
      const kader = kaders.current[1];
      if (toren.contactOnder !== 1 || !kader || !toren.camera) return;
      // Op welke regel is er geklikt? Iets ruimer naar boven, zodat een duim het nummer makkelijk raakt.
      ray.setFromCamera(new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1), toren.camera);
      const raak = ray.intersectObject(kader.children[0])[0];
      if (raak && telRij >= 0) {
        const rij = (CONTACT_KADERS[1].h / 2 - REGELS_TOP - kader.worldToLocal(raak.point).y) / (LETTER * REGEL);
        if (rij > telRij - 0.6 && rij < telRij + 1) { window.location.href = `tel:${CONTACT.regels[telRij].replace(/\s/g, "")}`; return; }
      }
      if (mail) window.location.href = `mailto:${mail}`;
    };
    window.addEventListener("click", klik);
    return () => window.removeEventListener("click", klik);
  }, [mail, telRij]);

  useFrame(({ camera }) => {
    // Liggend naast elkaar, staand groter onder elkaar.
    const st = isStaand((camera as THREE.PerspectiveCamera).aspect);
    kaders.current.forEach((g, i) => {
      if (!g) return;
      const pl = st ? staand[i] : plekken[i];
      g.position.set(...pl.pos);
      g.scale.setScalar(pl.schaal);
    });
    const f = Math.min(1, Math.max(0, 1 - (Math.abs(toren.u - (STOPS - 1)) - 0.15) / 0.35));
    if (groep.current) groep.current.visible = f > 0.01;
    for (const t of teksten.current) t.fillOpacity = f;
    vlakken.current.forEach((m, i) => { m.opacity = f * (i === 0 ? 0.85 : 1); });
  });

  const registreer = (t: Tekst | null) => { if (t && !teksten.current.includes(t)) teksten.current.push(t); };
  const vlak = (m: THREE.MeshBasicMaterial | null) => { if (m && !vlakken.current.includes(m)) vlakken.current.push(m); };
  const [A, B] = CONTACT_KADERS;
  const regels = CONTACT.regels.length ? CONTACT.regels : ["Details to follow"];
  // Afbeelding vullend in het kader (object-fit: cover).
  const fotoBeeld = 1500 / 1125, kaderBeeld = A.w / A.h;
  const herhaal: [number, number] = kaderBeeld < fotoBeeld ? [kaderBeeld / fotoBeeld, 1] : [1, fotoBeeld / kaderBeeld];

  return (
    <group ref={groep} visible={false}>
      <group ref={(g) => { kaders.current[0] = g; }} position={plekken[0].pos} quaternion={plekken[0].quat}>
        <mesh renderOrder={4}>
          <planeGeometry args={[A.w, A.h]} />
          <meshBasicMaterial ref={vlak} color="#070708" transparent opacity={0} />
        </mesh>
        {foto && (
          <mesh position={[0, 0, 0.01]} renderOrder={5}>
            <planeGeometry args={[A.w - 0.08, A.h - 0.08]} />
            <meshBasicMaterial ref={vlak} map={foto} transparent opacity={0} toneMapped={false}
              onUpdate={(m) => { if (m.map) { m.map.repeat.set(...herhaal); m.map.offset.set((1 - herhaal[0]) / 2, (1 - herhaal[1]) / 2); } }} />
          </mesh>
        )}
      </group>
      <group ref={(g) => { kaders.current[1] = g; }} position={plekken[1].pos} quaternion={plekken[1].quat}>
        <mesh renderOrder={4}>
          <planeGeometry args={[B.w, B.h]} />
          <meshBasicMaterial ref={vlak} color="#070708" transparent opacity={0} />
        </mesh>
        <Text ref={registreer} font={FONT} fontSize={0.085} letterSpacing={0.3} color="#ecebe6" anchorX="left" anchorY="top" position={[-B.w / 2 + 0.22, B.h / 2 - 0.2, 0.02]} fillOpacity={0}>
          CONTACT
        </Text>
        <Text ref={registreer} font={FONT} fontSize={0.2} letterSpacing={0.1} color="#ecebe6" anchorX="left" anchorY="top" position={[-B.w / 2 + 0.22, B.h / 2 - 0.42, 0.02]} fillOpacity={0}>
          DION SNOEIJEN
        </Text>
        <Text ref={registreer} font={FONT} fontSize={LETTER} lineHeight={REGEL} color="#ecebe6" anchorX="left" anchorY="top" position={[-B.w / 2 + 0.22, B.h / 2 - REGELS_TOP, 0.02]} fillOpacity={0}>
          {regels.join("\n")}
        </Text>
      </group>
    </group>
  );
}
