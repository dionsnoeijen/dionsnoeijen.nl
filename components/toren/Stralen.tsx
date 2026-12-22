"use client";

import { Bloom, ChromaticAberration, EffectComposer, GodRays } from "@react-three/postprocessing";
import { useFrame } from "@react-three/fiber";
import { button, folder, useControls } from "leva";
import {
  BlendFunction, BloomEffect, BrightnessContrastEffect, ChromaticAberrationEffect, Effect, HueSaturationEffect,
  KernelSize, NoiseEffect, ScanlineEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, type GodRaysEffect,
} from "postprocessing";
import { useRef, useState } from "react";
import * as THREE from "three";
import { toren } from "./toestand";
import { geluid } from "./geluid";

// Standaardwaarden zijn door Dion gekozen in het tweakpaneel.
// Nabewerking: volumetrisch tegenlicht (een zon ver achter de kloof, met stralen door de gaten tussen
// de stukken) en een reeks effecten. Tijdelijk met een tweakpaneel om waarden te kiezen.
const RICHTING = new THREE.Vector3(-0.339, 0.409, -0.847);
const AFSTAND = 480;
const ABERRATIE = new THREE.Vector2(0.006, 0.0042);

// Met ?fx=0 in de adresbalk staat de nabewerking helemaal uit, om te vergelijken.
// Op telefoons en tablets ook uit: daar telt elke milliseconde.
const uit = typeof window !== "undefined" && (new URLSearchParams(window.location.search).get("fx") === "0" || window.matchMedia("(pointer: coarse)").matches);

// Eigen glitch: geen standaard RGB-ruis, maar plakken die verspringen, blokjes die uit het verband raken
// en kleurkanalen die kort in goud en cyaan omslaan. In korte uitbarstingen, en sterker als je snel scrolt.
const hash = (x: number, y: number) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

const glitchFrag = /* glsl */ `
  uniform float uTijd;
  uniform float uSterkte;
  uniform float uKans;
  uniform float uBlok;
  uniform float uScroll;
  uniform float uAan;
  float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float uitbarsting() {
    float t = floor(uTijd * 14.0);
    // Of er nu een uitbarsting is, beslist JavaScript (uAan), zodat er tegelijk een geluidje kan klinken.
    return clamp(uAan + uScroll, 0.0, 1.5) * uSterkte;
  }
  void mainUv(inout vec2 uv) {
    float a = uitbarsting();
    if (a <= 0.001) return;
    float t = floor(uTijd * 14.0);
    float rijen = 12.0 + 50.0 * gh(vec2(t, 2.0));
    float rij = floor(uv.y * rijen);
    float verschuif = (gh(vec2(rij, t)) - 0.5) * step(0.72, gh(vec2(rij * 1.3, t + 3.0)));
    uv.x += verschuif * 0.07 * a;
    vec2 blok = floor(uv * vec2(uBlok, uBlok * 0.55));
    float los = step(0.955, gh(blok + t * 1.7));
    uv += (vec2(gh(blok + t + 5.0), gh(blok + t + 9.0)) - 0.5) * 0.05 * los * a;
  }
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    float a = uitbarsting();
    vec3 c = inputColor.rgb;
    if (a > 0.001) {
      float t = floor(uTijd * 14.0);
      vec2 blok = floor(uv * vec2(uBlok, uBlok * 0.55));
      float kies = gh(blok * 0.7 + t * 2.3);
      // Een paar blokken slaan om: kanalen gedraaid en naar goud of cyaan getrokken, of grof gekwantiseerd.
      if (kies > 0.975) c = mix(c, c.gbr * vec3(1.0, 0.78, 0.4) * 1.4, min(1.0, a));
      else if (kies > 0.955) c = mix(c, c.brg * vec3(0.4, 0.95, 1.0) * 1.3, min(1.0, a));
      else if (kies > 0.94) c = mix(c, floor(c * 4.0) / 4.0, min(1.0, a));
      // Dunne lichtende scanlijn die door het beeld trekt.
      float lijn = smoothstep(0.003, 0.0, abs(fract(uv.y * 1.5 - uTijd * 0.7) - 0.5));
      c += vec3(1.0, 0.85, 0.55) * lijn * 0.25 * a;
    }
    outputColor = vec4(c, inputColor.a);
  }
`;

