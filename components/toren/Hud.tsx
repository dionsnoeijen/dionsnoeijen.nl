"use client";

import { useEffect, useRef, useState } from "react";
import { CITAAT_CONTACT, KAMERS } from "@/components/kamers";
import { STOPS } from "./camera";
import { toren } from "./toestand";
import { geluid } from "./geluid";

const pad = (n: number) => String(n).padStart(2, "0");
const STOP_NAMEN = ["Home", ...KAMERS.map((k) => k.label), "Contact"];

function figuur(stop: number) {
  if (stop <= 0) return "FIG. 00 — HOME";
  if (stop > KAMERS.length) return `FIG. ${pad(stop)} — CONTACT`;
  return `FIG. ${pad(stop)} — ${KAMERS[stop - 1].label}`;
}

// Naar een andere stop, met dezelfde maat als de scrollruimte in page.tsx.
function gaNaar(richting: number) {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const ankers = [...document.querySelectorAll<HTMLElement>(".stop-snap")].map((a) => a.offsetTop);
  const nu = Math.round(toren.doel);
  const doel = ankers[Math.min(ankers.length - 1, Math.max(0, nu + richting))];
  window.scrollTo({ top: Math.min(max, doel), behavior: "smooth" });
}

const Hoek = ({ className }: { className: string }) => <div className={`absolute h-3 w-3 border-[var(--foreground)] ${className}`} />;

