import { kamerKleurGlsl } from "./kamerKleur";

// Uitvoer schoonmaken: NaN wordt zwart, oneindig wordt begrensd. Een enkele ongeldige pixel
// kan anders via de bloom in de nabewerking het hele beeld laten flitsen.
const schoon = /* glsl */ `
  vec4 schoon(vec4 c) { return (c == c) ? clamp(c, 0.0, 32.0) : vec4(0.0, 0.0, 0.0, 1.0); }
`;

// Gedeelde stukken: mist naar het zwart toe en nep-scherptediepte rond het focuspunt.
const diepte = /* glsl */ `
  uniform float uFocus;
  float mistVoor(float d) { return 1.0 - smoothstep(uFocus * 1.2, uFocus * 2.6 + 30.0, d); }
  float onscherpVoor(float d) { return abs(d - uFocus) / max(uFocus, 1.0); }
`;

// Atmosfeer: drijvende mistbanken, dikker in de diepte en laag in de kloof, en goud tegenlicht
// vanaf het verre eind van de kloof. Gebruikt uTime uit de shader die dit insluit.
const atmosfeer = /* glsl */ `
  const vec3 TEGENLICHT = vec3(-0.339, 0.409, -0.847);
  // Het tegenlicht volgt de echte tijd: overdag goud, 's nachts koel maanlicht (uDag 1 → 0).
  uniform float uDag;
  vec3 tegenlichtKleur() { return mix(vec3(0.55, 0.68, 1.0), vec3(1.0, 0.68, 0.32), uDag); }
  #define GOUD tegenlichtKleur()
  float mHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float mRuis(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(mHash(i), mHash(i + vec3(1, 0, 0)), f.x), mix(mHash(i + vec3(0, 1, 0)), mHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(mHash(i + vec3(0, 0, 1)), mHash(i + vec3(1, 0, 1)), f.x), mix(mHash(i + vec3(0, 1, 1)), mHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float mistDicht(vec3 w, float d) {
    float laag = exp(-max(w.y + 24.0, 0.0) * 0.03);
    vec3 q = vec3(w.x * 0.03 + uTime * 0.025, w.y * 0.07, w.z * 0.03 - uTime * 0.012);
    float bank = smoothstep(0.25, 0.85, mRuis(q) * 0.65 + mRuis(q * 2.3) * 0.35);
    float verte = 1.0 - exp(-max(d - 8.0, 0.0) * 0.009);
    float ver = smoothstep(70.0, 140.0, d);
    return clamp(verte * (0.25 + 0.75 * laag) * (0.35 + 1.0 * bank) + ver * 0.35, 0.0, 0.8);
  }
  // Mistkleur: koel donker, en goud waar je richting het licht kijkt.
  vec3 mistKleur(vec3 kijk, float d) {
    float m = max(dot(kijk, TEGENLICHT), 0.0);
    // In de richting van de nevel neemt de mist zijn kleur aan, zodat wat ver weg staat erin oplost.
    float nevel = pow(smoothstep(0.05, 0.95, dot(kijk, vec3(0.35, -0.35, -0.869))), 1.6);
    return vec3(0.07, 0.07, 0.095) + GOUD * pow(m, 6.0) * 0.04
         + (vec3(0.13, 0.085, 0.055) + vec3(0.1, 0.07, 0.02) * m) * nevel * 0.45 * smoothstep(75.0, 150.0, d);
  }
`;

// De cursor als lens: duwt alles in de buurt op het scherm een stukje opzij.
const muisVeld = /* glsl */ `
  uniform vec2 uMuis;
  vec3 muisVeld(vec4 c, float sterkte) {
    vec4 k = projectionMatrix * c;
    if (k.w <= 0.0) return vec3(0.0);
    vec2 d = k.xy / k.w - uMuis;
    d.x *= projectionMatrix[1][1] / projectionMatrix[0][0];
    float invloed = 1.0 - smoothstep(0.0, 0.32, length(d));
    return vec3(normalize(d + 1e-5), 0.0) * invloed * sterkte * -c.z;
  }
`;

