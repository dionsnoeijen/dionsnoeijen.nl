"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
import { bouwToren } from "./geometrie";
import { pose, STOP_SVH, STOPS } from "./camera";
import Kaders from "./Kaders";
import Kaart from "./Kaart";
import GoudenBol from "./GoudenBol";
import KaderLicht from "./KaderLicht";
import KaderOpen from "./KaderOpen";
import ContactKaders from "./ContactKaders";
import { leesStand } from "./lezen";
import Kat from "./Kat";
import Molen from "./Molen";
import Vliegers from "./Vliegers";
import Stralen from "./Stralen";
import IntroGL from "./IntroGL";
import { uitVoor } from "./uit";
import { toren } from "./toestand";
import { GAAS, NACHT, NACHT_HEX, NEVEL } from "./kleuren";
import { deeltjeFrag, deeltjeVert, lichtFrag, lichtVert, lijnFrag, lijnVert, luchtFrag, luchtVert, vlakFrag, vlakVert } from "./shaders";

// Startwaarden; R3F kopieert dit object per materiaal, dus bijwerken gaat via de materialen zelf.
const uniforms = {
  uTime: { value: 0 },
  uFocus: { value: 10 },
  uPixelRatio: { value: 1 },
  uKleur: { value: GAAS },
  uNacht: { value: NACHT },
  uNevel: { value: NEVEL },
  uProjInv: { value: new THREE.Matrix4() },
  uCamWereld: { value: new THREE.Matrix4() },
  uOverlay: { value: 0 },
  uDiepte: { value: 40 },
  uHolo: { value: 1 },
  uUit: { value: 1 },
  uMuis: { value: new THREE.Vector2(9, 9) },
  uWind: { value: new THREE.Vector3(1, 0.05, -0.25).normalize() },
  uVerschuif: { value: new THREE.Vector2() },
  uIntro: { value: 1 },
  uGolf0: { value: -1 },
  uVlucht: { value: typeof window !== "undefined" && new URLSearchParams(window.location.search).has("schoon") ? 0 : 1 },
  uVerschijn: { value: 0 },
  uDag: { value: 1 },
  uOmgeving: { value: null as THREE.Texture | null },
  uOmgevingAan: { value: 0 },
};

const lijnUniforms2 = { ...uniforms, uVerschuif: { value: new THREE.Vector2() } };

// Licht: altijd de koele nachtversie (keuze van Dion). Met ?uur=14 in de adresbalk kun je de
// gouden dagversie nog bekijken; de overgang volgt dan dat uur.
const testUur = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("uur") : null;
function dagDeel() {
  if (testUur === null) return 0;
  const uur = Number(testUur);
  const s = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  return s(5.5, 8, uur) * (1 - s(19.5, 22, uur));
}

// De nachthemel als omgeving voor de reflecties in het goud; laadt op de achtergrond.
const OMGEVING: { textuur: THREE.Texture | null } = { textuur: null };
if (typeof window !== "undefined") {
  new EXRLoader().load("/hdri/nachthemel.exr", (t) => {
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    OMGEVING.textuur = t;
  });
}

