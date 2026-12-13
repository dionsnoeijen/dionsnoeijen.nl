"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";

export type Scene = { id: string; label: string; note: string; Component: ComponentType };

const laad = <T extends Record<string, unknown>>(
  imp: () => Promise<T>,
  naam: keyof T | "default",
) =>
  dynamic(async () => {
    const m = await imp();
    return (naam === "default" ? m.default : m[naam]) as ComponentType;
  }, { ssr: false });

const GroeilijnCanvas = dynamic(
  async () => (await import("./website2/DifferentialGrowth")).DifferentialGrowth,
  { ssr: false },
);

function Groeilijn() {
  return (
    <div className="h-screen w-screen bg-black">
      <GroeilijnCanvas className="h-full w-full" />
    </div>
  );
}

export const SCENES: Scene[] = [
  { id: "kat", label: "Kat", note: "toren · de kat van dichtbij op een loopband", Component: laad(() => import("./KatLab"), "KatLab") },
  { id: "hexbol", label: "Hex-bol", note: "website-2 · bol, stralen, gezicht, klik = uitklappen", Component: laad(() => import("./website2/Scene"), "Scene") },
  { id: "groeilijn", label: "Groeilijn", note: "website-2 · differential growth (2D canvas)", Component: Groeilijn },
  { id: "pinfield", label: "Pinfield", note: "website · pinnen op displacement-map", Component: laad(() => import("./website/pinplane"), "default") },
  { id: "karakter", label: "Karakter", note: "website · man + draaikolk + sterren", Component: laad(() => import("./website/scene"), "default") },
  { id: "proloog", label: "Cyberpunk-proloog", note: "website · terminal, RGB-lijnen, logo (8s start)", Component: laad(() => import("./website/blank-canvas"), "default") },
  { id: "citylab", label: "Citylab-toren", note: "website-2 · procedurele torens", Component: laad(() => import("./website2/CityLab"), "CityLab") },
];

