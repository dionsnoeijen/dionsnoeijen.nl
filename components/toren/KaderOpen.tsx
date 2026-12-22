"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { KADER_MAAT, kaderPlek } from "./geometrie";
import { kaderLijst } from "./kaders";
import { GAAS_HEX, NACHT_HEX } from "./kleuren";
import { OPEN_H, paneelHoogte } from "./lezen";
import { toren } from "./toestand";
import LogoVlak from "./LogoVlak";
import { SLIDE_B, SLIDE_H, tekenOntwerp } from "./ontwerpSlides";

const FONT = "/fonts/Geist-Regular.ttf";
const VET = "/fonts/Geist-SemiBold.ttf";
// De video in het open kader leeft buiten React, zodat een klik hem kan dempen of laten klinken.
const VIDEO = { vlak: null as THREE.Mesh | null, src: "", versie: 1 };
// Een klikbare link onderaan het paneel.
const LINK = { vlak: null as THREE.Mesh | null, url: "" };
type TroikaText = { fillOpacity: number };

// Openen met een klik op een kader, sluiten met Esc of een klik ernaast. Scrollen leest dan door het paneel.
export default function KaderOpen() {
  const [index, setIndex] = useState(-1);
  const vlak = useRef<THREE.Mesh>(null);
  const randen = useRef<THREE.Group>(null);
  const kruis = useRef<THREE.Mesh>(null);
  const kruisLijn = useRef<THREE.Group>(null);
  const inhoud = useRef<THREE.Group>(null);
  const intro = useRef<THREE.Mesh>(null);
  const lijf = useRef<THREE.Mesh>(null);
  const linkGroep = useRef<THREE.Group>(null);
  const tekst = useRef<TroikaText[]>([]);

  useEffect(() => {
    const ray = new THREE.Raycaster();
    const sluit = () => {
      toren.open = -1;
    };
    // Wacht twee frames, zodat het kaderlicht de plek van een tik al heeft verwerkt.
    const klik = (e: MouseEvent) => requestAnimationFrame(() => requestAnimationFrame(() => verwerk(e)));
    const verwerk = (e: MouseEvent) => {
      if (toren.open < 0) {
        if (toren.kaderOnder < 0) return;
        toren.open = toren.kaderOnder;
        toren.ooitOpen = true;
        toren.lees = toren.leesDoel = 0;
        toren.paneelH = OPEN_H;
        setIndex(toren.open);
        return;
      }
      if (!toren.camera || !vlak.current) return sluit();
      ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), toren.camera);
      if (LINK.vlak && LINK.url && ray.intersectObject(LINK.vlak).length > 0) {
        window.open(LINK.url, "_blank", "noopener");
        return;
      }
      // Klik op de poster: de video opent in de modal.
      if (VIDEO.vlak && VIDEO.src && ray.intersectObject(VIDEO.vlak).length > 0) {
        window.dispatchEvent(new CustomEvent("speel-video", { detail: { src: VIDEO.src, versie: VIDEO.versie } }));
        return;
      }
      // Sluiten: het kruisje, of ernaast klikken.
      if (kruis.current && ray.intersectObject(kruis.current).length > 0) return sluit();
      if (ray.intersectObject(vlak.current).length === 0) sluit();
    };
    const toets = (e: KeyboardEvent) => { if (e.key === "Escape" && toren.open >= 0) sluit(); };
    const wiel = (e: WheelEvent) => {
      if (toren.open < 0) return;
      e.preventDefault();
      toren.leesDoel = Math.min(toren.leesMax, Math.max(0, toren.leesDoel + e.deltaY * 0.003));
    };
    // Met de vinger door een open kader scrollen.
    let vingerY = 0;
    const raak = (e: TouchEvent) => { vingerY = e.touches[0]?.clientY ?? 0; };
    const veeg = (e: TouchEvent) => {
      if (toren.open < 0) return;
      e.preventDefault();
      const y = e.touches[0]?.clientY ?? vingerY;
      toren.leesDoel = Math.min(toren.leesMax, Math.max(0, toren.leesDoel + (vingerY - y) * 0.008));
      vingerY = y;
    };
    window.addEventListener("click", klik);
    window.addEventListener("keydown", toets);
    window.addEventListener("wheel", wiel, { passive: false });
    window.addEventListener("touchstart", raak, { passive: true });
    window.addEventListener("touchmove", veeg, { passive: false });
    return () => {
      window.removeEventListener("click", klik);
      window.removeEventListener("keydown", toets);
      window.removeEventListener("wheel", wiel);
      window.removeEventListener("touchstart", raak);
      window.removeEventListener("touchmove", veeg);
    };
  }, []);

  useFrame((_, dt) => {
    const doel = toren.open >= 0 ? 1 : 0;
    toren.openF += (doel - toren.openF) * Math.min(1, dt * 2.4);
    if (Math.abs(toren.openF - doel) < 0.001) toren.openF = doel;
    toren.lees += (toren.leesDoel - toren.lees) * Math.min(1, dt * 6);
    const e = toren.openF * toren.openF * (3 - 2 * toren.openF);
    const [, h] = KADER_MAAT;
    const hh = paneelHoogte(toren.openF);
    if (vlak.current) {
      vlak.current.scale.y = hh;
      vlak.current.position.y = h / 2 - hh / 2;
      (vlak.current.material as THREE.MeshBasicMaterial).opacity = Math.min(1, e * 1.6);
    }
    if (randen.current) {
      const [l, r, o, b] = randen.current.children as THREE.Mesh[];
      for (const m of [l, r]) { m.scale.y = hh; m.position.y = h / 2 - hh / 2; }
      o.position.y = h / 2;
      b.position.y = h / 2 - hh;
      for (const m of [l, r, o, b]) (m.material as THREE.MeshBasicMaterial).opacity = e * 0.8;
    }
    if (kruisLijn.current) for (const m of kruisLijn.current.children as THREE.Mesh[]) (m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, Math.max(0, (e - 0.5) * 2));
    const zicht = Math.min(1, Math.max(0, (e - 0.5) * 2));
    for (const t of tekst.current) t.fillOpacity = zicht;
    inhoud.current?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m && "opacity" in m) m.opacity = zicht * ((o.userData.sterkte as number | undefined) ?? 1);
    });
    // De lopende tekst begint onder de (gemeten) openingszin.
    const bb = (intro.current as unknown as { textRenderInfo?: { blockBounds: number[] } } | null)?.textRenderInfo?.blockBounds;
    if (bb && intro.current && lijf.current) lijf.current.position.y = intro.current.position.y - (bb[3] - bb[1]) - 0.1;
    // Het paneel is zo lang als de inhoud, zodat je niet in leegte doorscrolt.
    const lb = (lijf.current as unknown as { textRenderInfo?: { blockBounds: number[] } } | null)?.textRenderInfo?.blockBounds;
    let onder = lb && lijf.current ? lijf.current.position.y - (lb[3] - lb[1]) : null;
    // De link staat onder de lopende tekst.
    if (onder !== null && linkGroep.current) { linkGroep.current.position.y = onder - 0.14; onder -= 0.3; }
    if (onder !== null) toren.paneelH = Math.max(h, h / 2 - onder + 0.4);
    if (doel === 0 && toren.openF === 0 && index >= 0) setIndex(-1);
  });

  if (index < 0) return null;
  const kader = kaderLijst[index];
  const { pos, rotY } = kaderPlek(kader.kamer, kader.j);
  const [w, h] = KADER_MAAT;
  const x0 = -w / 2 + 0.16, top = h / 2;
  const registreer = (t: TroikaText | null) => { if (t && !tekst.current.includes(t)) tekst.current.push(t); };
  const lijnMat = () => <meshBasicMaterial color={GAAS_HEX} transparent depthTest={false} depthWrite={false} opacity={0} />;
  const regels = kader.regels?.length ? kader.regels : kader.intro ? [] : ["More soon."];
  const vw = w - 0.32, vh = (vw * 9) / 16;
  // Titel of logo, daaronder de video, dan de tekst.
  const videoTop = top - 0.82;
  // Slides zijn 4:3, dus groter dan een video.
  const mediaH = kader.slides ? (vw * SLIDE_H) / SLIDE_B : vh;
  const tekstY = kader.video || kader.slides || kader.beeld ? videoTop - mediaH - 0.16 : top - 0.8;

  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      <group position={[0, 0, 0.07]}>
        <mesh ref={vlak} renderOrder={20}>
          <planeGeometry args={[w, 1]} />
          <meshBasicMaterial color={NACHT_HEX} transparent depthTest={false} depthWrite={false} opacity={0} />
        </mesh>
        <group ref={randen}>
          <mesh renderOrder={21} position={[-w / 2, 0, 0]}><planeGeometry args={[0.006, 1]} />{lijnMat()}</mesh>
          <mesh renderOrder={21} position={[w / 2, 0, 0]}><planeGeometry args={[0.006, 1]} />{lijnMat()}</mesh>
          <mesh renderOrder={21}><planeGeometry args={[w, 0.006]} />{lijnMat()}</mesh>
          <mesh renderOrder={21}><planeGeometry args={[w, 0.006]} />{lijnMat()}</mesh>
        </group>
        <Text ref={registreer} renderOrder={22} font={FONT} fontSize={0.06} letterSpacing={0.18} color={GAAS_HEX} anchorX="left" anchorY="top" position={[x0, top - 0.14, 0.01]} fillOpacity={0}>
          {`FRAME ${kader.code}`}
        </Text>
        {kader.logo && kader.woordmerk && <LogoVlak url={kader.logo} w={1.6} h={0.32} position={[x0, top - 0.36 - 0.14, 0.012]} links renderOrder={23} bovenop koppel={registreer} />}
        {/* Icoon en naam als lockup: zelfde middenlijn, icoon even hoog als de hoofdletters. */}
        {kader.logo && !kader.woordmerk && <LogoVlak url={kader.logo} w={0.17} h={0.17} position={[x0, top - 0.5, 0.012]} links renderOrder={23} bovenop koppel={registreer} />}
        {!kader.woordmerk && (
          <Text ref={registreer} renderOrder={22} font={FONT} fontSize={0.2} color={GAAS_HEX} anchorX="left" anchorY={kader.logo ? "middle" : "top"} maxWidth={w - 0.32} position={[x0 + (kader.logo ? 0.25 : 0), kader.logo ? top - 0.5 + 0.012 : top - 0.36, 0.01]} fillOpacity={0}>
            {kader.titel || " "}
          </Text>
        )}
        <group ref={inhoud}>
          {kader.beeld && <BeeldVlak src={kader.beeld} w={vw} h={vh} y={videoTop - vh / 2} />}
          {kader.slides && <SlidesVlak w={vw} h={mediaH} y={videoTop - mediaH / 2} />}
          {kader.video && <VideoVlak src={kader.video} versie={kader.videoVersie ?? 1} klaar={!!kader.videoKlaar} w={vw} h={vh} y={videoTop - vh / 2} registreer={registreer} />}
        </group>
        {kader.intro && (
          <Text ref={(t) => { intro.current = t as unknown as THREE.Mesh; registreer(t as unknown as TroikaText); }} renderOrder={22} font={VET} fontSize={0.085} lineHeight={1.35} color={GAAS_HEX} anchorX="left" anchorY="top" maxWidth={vw} position={[x0, tekstY, 0.01]} fillOpacity={0}>
            {kader.intro}
          </Text>
        )}
        <Text ref={(t) => { lijf.current = t as unknown as THREE.Mesh; registreer(t as unknown as TroikaText); }} renderOrder={22} font={FONT} fontSize={0.068} lineHeight={1.6} color={GAAS_HEX} anchorX="left" anchorY="top" maxWidth={vw} position={[x0, tekstY, 0.01]} fillOpacity={0}>
          {regels.join("\n\n")}
        </Text>
        {kader.link && (
          <group ref={linkGroep}>
            <Text ref={registreer} renderOrder={22} font={VET} fontSize={0.07} letterSpacing={0.16} color={GAAS_HEX} anchorX="left" anchorY="top" position={[x0, 0, 0.01]} fillOpacity={0}>
              {kader.link.label}
            </Text>
            <mesh ref={(m) => { LINK.vlak = m; LINK.url = kader.link?.url ?? ""; }} visible={false} position={[x0 + 0.6, -0.05, 0.01]}>
              <planeGeometry args={[1.3, 0.22]} />
              <meshBasicMaterial />
            </mesh>
          </group>
        )}
        {/* Kruisje rechtsboven; het vlakje eronder is het klikgebied. */}
        <group position={[w / 2 - 0.2, top - 0.17, 0.01]}>
          <group ref={kruisLijn}>
            <mesh renderOrder={22} rotation={[0, 0, Math.PI / 4]}><planeGeometry args={[0.13, 0.008]} />{lijnMat()}</mesh>
            <mesh renderOrder={22} rotation={[0, 0, -Math.PI / 4]}><planeGeometry args={[0.13, 0.008]} />{lijnMat()}</mesh>
          </group>
          <mesh ref={kruis} visible={false}><planeGeometry args={[0.22, 0.22]} /><meshBasicMaterial /></mesh>
        </group>
      </group>
    </group>
  );
}

