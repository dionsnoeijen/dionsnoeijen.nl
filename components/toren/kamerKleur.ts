import { Vector3 } from "three";

// Elke kamer zijn eigen kleur, zodat afdalen een reis is: koel blauw, groen, amber. De lavabol sluit af.
export const KAMER_KLEUREN = [new Vector3(0.36, 0.62, 1.0), new Vector3(0.3, 0.9, 0.62), new Vector3(1.0, 0.6, 0.24)];

// Dezelfde kleuren in GLSL, vloeiend tussen de kamers in. y is de hoogte in de wereld.
const v = (k: Vector3) => `vec3(${k.toArray().map((x) => x.toFixed(3)).join(", ")})`;
export const kamerKleurGlsl = /* glsl */ `
  vec3 kamerKleur(float y) {
    float k = clamp(-(y - 3.0) / 14.0, 0.0, 2.0);
    vec3 a = mix(${v(KAMER_KLEUREN[0])}, ${v(KAMER_KLEUREN[1])}, smoothstep(0.35, 0.65, k));
    return mix(a, ${v(KAMER_KLEUREN[2])}, smoothstep(1.35, 1.65, k));
  }
  // Hoeveel een plek meetelt: de kamer waar de camera is vol, wat erboven, eronder of erachter ligt zakt weg.
  float inBeeld(vec3 w, float d) {
    float hoogte = 1.0 - 0.72 * smoothstep(3.6, 8.0, abs(w.y - cameraPosition.y));
    float achter = 1.0 - 0.7 * smoothstep(0.05, 0.75, (d - uFocus) / max(uFocus, 1.0));
    return hoogte * achter;
  }
`;
