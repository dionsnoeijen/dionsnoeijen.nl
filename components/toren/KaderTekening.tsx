"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { KADER_MAAT } from "./geometrie";
import { KAMER_KLEUREN } from "./kamerKleur";
import { GAAS } from "./kleuren";
import { toren } from "./toestand";
import type { Doorzicht } from "./LogoVlak";

export type Tekening = "podcast" | "boek" | "ontwerp" | "cursus" | "spreken";
const SOORT: Record<Tekening, number> = { podcast: 0, boek: 1, ontwerp: 2, cursus: 3, spreken: 4 };

const vert = /* glsl */ `
  varying vec2 vP;
  void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// Lijntekeningen op de gesloten kaders, in dezelfde dunne lijn als de toren. vP in wereldmaat (2,2 x 1,6).
const frag = /* glsl */ `
  uniform float uT;
  uniform float uZicht;
  uniform float uAan;
  uniform float uSoort;
  uniform vec3 uLijn;
  uniform vec3 uAccent;
  varying vec2 vP;
  float px;
  float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
  float ruis(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
  float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, r = b - a; return length(q - r * clamp(dot(q, r) / max(dot(r, r), 1e-6), 0.0, 1.0)); }
  float streep(float d) { return 1.0 - smoothstep(0.005, 0.005 + px * 1.3, d); }
  float stip(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r, r + px * 1.3, length(p - c)); }
  float cirkel(vec2 p, vec2 c, float r) { return streep(abs(length(p - c) - r)); }
  vec2 bez(vec2 a, vec2 b, vec2 c, vec2 d, float t) { float s = 1.0 - t; return s*s*s*a + 3.0*s*s*t*b + 3.0*s*t*t*c + t*t*t*d; }

  // Microfoon, met aan weerszijden de stem als balkjes.
  vec2 podcast(vec2 p) {
    vec2 m = p - vec2(0.0, -0.1);
    float kop = length(m - vec2(0.0, clamp(m.y, -0.06, 0.12))) - 0.1;
    float l = streep(abs(kop));
    for (int i = 0; i < 3; i++) l = max(l, streep(abs(m.y - 0.1 + float(i) * 0.06)) * step(kop, 0.0) * 0.6);
    float beugel = abs(length(m - vec2(0.0, -0.06)) - 0.17);
    l = max(l, streep(beugel) * step(m.y, -0.06));
    l = max(l, streep(seg(m, vec2(0.0, -0.23), vec2(0.0, -0.36))));
    l = max(l, streep(seg(m, vec2(-0.1, -0.36), vec2(0.1, -0.36))));
    float x = abs(p.x), k = floor(x / 0.05), cx = (k + 0.5) * 0.05;
    float a = 0.0;
    if (cx > 0.25 && cx < 0.92) {
      float hoog = (0.02 + 0.24 * pow(ruis(k * 0.55 - uT * 2.6), 1.7) * (0.6 + 0.4 * ruis(k * 1.9 + uT * 4.0))) * (1.0 - smoothstep(0.55, 0.95, cx) * 0.8);
      a = streep(seg(vec2(x, p.y + 0.1), vec2(cx, -hoog), vec2(cx, hoog)));
    }
    return vec2(l, a);
  }

  // Open boek waarvan telkens een bladzijde omslaat.
  vec2 boek(vec2 p) {
    vec2 q = p - vec2(0.0, -0.42);
    float l = streep(seg(q, vec2(0.0), vec2(0.0, 0.46)));
    vec2 z = vec2(abs(q.x), q.y);
    float buig = 0.09 * sin(clamp(z.x / 0.66, 0.0, 1.0) * 3.1416) - 0.0;
    float in1 = step(z.x, 0.66);
    l = max(l, streep(abs(z.y - buig)) * in1);
    l = max(l, streep(abs(z.y - buig - 0.46)) * in1);
    l = max(l, streep(abs(z.y - buig + 0.035)) * in1 * 0.5);
    l = max(l, streep(seg(z, vec2(0.66, -0.035), vec2(0.66, 0.46))));
    // Tekstregels.
    float r = (z.y - buig - 0.07) / 0.055, rij = floor(r);
    if (rij >= 0.0 && rij < 6.0 && z.x > 0.08) {
      float lang = 0.34 + 0.22 * h1(rij + (q.x > 0.0 ? 7.0 : 1.0));
      l = max(l, streep(abs(fract(r) - 0.5) * 0.055) * step(z.x, 0.04 + lang) * 0.38);
    }
    // De bladzijde: draait van rechts naar links.
    float f = smoothstep(0.0, 0.42, fract(uT * 0.16));
    float c = cos(f * 3.1416), op = sin(f * 3.1416);
    vec2 punt = vec2(0.66 * c, 0.2 * op);
    float a = 0.0;
    if (op > 0.01) {
      float t = clamp(q.x / (abs(punt.x) < 1e-3 ? 1e-3 : punt.x), 0.0, 1.0);
      float yb = punt.y * t + 0.09 * sin(t * 3.1416);
      float bin = step(0.0, q.x * sign(punt.x)) * step(abs(q.x), abs(punt.x));
      a = max(streep(abs(q.y - yb)), streep(abs(q.y - yb - 0.46))) * bin;
      a = max(a, streep(seg(q, punt, punt + vec2(0.0, 0.46))));
    }
    return vec2(l, a);
  }

  // Een curve met zijn ankers en handvatten, die steeds een andere vorm zoekt.
  vec2 ontwerp(vec2 p) {
    vec2 g = abs(fract(p / 0.12) - 0.5) * 0.12;
    float l = (1.0 - smoothstep(0.004, 0.004 + px * 1.3, length(g - 0.06))) * 0.3 * step(p.y, 0.24) * step(-0.68, p.y) * step(abs(p.x), 0.96);
    float t = uT * 0.45;
    vec2 A = vec2(-0.78, -0.45), D = vec2(0.78, 0.02 + 0.05 * sin(t));
    vec2 B = vec2(-0.35 + 0.2 * sin(t), 0.18 + 0.1 * cos(t * 1.3)), C = vec2(0.25 + 0.2 * cos(t * 0.8), -0.58 + 0.1 * sin(t * 1.1));
    float d = 9.0;
    vec2 v = A;
    for (int i = 1; i <= 24; i++) { vec2 n = bez(A, B, C, D, float(i) / 24.0); d = min(d, seg(p, v, n)); v = n; }
    float a = 1.0 - smoothstep(0.008, 0.008 + px * 1.3, d);
    l = max(l, max(streep(seg(p, A, B)), streep(seg(p, D, C))) * 0.55);
    l = max(l, max(stip(p, B, 0.022), stip(p, C, 0.022)));
    vec2 qa = abs(p - A), qd = abs(p - D);
    l = max(l, max(streep(abs(max(qa.x, qa.y) - 0.03)), streep(abs(max(qd.x, qd.y) - 0.03))));
    a = max(a, stip(p, bez(A, B, C, D, 0.5 + 0.5 * sin(uT * 0.7)), 0.03));
    return vec2(l, a);
  }

  // Een trap die je stap voor stap opgaat.
  vec2 cursus(vec2 p) {
    float l = 0.0, n = 7.0, b = 0.25, s = 0.105;
    vec2 o = vec2(-0.875, -0.66);
    for (float i = 0.0; i < 7.0; i++) {
      vec2 a = o + vec2(i * b, i * s);
      l = max(l, streep(seg(p, a, a + vec2(0.0, s))));
      l = max(l, streep(seg(p, a + vec2(0.0, s), a + vec2(b, s))));
    }
    float trede = clamp(floor((p.x - o.x) / b), 0.0, 6.0);
    float onder = step(p.y, o.y + (trede + 1.0) * s) * step(o.y, p.y) * step(abs(p.x), 0.875);
    float k = (p.x - p.y) / 0.045;
    l = max(l, (1.0 - smoothstep(0.08, 0.08 + px * 30.0, abs(fract(k) - 0.5))) * onder * 0.22);
    float f = mod(uT * 0.7, n + 1.0), i = min(floor(f), n - 1.0), u = f < n ? smoothstep(0.35, 1.0, fract(f)) : 1.0;
    float van = i, naar = min(i + 1.0, n - 1.0);
    vec2 bal = o + vec2((mix(van, naar, u) + 0.5) * b, (mix(van, naar, u) + 1.0) * s + 0.06 + (naar > van ? 0.13 * sin(u * 3.1416) : 0.0));
    float a = stip(p, bal, 0.045) * smoothstep(0.0, 0.3, f) * smoothstep(n + 1.0, n + 0.6, f);
    // De tree waar je bent, licht op.
    a = max(a, streep(seg(p, o + vec2(van * b, (van + 1.0) * s), o + vec2((van + 1.0) * b, (van + 1.0) * s))) * (1.0 - u * step(van, n - 1.5)));
    return vec2(l, a);
  }

  // Eén stem, en een zaal die oplicht waar de golf langskomt.
  vec2 spreken(vec2 p) {
    vec2 o = vec2(0.0, 0.12);
    float r = length(p - o), l = 0.0, a = 0.0;
    float hoek = abs(atan(p.x - o.x, -(p.y - o.y)));
    float waaier = 1.0 - smoothstep(1.0, 1.15, hoek);
    for (float i = 0.0; i < 3.0; i++) {
      float f = fract(uT * 0.22 + i / 3.0);
      a = max(a, streep(abs(r - 0.08 - f * 0.95)) * (1.0 - f) * smoothstep(0.0, 0.1, f) * waaier);
    }
    a = max(a, stip(p, o, 0.035));
    l = max(l, cirkel(p, o, 0.065));
    for (float i = 0.0; i < 5.0; i++) {
      float R = 0.28 + i * 0.13, n = 5.0 + i * 2.0;
      float stap = 1.9 / n, h = atan(p.x - o.x, -(p.y - o.y));
      float k = clamp(floor(h / stap + 0.5), -floor(n * 0.5), floor(n * 0.5));
      vec2 c = o + R * vec2(sin(k * stap), -cos(k * stap));
      float golf = 0.0;
      for (float j = 0.0; j < 3.0; j++) { float f = fract(uT * 0.22 + j / 3.0); golf = max(golf, exp(-pow((R - 0.08 - f * 0.95) / 0.07, 2.0)) * (1.0 - f)); }
      l = max(l, cirkel(p, c, 0.022) * 0.7);
      a = max(a, stip(p, c, 0.022) * golf);
    }
    return vec2(l, a);
  }

  void main() {
    px = max(length(fwidth(vP)) * 0.7, 1e-4);
    // Iets kleiner en vanaf de onderrand, zodat de tekening vrij blijft van de titel.
    vec2 p = vec2(vP.x, vP.y + 0.7) / 0.84 - vec2(0.0, 0.7);
    vec2 k = uSoort < 0.5 ? podcast(p) : uSoort < 1.5 ? boek(p) : uSoort < 2.5 ? ontwerp(p) : uSoort < 3.5 ? cursus(p) : spreken(p);
    vec3 c = mix(uLijn * k.x * (0.55 + 0.35 * uAan), uAccent * (0.9 + 0.35 * uAan), k.y);
    float a = max(k.x * (0.55 + 0.35 * uAan), k.y) * uZicht;
    if (a < 0.003) discard;
    gl_FragColor = vec4(c / max(max(k.x * (0.55 + 0.35 * uAan), k.y), 1e-3), a);
  }
