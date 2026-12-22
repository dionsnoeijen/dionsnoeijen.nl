"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { KLOOF_AS } from "./geometrie";
import { STOPS } from "./camera";
import { toren } from "./toestand";
import { BOL } from "./bolVeld";

// De kaart op de bodem van de kloof: een veld pinnen dat omhoog komt volgens een hoogtekaart,
// vanuit het midden naar buiten, en als hoogtelijnen oplicht. Gebaseerd op het oude Pinfield.
export const KAART_Y = -112;
const N = 128;
const TEGEL = 0.64;
const INZET = 0.03;
// Eén kaart in de scene: het muisspoor leeft op moduleniveau.
const spoorWaarden = new Float32Array(N * N);

const vert = /* glsl */ `
  attribute vec2 aCel;
  uniform sampler2D uHoogte;
  uniform float uTime;
  uniform float uOpbouw;
  uniform vec3 uMuis;
  uniform sampler2D uSpoor;
  uniform vec4 uBol; // xz onder de bol (lokaal), hoogte boven de kaart, aan
  uniform float uBolOpen;
  uniform float uBolGolf; // seconden sinds de laatste uitademing
  varying float vHoogte;
  varying float vBol;
  varying float vTop;
  varying float vZ;
  varying float vEnergie;
  varying float vRand;
  varying vec2 vTegel;
  void main() {
    vec2 c0 = (aCel - vec2(${N / 2}.0)) * ${TEGEL.toFixed(2)};
    vTegel = (position.xz - c0) / ${TEGEL.toFixed(2)};
    // Langzaam drijvende, draaiende hoogtekaart, zoals in het oude Pinfield.
    vec2 uv = (aCel + 0.5) / ${N}.0 - 0.5;
    float zoom = 1.6 + sin(uTime * 0.05) * 0.3;
    float draai = sin(uTime * 0.1) * 0.08;
    uv = mat2(cos(draai), -sin(draai), sin(draai), cos(draai)) * (uv / zoom) + 0.5 + vec2(sin(uTime * 0.03), cos(uTime * 0.023)) * 0.08;
    float disp = texture2D(uHoogte, uv).r;
    vec2 c = aCel - vec2(${N / 2}.0);
    float hoek = atan(c.y, c.x);
    float afstand = length(c) + sin(hoek * 6.0 + uTime) * 6.0 + sin(hoek * 12.0 - uTime * 2.3) * 1.5;
    // Steeds opnieuw ontstaan: een golf vanuit het midden omhoog, even staan, weer weg.
    float t = mod(uTime, 13.0);
    float vertraging = afstand * 0.022;
    float act = smoothstep(0.0, 1.0, t - vertraging) * pow(1.0 - smoothstep(6.5, 8.5, t - vertraging), 1.5) * uOpbouw;
    vec2 midden = c * ${TEGEL.toFixed(2)};
    float md = distance(midden, uMuis.xz);
    float rnd = fract(sin(dot(midden, vec2(12.9898, 78.233))) * 43758.5453);
    // De cursor tilt pinnen op in een golf, met pieken vlakbij, en laat een gloeiend spoor na.
    float lift = smoothstep(9.0, 0.0, md) * (0.5 + 0.5 * sin(uTime * 3.0 - md * 1.6)) * 1.6;
    float piek = smoothstep(5.0, 0.0, md) * (0.6 + 0.4 * rnd) * 2.5;
    float spoor = texture2D(uSpoor, (aCel + 0.5) / ${N}.0).r;
    // Vierkant uitlopen naar de randen; die vallen buiten beeld of achter de wanden.
    float rand = smoothstep(${N / 2}.0, ${N / 2 - 8}.0, max(abs(c.x), abs(c.y)));
    float wave = disp * act * 11.0 * rand;
    float energie = (lift + piek + spoor * 2.6) * rand * uOpbouw;
    // De bol trekt de pinnen onder zich omhoog, alsof ze naar hem reiken, en elke uitademing
    // stuurt een ring door het veld.
    float bd = distance(midden, uBol.xy);
    float trek = pow(smoothstep(16.0, 0.0, bd), 1.6) * (uBol.z * 0.25) * (0.75 + 0.25 * sin(uTime * 2.0 - bd * 0.5) + uBolOpen * 0.5);
    float ring = exp(-pow((bd - uBolGolf * 11.0) / 2.2, 2.0)) * exp(-uBolGolf * 0.45) * 2.5 * step(0.0, uBolGolf);
    float bol = (trek + ring) * uBol.w * rand * uOpbouw;
    energie += bol;
    vBol = smoothstep(20.0, 0.0, bd) * uBol.w * (0.4 + uBolOpen * 0.4) + ring * 0.2 * uBol.w;
    float h = 0.2 + wave + energie;
    vec3 p = position;
    if (p.y > 0.1) p.y = h;
    vHoogte = wave + energie;
    vEnergie = energie;
    vTop = step(0.11, position.y);
    vZ = p.y;
    vRand = rand;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const frag = /* glsl */ `
  uniform float uTime;
  varying float vHoogte;
  varying float vTop;
  varying float vZ;
  varying float vEnergie;
  varying float vRand;
  varying vec2 vTegel;
  varying float vBol;
  void main() {
    if (vHoogte < 0.02) discard;
    // Alleen dunne plakken op vaste hoogtes: zo ontstaan hoogtelijnen.
    float laag = 0.36;
    float d = abs(mod(vZ + 0.5 * laag, laag) - 0.5 * laag);
    float plak = smoothstep(0.1, 0.0, d);
    // Toppen altijd heel, anders knipperen ze terwijl ze door de plakken bewegen.
    // Toppen: rustig donker vlak met een oplichtende rand, geen plakken (die knipperen bij bewegen).
    vec2 e = min(vTegel, 1.0 - vTegel);
    float randTop = smoothstep(0.14, 0.06, min(e.x, e.y));
    float isTop = step(0.995, vTop);
    plak = mix(plak, 0.12 + 0.88 * randTop, isTop);
    if (plak < 0.02) discard;
    // Goud en paars die door elkaar schuiven; de toppen lichten op naar wit-goud.
    float t = uTime * 0.1;
    float f = 0.5 + 0.5 * sin(vHoogte * 0.45 + t * 1.3 + cos(vHoogte * 0.2 - t * 0.9));
    vec3 paars = vec3(0.5, 0.22, 0.85), goud = vec3(1.0, 0.72, 0.28);
    vec3 kleur = mix(paars, goud, f);
    kleur = mix(kleur, vec3(1.0, 0.93, 0.75), smoothstep(6.0, 11.0, vHoogte) * 0.6);
    kleur = mix(kleur, vec3(1.0, 0.9, 0.65), smoothstep(0.0, 4.0, vEnergie) * 0.7);
    // Gloed van de lavabol: rood-oranje dichtbij, naar goud verderop.
    vec3 lava = mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.28, 0.08), smoothstep(0.4, 1.0, vBol));
    kleur = mix(kleur, lava, clamp(vBol * 1.3, 0.0, 1.0) * 0.9);
    float sterk = (0.95 + vBol * 0.35 + min(vEnergie, 3.0) * 0.45) * mix(0.32, 1.0, vTop) * vRand;
    // Onder de bol gloeit het veld, maar het brandt niet uit tot wit.
    sterk = min(sterk, mix(2.4, 0.62, clamp(vBol * 2.0, 0.0, 1.0)));
    gl_FragColor = vec4(kleur * sterk * plak, 1.0);
  }
