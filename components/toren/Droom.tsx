"use client";

import { useEffect, useRef, useState } from "react";
import { STOPS } from "./camera";
import { toren } from "./toestand";

// Per camerastop een stilstaand beeld van een oude scene als schim achter de toren.
// Stills in plaats van de scenes zelf: die draaiden elk een eigen WebGL-context mee.
const SCHIMMEN: { id: string; verschuif?: string }[] = [
  { id: "proloog" },
  { id: "hexbol" },
  { id: "groeilijn", verschuif: "-34%" },
  { id: "karakter" },
  { id: "citylab" },
];

const klem = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => {
  const t = klem((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export default function Droom() {
  const [actief, setActief] = useState(0);
  const laag = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    let vorige = 0;
    const loop = () => {
      const stop = klem(Math.round(toren.u), 0, Math.min(STOPS, SCHIMMEN.length) - 1);
      if (stop !== vorige) {
        vorige = stop;
        setActief(stop);
      }
      // Bij laden sterk, in een kamer zwak, onderweg tussen kamers iets sterker.
      const onderweg = smooth(0.08, 0.45, Math.abs(toren.u - Math.round(toren.u)));
      const sterkte = toren.klaar ? 0.12 + 0.28 * onderweg : 0.75;
      if (laag.current) laag.current.style.opacity = sterkte.toFixed(3);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={laag} className="droomlaag pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      {SCHIMMEN.map((s, i) => (
        <div key={s.id} className="droom-still" style={{ opacity: i === actief ? 1 : 0, translate: s.verschuif ? `${s.verschuif} 0` : undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- decoratief, gefilterd en vervaagd; next/image voegt hier niets toe */}
          <img className="droom-zacht" src={`/droom/${s.id}.jpg`} alt="" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="droom-scherp" src={`/droom/${s.id}.jpg`} alt="" style={{ animationDelay: `${-i * 4}s` }} />
        </div>
      ))}
    </div>
  );
}
