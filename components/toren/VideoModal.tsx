"use client";

import { useEffect, useState } from "react";
import { geluid } from "./geluid";

// De video's van de kaders spelen als gewone HTML-video in een modal boven alles: met geluid,
// bediening en volle kwaliteit. Openen via het event "speel-video" (detail: pad naar de mp4 en een versie,
// die als ?v= achter de url komt zodat een vervangen video niet uit de cache komt).
export default function VideoModal() {
  const [src, setSrc] = useState<string | null>(null);
  const [versie, setVersie] = useState(1);

  useEffect(() => {
    const open = (e: Event) => {
      const d = (e as CustomEvent<{ src: string; versie: number }>).detail;
      setVersie(d.versie);
      setSrc(d.src);
    };
    window.addEventListener("speel-video", open);
    return () => window.removeEventListener("speel-video", open);
  }, []);

  // Zolang de video open is, zwijgt het geluid van de site.
  useEffect(() => {
    if (!src) return;
    geluid.stilte(true);
    return () => geluid.stilte(false);
  }, [src]);

  useEffect(() => {
    if (!src) return;
    // Esc sluit eerst de video, niet het kader eronder: vangen vóór de andere luisteraars.
    const toets = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setSrc(null);
    };
    window.addEventListener("keydown", toets, true);
    return () => window.removeEventListener("keydown", toets, true);
  }, [src]);

  if (!src) return null;
  const telefoon = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const bron = `${telefoon ? src.replace(/\.mp4$/, "-klein.mp4") : src}?v=${versie}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Video"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm sm:p-10"
      // Een klik hier mag het kader eronder niet sluiten; alleen de modal zelf.
      onClick={(e) => { e.stopPropagation(); setSrc(null); }}
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="relative w-full max-w-[1400px]" onClick={(e) => e.stopPropagation()}>
        <video
          key={bron}
          src={bron}
          poster={src.replace(/\.mp4$/, ".jpg")}
          className="aspect-video w-full bg-black shadow-[0_0_80px_rgba(150,92,255,0.25)]"
          controls
          autoPlay
          playsInline
        />
        <button
          type="button"
          aria-label="Sluiten"
          onClick={() => setSrc(null)}
          className="absolute -top-10 right-0 flex h-8 w-8 items-center justify-center text-[#ecebe6] opacity-80 hover:opacity-100"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" stroke="currentColor" strokeWidth="1.5"><path d="M3 3l14 14M17 3L3 17" /></svg>
        </button>
      </div>
    </div>
  );
}