// Een stuk tussen zijn plek in de toren (uUit = 0) en de opengevallen stand (1).
// Elk stuk heeft een eigen volgorde in aDraai.w, zodat ze na elkaar landen.
const stukken = /* glsl */ `
  attribute vec3 aMidden;
  attribute vec3 aUit;
  attribute vec4 aDraai;
  uniform float uUit;
  uniform float uTime;
  vec3 draaiRond(vec3 v, vec3 as, float a) {
    return v * cos(a) + cross(as, v) * sin(a) + as * dot(as, v) * (1.0 - cos(a));
  }
  float stukE() {
    float e = smoothstep(aDraai.w * 0.6, aDraai.w * 0.6 + 0.4, uUit);
    return e * e * (3.0 - 2.0 * e);
  }
  vec3 stukAs() { return normalize(aDraai.xyz + vec3(1e-5)); }
  float stukHoek(float e) {
    float h = dot(aUit, vec3(0.13, 0.27, 0.19));
    float actief = step(1e-4, length(aDraai.xyz));   // vaste stukken (landschap) zweven niet
    return (length(aDraai.xyz) + sin(uTime * 0.15 + h) * 0.25 * actief) * e;
  }
  // De cursor duwt stukken opzij, gemeten op het scherm: zacht als de toren staat, sterk als hij uiteen is.
  // Het vaste landschap vervormt per hoekpunt als een lens, zodat er geen naden openvallen.
  ${muisVeld}
  uniform float uIntro;
  // Bij het laden verschijnen de losse stukken snel na elkaar, elk op een eigen moment.
  uniform float uVerschijn;
  uniform float uVlucht; // 0 = geen langsvliegende stukken (?schoon, voor een rustig deelbeeld)
  vec3 stukPos(vec3 p, float e) {
    float h = dot(aUit, vec3(0.31, 0.17, 0.23));
    float actief = step(1e-4, length(aDraai.xyz));
    vec3 zweef = vec3(0.0, sin(uTime * 0.25 + h) * 0.6, 0.0) * actief;
    float moment = fract(sin(dot(aUit, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 0.85;
    float s = mix(1.0, smoothstep(moment, moment + 0.15, uVerschijn), actief);
    vec3 plek = aMidden + (aUit + zweef) * e;
    // Bij het startbeeld drijft een klein deel van de stukken naar de camera toe en er rakelings langs,
    // telkens opnieuw: dat geeft diepte. Ze passeren naast de camera, niet erdoorheen.
    float kies = fract(sin(dot(aMidden, vec3(3.17, 7.71, 5.37))) * 9341.7);
    if (actief > 0.5 && kies > 0.95 && uIntro > 0.001 && uVlucht > 0.5) {
      const vec3 CAM = vec3(38.4, -18.0, 105.2);
      vec3 naast = vec3(fract(kies * 71.3) - 0.5, fract(kies * 37.9) - 0.5, fract(kies * 53.1) - 0.5) * vec3(26.0, 16.0, 26.0);
      naast += normalize(naast + 1e-3) * 5.0;
      float f = fract(uTime * 0.022 + kies * 13.7);
      vec3 vlucht = mix(plek, CAM + naast, mix(0.2, 1.25, f));
      s *= smoothstep(0.0, 0.08, f) * smoothstep(1.0, 0.9, f);
      plek = mix(plek, vlucht, uIntro * e);
    }
    return draaiRond(p - aMidden, stukAs(), stukHoek(e)) * s + plek;
  }
  // Bij het openingsbeeld wijken de losse stukken uit het midden, zodat logo en naam vrij staan.
  vec3 openPlek(vec4 c) {
    vec4 k = projectionMatrix * c;
    if (k.w <= 0.0) return vec3(0.0);
    vec2 d = k.xy / k.w - vec2(0.0, -0.06);
    d.x *= projectionMatrix[1][1] / projectionMatrix[0][0];
    d.x *= 0.68;
    d.y *= 1.05;
    float invloed = 1.0 - smoothstep(0.0, 0.48, length(d));
    // Een deel van de stukken blijft achter het logo zweven, zodat het midden niet leeg is.
    float blijft = step(0.62, fract(sin(dot(aMidden, vec3(9.1, 4.3, 6.7))) * 1731.3));
    return vec3(normalize(d + 1e-5), 0.0) * invloed * invloed * 0.14 * uIntro * -c.z * (1.0 - blijft);
  }
  // Op het startbeeld loopt er telkens een zachte golf vanaf logo en naam naar buiten door de stukken:
  // een smalle ring op het scherm die de stukken even opzij duwt en laat oplichten.
  uniform float uGolf0;
  float golfBand(vec4 c) {
    if (uIntro < 0.001 || uGolf0 < 0.0 || uTime < uGolf0) return 0.0;
    vec4 k = projectionMatrix * c;
    if (k.w <= 0.0) return 0.0;
    vec2 d = k.xy / k.w - vec2(0.0, -0.06);
    d.x *= projectionMatrix[1][1] / projectionMatrix[0][0];
    // Vanaf het moment dat het laden klaar is, elke 6,5 s een golf vanaf het logo.
    float f = fract((uTime - uGolf0) / 6.5);
    float r = 0.12 + f * 1.9;
    float band = exp(-pow((length(d) - r) / 0.07, 2.0));
    return band * (1.0 - smoothstep(0.55, 1.0, f)) * smoothstep(0.0, 0.05, f) * uIntro;
  }
  vec3 golfDuw(vec4 c) {
    vec4 k = projectionMatrix * c;
    if (k.w <= 0.0) return vec3(0.0);
    vec2 d = k.xy / k.w - vec2(0.0, -0.06);
    d.x *= projectionMatrix[1][1] / projectionMatrix[0][0];
    return vec3(normalize(d + 1e-5), 0.0) * golfBand(c) * 0.012 * -c.z;
  }
  vec3 muisDuw(float e, vec4 mv) {
    float actief = step(1e-4, length(aDraai.xyz));
    vec4 c = actief > 0.5 ? modelViewMatrix * vec4(stukPos(aMidden, e), 1.0) : mv;
    float langs = step(0.95, fract(sin(dot(aMidden, vec3(3.17, 7.71, 5.37))) * 9341.7));
    return muisVeld(c, actief > 0.5 ? mix(0.004, 0.013, e) : 0.009) + (openPlek(c) + golfDuw(c)) * actief * (1.0 - langs);
  }
`;

