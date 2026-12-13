"use client";

import { useEffect, useState } from "react";
import { SCENES } from "./scenes";

export default function Lab() {
  const [actief, setActief] = useState<string | null>(null);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("scene");
    // URL pas na hydratie lezen, anders mismatcht de server-render
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActief(SCENES.some((s) => s.id === id) ? id : SCENES[0].id);
  }, []);

  const kies = (id: string) => {
    setActief(id);
    window.history.replaceState(null, "", `?scene=${id}`);
  };

  const huidig = SCENES.find((s) => s.id === actief);

  return (
    <div className="fixed inset-0 overflow-hidden bg-black">
      {/* key: elke scene krijgt een schone mount en eigen WebGL-context */}
      {huidig && <huidig.Component key={huidig.id} />}

      <div className="fixed left-3 top-3 z-[100] font-mono text-[11px] text-white">
        <button
          onClick={() => setOpen(!open)}
          className="rounded bg-black/70 px-2 py-1 uppercase tracking-widest backdrop-blur"
        >
          lab {open ? "–" : "+"}
        </button>
        {open && (
          <ul className="mt-1 w-72 rounded bg-black/70 p-1 backdrop-blur">
            {SCENES.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => kies(s.id)}
                  className={`block w-full rounded px-2 py-1.5 text-left ${s.id === actief ? "bg-white text-black" : "hover:bg-white/15"}`}
                >
                  <span className="block uppercase tracking-wider">{s.label}</span>
                  <span className={`block text-[10px] ${s.id === actief ? "text-black/60" : "text-white/50"}`}>{s.note}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
