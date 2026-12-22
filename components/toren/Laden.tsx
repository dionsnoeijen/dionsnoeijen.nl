"use client";

import { useProgress } from "@react-three/drei";
import { useEffect, useRef } from "react";
import { toren } from "./toestand";

const MASKER = { WebkitMask: 'url("/logo.svg") center / contain no-repeat', mask: 'url("/logo.svg") center / contain no-repeat' };

// Preloader: één dunne lijn die volloopt. Tijdens het laden kun je niet scrollen.
export default function Laden() {
  const { progress } = useProgress();
  const voortgang = useRef(0);
  useEffect(() => { voortgang.current = progress / 100; }, [progress]);
  const lijn = useRef<HTMLDivElement>(null);
  const geheel = useRef<HTMLDivElement>(null);
  const balk = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    html.style.overflow = "hidden";
    window.scrollTo(0, 0);
    let raf = 0, getoond = 0, klaarSinds = -1;
    const start = performance.now();
    const loop = (nu: number) => {
      // Bestanden tellen mee, maar ook het opbouwen van de scene: de lijn kruipt naar 90% tot alles klaar is.
      const tijd = 1 - Math.exp(-(nu - start) / 2500);
      const doel = toren.klaar ? 1 : Math.min(0.9, 0.5 * voortgang.current + 0.5 * tijd);
      getoond += (doel - getoond) * (toren.klaar ? 0.2 : 0.06);
      if (lijn.current) lijn.current.style.transform = `scaleX(${getoond})`;
      if (toren.klaar && getoond > 0.995) {
        if (klaarSinds < 0) klaarSinds = nu;
        // De balk gaat als eerste weg, nog voor de naam verschijnt.
        if (balk.current) balk.current.style.opacity = String(Math.max(0, 1 - (nu - klaarSinds) / 200));
        const f = Math.min(1, Math.max(0, (nu - klaarSinds - 250) / 600));
        if (geheel.current) geheel.current.style.opacity = String(1 - f);
        if (f >= 1) {
          html.style.overflow = "";
          if (geheel.current) geheel.current.style.display = "none";
          return;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); html.style.overflow = ""; };
  }, []);

  return (
    <div ref={geheel} className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center" aria-hidden>
      {/* Het logo met zijn regenboogglow staat al tijdens het laden op de plek waar het in de scene verschijnt. */}
      <style>{`@keyframes laden-regenboog { from { background-position: 0% 50%; } to { background-position: 400% 50%; } }`}</style>
      <div className="absolute left-1/2 top-1/2 h-[16.1vh] w-[16.9vh]" style={{ transform: "translate(-50%, calc(-50% - 5.5vh))" }}>
        {[22, 6].map((b) => (
          <div key={b} className="absolute inset-0" style={{ filter: `blur(${b}px)`, opacity: b > 10 ? 0.8 : 0.9 }}>
            <div className="h-full w-full" style={{ ...MASKER, background: "linear-gradient(120deg, #ff5fa8, #ffb35c, #ffe98a, #6cffc4, #5cc8ff, #a77bff, #ff5fa8)", backgroundSize: "400% 400%", animation: "laden-regenboog 7s linear infinite" }} />
          </div>
        ))}
        <div className="absolute inset-0" style={{ ...MASKER, background: "#ecebe6" }} />
      </div>
      {/* Onder de naam en ondertitel, zodat hij er nooit doorheen loopt. */}
      <div ref={balk} className="relative mt-[34vh] h-px w-[min(28vw,360px)] overflow-hidden bg-[var(--foreground)]/10">
        <div
          ref={lijn}
          className="absolute inset-0 origin-left bg-[var(--foreground)]"
          style={{ transform: "scaleX(0)", boxShadow: "0 0 8px rgba(236,235,230,0.6)" }}
        />
      </div>
    </div>
  );
}