function Constructie() {
  const data = useMemo(() => bouwToren(7, window.innerWidth / window.innerHeight < 0.9), []);
  const lijnGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.lijnPos, 3));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(data.lijnAlpha, 1));
    g.setAttribute("aMidden", new THREE.BufferAttribute(data.lijnMidden, 3));
    g.setAttribute("aUit", new THREE.BufferAttribute(data.lijnUit, 3));
    g.setAttribute("aDraai", new THREE.BufferAttribute(data.lijnDraai, 4));
    return g;
  }, [data]);
  const gl = useThree((s) => s.gl);
  const materialen = useRef<(THREE.ShaderMaterial | null)[]>([]);
  const tijd = useRef(0);
  const verschijn = useRef(0);

  useFrame(({ camera }, dt) => {
    tijd.current += dt;
    toren.dag = dagDeel();
    // Begrensde stap, zodat een haperend eerste frame de opbouw niet overslaat.
    if (toren.klaar) verschijn.current = Math.min(1, verschijn.current + Math.min(dt, 0.05) / 1.6);
    toren.tijd = tijd.current;
    // De golf vanaf het logo begint direct als het laden klaar is.
    if (toren.klaar && toren.golf0 < 0) toren.golf0 = tijd.current;
    for (const m of materialen.current) {
      if (!m) continue;
      m.uniforms.uTime.value = tijd.current;
      m.uniforms.uFocus.value = toren.focus;
      m.uniforms.uPixelRatio.value = gl.getPixelRatio();
      m.uniforms.uUit.value = uitVoor(toren.u);
      m.uniforms.uMuis.value.set(toren.muis.x, toren.muis.y);
      m.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse);
      m.uniforms.uCamWereld.value.copy(camera.matrixWorld);
      m.uniforms.uDiepte.value = Math.min(toren.focus * 1.3 + 12, 60);
      const f = Math.min(1, Math.max(0, (toren.u - 0.02) / 0.4));
      m.uniforms.uIntro.value = 1 - f * f * (3 - 2 * f);
      m.uniforms.uVerschijn.value = verschijn.current;
      if (m.uniforms.uGolf0) m.uniforms.uGolf0.value = toren.golf0;
      m.uniforms.uDag.value = toren.dag;
      if (m.uniforms.uOmgeving && OMGEVING.textuur) { m.uniforms.uOmgeving.value = OMGEVING.textuur; m.uniforms.uOmgevingAan.value = 1; }
      m.uniforms.uHolo.value = 1 + toren.puls * 3;
    }
    // Verschuiving in CSS-pixels, zodat de lijnen niet dikker worden als de resolutie omlaag gaat.
    const el = gl.domElement;
    // Bij lage resolutie is één lijn al dik genoeg; de tweede pas zou ze dan te dik maken.
    const tweede = materialen.current[6];
    if (tweede) tweede.visible = gl.getPixelRatio() > 1.25;
    tweede?.uniforms.uVerschuif.value.set(1.07 / el.clientWidth, 1.07 / el.clientHeight);
  });

  return (
    <>
      <mesh renderOrder={-1} frustumCulled={false}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial ref={(m) => { materialen.current[4] = m; }} vertexShader={luchtVert} fragmentShader={luchtFrag} uniforms={uniforms} depthWrite={false} depthTest={false} />
      </mesh>
      <mesh renderOrder={0} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.vlakPos, 3]} />
          <bufferAttribute attach="attributes-normal" args={[data.vlakNorm, 3]} />
          <bufferAttribute attach="attributes-aUV" args={[data.vlakUV, 2]} />
          <bufferAttribute attach="attributes-aHelder" args={[data.vlakHelder, 1]} />
          <bufferAttribute attach="attributes-aMidden" args={[data.vlakMidden, 3]} />
          <bufferAttribute attach="attributes-aUit" args={[data.vlakUit, 3]} />
          <bufferAttribute attach="attributes-aDraai" args={[data.vlakDraai, 4]} />
        </bufferGeometry>
        <shaderMaterial
          ref={(m) => { materialen.current[0] = m; }}
          vertexShader={vlakVert}
          fragmentShader={vlakFrag}
          uniforms={uniforms}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      {/* Omtreklijnen twee keer, een pixel verschoven: iets dikker en witter, de arcering blijft gelijk. */}
      <lineSegments renderOrder={1} frustumCulled={false} geometry={lijnGeo}>
        <shaderMaterial ref={(m) => { materialen.current[1] = m; }} vertexShader={lijnVert} fragmentShader={lijnFrag} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
      <lineSegments renderOrder={1} frustumCulled={false} geometry={lijnGeo}>
        <shaderMaterial ref={(m) => { materialen.current[6] = m; }} vertexShader={lijnVert} fragmentShader={lijnFrag} uniforms={lijnUniforms2} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </lineSegments>
      <points renderOrder={2} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.deeltjesPos, 3]} />
          <bufferAttribute attach="attributes-aRand" args={[data.deeltjesRand, 4]} />
        </bufferGeometry>
        <shaderMaterial ref={(m) => { materialen.current[2] = m; }} vertexShader={deeltjeVert} fragmentShader={deeltjeFrag} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <points renderOrder={3} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[data.lichtPos, 3]} />
          <bufferAttribute attach="attributes-aKleur" args={[data.lichtKleur, 3]} />
          <bufferAttribute attach="attributes-aRand" args={[data.lichtRand, 1]} />
        </bufferGeometry>
        <shaderMaterial ref={(m) => { materialen.current[3] = m; }} vertexShader={lichtVert} fragmentShader={lichtFrag} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <Molen pos={data.molen.pos} rotY={data.molen.rotY} />
    </>
  );
}

const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

