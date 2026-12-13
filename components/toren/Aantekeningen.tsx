"use client";

import { useEffect, useRef } from "react";
import { Vector3 } from "three";
import { KAMERS } from "@/components/kamers";
import { BREEDTE, kamerY } from "./geometrie";
import { STOPS } from "./camera";
import { toren } from "./toestand";

interface Anker { pos: Vector3; regels: string[]; kamer: number; altijd: boolean; richting: 1 | -1 }

const pad = (n: number) => String(n).padStart(2, "0");

const ANKERS: Anker[] = [
  ...KAMERS.map((k, i): Anker => ({
    pos: new Vector3(BREEDTE + 0.2, kamerY(i) + 0.3, 1.5),
    regels: [`L.${pad(i + 1)} — ${k.label}`, `EL. ${kamerY(i).toFixed(2)}`],
    kamer: i,
    altijd: true,
    richting: i % 2 === 0 ? 1 : -1,
  })),
];

const klem = (x: number) => Math.min(1, Math.max(0, x));

export default function Aantekeningen() {
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const lijnen = useRef<(SVGPolylineElement | null)[]>([]);
  const stippen = useRef<(SVGCircleElement | null)[]>([]);

  useEffect(() => {
    const v = new Vector3();
    const update = () => {
      const cam = toren.camera;
      if (!cam) return;
      const w = window.innerWidth, h = window.innerHeight;
      const overzicht = Math.max(1 - klem(toren.u * 1.5), klem((toren.u - (STOPS - 2)) * 1.5));
      ANKERS.forEach((a, i) => {
        const label = labels.current[i], lijn = lijnen.current[i], stip = stippen.current[i];
        if (!label || !lijn || !stip) return;
        const nabij = 1 - klem(Math.abs(toren.u - (a.kamer + 1)) * 1.6);
        const zicht = a.altijd ? Math.max(nabij, overzicht) : nabij;
        v.copy(a.pos).project(cam);
        if (zicht < 0.01 || v.z > 1) {
          label.style.opacity = "0";
          lijn.style.opacity = "0";
          stip.style.opacity = "0";
          return;
        }
        const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
        const ex = x + a.richting * 46, ey = y - 46;
        const lx = ex + a.richting * 170;
        lijn.setAttribute("points", `${x},${y} ${ex},${ey} ${lx},${ey}`);
        stip.setAttribute("cx", String(x));
        stip.setAttribute("cy", String(y));
        label.style.transform = `translate(${a.richting > 0 ? lx + 8 : lx - 8}px, ${ey}px) translate(${a.richting > 0 ? "0" : "-100%"}, -50%)`;
        const o = String(zicht);
        label.style.opacity = o;
        lijn.style.opacity = o;
        stip.style.opacity = o;
      });
    };
    toren.naFrame.add(update);
    return () => {
      toren.naFrame.delete(update);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 text-[var(--foreground)]" aria-hidden>
      <svg className="absolute inset-0 h-full w-full">
        {ANKERS.map((_, i) => (
          <g key={i}>
            <polyline ref={(el) => { lijnen.current[i] = el; }} fill="none" stroke="currentColor" strokeWidth="0.75" style={{ opacity: 0 }} />
            <circle ref={(el) => { stippen.current[i] = el; }} r="2.5" fill="none" stroke="currentColor" strokeWidth="0.75" style={{ opacity: 0 }} />
          </g>
        ))}
      </svg>
      {ANKERS.map((a, i) => (
        <div
          key={i}
          ref={(el) => { labels.current[i] = el; }}
          className="absolute left-0 top-0 whitespace-nowrap font-mono text-[10px] uppercase leading-[1.5] tracking-[0.14em]"
          style={{ opacity: 0 }}
        >
          {a.regels.map((r, j) => (
            <div key={j} className={j > 0 ? "opacity-50" : ""}>{r}</div>
          ))}
        </div>
      ))}
    </div>
  );
}