export default function Hud() {
  const hoogte = useRef<HTMLSpanElement>(null);
  const naam = useRef<HTMLDivElement>(null);
  const [klinkt, setKlinkt] = useState(true);
  // Wat de bezoeker wil; het geluid zelf start pas na de eerste echte interactie.
  const wil = useRef(true);
  const [gestart, setGestart] = useState(false);
  const geheel = useRef<HTMLDivElement>(null);
  const fig = useRef<HTMLSpanElement>(null);
  const wijzer = useRef<HTMLDivElement>(null);
  const vulling = useRef<HTMLDivElement>(null);
  const waarde = useRef<HTMLSpanElement>(null);
  const stops = useRef<(HTMLDivElement | null)[]>([]);
  const citaat = useRef<HTMLDivElement>(null);
  const hint = useRef<HTMLDivElement>(null);
  const kaderHint = useRef<HTMLParagraphElement>(null);
  const omhoog = useRef<HTMLButtonElement>(null);
  const omlaag = useRef<HTMLButtonElement>(null);
  const citaatGloed = useRef<HTMLDivElement>(null);
  const citaatTekst = useRef<HTMLParagraphElement>(null);
  const citaatBron = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const start = (e: Event) => {
      // De geluidsknop regelt het zelf (anders zou deze klik het meteen weer uitzetten).
      if ((e.target as HTMLElement | null)?.closest?.("[data-geluid]")) return;
      if (wil.current && !geluid.aan) { geluid.zet(true); setGestart(true); }
      for (const t of ["pointerdown", "keydown", "touchend"]) window.removeEventListener(t, start);
    };
    for (const t of ["pointerdown", "keydown", "touchend"]) window.addEventListener(t, start);
    // Sommige browsers staan geluid meteen toe (bijvoorbeeld bij een vaker bezochte site): dan niet op een klik wachten.
    const proef = new AudioContext();
    const kijk = window.setTimeout(() => {
      if (proef.state === "running" && wil.current && !geluid.aan) { geluid.zet(true); setGestart(true); }
      proef.close().catch(() => {});
    }, 600);
    return () => {
      window.clearTimeout(kijk);
      if (proef.state !== "closed") proef.close().catch(() => {});
      for (const t of ["pointerdown", "keydown", "touchend"]) window.removeEventListener(t, start);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let laatsteStop = -1, vorigeU = toren.u, snel = 0;
    const loop = () => {
      const stop = Math.round(toren.u);
      // Geluid: scrollsnelheid opent de klank, een open kader dempt hem.
      snel += (Math.min(1, Math.abs(toren.u - vorigeU) * 30) - snel) * 0.1;
      vorigeU = toren.u;
      geluid.stuur(snel, toren.openF);
      toren.puls *= 0.965;
      // Bij een open kader wijkt de HUD, zodat hij niet over de tekst ligt.
      if (geheel.current) geheel.current.style.opacity = String(1 - toren.openF * 0.92);
      // Linksboven pas de naam als het openingsbeeld weg is.
      if (naam.current) naam.current.style.opacity = String(Math.min(1, Math.max(0, (toren.u - 0.15) / 0.3)));
      if (toren.camera && hoogte.current) {
        const y = toren.camera.position.y;
        // Bij contact een knipoog naar het adres: de coördinaten van Veldhoven.
        hoogte.current.textContent = stop >= STOPS - 1 ? "51.42° N · 5.40° E — VELDHOVEN" : `EL. ${y < 0 ? "−" : "+"}${Math.abs(y).toFixed(2)}`;
      }
      // De uitleg hoe je verder komt staat alleen op het startbeeld en wijkt zodra je beweegt.
      if (hint.current) hint.current.style.opacity = String(toren.klaar ? Math.max(0, 1 - toren.u / 0.15) : 0);
      if (kaderHint.current) kaderHint.current.style.opacity = !toren.ooitOpen && stop >= 1 && stop <= KAMERS.length ? "1" : "0";
      const dicht = toren.openF > 0.05;
      for (const [k, weg] of [[omhoog.current, stop <= 0], [omlaag.current, stop >= STOPS - 1]] as const) {
        if (!k) continue;
        k.disabled = weg || dicht;
        k.style.pointerEvents = weg || dicht ? "none" : "auto";
        k.style.opacity = weg ? "0.2" : "0.9";
      }
      if (stop !== laatsteStop) {
        laatsteStop = stop;
        if (fig.current) fig.current.textContent = figuur(stop);
        const c = stop >= 1 && stop <= KAMERS.length ? KAMERS[stop - 1] : stop > KAMERS.length ? CITAAT_CONTACT : null;
        if (citaatTekst.current) citaatTekst.current.textContent = c ? `\u201c${c.citaat}\u201d` : "";
        if (citaatBron.current) citaatBron.current.textContent = c ? c.bron.split(" — ")[0] : "";
      }
      // Het citaat van de kamer verschijnt als je er bent, en wijkt tussen de kamers.
      if (citaat.current) {
        const bij = 1 - Math.min(1, Math.max(0, (Math.abs(toren.u - stop) - 0.08) / 0.22));
        // Bij een open kader helemaal weg (de rest van de HUD schemert nog licht door).
        const zicht = String(stop >= 1 ? bij * (1 - toren.openF) : 0);
        citaat.current.style.opacity = zicht;
        if (citaatGloed.current) citaatGloed.current.style.opacity = zicht;
      }
      const f = toren.u / (STOPS - 1);
      if (wijzer.current) wijzer.current.style.top = `${f * 100}%`;
      if (vulling.current) vulling.current.style.height = `${f * 100}%`;
      if (waarde.current) waarde.current.textContent = toren.u.toFixed(2);
      // Alleen de actieve stop toont zijn naam; de andere alleen nummer en ruitje, zodat de meter niet over de kaders valt.
      stops.current.forEach((el, i) => {
        if (!el) return;
        const actief = Math.abs(toren.u - i) < 0.5;
        el.style.opacity = actief ? "1" : "0.4";
        const naam = el.querySelector<HTMLElement>("[data-naam]");
        if (naam) naam.style.opacity = actief ? "1" : "0";
      });
      raf = requestAnimationFrame(loop);
    };
    loop();
    // Verborgen: typ "dion" en de toren glitcht even, met een akkoord als het geluid aan staat.
    let getypt = "";
    const toets = (e: KeyboardEvent) => {
      if (e.key.length !== 1) return;
      getypt = (getypt + e.key.toLowerCase()).slice(-4);
      if (getypt === "dion") { toren.puls = 1; geluid.akkoord(); getypt = ""; }
    };
    window.addEventListener("keydown", toets);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", toets); };
  }, []);

  return (
    <div ref={geheel} className="pointer-events-none fixed inset-0 z-30 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--foreground)]">
      <Hoek className="left-4 top-4 border-l border-t" />
      <Hoek className="right-4 top-4 border-r border-t" />
      <Hoek className="bottom-4 left-4 border-b border-l" />
      <Hoek className="bottom-4 right-4 border-b border-r" />

      <div ref={naam} className="absolute left-5 top-6 flex items-center gap-3 leading-[1.6] sm:left-9 sm:top-8 sm:gap-4" style={{ opacity: 0, textShadow: "0 0 8px #000, 0 0 18px #000" }}>
        <div
          className="h-[38px] w-[40px] shrink-0"
          style={{ WebkitMask: 'url("/logo.svg") center / contain no-repeat', mask: 'url("/logo.svg") center / contain no-repeat', background: "currentColor" }}
          aria-hidden
        />
        <div>
          <div className="text-[15px] tracking-[0.24em]">Dion Snoeijen</div>
          <div className="text-[10px] tracking-[0.3em] opacity-60">Digital craftsman</div>
        </div>
      </div>


      {/* Donkere gloed onder het citaat, zodat de tekst loskomt van de witte lijnen van de toren. */}
      <div ref={citaatGloed} className="pointer-events-none absolute inset-x-0 bottom-0 h-[42vh]" style={{ opacity: 0, background: "radial-gradient(ellipse 60% 70% at 50% 100%, rgba(3,4,8,0.92) 0%, rgba(3,4,8,0.7) 40%, rgba(3,4,8,0) 100%)" }} />
      {/* Het citaat van de kamer, onderin gecentreerd, met de denker kleiner eronder. */}
      <div ref={citaat} className="absolute bottom-20 left-5 right-5 mx-auto max-w-[40rem] text-center normal-case sm:bottom-20" style={{ opacity: 0, textShadow: "0 0 12px rgba(0,0,0,0.95), 0 0 28px rgba(0,0,0,0.8)" }}>
        <p ref={kaderHint} className="mb-5 text-[11px] uppercase tracking-[0.28em] transition-opacity duration-500 sm:absolute sm:inset-x-0 sm:top-full sm:mb-0 sm:mt-[32px] sm:text-[10px]" style={{ opacity: 0 }}>
          <span className="hint-veeg">Tap a frame to open it</span>
          <span className="hint-scroll">Click a frame to open it</span>
        </p>
        <p ref={citaatTekst} className="text-[17px] font-light leading-[1.45] tracking-[0.01em] sm:text-[22px]" style={{ fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }} />
        <p ref={citaatBron} className="mt-3 text-[9px] uppercase tracking-[0.32em] opacity-80 sm:text-[10px]" />
      </div>

      {/* Scrollmeter: schaal met fijne streepjes, een gevulde lijn tot waar je bent, de stops en een wijzer met waarde. */}
      <div className="absolute right-5 top-1/2 h-[48vh] -translate-y-1/2 sm:right-9">
        <div className="absolute right-0 top-0 h-full w-px bg-current opacity-40" />
        <div ref={vulling} className="absolute right-0 top-0 w-px bg-current" style={{ height: 0, boxShadow: "0 0 6px rgba(236,235,230,0.5)" }} />
        {Array.from({ length: 81 }, (_, i) => (
          <div key={i} className="absolute right-0 h-px bg-current" style={{ top: `${(i / 80) * 100}%`, width: i % 20 === 0 ? 12 : i % 10 === 0 ? 8 : i % 5 === 0 ? 5 : 2, opacity: i % 10 === 0 ? 0.55 : 0.3 }} />
        ))}
        {Array.from({ length: STOPS }, (_, i) => (
          <div
            key={`s${i}`}
            ref={(el) => { stops.current[i] = el; }}
            className="absolute right-4 flex -translate-y-1/2 items-center gap-2 text-[9px] tracking-[0.2em] transition-opacity duration-500"
            style={{ top: `${(i / (STOPS - 1)) * 100}%`, opacity: 0.4 }}
          >
            <span data-naam className="hidden whitespace-nowrap sm:inline">{STOP_NAMEN[i]}</span>
            <span className="opacity-70">{pad(i)}</span>
            <span className="h-[5px] w-[5px] rotate-45 border border-current" />
          </div>
        ))}
        <div ref={wijzer} className="absolute -right-[30px] flex -translate-y-1/2 items-center">
          <span className="h-px w-7 bg-current" />
          <span ref={waarde} className="ml-1.5 text-[8px] tracking-[0.1em] opacity-80">0.00</span>
        </div>
      </div>

      {/* Hoe je verder komt: een vinger-stip die omhoog veegt op een telefoon, omlaag loopt bij een muis. */}
      <div ref={hint} className="absolute inset-x-0 bottom-[13svh] flex flex-col items-center gap-4 text-[12px] tracking-[0.28em] sm:bottom-[7svh] sm:text-[10px]" style={{ opacity: 0, textShadow: "0 0 10px #000, 0 0 22px #000" }}>
        <div className="hint-baan relative h-14 w-6 rounded-full border border-current/60 bg-black/40 sm:h-10 sm:w-5">
          <span className="hint-stip absolute left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-current" />
        </div>
        <span className="hint-veeg">Swipe up to explore</span>
        <span className="hint-scroll">Scroll to explore</span>
      </div>
      {/* Knoppen omhoog en omlaag op touch, voor wie niet op het idee komt om te vegen. */}
      <div className="hud-knoppen absolute bottom-6 right-7 gap-2">
        {([[-1, omhoog, "Previous floor", "M6 14l6-6 6 6"], [1, omlaag, "Next floor", "M6 10l6 6 6-6"]] as const).map(([r, ref, label, d]) => (
          <button key={r} ref={ref} type="button" aria-label={label} onClick={(e) => { e.stopPropagation(); gaNaar(r); }}
            className="flex h-10 w-10 items-center justify-center border border-current/40 bg-black/50">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
          </button>
        ))}
      </div>
      <style>{`
        .hud-knoppen, .hint-veeg { display: none; }
        .hint-stip { animation: hint-omlaag 2.2s ease-in-out infinite; }
        @media (pointer: coarse) { .hud-knoppen { display: flex; } .hint-veeg { display: inline; } .hint-scroll { display: none; } .hint-stip { animation-name: hint-omhoog; } }
        @keyframes hint-omhoog { 0% { top: 74%; opacity: 0; } 20% { top: 74%; opacity: 1; } 70% { top: 12%; opacity: 1; } 100% { top: 12%; opacity: 0; } }
        @keyframes hint-omlaag { 0% { top: 12%; opacity: 0; } 20% { top: 12%; opacity: 1; } 70% { top: 68%; opacity: 1; } 100% { top: 68%; opacity: 0; } }
      `}</style>

      <div className="absolute bottom-8 left-9"><span ref={fig}>FIG. 00 — HOME</span></div>
      {/* Geluid rechtsboven, als icoon. Standaard aan: het start bij de eerste klik, tik of toets, eerder mag een browser niet. */}
      <button
        type="button"
        onClick={() => {
          // Nog niet gestart (er was nog geen klik): dan start deze klik het, in plaats van het uit te zetten.
          if (wil.current && !gestart) { geluid.zet(true); setGestart(true); return; }
          wil.current = !wil.current; geluid.zet(wil.current); setKlinkt(wil.current);
        }}
        className="pointer-events-auto absolute right-7 top-6 flex h-9 w-9 items-center justify-center opacity-70 transition-opacity hover:opacity-100 sm:right-10 sm:top-8"
        style={!gestart && klinkt ? { animation: "geluid-wacht 2.4s ease-in-out infinite" } : undefined}
        data-geluid
        aria-pressed={klinkt && gestart}
        aria-label={!gestart && klinkt ? "Start sound" : klinkt ? "Sound off" : "Sound on"}
        title={!gestart && klinkt ? "Start sound" : klinkt ? "Sound off" : "Sound on"}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
          {/* Golfjes alleen als er echt geluid klinkt; nog niet gestart = alleen de luidspreker, zacht pulserend. */}
          {klinkt && !gestart ? null : klinkt ? (
            <>
              <path d="M15.5 9.2a4 4 0 0 1 0 5.6" style={{ animation: "geluid-golf 1.8s ease-in-out infinite" }} />
              <path d="M18 6.8a7.5 7.5 0 0 1 0 10.4" style={{ animation: "geluid-golf 1.8s 0.3s ease-in-out infinite" }} />
            </>
          ) : (
            <path d="M16 9.5l5 5M21 9.5l-5 5" />
          )}
        </svg>
      </button>
      <style>{`@keyframes geluid-golf { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } } @keyframes geluid-wacht { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.95; } }`}</style>
      {/* Op een smal scherm is onderin geen ruimte voor de coördinaten. */}
      <div className="absolute bottom-8 right-9 hidden sm:block"><span ref={hoogte}>EL. +0.00</span></div>
    </div>
  );
}