export const lijnVert = /* glsl */ `
  attribute float aAlpha;
  uniform vec2 uVerschuif;
  varying float vA;
  varying float vGoudL;
  varying float vGolf;
  varying vec3 vTint;
  ${diepte}
  ${stukken}
  ${atmosfeer}
  ${kamerKleurGlsl}
  void main() {
    float e = stukE();
    vec3 p = stukPos(position, e);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vGolf = golfBand(mv) * step(1e-4, length(aDraai.xyz));
    mv.xyz += muisDuw(e, mv);
    gl_Position = projectionMatrix * mv;
    gl_Position.xy += uVerschuif * gl_Position.w;
    float d = -mv.z;
    float o = onscherpVoor(d);
    vA = aAlpha * mistVoor(d) * smoothstep(1.2, 4.0, d) / (1.0 + o * o * 4.0);
    vA *= 1.0 - mistDicht((modelMatrix * vec4(p, 1.0)).xyz, d) * 0.9;
    // In de kamers dragen alleen de lijnen dichtbij; verder weg en op andere verdiepingen worden ze stil.
    vec3 wL = (modelMatrix * vec4(p, 1.0)).xyz;
    float los = step(1e-4, length(aDraai.xyz)) * (1.0 - uIntro);
    vA *= mix(1.0, 0.62 * inBeeld(wL, d), los);
    vTint = mix(vec3(1.0), kamerKleur(wL.y) * 1.25, los * 0.45);
    vGoudL = step(0.875, fract(sin(dot(aMidden, vec3(17.13, 31.71, 11.37))) * 43758.5453)) * step(1e-4, length(aDraai.xyz));
  }
`;

export const lijnFrag = /* glsl */ `
  ${schoon}
  uniform vec3 uKleur;
  varying float vA;
  varying float vGoudL;
  varying float vGolf;
  varying vec3 vTint;
  void main() {
    // Gouden blokken krijgen een dunne warme rand in plaats van een witte.
    vec3 k = mix(uKleur * vTint, vec3(1.0, 0.8, 0.45), vGoudL) * mix(1.0, 0.45, vGoudL);
    // De golf vanaf het logo laat de randen even warm oplichten.
    k = mix(k, vec3(1.0, 0.82, 0.5) * 1.6, vGolf * 0.7);
    gl_FragColor = schoon(vec4(k * min(vA * 1.8 * (1.0 + vGolf), 1.0 + vGolf), 1.0));
  }
`;

