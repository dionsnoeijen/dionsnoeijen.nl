"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { logoTextuur } from "./logo";

export type Doorzicht = { fillOpacity: number; visible: boolean };

// Een logo dat binnen een vak van w x h past, met de verhouding van de svg.
// links: position is dan de linkerrand in plaats van het midden.
export default function LogoVlak({ url, w, h, position, renderOrder = 0, bovenop = false, links = false, koppel }: {
  url: string; w: number; h: number; position: [number, number, number]; renderOrder?: number; bovenop?: boolean; links?: boolean;
  koppel?: (d: Doorzicht) => void;
}) {
  const tex = useMemo(() => logoTextuur(url), [url]);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const v = tex.userData.verhouding as number;
    if (v > w / h) m.scale.set(w, w / v, 1);
    else m.scale.set(h * v, h, 1);
    if (links) m.position.x = position[0] + m.scale.x / 2;
  });
  return (
    <mesh
      ref={(m) => {
        mesh.current = m;
        if (m && koppel) {
          const mat = m.material as THREE.MeshBasicMaterial;
          koppel({ set fillOpacity(a: number) { mat.opacity = a; }, get fillOpacity() { return mat.opacity; }, set visible(z: boolean) { m.visible = z; }, get visible() { return m.visible; } });
        }
      }}
      position={position}
      renderOrder={renderOrder}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={tex} transparent depthTest={!bovenop} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