class GlitchEffect extends Effect {
  constructor() {
    super("GlitchEffect", glitchFrag, {
      uniforms: new Map<string, THREE.Uniform>([
        ["uTijd", new THREE.Uniform(0)], ["uSterkte", new THREE.Uniform(0)], ["uKans", new THREE.Uniform(0.12)], ["uAan", new THREE.Uniform(0)],
        ["uBlok", new THREE.Uniform(24)], ["uScroll", new THREE.Uniform(0)],
      ]),
    });
  }
}

// Alle effecten één keer aanmaken (één nabewerking op de pagina) en daarna alleen bijsturen;
// aan/uit gaat via de mengsterkte, zodat schuifjes direct werken. Uitzondering: tonemapping werkt ook
// bij mengsterkte 0 door (alles werd flets), die wordt alleen toegevoegd als hij aan staat.
function maakEffecten() {
  return {
    glitch: new GlitchEffect(),
    bc: new BrightnessContrastEffect(),
    hs: new HueSaturationEffect(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.AGX }),
    scan: new ScanlineEffect({ density: 1.2 }),
    vignet: new VignetteEffect(),
    korrel: new NoiseEffect({ premultiply: false, blendFunction: BlendFunction.OVERLAY }),
  };
}
let EFFECTEN: ReturnType<typeof maakEffecten> | null = null;
const alleEffecten = () => (EFFECTEN ??= maakEffecten());

const SLEUTELS = {
  Stralen: ["stralenAan", "exposure", "weight", "density", "decay"],
  Bloom: ["bloomAan", "drempel", "zachtheid", "intensiteit", "straal"],
  Glitch: ["glitchAan", "glitchSterkte", "glitchKans", "glitchBlok", "glitchScroll"],
  Kleurschifting: ["schiftingAan", "schifting"],
  Vignet: ["vignetAan", "vignetOffset", "vignetDonker"],
  Filmkorrel: ["korrelAan", "korrel"],
  "Helderheid/contrast": ["bcAan", "helderheid", "contrast"],
  "Tint/verzadiging": ["hsAan", "tint", "verzadiging"],
  Scanlines: ["scanAan", "scanDichtheid", "scanSterkte"],
  Tonemapping: ["toneAan", "toneModus"],
} as const;