export const vlakVert = /* glsl */ `
  attribute vec2 aUV;
  attribute float aHelder;
  varying vec2 vUV;
  varying vec3 vN;
  varying vec3 vW;
  varying float vD;
  varying float vH;
  varying float vVast;
  varying float vGoud;
  varying float vGolf;
  ${stukken}
  void main() {
    vUV = aUV;
    // Ongeveer een op de acht losse stukken is van goud.
    vGoud = step(0.875, fract(sin(dot(aMidden, vec3(17.13, 31.71, 11.37))) * 43758.5453)) * step(1e-4, length(aDraai.xyz));
    vH = aHelder;
    vGoud *= step(0.2, aHelder);   // de panelen van de kaders blijven donker
    float e = stukE();
    vec3 p = stukPos(position, e);
    vN = normalize(mat3(modelMatrix) * draaiRond(normal, stukAs(), stukHoek(e)));
    vW = (modelMatrix * vec4(p, 1.0)).xyz;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vGolf = golfBand(mv) * step(1e-4, length(aDraai.xyz));
    mv.xyz += muisDuw(e, mv);
    vVast = 1.0 - step(1e-4, length(aDraai.xyz));
    vD = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const vlakFrag = /* glsl */ `
  ${schoon}
  uniform vec3 uKleur;
  uniform vec3 uNacht;
  uniform vec3 uNevel;
  uniform float uTime;
  uniform float uHolo;
  varying vec2 vUV;
  varying vec3 vN;
  varying vec3 vW;
  varying float vD;
  varying float vH;
  varying float vVast;
  varying float vGolf;
  varying float vGoud;
  uniform sampler2D uOmgeving;
  uniform float uOmgevingAan;
  uniform float uIntro;
  ${diepte}
  ${atmosfeer}
  ${kamerKleurGlsl}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ruis(float x) {
    float i = floor(x), f = fract(x);
    return mix(hash(vec2(i, 0.0)), hash(vec2(i + 1.0, 0.0)), f * f * (3.0 - 2.0 * f));
  }

  // Eén laag streken. De breedte komt uit de toon: in het licht dik, in de schaduw dun tot niets.
  // Kleiner dan een paar pixels gaat de laag over in zijn gemiddelde dekking, dus dezelfde toon.
  float laag(vec2 uv, float hoek, float dicht, float breedte, float zaad) {
    vec2 r = vec2(cos(hoek), sin(hoek));
    float k = dot(uv, r) * dicht;
    float t = dot(uv, vec2(-r.y, r.x));
    float rij = floor(k);
    float golf = (ruis(t * 0.9 + rij * 7.13 + zaad) - 0.5) * 0.22;
    float aa = max(fwidth(k), 1e-4);
    float b = breedte * mix(0.75, 1.15, hash(vec2(rij, zaad)));
    float d = abs(fract(k + golf) - 0.5);
    float lijn = 1.0 - smoothstep(b * 0.5 - aa * 0.6, b * 0.5 + aa * 0.6, d);
    lijn *= smoothstep(0.0, aa, b);   // breedte nul is echt leeg, ook na anti-aliasing
    return mix(lijn, b, smoothstep(0.3, 0.7, aa));
  }

  // Streken volgen de vorm: eerst langs de helling van het vlak, bij meer licht dwars erop, dan schuin.
  float arcering(vec2 uv, float toon) {
    float h = laag(uv, 0.0, 16.0, clamp(toon * 0.9, 0.0, 0.45), 1.3);
    h = max(h, laag(uv, 0.62, 17.0, clamp((toon - 0.5) * 1.1, 0.0, 0.4), 2.9));
    h = max(h, laag(uv, -0.55, 21.0, clamp((toon - 0.75) * 1.2, 0.0, 0.34), 4.7));
    return h;
  }

  // Steen als een haperend beeld: horizontale strepen in de toon, verweerde vlekken en hier en daar
  // een gekleurd blokje. Fijne strepen vervagen in de verte, anders gaan ze flikkeren.
  vec3 steenKleur(vec2 st, vec3 nz, float toon, float lampK, float g, vec3 eigen) {
    float rij = floor(st.y * 38.0);
    float fijn = 1.0 - smoothstep(0.35, 0.9, fwidth(st.y * 38.0));
    float streep = mix(0.5, ruis(st.x * 1.7 + hash(vec2(rij, 5.0)) * 90.0), fijn);
    float vlek = mRuis(vec3(st * 0.9, 3.0)) * 0.6 + mRuis(vec3(st * 3.7, 9.0)) * 0.4;
    float vorm = 0.2 + 0.1 * nz.y + 0.62 * toon + 0.12 * min(lampK, 1.0);
    float t = vorm * (0.62 + 0.4 * streep + 0.34 * (vlek - 0.5));
    // Uitgevallen regels: donkere, korte onderbrekingen in de steen.
    // Ze zitten in zwermen bij elkaar, zodat het slijtage is en geen metselwerk.
    float zwerm = smoothstep(0.45, 0.75, mRuis(vec3(st * vec2(0.35, 0.8), 21.0)));
    float gat = smoothstep(0.62, 0.72, ruis(st.x * 1.3 + hash(vec2(rij, 2.0)) * 70.0));
    t *= 1.0 - 0.7 * fijn * gat * zwerm;
    // De arcering blijft: donker gegraveerd waar het licht valt.
    t *= 1.0 - 0.38 * clamp(g * 1.6, 0.0, 1.0);
    t = t / (1.0 + 0.45 * t * t);   // vlak onder de lamp niet uitbijten
    vec3 k = mix(vec3(0.88, 0.9, 0.93), eigen, 0.07) * t;
    vec2 cel = vec2(floor(st.x * 3.4), floor(st.y * 13.0));
    float tik = floor(uTime * 0.7 + hash(cel) * 11.0);
    float aan = step(0.9955, hash(cel + tik * 0.37));
    vec3 tint = 0.5 + 0.5 * cos(6.28318 * (hash(cel + 4.2) + vec3(0.0, 0.33, 0.67)));
    return mix(k, tint * 0.95, aan * 0.85);
  }

  void main() {
    // Dichtbij de camera lost het vlak gerasterd op, zodat er niets hard voor de lens hangt.
    float korrel = hash(gl_FragCoord.xy);
    if (korrel > smoothstep(1.2, 4.0, vD)) discard;

    vec3 n = normalize(vN);
    vec3 v = normalize(cameraPosition - vW);
    vec3 nz = dot(n, v) < 0.0 ? -n : n;
    float ndv = abs(dot(n, v));
    float o = onscherpVoor(vD);

    // Belichting: één vaste lichtrichting van linksboven, plus een lamp midden in de dichtstbijzijnde kamer.
    // Wat van het licht af staat blijft zwart; alleen belichte kanten worden gearceerd.
    float zon = smoothstep(0.0, 0.85, dot(nz, normalize(vec3(-0.55, 0.7, 0.45))));
    float kamer = clamp(floor(-(vW.y - 3.0) / 14.0 + 0.5), 0.0, 3.0);
    vec3 naarLamp = vec3(0.0, -kamer * 14.0 + 4.0, 0.0) - vW;
    float lamp = smoothstep(0.0, 0.9, dot(nz, normalize(naarLamp))) / (1.0 + dot(naarLamp, naarLamp) * 0.025);
    // Eén lichtbron per kamer: in de toren wint de lamp in het midden, het licht van buiten wijkt.
    float inKamer = (1.0 - vVast) * (1.0 - uIntro);
    float beeld = mix(1.0, inBeeld(vW, vD), inKamer);
    float lampK = lamp * mix(1.05, 1.9, inKamer);
    float toon = pow(clamp(zon * mix(0.95, 0.4, inKamer) + lampK, 0.0, 1.0), 1.45);
    vec3 eigen = kamerKleur(vW.y);
    // Randlicht van het tegenlicht: randen die naar het licht staan terwijl je ertegenin kijkt.
    float rand = pow(1.0 - ndv, 2.5) * smoothstep(-0.1, -0.7, dot(v, TEGENLICHT)) * smoothstep(-0.2, 0.5, dot(nz, TEGENLICHT));

    // Assen op het vlak: s loopt horizontaal, t langs de helling omhoog.
    vec3 T = normalize(cross(abs(nz.y) > 0.92 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), nz));
    vec3 B = cross(nz, T);
    vec2 st = vec2(dot(vW, T), dot(vW, B));
    float g = arcering(st, toon);
    g = mix(g, toon * 0.3, clamp(o * 1.3, 0.0, 1.0));            // buiten focus vervaagt de arcering
    float licht = mix(mix(0.55, 1.0, smoothstep(-55.0, 16.0, vW.y)), 1.0, inKamer);
    float sterkte = g * mix(1.25, 1.2, inKamer) * beeld * licht * vH * mistVoor(vD) / (1.0 + o * o * 1.5);

    // Holografische glans, als dunne film: kleur hangt af van kijkhoek en plek
    // en licht alleen op binnen een band van hoeken. Draait de camera, dan loopt het spectrum mee.
    float fase = ndv * 2.4 + dot(vW, vec3(0.05, 0.035, -0.04)) + uTime * 0.02;
    vec3 spectrum = 0.5 + 0.5 * cos(6.28318 * (fase + vec3(0.0, 0.33, 0.67)));
    float flits = 1.0 - smoothstep(0.0, 0.3, abs(ndv - 0.4));
    flits *= (0.55 + 0.45 * sin(dot(vW, vec3(0.31, 0.17, 0.23)) + uTime * 0.1)) * uHolo * (1.0 - vVast * 0.9);
    // In een kamer glanst de film in de kleur van die kamer, met een restje van het spectrum erin.
    spectrum = mix(spectrum, eigen * (0.55 + 0.5 * spectrum), 0.82 * inKamer);
    // Dicht bij de lamp warm wit, daarbuiten de kleur van de kamer.
    vec3 basisKleur = mix(uKleur, mix(eigen, vec3(1.0, 0.86, 0.66), smoothstep(0.1, 0.75, lampK)), inKamer * 0.8);
    vec3 kleur = mix(basisKleur, spectrum * 1.7, flits * 0.75);


    vec3 c = mix(uNacht, kleur, clamp(sterkte, 0.0, 1.0));

    // In de kamers is de toren zelf massief: bleke, koele steen met de arcering erin gegraveerd.
    // De panelen van de kaders (vH laag), het landschap en het startbeeld blijven getekend.
    float steen = inKamer * step(0.2, vH);
    if (steen > 0.001) {
      c = mix(c, steenKleur(st, nz, toon, lampK, g, eigen) * beeld * mistVoor(vD), steen);
    }
    c += GOUD * rand * 0.4 * mistVoor(vD);

    // Massief goud: een "echt" object tussen de getekende abstractie. Metaal met licht, glans,
    // reflectie van de lucht en een lichte geborstelde textuur, en de kleurshimmer eroverheen.
    if (vGoud > 0.5) {
      vec3 Lk = normalize(vec3(-0.55, 0.7, 0.45));
      float diff = max(dot(nz, Lk), 0.0);
      vec3 hv = normalize(Lk + v);
      float glans = pow(max(dot(nz, hv), 0.0), 70.0);
      vec3 r = reflect(-v, nz);
      // Studio-achtige omgeving: grotendeels donker met een heldere lichtband, zodat het als metaal leest.
      float band = smoothstep(0.1, 0.32, r.y) * smoothstep(0.78, 0.45, r.y);
      vec3 omgeving = vec3(0.015, 0.012, 0.02) + vec3(1.0, 0.86, 0.62) * band * 1.3
                    + vec3(0.35, 0.3, 0.45) * smoothstep(0.85, 1.0, r.y) * 0.5;
      omgeving += GOUD * pow(max(dot(r, TEGENLICHT), 0.0), 12.0) * 2.5;
      // Echte nachthemel (HDRI) in de reflectie: vier monsters rond de richting, voor een geborsteld, iets vaag beeld.
      if (uOmgevingAan > 0.5) {
        vec3 hdri = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec3 rr = normalize(r + (vec3(hash(vec2(float(i), 1.3)), hash(vec2(float(i), 2.7)), hash(vec2(float(i), 4.1))) - 0.5) * 0.06);
          vec2 eq = vec2(atan(rr.z, rr.x) / 6.2832 + 0.5, asin(clamp(rr.y, -1.0, 1.0)) / 3.1416 + 0.5);
          hdri += texture2D(uOmgeving, eq).rgb;
        }
        omgeving = omgeving * 0.75 + hdri * 0.25 * 6.0;
      }
      float fres = 0.6 + 0.4 * pow(1.0 - ndv, 4.0);
      float borstel = 0.75 + 0.25 * ruis(st.x * 42.0 + hash(vec2(floor(st.y * 70.0), 3.1)) * 9.0);
      borstel *= 0.9 + 0.1 * hash(floor(st * 240.0));
      // Naast de bleke steen in de kamers is het goud stiller: champagne in plaats van oranje.
      vec3 basis = mix(vec3(1.0, 0.7, 0.26), vec3(0.86, 0.7, 0.46), inKamer);
      vec3 metaal = basis * (0.02 + diff * 0.16 + lamp * 0.22) * borstel
                  + basis * omgeving * fres * borstel
                  + vec3(1.0, 0.92, 0.75) * glans * 1.6
                  + GOUD * rand * 0.7;
      metaal = mix(metaal, metaal * spectrum * 1.8, flits * 0.4);
      metaal *= mix(1.0, 0.7 * beeld, inKamer);
      c = metaal * mistVoor(vD) + uNacht * (1.0 - mistVoor(vD)) / (1.0 + o * o * 0.8);
    }
    // In de verte lost alles op in nevel, laag in de kloof wat dikker; daaroverheen drijvende mist.
    float nevel = (1.0 - mistVoor(vD)) * (0.55 + 0.45 * smoothstep(10.0, -70.0, vW.y));
    c = mix(c, uNevel, nevel);
    c = mix(c, mistKleur(-v, vD), mistDicht(vW, vD));
    c += vec3(1.0, 0.78, 0.45) * vGolf * 0.35;
    gl_FragColor = schoon(vec4(c, 1.0));
  }
