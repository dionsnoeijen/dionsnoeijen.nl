"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { toren } from "./toestand";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const masker: CSSProperties = {
  WebkitMask: 'url("/logo.svg") center / contain no-repeat',
  mask: 'url("/logo.svg") center / contain no-repeat',
};
const regenboog: CSSProperties = {
  ...masker,
  background: "linear-gradient(120deg, #ff5fa8, #ffb35c, #ffe98a, #6cffc4, #5cc8ff, #a77bff, #ff5fa8)",
  backgroundSize: "400% 400%",
  animation: "intro-regenboog 7s linear infinite",
};
const schaduw = "0 0 12px rgba(7,7,8,0.95), 0 0 28px rgba(7,7,8,0.9)";
const STIJL = `
@keyframes intro-regenboog { from { background-position: 0% 50%; } to { background-position: 400% 50%; } }
@keyframes intro-in { from { opacity: 0; transform: translateY(1.5vh); filter: blur(8px); } }
`;

// Openingsbeeld: logo, naam en vak, midden in beeld. Verdwijnt bij het eerste scrollen.
export default function Intro() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const el = ref.current;
      if (el) {
        const weg = smooth(0.03, 0.3, toren.u);
        el.style.opacity = String(1 - weg);
        el.style.transform = `translateY(${-weg * 6}vh) scale(${1 - weg * 0.06})`;
        el.style.filter = `blur(${weg * 6}px)`;
        el.style.visibility = weg >= 1 ? "hidden" : "visible";
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
      <style>{STIJL}</style>
      <div ref={ref} className="relative flex flex-col items-center text-[var(--foreground)]">
        <div style={{ animation: "intro-in 2.4s 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both" }} className="relative flex flex-col items-center">
        <div
          className="absolute left-1/2 top-1/2 h-[60vh] w-[60vw] -translate-x-1/2 -translate-y-1/2"
          style={{ background: "radial-gradient(closest-side, rgba(7,7,8,0.45), rgba(7,7,8,0.2) 50%, transparent)" }}
          aria-hidden
        />
        {/* Logo met een regenboogglow die de vorm volgt: vervaagde, gekleurde kopieën van het logo erachter. */}
        <div className="relative h-[clamp(90px,17vh,170px)] w-[clamp(94px,17.8vh,178px)]" aria-hidden>
          <div className="absolute inset-0 blur-[22px] opacity-80"><div className="h-full w-full" style={regenboog} /></div>
          <div className="absolute inset-0 blur-[6px] opacity-90"><div className="h-full w-full" style={regenboog} /></div>
          <div className="absolute inset-0" style={{ ...masker, background: "#ecebe6" }} />
        </div>
        <h1 style={{ textShadow: schaduw }} className="relative mt-[2.2vh] text-[clamp(22px,2.8vw,38px)] font-normal uppercase tracking-[0.3em] [text-indent:0.3em]">
          Dion Snoeijen
        </h1>
        <p style={{ textShadow: schaduw }} className="relative mt-1 font-mono text-[clamp(10px,0.9vw,12px)] uppercase tracking-[0.5em] [text-indent:0.5em] opacity-80">
          Digital craftsman
        </p>
        </div>
      </div>
    </div>
  );
}