export default function Stralen() {
  const [zon, setZon] = useState<THREE.Mesh | null>(null);
  const ref = useRef<THREE.Mesh>(null);
  const stralen = useRef<GodRaysEffect>(null);
  const bloom = useRef<BloomEffect>(null);
  const schifting = useRef<ChromaticAberrationEffect>(null);
  const kijk = useRef(new THREE.Vector3());
  const zonMat = useRef<THREE.MeshBasicMaterial>(null);
  const vorigeAan = useRef(0);
  const vorigeU = useRef(0);
  const scrollF = useRef(0);

  const w = useControls({
    Stralen: folder({
      stralenAan: { value: true, label: "aan" },
      exposure: { value: 0.55, min: 0, max: 1.5, step: 0.01 },
      weight: { value: 0.75, min: 0, max: 1.5, step: 0.01 },
      density: { value: 0.94, min: 0.5, max: 1, step: 0.005 },
      decay: { value: 0.93, min: 0.8, max: 1, step: 0.002 },
    }),
    Bloom: folder({
      bloomAan: { value: true, label: "aan" },
      drempel: { value: 1, min: 0, max: 1, step: 0.01 },
      zachtheid: { value: 0.33, min: 0, max: 1, step: 0.01 },
      intensiteit: { value: 3, min: 0, max: 3, step: 0.01 },
      straal: { value: 0.84, min: 0, max: 1, step: 0.01 },
    }),
    Glitch: folder({
      glitchAan: { value: true, label: "aan" },
      glitchSterkte: { value: 0.6, min: 0, max: 2, step: 0.01, label: "sterkte" },
      glitchKans: { value: 0.03, min: 0, max: 1, step: 0.01, label: "hoe vaak" },
      glitchBlok: { value: 36, min: 4, max: 80, step: 1, label: "blokken" },
      glitchScroll: { value: 0.8, min: 0, max: 3, step: 0.05, label: "bij scrollen" },
    }),
    Kleurschifting: folder({ schiftingAan: { value: true, label: "aan" }, schifting: { value: 0.006, min: 0, max: 0.006, step: 0.0001, label: "sterkte" } }, { collapsed: true }),
    Vignet: folder({ vignetAan: { value: false, label: "aan" }, vignetOffset: { value: 0.65, min: 0, max: 1, step: 0.01, label: "offset" }, vignetDonker: { value: 0.6, min: 0, max: 1.5, step: 0.01, label: "donker" } }, { collapsed: true }),
    Filmkorrel: folder({ korrelAan: { value: true, label: "aan" }, korrel: { value: 0.12, min: 0, max: 0.6, step: 0.01, label: "sterkte" } }, { collapsed: true }),
    "Helderheid/contrast": folder({ bcAan: { value: true, label: "aan" }, helderheid: { value: 0.05, min: -0.3, max: 0.3, step: 0.01 }, contrast: { value: 0.21, min: -0.5, max: 0.5, step: 0.01 } }, { collapsed: true }),
    "Tint/verzadiging": folder({ hsAan: { value: true, label: "aan" }, tint: { value: -0.1, min: -0.5, max: 0.5, step: 0.01 }, verzadiging: { value: 0.22, min: -1, max: 1, step: 0.01 } }, { collapsed: true }),
    Scanlines: folder({ scanAan: { value: true, label: "aan" }, scanDichtheid: { value: 2.8, min: 0.2, max: 6, step: 0.05, label: "dichtheid" }, scanSterkte: { value: 0.06, min: 0, max: 0.5, step: 0.01, label: "sterkte" } }, { collapsed: true }),
    Tonemapping: folder({ toneAan: { value: false, label: "aan" }, toneModus: { value: "AGX", options: ["AGX", "ACES_FILMIC", "REINHARD2", "NEUTRAL", "CINEON"], label: "modus" } }, { collapsed: true }),
    "Kopieer waarden": button((get) => {
      const uit: Record<string, unknown> = {};
      for (const [map, ks] of Object.entries(SLEUTELS)) for (const k of ks) uit[k] = get(`${map}.${k}`);
      const tekst = JSON.stringify(uit);
      // Het klembord werkt alleen via https; anders een venster waaruit je de waarden zelf kopieert.
      if (window.isSecureContext && navigator.clipboard) navigator.clipboard.writeText(tekst);
      else window.prompt("Kopieer deze waarden (Ctrl/Cmd+C):", tekst);
    }),
  });

  const fx = alleEffecten();

  useFrame(({ camera, clock }, dt) => {
    const e = alleEffecten();
    // Overdag een gouden zon, 's nachts een koele maan.
    zonMat.current?.color.setRGB(1 - (1 - toren.dag) * 0.4, 0.72 + toren.dag * 0.0, 0.38 + (1 - toren.dag) * 0.6);
    ref.current?.position.copy(camera.position).addScaledVector(RICHTING, AFSTAND);
    // Staat de zon achter de camera, dan rekent de stralenpass met een gespiegeld punt en flitst het beeld.
    // Daarom doven de stralen uit zodra je van het licht wegkijkt.
    const m = stralen.current?.godRaysMaterial;
    if (m) {
      camera.getWorldDirection(kijk.current);
      const f = THREE.MathUtils.smoothstep(kijk.current.dot(RICHTING), 0.15, 0.55) * (w.stralenAan ? 1 : 0);
      m.uniforms.exposure.value = w.exposure * f;
      m.uniforms.weight.value = w.weight * f;
      m.uniforms.density.value = w.density;
      m.uniforms.decay.value = w.decay;
    }
    const bl = bloom.current;
    if (bl) {
      bl.intensity = w.bloomAan ? w.intensiteit : 0;
      bl.luminanceMaterial.threshold = w.drempel;
      bl.luminanceMaterial.smoothing = w.zachtheid;
      bl.mipmapBlurPass.radius = w.straal;
    }

    // Scrollsnelheid voor de glitch.
    const snel = Math.min(1, Math.abs(toren.u - vorigeU.current) / Math.max(dt, 1e-3) * 0.6);
    vorigeU.current = toren.u;
    scrollF.current += (snel - scrollF.current) * Math.min(1, dt * 6);
    const g = e.glitch.uniforms;
    g.get("uTijd")!.value = clock.getElapsedTime();
    // In een geopend kader wordt gelezen of gekeken: daar geen glitch, die hakt het beeld in blokken.
    g.get("uSterkte")!.value = Math.max(w.glitchAan ? w.glitchSterkte : 0, toren.puls) * (1 - toren.openF);
    g.get("uKans")!.value = w.glitchKans;
    // Uitbarstingen: per 1/1,7 s een kans, en binnen een uitbarsting flakkert het per 1/14 s.
    const tijd = clock.getElapsedTime();
    const venster = hash(Math.floor(tijd * 1.7), 3) > 1 - w.glitchKans;
    const flits = hash(Math.floor(tijd * 14), 1) > 0.35;
    const aan = venster && flits ? 1 : 0;
    g.get("uAan")!.value = aan;
    const sterk = Math.max(w.glitchAan ? w.glitchSterkte : 0, toren.puls) * (1 - toren.openF);
    // Eén geluidje per uitbarsting, bij het begin; het geflakker binnenin zit al in het geluid zelf.
    if (venster && !vorigeAan.current && sterk > 0.05) geluid.glitch(sterk);
    vorigeAan.current = venster ? 1 : 0;
    g.get("uBlok")!.value = w.glitchBlok;
    g.get("uScroll")!.value = scrollF.current * w.glitchScroll + toren.puls * 2.5;

    // Kleurranden: in rust alleen aan de uiterste beeldrand; bij een glitch of snel scrollen trekken ze naar binnen.
    const onrust = Math.min(1, Math.max(aan * sterk * 1.6, scrollF.current, toren.puls));
    if (schifting.current) {
      const s = w.schiftingAan ? w.schifting * (0.6 + 0.4 * onrust) : 0;
      schifting.current.offset.set(s, s * 0.7);
      schifting.current.modulationOffset = 0.85 - 0.35 * onrust;
    }
    e.bc.brightness = w.helderheid;
    e.bc.contrast = w.contrast;
    e.bc.blendMode.opacity.value = w.bcAan ? 1 : 0;
    e.hs.hue = w.tint;
    e.hs.saturation = w.verzadiging;
    e.hs.blendMode.opacity.value = w.hsAan ? 1 : 0;
    e.tone.mode = ToneMappingMode[w.toneModus as keyof typeof ToneMappingMode];
    e.scan.density = w.scanDichtheid;
    e.scan.blendMode.opacity.value = w.scanAan ? w.scanSterkte : 0;
    e.vignet.offset = w.vignetOffset;
    e.vignet.darkness = w.vignetDonker;
    e.vignet.blendMode.opacity.value = w.vignetAan ? 1 : 0;
    e.korrel.blendMode.opacity.value = w.korrelAan ? w.korrel : 0;
  });

  // Zonder nabewerking geen zon: anders staat er een oranje schijf in de lucht.
  if (uit) return null;
  return (
    <>
      <mesh ref={(m) => { ref.current = m; if (m && m !== zon) setZon(m); }} frustumCulled={false}>
        <sphereGeometry args={[26, 24, 16]} />
        <meshBasicMaterial ref={zonMat} color="#ffb860" toneMapped={false} />
      </mesh>
      {zon && (
        // Half-float: bloom en stralen hebben licht boven 1 nodig. Ongeldige pixels (NaN) worden al in de
        // eigen shaders weggepoetst (zie shaders.ts), anders kan de bloom het hele beeld laten flitsen.
        <EffectComposer multisampling={0} autoClear={false}>
          <GodRays ref={stralen} sun={zon} samples={48} density={0.94} decay={0.93} weight={0.75} exposure={0.55} clampMax={1} kernelSize={KernelSize.SMALL} blur />
          <Bloom ref={bloom} mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.33} intensity={3} radius={0.84} />
          <ChromaticAberration ref={schifting} blendFunction={BlendFunction.NORMAL} offset={ABERRATIE} radialModulation modulationOffset={0.85} />
          <primitive object={fx.glitch} dispose={null} />
          <primitive object={fx.bc} dispose={null} />
          <primitive object={fx.hs} dispose={null} />
          <>{w.toneAan && <primitive object={fx.tone} dispose={null} />}</>
          <primitive object={fx.scan} dispose={null} />
          <primitive object={fx.vignet} dispose={null} />
          <primitive object={fx.korrel} dispose={null} />
        </EffectComposer>
      )}
    </>
  );
}
