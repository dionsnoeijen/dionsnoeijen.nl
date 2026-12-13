import { Vector3 } from "three";

// Als sRGB-waarden direct naar de shaders: ShaderMaterial doet geen kleurconversie.
const hex = (h: string) =>
  new Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

export const NACHT_HEX = "#070708";
export const GAAS_HEX = "#ecebe6";
export const GAAS = hex(GAAS_HEX);
export const NACHT = hex(NACHT_HEX);
export const NEVEL = hex("#12151c");