// Dunne lijst rond een vak, in de stijl van de paneelranden.
function Lijst({ w, h }: { w: number; h: number }) {
  const m = () => <meshBasicMaterial color={GAAS_HEX} transparent depthTest={false} depthWrite={false} opacity={0} />;
  return (
    <>
      <mesh renderOrder={22} position={[0, h / 2, 0]} userData={{ sterkte: 0.5 }}><planeGeometry args={[w, 0.005]} />{m()}</mesh>
      <mesh renderOrder={22} position={[0, -h / 2, 0]} userData={{ sterkte: 0.5 }}><planeGeometry args={[w, 0.005]} />{m()}</mesh>
      <mesh renderOrder={22} position={[-w / 2, 0, 0]} userData={{ sterkte: 0.5 }}><planeGeometry args={[0.005, h]} />{m()}</mesh>
      <mesh renderOrder={22} position={[w / 2, 0, 0]} userData={{ sterkte: 0.5 }}><planeGeometry args={[0.005, h]} />{m()}</mesh>
    </>
  );
}

// Het videovlak: altijd gereserveerd. Staat het bestand er (nog) niet, dan blijft het een donker vak met lijst.
function VideoVlak({ src, versie, klaar, w, h, y, registreer }: { src: string; versie: number; klaar: boolean; w: number; h: number; y: number; registreer: (t: TroikaText | null) => void }) {
  // Geen preview in de scène: alleen een rustig vlak met een afspeelknop. De video speelt in een HTML-modal (VideoModal).
  return (
    <group position={[0, y, 0.008]}>
      <mesh renderOrder={22} ref={(m) => { VIDEO.vlak = m; VIDEO.src = klaar ? src : ""; VIDEO.versie = versie; }} userData={{ sterkte: 1 }}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial color="#0b0d14" transparent depthTest={false} depthWrite={false} opacity={0} />
      </mesh>
      <Lijst w={w} h={h} />
      {klaar ? (
        <>
          <group position={[0, 0.06, 0.004]}>
            <mesh renderOrder={23} userData={{ sterkte: 0.9 }}>
              <ringGeometry args={[0.15, 0.158, 64]} />
              <meshBasicMaterial color={GAAS_HEX} transparent depthTest={false} depthWrite={false} opacity={0} />
            </mesh>
            <mesh renderOrder={24} position={[0.006, 0, 0]} userData={{ sterkte: 1 }}>
              <circleGeometry args={[0.065, 3]} />
              <meshBasicMaterial color={GAAS_HEX} transparent depthTest={false} depthWrite={false} opacity={0} />
            </mesh>
          </group>
          <Text ref={registreer} renderOrder={23} font={FONT} fontSize={0.045} letterSpacing={0.22} color={GAAS_HEX} anchorX="center" anchorY="middle" position={[0, -0.2, 0.004]} fillOpacity={0}>
            WATCH THE VIDEO
          </Text>
        </>
      ) : (
        <Text ref={registreer} renderOrder={23} font={FONT} fontSize={0.045} letterSpacing={0.18} color={GAAS_HEX} anchorX="center" anchorY="middle" position={[0, 0, 0.004]} fillOpacity={0}>
          VIDEO COMING SOON
        </Text>
      )}
    </group>
  );
}