`;

export const deeltjeVert = /* glsl */ `
  attribute vec4 aRand;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec3 uWind;
  uniform float uUit;
  varying float vA;
  ${diepte}
  void main() {
    vec3 p = position;
    float a;
    // Stof dat bij de toren hoort, is er pas als de toren staat.
    float bijToren = 1.0 - smoothstep(8.0, 11.0, length(position.xz));
    float torenStaat = 1.0 - smoothstep(0.08, 0.4, uUit);
    if (aRand.w < 0.0) {
      p += vec3(
        sin(uTime * 0.07 + aRand.x * 40.0),
        sin(uTime * 0.05 + aRand.y * 40.0) * 0.6,
        cos(uTime * 0.06 + aRand.z * 40.0)
      ) * 0.8;
      a = 0.7;
    } else {
      // Stof waait af aan de windkant en onderaan, waar de toren uiteenvalt.
      float kant = smoothstep(-1.5, 9.0, p.x - p.z * 0.3);
      float laag = smoothstep(-26.0, -58.0, p.y);
      float sterkte = clamp(kant * 0.6 + laag, 0.0, 1.0) * aRand.w;
      float leven = fract(aRand.x + uTime * (0.012 + 0.025 * aRand.y));
      float d = leven * sterkte;
      vec3 drift = uWind * d * (5.0 + 16.0 * aRand.y);
      drift.y += sin(leven * 6.2831 + aRand.z * 20.0) * d * 1.6 - d * d * 2.5;
      drift.z += cos(leven * 4.0 + aRand.x * 30.0) * d * 2.2;
      p += drift;
      a = mix(0.55, 1.0, sterkte) * pow(1.0 - d, 1.6);
    }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    float o = onscherpVoor(dist);
    float grootte = (1.1 + aRand.z * 1.4) * (1.0 + o * 1.2) * clamp(14.0 / dist, 0.7, 2.2);
    gl_PointSize = grootte * uPixelRatio;
    a *= mix(1.0, torenStaat, aRand.w >= 0.0 ? 1.0 : bijToren);
    vA = a * mistVoor(dist) * smoothstep(1.5, 4.0, dist) / (1.0 + o * o * 5.0);
  }
