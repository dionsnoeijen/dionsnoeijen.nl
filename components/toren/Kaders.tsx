"use client";

import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { KADER_MAAT, kaderPlek } from "./geometrie";
import { KADERS } from "./kaders";
import KaderTekening from "./KaderTekening";
import { GAAS_HEX } from "./kleuren";
import { toren } from "./toestand";
import { uitVoor } from "./uit";
import LogoVlak from "./LogoVlak";

const FONT = "/fonts/Geist-Regular.ttf";

type TroikaText = { fillOpacity: number; visible: boolean };

// Tekst op de kaders, als SDF-tekst in de scene: scherp, en hij verdwijnt achter pilaren.
export default function Kaders() {
  const teksten = useRef<{ t: TroikaText; kamer: number; sterkte: number }[]>([]);

  useFrame(() => {
    const dicht = 1 - Math.min(1, uitVoor(toren.u) / 0.12);
    for (const { t, kamer, sterkte } of teksten.current) {
      const nabij = 1 - Math.min(1, Math.max(0, (Math.abs(toren.u - (kamer + 1)) - 0.35) / 0.4));
      const a = dicht * nabij * sterkte;
      t.fillOpacity = a;
      t.visible = a > 0.01;
    }
  });

  const registreer = (kamer: number, sterkte: number) => (t: TroikaText | null) => {
    if (t) teksten.current.push({ t, kamer, sterkte });
  };

  const [w, h] = KADER_MAAT;
  const x0 = -w / 2 + 0.16;
  return (
    <>
      {KADERS.map((kamer, i) =>
        kamer.map((kader, j) => {
          const { pos, rotY } = kaderPlek(i, j);
          return (
            <group key={kader.code} position={pos} rotation={[0, rotY, 0]}>
              <Text ref={registreer(i, 0.55)} font={FONT} fontSize={0.075} letterSpacing={0.18} color={GAAS_HEX} anchorX="left" anchorY="top" position={[x0, h / 2 - 0.14, 0.04]}>
                {`FRAME ${kader.code}`}
              </Text>
              {/* Een woordmerk vervangt de titel en staat groot in het midden; een los icoon vormt met de naam een lockup. */}
              {kader.logo && kader.woordmerk && <LogoVlak url={kader.logo} w={1.7} h={0.5} position={[0, 0, 0.04]} koppel={registreer(i, 1)} />}
              {kader.logo && !kader.woordmerk && (
                <>
                  <LogoVlak url={kader.logo} w={0.28} h={0.28} position={[-0.7, 0, 0.04]} links koppel={registreer(i, 1)} />
                  <Text ref={registreer(i, 1)} font={FONT} fontSize={0.32} color={GAAS_HEX} anchorX="left" anchorY="middle" position={[-0.3, 0.02, 0.04]}>
                    {kader.titel}
                  </Text>
                </>
              )}
              {kader.tekening && <KaderTekening soort={kader.tekening} kamer={i} index={KADERS.slice(0, i).flat().length + j} koppel={registreer(i, 1)} />}
              {!kader.logo && (
                <Text ref={registreer(i, 1)} font={FONT} fontSize={0.2} color={GAAS_HEX} anchorX="left" anchorY="top" maxWidth={w - 0.32} position={[x0, h / 2 - 0.42, 0.04]}>
                  {kader.titel || " "}
                </Text>
              )}
              {!kader.intro && !kader.regels?.length && (
                <Text ref={registreer(i, 0.4)} font={FONT} fontSize={0.07} letterSpacing={0.18} color={GAAS_HEX} anchorX="left" anchorY="bottom" position={[x0, -h / 2 + 0.16, 0.04]}>
                  CONTENT FOLLOWS
                </Text>
              )}
            </group>
          );
        }),
      )}
    </>
  );
}
