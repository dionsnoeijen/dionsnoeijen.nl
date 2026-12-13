"use client";

import { useEffect, useRef } from "react";
import { CONTACT } from "@/components/contact";
import { STOPS } from "./camera";
import { toren } from "./toestand";

// Bij de contactstop: links een foto, rechts de gegevens, boven de kaart.
export default function Contact() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const el = ref.current;
      if (el) {
        const f = Math.min(1, Math.max(0, 1 - (Math.abs(toren.u - (STOPS - 1)) - 0.15) / 0.35));
        el.style.opacity = String(f);
        el.style.visibility = f > 0.01 ? "visible" : "hidden";
        el.style.transform = `translateY(${(1 - f) * 3}vh)`;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div ref={ref} className="pointer-events-none fixed inset-0 z-20 flex items-end justify-center pb-[12vh]" style={{ visibility: "hidden" }}>
      <div className="flex w-[min(78vw,980px)] items-end justify-between gap-10 text-[var(--foreground)]">
        <div className="relative aspect-[4/5] w-[min(22vw,260px)] overflow-hidden border border-[var(--foreground)]/40 bg-black/50 backdrop-blur-sm">
          {CONTACT.foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={CONTACT.foto} alt="Dion Snoeijen" className="h-full w-full object-cover grayscale-[0.2]" />
          ) : (
            <div className="flex h-full items-center justify-center font-mono text-[10px] uppercase tracking-[0.3em] opacity-50">Foto volgt</div>
          )}
        </div>
        <div className="max-w-[360px] border-l border-[var(--foreground)]/40 bg-black/40 px-6 py-5 backdrop-blur-sm">
          <div className="font-mono text-[10px] uppercase tracking-[0.3em] opacity-60">Contact</div>
          <div className="mt-2 text-[22px] font-light tracking-[0.12em]">DION SNOEIJEN</div>
          <div className="mt-4 space-y-1 font-mono text-[12px] leading-relaxed tracking-[0.06em]">
            {CONTACT.regels.length ? CONTACT.regels.map((r, i) => (r ? <div key={i}>{r.includes("@") ? <a className="pointer-events-auto underline decoration-[var(--foreground)]/30 underline-offset-4 hover:decoration-[var(--foreground)]" href={`mailto:${r}`}>{r}</a> : r}</div> : <div key={i} className="h-3" />)) : <div className="opacity-50">Gegevens volgen</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