`;

export const deeltjeFrag = /* glsl */ `
  ${schoon}
  uniform vec3 uKleur;
  varying float vA;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    if (r > 0.5) discard;
    gl_FragColor = schoon(vec4(uKleur * vA * smoothstep(0.5, 0.15, r), 1.0));
  }
`;

// Verlichte ramen in de stad: gekleurde punten, licht flakkerend, in de mist weg.
export const lichtVert = /* glsl */ `
  attribute vec3 aKleur;
  attribute float aRand;
  uniform float uTime;
  uniform float uPixelRatio;
  varying vec3 vKleur;
  ${diepte}
  ${muisVeld}
  ${atmosfeer}
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float mist = mistDicht((modelMatrix * vec4(position, 1.0)).xyz, -mv.z);
    mv.xyz += muisVeld(mv, 0.009);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    float flakker = aRand > 0.93 ? 0.55 + 0.45 * step(0.5, fract(sin(floor(uTime * 3.0 + aRand * 50.0)) * 43758.5)) : 1.0;
    // 's Nachts branden de ramen feller.
    vKleur = aKleur * flakker * (0.75 + 0.5 * aRand) * (0.45 + 0.55 * mistVoor(dist * 0.5)) * (1.0 - mist * 0.75) * mix(1.7, 1.0, uDag);
    gl_PointSize = clamp(150.0 / dist, 1.6, 7.0) * uPixelRatio;
  }