function Rig({ onKlaar }: { onKlaar: () => void }) {
  const muis = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  const kijk = useMemo(() => new THREE.Vector3(), []);
  const start = useRef({ t: 0, frames: 0, klaar: false });
  const laatsteOpen = useRef(-1);

  useEffect(() => {
    // Eén stop is STOP_SVH. Svh verandert niet als de adresbalk op een telefoon in- of uitschuift,
    // dus de camera springt niet meer bij het wisselen van richting.
    const meter = document.createElement("div");
    meter.style.cssText = "position:absolute;top:0;height:100svh;width:0;visibility:hidden;pointer-events:none";
    document.body.appendChild(meter);
    const scroll = () => {
      const stop = (meter.offsetHeight || window.innerHeight) * (STOP_SVH / 100);
      toren.doel = Math.min(STOPS - 1, Math.max(0, window.scrollY / stop));
    };
    const beweeg = (e: PointerEvent) => {
      muis.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      muis.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", scroll);
    window.addEventListener("pointermove", beweeg);
    // Een tik heeft geen beweging ervoor: zet de cursor meteen op de plek van de vinger.
    const tik = (e: PointerEvent) => {
      beweeg(e);
      muis.current.sx = muis.current.x;
      muis.current.sy = muis.current.y;
      toren.muis.x = muis.current.x;
      toren.muis.y = -muis.current.y;
    };
    window.addEventListener("pointerdown", tik);
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
      meter.remove();
      window.removeEventListener("pointermove", beweeg);
      window.removeEventListener("pointerdown", tik);
    };
  }, []);

  useFrame(({ camera, clock }, dt) => {
    const m = muis.current;
    const k = 1 - Math.exp(-dt * 3);
    toren.u += (toren.doel - toren.u) * k;
    m.sx += (m.x - m.sx) * k;
    m.sy += (m.y - m.sy) * k;

    const p = pose(toren.u);
    // Op een staand of smal scherm dezelfde horizontale beeldhoek houden als op een liggend scherm.
    const asp = (camera as THREE.PerspectiveCamera).aspect;
    const fov = asp < 1.6 ? Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(p.fov / 2)) * (1.6 / asp)))) : p.fov;
    const of = toren.openF, e = of * of * (3 - 2 * of);
    // Parallax alleen met een muis; op touch zou de laatste tik de camera blijvend verschuiven.
    const px = (1 - e) * (touch ? 0 : 1);
    const hoek = p.hoek + m.sx * 0.16 * px;
    camera.position.set(Math.sin(hoek) * p.r, p.y - m.sy * 1.4 * px, Math.cos(hoek) * p.r);
    // De cursor zelf, sneller gevolgd, voor het opzij duwen van stukken.
    const km = 1 - Math.exp(-dt * 10);
    toren.muis.x += (m.x - toren.muis.x) * km;
    toren.muis.y += (-m.y - toren.muis.y) * km;
    kijk.set(0, p.kijkY, 0);
    // Een geopend kader: camera recht ervoor, scrollen leest langs het paneel omlaag.
    const index = toren.open >= 0 ? toren.open : laatsteOpen.current;
    if (toren.open >= 0) laatsteOpen.current = toren.open;
    if (e > 0 && index >= 0) {
      const cam = camera as THREE.PerspectiveCamera;
      const l = leesStand(index, fov, cam.aspect, toren.lees);
      toren.leesMax = l.max;
      camera.position.lerp(l.oog, e);
      kijk.lerp(l.kijk, e);
    }
    camera.lookAt(kijk);
    const cam = camera as THREE.PerspectiveCamera;
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    toren.focus = camera.position.distanceTo(kijk);
    toren.camera = camera;
    toren.naFrame.forEach((f) => f());

    const s = start.current;
    if (!s.klaar) {
      if (s.frames === 0) s.t = clock.elapsedTime;
      s.frames++;
      if (s.frames > 2 && clock.elapsedTime - s.t > 2.2) {
        s.klaar = true;
        toren.klaar = true;
        onKlaar();
      }
    }
  });
  return null;
}

export default function TorenScene() {
  const [klaar, setKlaar] = useState(false);
  // Begin op 1.5 en zak naar 1 als de machine het niet trekt (MacBook Air).
  // Scherpte: op een laptop vast 1,5. Op een telefoon tot 2, en bij aanhoudend haperen hooguit
  // naar 1,5 (daaronder wordt tekst in de scène onleesbaar), met terugklimmen als het weer kan.
  const touchNu = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  // Grote schermen: een pixelbudget van ~6,5 miljoen, anders rendert een 4K-scherm 5760×3240.
  const budget = typeof window !== "undefined" ? Math.sqrt(6.5e6 / Math.max(1, window.innerWidth * window.innerHeight)) : 1.5;
  const top = touchNu ? Math.min(2, window.devicePixelRatio || 1) : Math.max(1, Math.min(1.5, budget));
  const vloer = Math.min(1.5, top);
  const [dpr, setDpr] = useState(top);
  // Pas meten als de intro voorbij is: shadercompilatie en uploads bij het laden zijn geen echte traagheid.
  const [meten, setMeten] = useState(false);
  useEffect(() => {
    if (!klaar || top <= vloer) return;
    const t = window.setTimeout(() => setMeten(true), 8000);
    return () => window.clearTimeout(t);
  }, [klaar, top, vloer]);
  return (
    <div className={`absolute inset-0 transition-opacity duration-[700ms] ${klaar ? "opacity-100" : "opacity-0"}`}>
      <Canvas camera={{ position: [0, -22, 100], fov: 36, near: 0.1, far: 600 }} dpr={dpr} gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        // De eigen shaders schrijven al schermkleuren; geen extra omzetting, ook niet in de nabewerking.
        onCreated={({ gl }) => { gl.outputColorSpace = THREE.LinearSRGBColorSpace; }}>
        <color attach="background" args={[NACHT_HEX]} />
        {meten && <PerformanceMonitor onDecline={() => setDpr(vloer)} onIncline={() => setDpr(top)} flipflops={6} onFallback={() => setDpr(vloer)} />}
        <Rig onKlaar={() => setKlaar(true)} />
        <Constructie />
        <Kaders />
        <KaderLicht />
        <KaderOpen />
        <ContactKaders />
        <Kat />
        <Vliegers />
        <IntroGL />
        <Stralen />
        <Kaart />
        <GoudenBol />
      </Canvas>
    </div>
  );
}
