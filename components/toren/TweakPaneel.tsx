"use client";

import { Leva } from "leva";
import { useSyncExternalStore } from "react";

// Tweakpaneel voor de nabewerking: verborgen, tenzij ?tweak in de adresbalk staat.
const tonen = () => new URLSearchParams(window.location.search).has("tweak");
export default function TweakPaneel() {
  const zichtbaar = useSyncExternalStore(() => () => {}, tonen, () => false);
  return <Leva hidden={!zichtbaar} />;
}