`;

export const lichtFrag = /* glsl */ `
  ${schoon}
  varying vec3 vKleur;
  void main() {
    // Een rechthoekig raampje met een zachte gloed eromheen.
    vec2 q = abs(gl_PointCoord - 0.5);
    float raam = step(q.x, 0.22) * step(q.y, 0.32);
    float gloed = pow(max(0.0, 1.0 - length(q) * 2.0), 2.0) * 0.5;
    gl_FragColor = schoon(vec4(vKleur * (raam + gloed), 1.0));
  }
`;

// Achtergrond: een bijna zwarte kosmos met nevel en rookbanken die laag in de kloof hangen.
// Twee keer gebruikt: als achtergrond, en als nevel die op uDiepte voor verre wanden hangt.
export const luchtVert = /* glsl */ `
  uniform float uOverlay;
  uniform float uDiepte;
  varying vec2 vNdc;
  void main() {
    vNdc = position.xy;
    if (uOverlay > 0.5) {
      vec4 d = projectionMatrix * vec4(0.0, 0.0, -uDiepte, 1.0);
      gl_Position = vec4(position.xy * d.w, d.z, d.w);
    } else {
      gl_Position = vec4(position.xy, 0.9999, 1.0);
    }
  }
`;

export const luchtFrag = /* glsl */ `
  ${schoon}
  uniform float uTime;
  uniform mat4 uProjInv;
  uniform mat4 uCamWereld;
  uniform vec3 uNacht;
  uniform vec3 uNevel;
  uniform float uOverlay;
  uniform float uDag;
  varying vec2 vNdc;

  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float ruis3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float fbm3(vec3 p) {
    float t = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { t += a * ruis3(p); p *= 2.03; a *= 0.5; }
    return t;
  }

  void main() {
    vec4 v = uProjInv * vec4(vNdc, 1.0, 1.0);
    vec3 dir = normalize(mat3(uCamWereld) * (v.xyz / v.w));

    // De nevel hangt in de wereld, zodat hij achter alles blijft en meebeweegt met de camera.
    // Vanuit het startbeeld ligt hij rechtsonder; naar de andere kant wordt de lucht zwart.
    const vec3 NEVELRICHTING = vec3(0.35, -0.35, -0.869);
    float plek = smoothstep(0.05, 0.95, dot(dir, NEVELRICHTING));
    plek = pow(plek, 1.6);

    float n1 = fbm3(dir * 1.7 + vec3(0.0, uTime * 0.006, 0.0));
    float n2 = fbm3(dir * 3.6 - vec3(uTime * 0.004, 0.0, 0.0));
    float draad = 1.0 - abs(fbm3(dir * 5.0 + vec3(uTime * 0.005)) * 2.0 - 1.0);   // dunne filamenten
    vec3 c = uNacht;
    c += vec3(0.17, 0.1, 0.06) * pow(n1, 2.2) * 1.7 * plek;     // amber stof
    c += vec3(0.05, 0.08, 0.12) * pow(n2, 2.2) * 1.5 * plek;   // koel blauw ertussen
    c += vec3(0.6, 0.45, 0.2) * pow(draad, 8.0) * 0.55 * plek;  // gouden filamenten

    // Rookbanken: uitgerekt in de breedte, vooral onder de horizon.
    float rook = fbm3(dir * vec3(2.5, 9.0, 2.5) + vec3(uTime * 0.012, 0.0, uTime * 0.008));
    c += uNevel * smoothstep(0.35, 0.8, rook) * smoothstep(0.35, -0.35, dir.y) * (0.5 + 1.3 * plek);

    // Tegenlicht: een gouden gloed aan het verre eind van de kloof, met stralen die er vanaf waaieren.
    vec3 L = vec3(-0.339, 0.409, -0.847);
    float zonD = max(dot(dir, L), 0.0);
    vec3 tl = normalize(cross(L, vec3(0.0, 1.0, 0.0))), bl = cross(tl, L);
    float hoekS = atan(dot(dir, bl), dot(dir, tl));
    float straal = ruis3(vec3(hoekS * 9.0, uTime * 0.04, 1.7)) * ruis3(vec3(hoekS * 23.0, -uTime * 0.03, 5.1));
    straal = pow(straal, 2.2) * pow(zonD, 5.0);
    vec3 goud = mix(vec3(0.6, 0.72, 1.0), vec3(1.0, 0.68, 0.32), uDag);
    // Alleen in de lucht zelf, niet in de overlay: het licht blijft achter alle objecten.
    c += goud * (pow(zonD, 20.0) * 0.32 + pow(zonD, 6.0) * 0.035 + straal * 0.22) * (1.0 - uOverlay);

    if (uOverlay > 0.5) {
      // Als nevel voor de wanden: alleen de gloed erbij optellen, geen sterren.
      gl_FragColor = schoon(vec4((c - uNacht) * 0.75, 1.0));
      return;
    }

    // Sterren; 's nachts meer.
    vec3 g = floor(dir * 220.0);
    float ster = step(mix(0.993, 0.9975, uDag), h3(g)) * smoothstep(-0.1, 0.4, dir.y);
    c += vec3(0.6, 0.62, 0.7) * ster * (0.4 + 0.6 * h3(g + 1.0));

    // Af en toe een vallende ster: een korte streep hoog aan de hemel.
    float slot = floor(uTime / 7.0), fase = fract(uTime / 7.0);
    if (h3(vec3(slot, 1.0, 2.0)) > 0.45 && fase < 0.22) {
      float az = h3(vec3(slot, 3.0, 1.0)) * 6.2832, hoogte = 0.35 + 0.4 * h3(vec3(slot, 5.0, 2.0));
      vec3 begin = normalize(vec3(cos(az), hoogte + 0.3, sin(az)));
      vec3 richting = normalize(cross(begin, vec3(0.0, 1.0, 0.0)) * (h3(vec3(slot, 7.0, 3.0)) > 0.5 ? 1.0 : -1.0) - vec3(0.0, 0.35, 0.0));
      float vordering = fase / 0.22;
      vec3 kop = normalize(begin + richting * vordering * 0.5);
      vec3 staart = normalize(begin + richting * max(0.0, vordering * 0.5 - 0.12));
      vec3 seg = kop - staart;
      float t = clamp(dot(dir - staart, seg) / max(dot(seg, seg), 1e-6), 0.0, 1.0);
      float afstand = length(dir - (staart + seg * t));
      float streep = smoothstep(0.0025, 0.0, afstand) * t * sin(vordering * 3.1416);
      c += vec3(0.9, 0.92, 1.0) * streep * 1.6;
    }

    gl_FragColor = schoon(vec4(c, 1.0));
  }
`;
