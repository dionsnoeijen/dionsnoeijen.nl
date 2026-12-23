import TorenScene from "@/components/toren/TorenScene";
import Hud from "@/components/toren/Hud";
import Laden from "@/components/toren/Laden";
import TweakPaneel from "@/components/toren/TweakPaneel";
import { STOP_SVH, STOPS } from "@/components/toren/camera";
import Inhoud from "@/components/Inhoud";
import VideoModal from "@/components/toren/VideoModal";

export default function Home() {
  return (
    <>
      <Inhoud />
      <div className="fixed inset-0 z-10" aria-hidden>
        <TorenScene />
      </div>
      <Hud />
      <Laden />
      <TweakPaneel />
      <VideoModal />
      <div className="vignet pointer-events-none fixed inset-0 z-[15]" aria-hidden />
      <div className="korrel pointer-events-none fixed inset-0 z-40" aria-hidden />
      {/* Scrollruimte: STOP_SVH per stop, plus een volle hoogte zodat de laatste stop altijd bereikbaar is.
          Op touch snapt elke veeg naar de volgende stop. */}
      <div className="relative" style={{ height: `calc(${(STOPS - 1) * STOP_SVH}svh + 100lvh)` }}>
        {Array.from({ length: STOPS }, (_, i) => (
          <div key={i} className="stop-snap" style={{ position: "absolute", top: `${i * STOP_SVH}svh`, height: 1, width: 1 }} />
        ))}
      </div>
    </>
  );
}
