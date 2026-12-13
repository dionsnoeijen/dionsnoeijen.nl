"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { toren } from "./toestand";

// Eén figuur in de scene, dus gedeelde uniforms op moduleniveau.
const tijd = { value: 0 };
const zicht = { value: 0 };

// Het lichaam: zwart, met een fijn raster en een lichtband die er schuin overheen trekt.
function lichaamMateriaal(tijd: { value: number }, zicht: { value: number }) {
  const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = tijd;
    s.uniforms.uZicht = zicht;
    s.vertexShader = s.vertexShader
      .replace("void main() {", "varying vec3 vPos;\nvoid main() {")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPos = position;");
    s.fragmentShader = `uniform float uTime;\nuniform float uZicht;\nvarying vec3 vPos;\n
      float h21(vec2 f) { return fract(sin(dot(f, vec2(12.9898, 78.233))) * 43758.5453); }\n` + s.fragmentShader.replace(
      "#include <dithering_fragment>",
      `#include <dithering_fragment>
      vec2 cel = vec2(0.05);
      vec2 id = floor(vPos.xy / cel);
      if (h21(id + 0.31) < 0.5) { cel *= 0.5; id = floor(vPos.xy / cel); }
      vec2 q = fract(vPos.xy / cel);
      float raster = max(smoothstep(0.08, 0.0, min(q.x, 1.0 - q.x)), smoothstep(0.08, 0.0, min(q.y, 1.0 - q.y)));
      vec2 midden = (id + 0.5) * cel;
      float band = mod(uTime * 0.6, 4.0) - 1.0;
      float d = abs(midden.y - band + midden.x * 0.4);
      float gloed = smoothstep(0.35, 0.0, d) * (0.7 + 0.3 * h21(id + floor(uTime * 8.0)));
      vec3 warm = mix(vec3(1.0, 0.85, 0.55), vec3(0.7, 0.45, 1.0), smoothstep(0.05, 0.3, d));
      vec3 c = vec3(0.7, 0.62, 0.95) * raster * 0.3 + warm * gloed * 0.9;
      gl_FragColor = vec4(c * uZicht, 1.0);`,
    );
  };
  return m;
}

// Aura: opgeblazen schillen van hetzelfde lichaam, alleen de randen gloeien, additief.
function auraMateriaal(dik: number, sterkte: number, tijd: { value: number }, zicht: { value: number }) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = tijd;
    s.uniforms.uZicht = zicht;
    s.vertexShader = s.vertexShader
      .replace("void main() {", "varying vec3 vN;\nvarying vec3 vV;\nvoid main() {")
      .replace("#include <skinning_vertex>", `#include <skinning_vertex>\ntransformed += normalize(objectNormal) * ${dik.toFixed(3)};`)
      .replace("#include <project_vertex>", "#include <project_vertex>\nvN = normalize(normalMatrix * objectNormal);\nvV = normalize(-mvPosition.xyz);");
    s.fragmentShader = "uniform float uTime;\nuniform float uZicht;\nvarying vec3 vN;\nvarying vec3 vV;\n" + s.fragmentShader.replace(
      "#include <dithering_fragment>",
      `#include <dithering_fragment>
      float rand = 1.0 - abs(dot(normalize(vN), normalize(vV)));
      float a = pow(rand, 2.2) * ${sterkte.toFixed(3)} * (0.85 + 0.15 * sin(uTime * 1.3));
      gl_FragColor = vec4(vec3(1.0, 0.9, 0.75) * a * uZicht, 1.0);`,
    );
  };
  return m;
}

// Een reusachtige gestalte in de sterrenhemel, achter de toren. Hij hangt aan het beeld, niet aan de wereld,
// en komt af en toe heel langzaam op, zodat je niet zeker weet of je hem gezien hebt.
// Net achter de toren, vóór de kloofwanden; even groot in beeld, hoe ver de camera ook staat.
const SCHAAL_PER_AFSTAND = 0.5;

function zichtbaarheid(t: number) {
  const golf = 0.5 + 0.5 * (0.55 * Math.sin(t * 0.045) + 0.3 * Math.sin(t * 0.071 + 1.3) + 0.15 * Math.sin(t * 0.13 + 4.1));
  const x = Math.min(1, Math.max(0, (golf - 0.62) / 0.3));
  return x * x * (3 - 2 * x) * 0.32;
}

export default function Mens() {
  const { scene } = useGLTF("/models/man.glb");
  const groep = useRef<THREE.Group>(null);

  useEffect(() => {
    const extra: THREE.Object3D[] = [];
    scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh || m.userData.aura) return;
      m.material = lichaamMateriaal(tijd, zicht);
      m.frustumCulled = false;
      for (const [dik, sterkte] of [[0.012, 0.9], [0.035, 0.45], [0.075, 0.22]]) {
        const a = new THREE.SkinnedMesh(m.geometry, auraMateriaal(dik, sterkte, tijd, zicht));
        a.userData.aura = true;
        a.bind(m.skeleton, m.bindMatrix);
        a.frustumCulled = false;
        m.parent?.add(a);
        extra.push(a);
      }
    });
    return () => extra.forEach((a) => a.removeFromParent());
  }, [scene]);

  const vooruit = useMemo(() => new THREE.Vector3(), []);
  const rechts = useMemo(() => new THREE.Vector3(), []);
  const boven = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock, camera }) => {
    const t = clock.getElapsedTime();
    tijd.value = t;
    zicht.value = zichtbaarheid(t) * (1 - toren.openF);
    const g = groep.current;
    if (!g) return;
    g.visible = zicht.value > 0.003;
    if (!g.visible) return;
    // Midden in beeld, achter de toren, langzaam drijvend.
    camera.matrixWorld.extractBasis(rechts, boven, vooruit);
    vooruit.negate();
    const cam = camera as THREE.PerspectiveCamera;
    const afstand = toren.focus + 24;
    const h = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * afstand;
    const ox = (-0.12 + Math.sin(t * 0.02) * 0.05) * h * cam.aspect;
    const oy = (-1.75 + Math.sin(t * 0.017 + 2) * 0.06) * h;
    g.position.copy(camera.position).addScaledVector(vooruit, afstand).addScaledVector(rechts, ox).addScaledVector(boven, oy);
    g.lookAt(camera.position);
    g.rotateY(-0.35 + Math.sin(t * 0.03) * 0.1);
    g.scale.setScalar(afstand * SCHAAL_PER_AFSTAND);
  });

  return (
    <group ref={groep}>
      <primitive object={scene} />
    </group>
  );
}

useGLTF.preload("/models/man.glb");