`;

export default function Kaart() {
  const textuur = useMemo(() => {
    const t = new THREE.TextureLoader().load("/textures/city-landscape-displacement.png");
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }, []);

  const spoor = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(N * N), N, N, THREE.RedFormat);
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return t;
  }, []);

  const geo = useMemo(() => {
    const pos: number[] = [], cel: number[] = [], idx: number[] = [];
    let o = 0;
    for (let x = 0; x < N; x++) {
      for (let z = 0; z < N; z++) {
        const x0 = (x - N / 2) * TEGEL, z0 = (z - N / 2) * TEGEL, x1 = x0 + TEGEL, z1 = z0 + TEGEL;
        pos.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1,
          x0 + INZET, 0.2, z0 + INZET, x1 - INZET, 0.2, z0 + INZET, x1 - INZET, 0.2, z1 - INZET, x0 + INZET, 0.2, z1 - INZET);
        for (let i = 0; i < 8; i++) cel.push(x, z);
        idx.push(o + 4, o + 6, o + 5, o + 4, o + 7, o + 6,
          o, o + 1, o + 5, o, o + 5, o + 4,
          o + 1, o + 2, o + 6, o + 1, o + 6, o + 5,
          o + 2, o + 3, o + 7, o + 2, o + 7, o + 6,
          o + 3, o, o + 4, o + 3, o + 4, o + 7);
        o += 8;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aCel", new THREE.Float32BufferAttribute(cel, 2));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), N * TEGEL);
    return g;
  }, []);

  const mat = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide,
      uniforms: { uHoogte: { value: textuur }, uTime: { value: 0 }, uOpbouw: { value: 0 }, uMuis: { value: new THREE.Vector3(999, 0, 999) }, uSpoor: { value: spoor }, uBol: { value: new THREE.Vector4(0, 0, 0, 0) }, uBolOpen: { value: 0 }, uBolGolf: { value: -1 } },
    }),
    [textuur, spoor],
  );
  const ref = useRef<THREE.Mesh>(null);
  useEffect(() => () => { geo.dispose(); mat.dispose(); textuur.dispose(); spoor.dispose(); }, [geo, mat, textuur, spoor]);

  const ray = useMemo(() => new THREE.Raycaster(), []);
  const vlak = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -KAART_Y - 2), []);
  const punt = useMemo(() => new THREE.Vector3(), []);
  const ndc = useMemo(() => new THREE.Vector2(), []);
  const bolLokaal = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const u = (mesh.material as THREE.ShaderMaterial).uniforms;
    u.uTime.value = clock.getElapsedTime();
    // Alleen zichtbaar rond de contactstop; het ontstaan zelf loopt in de shader.
    const doel = Math.min(1, Math.max(0, (toren.u - (STOPS - 1.7)) / 0.4));
    u.uOpbouw.value = doel;
    mesh.visible = doel > 0.001;
    if (BOL.aan) {
      bolLokaal.copy(BOL.pos);
      mesh.worldToLocal(bolLokaal);
      u.uBol.value.set(bolLokaal.x, bolLokaal.z, bolLokaal.y, Math.min(1, u.uBol.value.w + 0.02));
      u.uBolOpen.value = BOL.open;
      u.uBolGolf.value = clock.getElapsedTime() - BOL.golf;
    } else u.uBol.value.w = 0;
    if (toren.camera && mesh.visible) {
      ray.setFromCamera(ndc.set(toren.muis.x, toren.muis.y), toren.camera);
      if (ray.ray.intersectPlane(vlak, punt)) {
        mesh.worldToLocal(punt);
        u.uMuis.value.set(punt.x, 0, punt.z);
        // Spoor bijwerken: uitdoven, en rond de cursor opladen.
        const cx = punt.x / TEGEL + N / 2, cz = punt.z / TEGEL + N / 2;
        const data = (u.uSpoor.value as THREE.DataTexture).image.data as Uint8Array;
        for (let i = 0; i < N * N; i++) spoorWaarden[i] *= 0.975;
        for (let x = Math.floor(cx - 5); x <= cx + 5; x++) {
          for (let z = Math.floor(cz - 5); z <= cz + 5; z++) {
            if (x < 0 || z < 0 || x >= N || z >= N) continue;
            const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / 5;
            if (d < 1) spoorWaarden[z * N + x] = Math.max(spoorWaarden[z * N + x], 1 - d);
          }
        }
        for (let i = 0; i < N * N; i++) data[i] = spoorWaarden[i] * 255;
        (u.uSpoor.value as THREE.DataTexture).needsUpdate = true;
      }
    }
  });

  return <mesh ref={ref} geometry={geo} material={mat} position={[0, KAART_Y, 0]} rotation={[0, KLOOF_AS, 0]} />;
}