// Geanimeerde slides in het videovlak, elk frame opnieuw op een canvas getekend zolang het kader open is.
function SlidesVlak({ w, h, y }: { w: number; h: number; y: number }) {
  const media = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = SLIDE_B;
    c.height = SLIDE_H;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.NoColorSpace;
    return { tex };
  }, []);
  useEffect(() => () => media.tex.dispose(), [media]);
  const vlak = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const tex = (vlak.current?.material as THREE.MeshBasicMaterial | undefined)?.map;
    const ctx = (tex?.image as HTMLCanvasElement | undefined)?.getContext("2d");
    if (!tex || !ctx) return;
    tekenOntwerp(ctx, clock.getElapsedTime());
    tex.needsUpdate = true;
  });
  return (
    <group position={[0, y, 0.008]}>
      <mesh ref={vlak} renderOrder={22} userData={{ sterkte: 1 }}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={media.tex} transparent depthTest={false} depthWrite={false} opacity={0} toneMapped={false} />
      </mesh>
      <Lijst w={w} h={h} />
    </group>
  );
}

// Een still (16:9, vullend bijgesneden) in het mediavlak.
function BeeldVlak({ src, w, h, y }: { src: string; w: number; h: number; y: number }) {
  const tex = useMemo(() => {
    const t = new THREE.TextureLoader().load(src, (geladen) => {
      const img = geladen.image as HTMLImageElement;
      const beeld = img.width / img.height, vak = w / h;
      if (beeld > vak) { geladen.repeat.set(vak / beeld, 1); geladen.offset.set((1 - vak / beeld) / 2, 0); }
      else { geladen.repeat.set(1, beeld / vak); geladen.offset.set(0, (1 - beeld / vak) / 2); }
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  }, [src, w, h]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={[0, y, 0.008]}>
      <mesh renderOrder={22} userData={{ sterkte: 1 }}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} color="#c8c8c8" transparent depthTest={false} depthWrite={false} opacity={0} toneMapped={false} />
      </mesh>
      <Lijst w={w} h={h} />
    </group>
  );
}