`;

// index: plek in kaderLijst, om op de cursor te reageren.
export default function KaderTekening({ soort, kamer, index, koppel }: { soort: Tekening; kamer: number; index: number; koppel: (d: Doorzicht) => void }) {
  const mesh = useRef<THREE.Mesh>(null);
  const tijd = useRef(index * 3.7);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uZicht: { value: 0 }, uAan: { value: 0 }, uSoort: { value: SOORT[soort] }, uLijn: { value: GAAS }, uAccent: { value: KAMER_KLEUREN[kamer] } },
  }), [soort, kamer]);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m?.visible) return;
    const u = (m.material as THREE.ShaderMaterial).uniforms;
    // Onder de cursor komt de tekening op gang.
    u.uAan.value += ((toren.kaderOnder === index ? 1 : 0) - u.uAan.value) * Math.min(1, dt * 4);
    tijd.current += Math.min(dt, 0.1) * (0.7 + u.uAan.value * 0.9);
    u.uT.value = tijd.current;
  });
  return (
    <mesh
      ref={(m) => {
        mesh.current = m;
        if (m) {
          const u = (m.material as THREE.ShaderMaterial).uniforms;
          koppel({ set fillOpacity(a: number) { u.uZicht.value = a; }, get fillOpacity() { return u.uZicht.value; }, set visible(z: boolean) { m.visible = z; }, get visible() { return m.visible; } });
        }
      }}
      position={[0, 0, 0.035]}
      material={mat}
    >
      <planeGeometry args={KADER_MAAT} />
    </mesh>
  );
}
