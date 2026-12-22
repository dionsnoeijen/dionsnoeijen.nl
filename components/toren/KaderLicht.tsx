"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { KADER_MAAT, kaderPlek } from "./geometrie";
import { KADERS } from "./kaders";
import { CONTACT_KADERS, contactPlek, isStaand } from "./contactPlek";
import { STOPS } from "./camera";
import { paneelHoogte } from "./lezen";
import { toren } from "./toestand";
import { uitVoor } from "./uit";

const MARGE = 0.9;

const vert = /* glsl */ `
  uniform float uSchaal;
  varying vec2 vP;
  void main() {
    vP = position.xy * vec2(1.0, uSchaal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Licht dat uit de randen van het kader groeit: slierten in regenboogkleuren die langs de rand stromen.
const frag = /* glsl */ `
  uniform float uTime;
  uniform float uAan;
  uniform vec2 uHalf;
  uniform vec2 uMuis;
  uniform float uElek;
  uniform float uZicht;
  varying vec2 vP;
  float h(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float ruis(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
  vec3 regenboog(float t) { return 0.5 + 0.5 * cos(6.2832 * (t + vec3(0.0, 0.33, 0.67))); }
  void main() {
    vec2 q = abs(vP) - uHalf;
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    // Positie langs de omtrek, als hoek rond het midden.
    float s = atan(vP.y * uHalf.x / uHalf.y, vP.x) / 6.2832 + 0.5;
    float t = uTime;
    float sliert = pow(ruis(s * 46.0 + t * 0.9) * ruis(s * 17.0 - t * 0.6 + 3.0), 1.6);
    float bereik = (0.06 + 0.55 * sliert) * uAan;
    float buiten = d > 0.0 ? exp(-d / max(bereik, 1e-3)) * (0.3 + 1.6 * sliert) : 0.0;
    float rand = exp(-abs(d) * 30.0) * 0.55;
    float binnen = d < 0.0 ? exp(d * 7.0) * 0.18 : 0.0;
    vec3 kleur = regenboog(s * 2.0 - t * 0.12 + d * 1.5);
    kleur = mix(vec3(1.0), kleur, smoothstep(0.0, 0.08, abs(d)) * 0.85 + 0.15);
    float a = (buiten + rand + binnen) * uAan;
    vec3 c = kleur * a;
    // De rand van het kader: één dun, rustig lijntje.
    float aaR = max(fwidth(d), 1e-4);
    c += vec3(0.93, 0.92, 0.9) * (1.0 - smoothstep(aaR * 0.6, aaR * 1.6, abs(d))) * 0.75 * uZicht * (1.0 - uElek * 0.6);

    // Elektrische rand (uit het oude RGB-lijnen-lab): bij de muis gaat de rand trillen,
    // splitst hij in drie kleuren met dunne storingslijntjes, en zit er een lichtpunt met stralen.
    if (uElek > 0.001) {
      vec2 m = uMuis;
      float dm = length(vP - m);
      float invloed = smoothstep(0.9, 0.0, dm) * uElek;
      float hoekM = atan(vP.y - m.y, vP.x - m.x);
      float g1 = fract(sin(floor(vP.x * 30.0 + t * 15.0) * 12.9898) * 43758.5453) * 2.0 - 1.0;
      float g2 = fract(sin(floor(vP.y * 25.0 - t * 10.0 + hoekM * 3.0) * 78.233) * 43758.5453) * 2.0 - 1.0;
      float g3 = fract(sin(floor(dm * 40.0 + t * 20.0) * 45.164) * 43758.5453) * 2.0 - 1.0;
      float piek = step(0.92, fract(sin(t * 40.0 + vP.x * 20.0) * 43758.5453)) * g1 * 1.2;
      float zoem = g1 * 0.3 + g2 * 0.25 + g3 * 0.15 + piek * 0.1;
      float verstoor = invloed * zoem * 0.05;
      float aa = max(fwidth(d), 1e-4);
      float dik = aa * 0.8;
      #define LIJN(x, w) (1.0 - smoothstep(w, w + aa, abs(x)))
      vec3 roze = vec3(1.0, 0.3, 0.65), wit = vec3(1.0, 0.95, 0.9), goud = vec3(1.0, 0.65, 0.3);
      vec3 el = roze * LIJN(d + verstoor, dik) + wit * LIJN(d, dik) + goud * LIJN(d - verstoor, dik);
      el += (roze * LIJN(d + verstoor * 1.8, dik * 0.4) + goud * LIJN(d - verstoor * 2.3, dik * 0.4)) * 0.5;
      // Lichtpunt op de rand bij de muis, met een stervormige flits.
      float opRand = smoothstep(0.12, 0.0, abs(d));
      float kern = smoothstep(0.22, 0.0, dm) * 1.3;
      float stralen = 0.0;
      for (float i = 0.0; i < 3.0; i++) stralen += pow(abs(sin(hoekM * 3.0 + i * 1.047 + t * 3.0)), 24.0);
      stralen *= smoothstep(0.5, 0.0, dm) * 0.35;
      el += mix(roze, goud, 0.5 + 0.5 * sin(t * 20.0)) * (kern + stralen) * opRand * invloed;
      c += el * (0.35 + 1.4 * invloed) * uElek;
      #undef LIJN
    }
    gl_FragColor = vec4(c, 1.0);
  }
`;

// Alle kaders met een lichtrand: die in de kamers (te openen) en de twee bij contact (niet te openen).
const ITEMS = [
  ...KADERS.flatMap((kamer, i) => kamer.map((k, j) => {
    const { pos, rotY } = kaderPlek(i, j);
    return { code: k.code, stop: i + 1, pos, quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0)), w: KADER_MAAT[0], h: KADER_MAAT[1], open: true };
  })),
  ...CONTACT_KADERS.map((k, i) => ({ code: k.code, stop: STOPS - 1, ...contactPlek(i), staand: contactPlek(i, true), w: k.w, h: k.h, open: false })),
];

export default function KaderLicht() {
  const items = ITEMS;
  const vlakken = useRef<(THREE.Mesh | null)[]>([]);
  const aan = useRef<number[]>(items.map(() => 0));
  const laatste = useRef(-1);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const muis = useMemo(() => new THREE.Vector2(), []);
  const materialen = useMemo(
    () => items.map((it) => new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uAan: { value: 0 }, uHalf: { value: new THREE.Vector2(it.w / 2, it.h / 2) }, uSchaal: { value: 1 }, uMuis: { value: new THREE.Vector2(99, 99) }, uElek: { value: 0 }, uZicht: { value: 0 } },
    })),
    [items],
  );

  useFrame(({ clock }, dt) => {
    const cam = toren.camera;
    const dicht = 1 - Math.min(1, uitVoor(toren.u) / 0.12);
    if (toren.open >= 0) laatste.current = toren.open;
    let wijst = false, onder = -1, contactOnder = -1;
    if (cam) {
      muis.set(toren.muis.x, toren.muis.y);
      ray.setFromCamera(muis, cam);
    }
    const st = cam ? isStaand((cam as THREE.PerspectiveCamera).aspect) : false;
    items.forEach((it, i) => {
      const m = vlakken.current[i];
      if (!m) return;
      // Contactkaders schuiven op een staand scherm groter onder elkaar, net als in ContactKaders.
      const staand = (it as { staand?: { pos: [number, number, number]; schaal: number } }).staand;
      if (staand && m.parent) {
        m.parent.position.set(...(st ? staand.pos : it.pos));
        m.parent.scale.setScalar(st ? staand.schaal : 1);
      }
      const { w, h } = it;
      const nabij = 1 - Math.min(1, Math.max(0, (Math.abs(toren.u - it.stop) - 0.35) / 0.4));
      // De kamerkaders horen bij de toren; de contactkaders niet.
      const zicht = (it.open ? dicht : 1) * nabij;
      let over = false, elek = 0;
      if (cam && zicht > 0.5) {
        const hit = ray.intersectObject(m)[0];
        if (hit) {
          const p = m.worldToLocal(hit.point.clone());
          over = Math.abs(p.x) < w / 2 + 0.05 && Math.abs(p.y) < h / 2 + 0.05;
          // Hoe dicht de muis bij de rand komt: daar wordt de rand elektrisch.
          const mx = p.x, my = p.y * m.scale.y, half = materialen[i].uniforms.uHalf.value;
          const qx = Math.abs(mx) - half.x, qy = Math.abs(my) - half.y;
          const rand = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
          elek = Math.max(0, 1 - Math.abs(rand) / 0.9);
          materialen[i].uniforms.uMuis.value.set(mx, my);
        }
      }
      wijst ||= over && toren.open < 0;
      if (over && toren.open < 0 && it.open) onder = i;
      if (over && toren.open < 0 && !it.open) contactOnder = i - (items.length - CONTACT_KADERS.length);
      // Het geopende kader houdt zijn rand, en die groeit mee met het paneel.
      const geopend = toren.openF > 0 && i === laatste.current;
      const hh = geopend ? paneelHoogte(toren.openF) : h;
      const s = (hh + MARGE * 2) / (h + MARGE * 2);
      m.scale.y = s;
      m.position.y = h / 2 - hh / 2;
      // Tot het eerste kader open is geweest, ademen de randen zacht: hier kun je op tikken.
      const wenk = it.open && !toren.ooitOpen ? 0.22 + 0.22 * Math.sin(clock.getElapsedTime() * 2.2) : 0;
      const doel = over || (geopend && toren.open >= 0) ? 1 : wenk;
      aan.current[i] += (doel - aan.current[i]) * Math.min(1, dt * (over ? 2.2 : 1.4));
      const u = materialen[i].uniforms;
      u.uTime.value = clock.getElapsedTime();
      u.uAan.value = aan.current[i] * zicht * (geopend ? 1 : 1 - toren.openF);
      u.uSchaal.value = s;
      u.uZicht.value = zicht;
      u.uElek.value += (elek * zicht - u.uElek.value) * Math.min(1, dt * 8);
      u.uHalf.value.y = hh / 2;
      m.visible = true;
    });
    toren.kaderOnder = onder;
    toren.contactOnder = contactOnder;
    document.body.style.cursor = wijst ? "pointer" : "";
  });

  return (
    <>
      {items.map((it, i) => (
        <group key={it.code} position={it.pos} quaternion={it.quat}>
          <mesh ref={(m) => { vlakken.current[i] = m; }} position={[0, 0, 0.03]} material={materialen[i]} renderOrder={6}>
            <planeGeometry args={[it.w + MARGE * 2, it.h + MARGE * 2]} />
          </mesh>
        </group>
      ))}
    </>
  );
}
