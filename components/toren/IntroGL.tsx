"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { toren } from "./toestand";

// Het openingsbeeld in de scene zelf: logo, glow en naam hangen op een vlak voor de camera,
// zodat brokstukken die dichterbij zijn er echt overheen vliegen.
const AFSTAND = 34;
const FONT = "/fonts/Geist-Regular.ttf";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const logoVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
// Scherp logo in gebroken wit, met een regenboogglow uit een vervaagde kopie die langzaam van kleur verschuift.
const logoFrag = /* glsl */ `
  uniform sampler2D uScherp;
  uniform sampler2D uZacht;
  uniform float uTime;
  uniform float uZicht;
  varying vec2 vUv;
  void main() {
    float vorm = texture2D(uScherp, vUv).a;
    float gloed = texture2D(uZacht, vUv).a;
    vec3 regenboog = 0.55 + 0.45 * cos(6.2832 * (vUv.x * 0.6 - vUv.y * 0.4 - uTime * 0.12 + vec3(0.0, 0.33, 0.67)));
    vec3 c = regenboog * gloed * 1.6 * (1.0 - vorm) + vec3(0.925, 0.92, 0.9) * vorm;
    float a = max(vorm, gloed * 0.85) * uZicht;
    gl_FragColor = vec4(c, a);
  }
`;

// Eén openingsbeeld in de scene: de uniforms leven op moduleniveau.
const U = {
  uScherp: { value: null as THREE.Texture | null },
  uZacht: { value: null as THREE.Texture | null },
  uTime: { value: 0 },
  uZicht: { value: 0 },
};

function maakTexturen(img: HTMLImageElement, verhouding: number) {
  const maat = 512, rand = 96;
  const teken = (blur: number) => {
    const c = document.createElement("canvas");
    c.width = c.height = maat;
    const ctx = c.getContext("2d")!;
    if (blur > 0) ctx.filter = `blur(${blur}px)`;
    const w = maat - rand * 2, h = w / verhouding;
    ctx.drawImage(img, rand, (maat - h) / 2, w, h);
    if (blur > 0) { ctx.filter = `blur(${blur / 3}px)`; ctx.drawImage(img, rand, (maat - h) / 2, w, h); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
  return [teken(0), teken(26)] as const;
}

export default function IntroGL() {
  const groep = useRef<THREE.Group>(null);
  const teksten = useRef<{ fillOpacity: number; outlineOpacity: number }[]>([]);
  const start = useRef(-1);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: logoVert, fragmentShader: logoFrag, transparent: true, depthWrite: false,
    uniforms: U,
  }), []);

  useEffect(() => {
    // Het SVG heeft width="100%": zonder vaste maat geeft de browser wisselende afmetingen (het logo werd
    // soms smaller). Daarom zetten we de maat zelf, uit de viewBox.
    let url = "";
    fetch("/logo.svg").then((r) => r.text()).then((svg) => {
      const [, , vw, vh] = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].trim().split(/\s+/).map(Number) ?? [0, 0, 440, 420];
      const vast = svg.replace(/<svg([^>]*?)\swidth="[^"]*"/, "<svg$1").replace(/<svg([^>]*?)\sheight="[^"]*"/, "<svg$1").replace("<svg", `<svg width="${vw}" height="${vh}"`);
      const img = new Image();
      img.onload = () => {
        // Het SVG heeft geen vulkleur: zwart op transparant is genoeg, we gebruiken alleen de alfa.
        const [scherp, zacht] = maakTexturen(img, vw / vh);
        U.uScherp.value = scherp;
        U.uZacht.value = zacht;
      };
      url = URL.createObjectURL(new Blob([vast], { type: "image/svg+xml" }));
      img.src = url;
    }).catch(() => {});
    return () => { if (url) URL.revokeObjectURL(url); };
  }, []);

  const vooruit = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, clock }) => {
    const g = groep.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    if (toren.klaar && start.current < 0) start.current = t;
    // Het logo staat er meteen (de preloader toonde het al); de tekst komt erbij.
    const binnen = start.current < 0 ? 0 : smooth(0.3, 2.2, t - start.current);
    const weg = 1 - smooth(0.03, 0.3, toren.u);
    const zicht = binnen * weg;
    const logoZicht = (start.current < 0 ? 0 : 1) * weg;
    g.visible = logoZicht > 0.005;
    if (!g.visible) return;
    camera.getWorldDirection(vooruit);
    g.position.copy(camera.position).addScaledVector(vooruit, AFSTAND);
    g.quaternion.copy(camera.quaternion);
    // Even groot op het scherm, ongeacht de beeldhoek.
    const cam = camera as THREE.PerspectiveCamera;
    const h = 2 * AFSTAND * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    // Op een smal scherm schalen naar de breedte, zodat de naam erop past.
    g.scale.setScalar(Math.min(h, (h * cam.aspect) / 1.05));
    g.position.addScaledVector(camera.up, -h * smooth(0.03, 0.3, toren.u) * 0.06);
    U.uTime.value = t;
    U.uZicht.value = logoZicht;
    for (const tx of teksten.current) { tx.fillOpacity = zicht; tx.outlineOpacity = zicht * 0.4; }
  });

  const registreer = (t: { fillOpacity: number; outlineOpacity: number } | null) => {
    if (t && !teksten.current.includes(t)) teksten.current.push(t);
  };
  // Maten als deel van de schermhoogte.
  return (
    <group ref={groep}>
      <mesh position={[0, 0.055, 0]} material={mat} renderOrder={30}>
        <planeGeometry args={[0.27, 0.27]} />
      </mesh>
      <Text ref={registreer} renderOrder={31} font={FONT} fontSize={0.04} letterSpacing={0.3} color="#ecebe6" anchorX="center" anchorY="middle" position={[0.006, -0.072, 0]}
        outlineWidth={0.02} outlineBlur={0.05} outlineColor="#070708" outlineOpacity={0} fillOpacity={0}>
        DION SNOEIJEN
      </Text>
      <Text ref={registreer} renderOrder={31} font={FONT} fontSize={0.0125} letterSpacing={0.5} color="#ecebe6" anchorX="center" anchorY="middle" position={[0.003, -0.112, 0]}
        outlineWidth={0.01} outlineBlur={0.025} outlineColor="#070708" outlineOpacity={0} fillOpacity={0}>
        DIGITAL CRAFTSMAN
      </Text>
    </group>
  );
}
