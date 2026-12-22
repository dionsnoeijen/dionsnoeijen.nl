import * as THREE from "three";
import { KADERS } from "./kaders";

type V3 = [number, number, number];
type V2 = [number, number];

export function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const KAMER_AFSTAND = 14;
export const AANTAL_KAMERS = 3;
export const kamerY = (i: number) => -i * KAMER_AFSTAND;
// Vanaf welke kant de camera elke kamer in kijkt.
export const KAMER_HOEKEN = [0.9, 2.5, 4.2];
export const TOP = 18;
// Apothema van de achthoekige arcade.
export const BREEDTE = 6;
export const BODEM = -60;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Hoe ver de toren op hoogte y uit elkaar valt: onderaan lost hij op.
export const verval = (y: number) => smooth(-30, -56, y);

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
export const mat = (pos: V3, rot: V3 = [0, 0, 0]) =>
  new THREE.Matrix4().compose(_p.set(...pos), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], "YXZ")), _s);
const maal = (a: THREE.Matrix4, b: THREE.Matrix4) => new THREE.Matrix4().multiplyMatrices(a, b);

// Elk onderdeel is een "stuk": in de opengevallen stand staat het verschoven en gedraaid
// rond zijn eigen midden. De shader schuift het tussen die stand en zijn plek in de toren.
interface Stuk { midden: V3; uit: V3; draai: [number, number, number, number] }

class Bouwer {
  pos: number[] = [];
  norm: number[] = [];
  uv: number[] = [];
  helder: number[] = [];
  midden: number[] = [];
  uit: number[] = [];
  draai: number[] = [];
  lijnPos: number[] = [];
  lijnAlpha: number[] = [];
  lijnMidden: number[] = [];
  lijnUit: number[] = [];
  lijnDraai: number[] = [];
  private m = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private stuk: Stuk = { midden: [0, 0, 0], uit: [0, 0, 0], draai: [0, 1e-4, 0, 0] };

  constructor(private rnd: () => number) {}

  // Vaste stukken (het landschap) doen niet mee met uiteenvallen.
  vast = false;
  // Onzichtbaar bouwen: trekt wel dezelfde toevalsgetallen, zodat de rest van de wereld niet verschuift.
  stil = false;

  nieuwStuk(midden: V3) {
    if (this.vast) {
      this.stuk = { midden, uit: [0, 0, 0], draai: [0, 0, 0, 0] };
      return;
    }
    const r = this.rnd;
    let dx = midden[0], dz = midden[2];
    const l = Math.hypot(dx, dz);
    if (l < 0.5) { const a = r() * Math.PI * 2; dx = Math.sin(a); dz = Math.cos(a); } else { dx /= l; dz /= l; }
    const ver = 3 + Math.pow(r(), 1.3) * 20;
    const as = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(0.5 + r() * 2.6);
    // Onderaan eerst op zijn plek: de toren wordt van onder naar boven gebouwd.
    const volgorde = 0.75 * (1 - Math.min(1, Math.max(0, (midden[1] - BODEM) / (TOP - BODEM)))) + 0.25 * r();
    this.stuk = {
      midden,
      uit: [dx * ver + (r() - 0.5) * 8, (r() - 0.45) * 9, dz * ver + (r() - 0.5) * 8],
      draai: [as.x, as.y, as.z, volgorde],
    };
  }

  private midpunt(m: THREE.Matrix4, p: V3): V3 {
    this.m = m;
    return this.t(p);
  }

  private t(p: V3): V3 {
    this.v.set(p[0], p[1], p[2]).applyMatrix4(this.m);
    return [this.v.x, this.v.y, this.v.z];
  }

  // Convex vlak in lokale coördinaten; uv in wereldeenheden, zodat het gaas overal even fijn is.
  vlak(m: THREE.Matrix4, pts: V3[], uvs: V2[], h: number) {
    if (this.stil) return;
    this.m = m;
    const w = pts.map((p) => this.t(p));
    const a = new THREE.Vector3(...w[0]);
    const n = new THREE.Vector3().subVectors(new THREE.Vector3(...w[1]), a)
      .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...w[2]), a));
    if (n.lengthSq() < 1e-12) n.set(0, 1, 0);
    n.normalize();
    for (let i = 1; i < w.length - 1; i++) {
      for (const k of [0, i, i + 1]) {
        this.pos.push(...w[k]);
        this.norm.push(n.x, n.y, n.z);
        this.uv.push(...uvs[k]);
        this.helder.push(h);
        this.midden.push(...this.stuk.midden);
        this.uit.push(...this.stuk.uit);
        this.draai.push(...this.stuk.draai);
      }
    }
  }

  lijn(m: THREE.Matrix4, a: V3, b: V3, al: number) {
    if (this.stil) return;
    this.m = m;
    this.lijnPos.push(...this.t(a), ...this.t(b));
    this.lijnAlpha.push(al, al);
    for (let i = 0; i < 2; i++) {
      this.lijnMidden.push(...this.stuk.midden);
      this.lijnUit.push(...this.stuk.uit);
      this.lijnDraai.push(...this.stuk.draai);
    }
  }

  blok(m: THREE.Matrix4, s: V3, h: number, rand = 0.3) {
    this.nieuwStuk(this.midpunt(m, [0, 0, 0]));
    const hs = [s[0] / 2, s[1] / 2, s[2] / 2];
    for (let a = 0; a < 3; a++) {
      const u = (a + 1) % 3, v = (a + 2) % 3;
      for (const z of [-1, 1]) {
        const pts: V3[] = [], uvs: V2[] = [];
        for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const p: V3 = [0, 0, 0];
          p[a] = z * hs[a];
          p[u] = du * hs[u];
          p[v] = dv * hs[v];
          pts.push(p);
          uvs.push([p[u], p[v]]);
        }
        this.vlak(m, pts, uvs, h);
      }
      if (rand > 0) {
        for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const p: V3 = [0, 0, 0], q: V3 = [0, 0, 0];
          p[a] = -hs[a]; q[a] = hs[a];
          p[u] = q[u] = du * hs[u];
          p[v] = q[v] = dv * hs[v];
          this.lijn(m, p, q, rand);
        }
      }
    }
  }

  // Rondboog met twee pijlers; lokaal staat de opening in het xy-vlak, diepte langs z.
  boog(m: THREE.Matrix4, span: number, pijler: number, dikte: number, diepte: number, h: number, zweeft = false) {
    const r = span / 2, R = r + dikte, d = diepte / 2;
    // Een zwevende boog heeft geen pijlers.
    for (const sx of zweeft ? [] : [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        this.steen(maal(m, mat([sx * (r + dikte / 2), (pijler / 3) * (k + 0.5), 0])), [dikte, pijler / 3 - 0.03, diepte], h);
      }
    }
    const n = 18;
    const punt = (rad: number, i: number, z: number): V3 => {
      const th = (i / n) * Math.PI;
      return [Math.cos(th) * rad, pijler + Math.sin(th) * rad, z];
    };
    for (let i = 0; i < n; i++) {
      // Een zwevende boog mist ook zijn onderste stenen, zodat er niets voor de kaders hangt.
      if (zweeft && (i < 3 || i >= n - 3)) continue;
      const mid = punt((r + R) / 2, i + 0.5, 0);
      this.nieuwStuk(this.midpunt(m, mid));
      // Een enkele steen is verzakt of iets uit het verband gedrukt.
      const z0 = this.rnd() < 0.16;
      const ms = z0
        ? maal(m, maal(mat([mid[0], mid[1] - this.rnd() * 0.06, mid[2] + (this.rnd() - 0.5) * 0.12], [0, 0, (this.rnd() - 0.5) * 0.08]), mat([-mid[0], -mid[1], -mid[2]])))
        : m;
      for (const z of [-d, d]) {
        const pts = [punt(r, i, z), punt(R, i, z), punt(R, i + 1, z), punt(r, i + 1, z)];
        this.vlak(ms, pts, pts.map((p): V2 => [p[0], p[1]]), h);
        this.lijn(ms, punt(r, i, z), punt(R, i, z), 0.18);
      }
      for (const rad of [r, R]) {
        const s0 = (i / n) * Math.PI * rad, s1 = ((i + 1) / n) * Math.PI * rad;
        this.vlak(ms, [punt(rad, i, -d), punt(rad, i + 1, -d), punt(rad, i + 1, d), punt(rad, i, d)], [[s0, -d], [s1, -d], [s1, d], [s0, d]], h);
        for (const z of [-d, d]) this.lijn(ms, punt(rad, i, z), punt(rad, i + 1, z), 0.3);
      }
    }
  }

  // Blok met afgeschuinde verticale ribben; af en toe is er een hoek afgebrokkeld.
  steen(m: THREE.Matrix4, s: V3, h: number, rand = 0.3) {
    const r = this.rnd;
    const hx = s[0] / 2, hz = s[2] / 2, max = Math.min(hx, hz) * 0.8;
    const c = [0, 1, 2, 3].map(() => Math.min(max, r() < 0.14 ? 0.12 + r() * 0.22 : 0.03 + r() * 0.05));
    const poly: V2[] = [
      [hx, hz - c[0]], [hx - c[0], hz],
      [-hx + c[1], hz], [-hx, hz - c[1]],
      [-hx, -hz + c[2]], [-hx + c[2], -hz],
      [hx - c[3], -hz], [hx, -hz + c[3]],
    ];
    this.prisma(m, poly, -s[1] / 2, s[1] / 2, h, rand);
  }

  // Afgeknotte kegel langs y, voor boomkruinen en zuilen.
  kegel(m: THREE.Matrix4, r0: number, r1: number, h: number, n: number, helder: number, rand = 0.15) {
    this.nieuwStuk(this.midpunt(m, [0, h / 2, 0]));
    const P = (r: number, k: number, y: number): V3 => [Math.sin((k / n) * Math.PI * 2) * r, y, Math.cos((k / n) * Math.PI * 2) * r];
    const omtrek = (k: number) => (k / n) * Math.PI * 2 * r0;
    for (let k = 0; k < n; k++) {
      const pts = r1 > 0.001
        ? [P(r0, k, 0), P(r0, k + 1, 0), P(r1, k + 1, h), P(r1, k, h)]
        : [P(r0, k, 0), P(r0, k + 1, 0), P(0, k, h)];
      const uvs: V2[] = [[omtrek(k), 0], [omtrek(k + 1), 0], [omtrek(k + 1), h], [omtrek(k), h]];
      this.vlak(m, pts, uvs.slice(0, pts.length), helder);
      if (rand > 0) this.lijn(m, P(r0, k, 0), r1 > 0.001 ? P(r1, k, h) : [0, h, 0], rand);
    }
    this.vlak(m, Array.from({ length: n }, (_, k) => P(r0, k, 0)), Array.from({ length: n }, (_, k): V2 => [P(r0, k, 0)[0], P(r0, k, 0)[2]]), helder);
  }

  // Ring van blokjes in het lokale xy-vlak.
  ring(m: THREE.Matrix4, R: number, n: number, dikte: number, helder: number) {
    for (let k = 0; k < n; k++) {
      const t = (k / n) * Math.PI * 2;
      this.blok(maal(m, mat([Math.cos(t) * R, Math.sin(t) * R, 0], [0, 0, t])), [dikte, ((Math.PI * 2 * R) / n) * 0.92, dikte], helder, 0.2);
    }
  }

  // Prisma uit een convexe veelhoek in het xz-vlak.
  prisma(m: THREE.Matrix4, poly: V2[], y0: number, y1: number, h: number, rand = 0.3) {
    const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    this.nieuwStuk(this.midpunt(m, [cx, (y0 + y1) / 2, cz]));
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
      const l = Math.hypot(bx - ax, bz - az);
      this.vlak(m, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], [[s, y0], [s + l, y0], [s + l, y1], [s, y1]], h);
      s += l;
      if (rand > 0) {
        this.lijn(m, [ax, y0, az], [bx, y0, bz], rand);
        this.lijn(m, [ax, y1, az], [bx, y1, bz], rand);
        this.lijn(m, [ax, y0, az], [ax, y1, az], rand * 0.7);
      }
    }
    for (const y of [y0, y1]) this.vlak(m, poly.map(([x, z]): V3 => [x, y, z]), poly.map(([x, z]): V2 => [x, z]), h);
  }
}

export interface TorenData {
  vlakPos: Float32Array;
  vlakNorm: Float32Array;
  vlakUV: Float32Array;
  vlakHelder: Float32Array;
  vlakMidden: Float32Array;
  vlakUit: Float32Array;
  vlakDraai: Float32Array;
  lijnPos: Float32Array;
  lijnAlpha: Float32Array;
  lijnMidden: Float32Array;
  lijnUit: Float32Array;
  lijnDraai: Float32Array;
  deeltjesPos: Float32Array;
  deeltjesRand: Float32Array;
  lichtPos: Float32Array;
  lichtKleur: Float32Array;
  lichtRand: Float32Array;
  molen: { pos: V3; rotY: number };
}

const sector = (ri: number, ro: number, a0: number, a1: number, stappen = 3): V2[] => {
  const p: V2[] = [[Math.sin(a0) * ri, Math.cos(a0) * ri]];
  for (let k = 0; k <= stappen; k++) {
    const a = a0 + ((a1 - a0) * k) / stappen;
    p.push([Math.sin(a) * ro, Math.cos(a) * ro]);
  }
  p.push([Math.sin(a1) * ri, Math.cos(a1) * ri]);
  return p;
};

// Waar de kaders hangen: zwevend vóór de kamer, links en rechts van de boog waar de camera door kijkt.
export function kaderPlek(kamer: number, j: number) {
  const hk = KAMER_HOEKEN[kamer];
  // Even = links, oneven = rechts. Met vier kaders staan ze per kant in twee rijen boven elkaar.
  const kant = j % 2 === 0 ? -1 : 1;
  const aantal = KADERS[kamer].length;
  const rijen = Math.ceil(aantal / 2);
  // Staat een kader alleen in zijn kolom (bij drie), dan hangt hij in het midden.
  const alleen = aantal % 2 === 1 && j % 2 === 1;
  const dy = rijen > 1 && !alleen ? (Math.floor(j / 2) === 0 ? 0.9 : -0.9) : 0;
  // Vier kaders hangen in de kamer, achter de (daar onderbroken) voorste pijlers.
  const voor = rijen > 1 ? 4.5 : 7.3, opzij = (rijen > 1 ? 3.1 : 2.55) * kant;
  return {
    pos: [Math.sin(hk) * voor + Math.cos(hk) * opzij, kamerY(kamer) + (rijen > 1 ? 2.55 : 2.35) + dy, Math.cos(hk) * voor - Math.sin(hk) * opzij] as V3,
    rotY: hk - kant * 0.3,
  };
}
export const KADER_MAAT: V2 = [2.2, 1.6];

// Losliggende vloerplaten en tegels in de kamers, zodat de kat weet waar hij op staat.
interface LosStuk { kamer: number; m: THREE.Matrix4; inv: THREE.Matrix4; poly: V2[]; top: number }
export const LOSSE_VLOER: LosStuk[] = [];
const _v = new THREE.Vector3();
const binnen = (poly: V2[], x: number, z: number) => {
  let teken = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    const c = (bx - ax) * (z - az) - (bz - az) * (x - ax);
    if (c !== 0) { if (teken === 0) teken = Math.sign(c); else if (Math.sign(c) !== teken) return false; }
  }
  return true;
};
// Hoogte van de vloer op (x, z) in een kamer: de gewone vloer, of een losse plaat die hoger ligt.
export function vloerHoogte(kamer: number, x: number, z: number) {
  let y = kamerY(kamer);
  for (const s of LOSSE_VLOER) {
    if (s.kamer !== kamer) continue;
    _v.set(x, y, z).applyMatrix4(s.inv);
    if (!binnen(s.poly, _v.x, _v.z)) continue;
    // Het punt op het bovenvlak boven (x, z); de stukken hellen weinig, dus dit is nauwkeurig genoeg.
    y = Math.max(y, _v.set(_v.x, s.top, _v.z).applyMatrix4(s.m).y);
  }
  return y;
}

// Wenteltrap: elke trede TRAP_STAP lager en TRAP_DRAAI verder gedraaid, vanaf TRAP_Y0.
export const TRAP_Y0 = 10.7, TRAP_STAP = 0.27, TRAP_DRAAI = 0.32;
// Hoek (atan2(x, z)) van de trede op hoogte y.
export const trapHoek = (y: number) => Math.PI / 2 - ((TRAP_Y0 - y) / TRAP_STAP) * TRAP_DRAAI;

// Waardenruis voor het landschap.
const h2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const ruis2 = (x: number, y: number) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
};
const fbm = (x: number, y: number) => {
  let t = 0, amp = 0.5, f = 1;
  for (let i = 0; i < 4; i++) { t += amp * ruis2(x * f, y * f); f *= 2.03; amp *= 0.5; }
  return t;
};

// De kloof waarin de toren staat: open langs deze as, rotswanden aan beide kanten.
export const KLOOF_AS = 0.38;

// Hoekverschil, voor het vrijhouden van de zichtlijn naar elke kamer.
const hoekAfstand = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// hogeWanden: op een staand scherm kijk je veel hoger tegen de kloofwanden op; dan krijgen ze een extra verdieping.
export function bouwToren(seed = 7, hogeWanden = false): TorenData {
  LOSSE_VLOER.length = 0;
  const rnd = mulberry32(seed);
  const b = new Bouwer(rnd);
  const sp = (x: number) => (rnd() - 0.5) * 2 * x;
  const N8 = Math.PI / 4;

  // Een "los" stuk: hoe lager, hoe verder het wegdrijft en hoe schever het hangt.
  const los = (c: V3, rot: V3, v: number, kans: number): THREE.Matrix4 => {
    if (rnd() > kans) return mat(c, [rot[0] + sp(0.015), rot[1] + sp(0.015), rot[2] + sp(0.015)]);
    const a = Math.atan2(c[0], c[2]);
    const weg = 0.6 + rnd() * (1.5 + v * 6);
    return mat(
      [c[0] + Math.sin(a) * weg, c[1] + sp(0.8) - v * rnd() * 5, c[2] + Math.cos(a) * weg],
      [rot[0] + sp(0.12 + v * 0.6), rot[1] + sp(0.15 + v * 0.5), rot[2] + sp(0.12 + v * 0.6)],
    );
  };

  // Ringsegment rond zijn eigen midden, zodat het los kan draaien zonder om de as te zwaaien.
  const wig = (a0: number, a1: number, ri: number, ro: number, y: number, v: number, kans: number): [THREE.Matrix4, V2[]] => {
    const am = (a0 + a1) / 2, rm = (ri + ro) / 2;
    const cx = Math.sin(am) * rm, cz = Math.cos(am) * rm;
    return [los([cx, y, cz], [0, 0, 0], v, kans), sector(ri, ro, a0, a1).map(([x, z]): V2 => [x - cx, z - cz])];
  };

  const plek = (hk: number, y: number, ao: number, r: number, dy: number): V3 => [Math.sin(hk + ao) * r, y + dy, Math.cos(hk + ao) * r];
  // Lokale +z wijst naar de as van de toren.
  const naarAs = (hk: number, ao: number) => hk + ao + Math.PI;

  type Soort = "arcade" | "zuilen" | "grootboog";
  const niveaus: { y: number; hk: number; kamer: number; soort: Soort }[] = [
    { y: kamerY(0), hk: KAMER_HOEKEN[0], kamer: 0, soort: "arcade" },
    { y: kamerY(1), hk: KAMER_HOEKEN[1], kamer: 1, soort: "zuilen" },
    { y: kamerY(2), hk: KAMER_HOEKEN[2], kamer: 2, soort: "grootboog" },
    { y: -42, hk: 5.9, kamer: -1, soort: "arcade" },
  ];

  for (const { y, hk, kamer: ki, soort } of niveaus) {
    const v = verval(y);
    const kamer = ki >= 0;

    // Vloer: acht wiggen rond het trapgat, belegd met tegels. Soms ligt er een los of ontbreekt er een.
    for (let k = 0; k < 8; k++) {
      if (!kamer && rnd() < 0.3) continue;
      const a0 = hk + (k - 0.5) * N8, a1 = a0 + N8;
      const plaat = wig(a0, a1, 2.6, BREEDTE + 0.9, y, v, 0.12 + v * 0.6);
      b.prisma(...plaat, -0.32, -0.07, 0.8);
      if (kamer) LOSSE_VLOER.push({ kamer: ki, m: plaat[0], inv: plaat[0].clone().invert(), poly: plaat[1], top: -0.07 });
      for (let t = 0; t < 3; t++) {
        const ri = 2.6 + t * 1.43, ro = ri + 1.43;
        for (let q = 0; q < 2; q++) {
          if (rnd() < 0.05 + v * 0.3) continue;
          const g = 0.025 / ri;
          const ta = a0 + (q * N8) / 2 + g, tb = a0 + ((q + 1) * N8) / 2 - g;
          const [m, poly] = wig(ta, tb, ri + 0.025, ro - 0.025, y, v, 0.05 + v * 0.6);
          const los = rnd() < 0.09;
          const mt = los ? maal(m, mat([0, 0.02 + rnd() * 0.09, 0], [sp(0.07), sp(0.1), sp(0.07)])) : m;
          b.prisma(mt, poly, -0.07, 0, 0.9, 0.16);
          if (kamer && los) LOSSE_VLOER.push({ kamer: ki, m: mt, inv: mt.clone().invert(), poly, top: 0 });
        }
      }
    }
    // Gruis op de vloer, vooral bij de voet van de pijlers.
    if (kamer) {
      for (let k = 0; k < 26; k++) {
        let a = rnd() * Math.PI * 2;
        if (hoekAfstand(a, hk) < 0.4) a += 0.8;
        const r = 3 + rnd() * 3.6, gr = 0.05 + Math.pow(rnd(), 2) * 0.2;
        b.steen(mat([Math.sin(a) * r, y + gr * 0.4, Math.cos(a) * r], [sp(0.4), rnd() * 6, sp(0.4)]), [gr * (1 + rnd()), gr, gr * (1 + rnd())], 0.85, 0.15);
      }
    }

    let kroonY = 6.3, attiek = [2.2, 3.2];
    if (soort === "arcade") {
      // Acht rondbogen; die in de kijkrichting en de twee met kaders blijven staan.
      const rand = 2 * BREEDTE * Math.tan(Math.PI / 8);
      for (let k = 0; k < 8; k++) {
        const a = hk + k * N8;
        if (!kamer && rnd() < 0.25) continue;
        const c: V3 = [Math.sin(a) * BREEDTE, y, Math.cos(a) * BREEDTE];
        const m = kamer && (k === 0 || k === 1 || k === 7) ? mat(c, [0, a, 0]) : los(c, [0, a, 0], v, 0.14 + v * 0.7);
        // Bij vier kaders zijn de schuine voorbogen weg en zweeft de middelste zonder pijlers,
        // zodat de kaders in de kamer te zien zijn met alleen de boog er net voor.
        const vier = kamer && KADERS[ki].length > 2;
        if (vier && (k === 1 || k === 7)) continue;
        b.boog(m, rand - 1.25, 3.6, 0.55, 0.6, 1, vier && k === 0);
      }
    } else if (soort === "zuilen") {
      // Twaalf slanke zuilen in trommels, met kapiteel, basement en een architraaf erover.
      const n = 12;
      for (let k = 0; k < n; k++) {
        const a = hk + (k + 0.5) * ((Math.PI * 2) / n);
        const c: V3 = [Math.sin(a) * BREEDTE, y, Math.cos(a) * BREEDTE];
        b.steen(mat([c[0], y + 0.12, c[2]], [0, a, 0]), [0.8, 0.24, 0.8], 0.9);
        // De twee zuilen recht voor de camera zijn afgebroken, anders staan ze voor de kaders.
        const gebroken = k === 0 || k === n - 1;
        for (let t = 0; t < 4; t++) {
          b.stil = gebroken && (t === 1 || t === 2);
          b.kegel(mat([c[0], y + 0.24 + t * 1.25, c[2]], [0, a, 0]), 0.3 - t * 0.012, 0.29 - t * 0.012, gebroken && t === 0 ? 0.45 : 1.22, 10, 1);
          b.stil = false;
        }
        b.steen(mat([c[0], y + 5.38, c[2]], [0, a, 0]), [0.85, 0.28, 0.85], 0.9);
      }
      for (let k = 0; k < n; k++) {
        const a0 = hk + (k + 0.5) * ((Math.PI * 2) / n), a1 = a0 + (Math.PI * 2) / n;
        const am = (a0 + a1) / 2, l = 2 * BREEDTE * Math.sin(Math.PI / n);
        b.blok(mat([Math.sin(am) * BREEDTE * Math.cos(Math.PI / n), y + 5.75, Math.cos(am) * BREEDTE * Math.cos(Math.PI / n)], [0, am, 0]), [l + 0.4, 0.45, 0.6], 0.95);
      }
    } else {
      // Vier grote bogen op een vierkant: de kamer opent zich wijd naar de camera.
      const ap = BREEDTE - 0.4;
      for (let k = 0; k < 4; k++) {
        const a = hk + k * (Math.PI / 2);
        b.boog(mat([Math.sin(a) * ap, y, Math.cos(a) * ap], [0, a, 0]), 2 * ap - 1.8, 2.6, 0.75, 0.9, 1);
      }
      kroonY = 8.4;
      attiek = [1.2, 2.0];
    }

    // Kroonlijst boven de bogen.
    for (let k = 0; k < 8; k++) {
      const a0 = hk + (k - 0.5) * N8, a1 = a0 + N8;
      b.prisma(...wig(a0, a1, BREEDTE - 0.5, BREEDTE + 0.7, y + kroonY, v, 0.15 + v * 0.6), 0, 0.4, 0.85);
    }

    // Attiek: hoge smalle schotten, onregelmatig, verspringend.
    for (let k = 0; k < 16; k++) {
      if (rnd() < 0.3) continue;
      const a = hk + (k + 0.5) * (N8 / 2);
      const hg = attiek[0] + rnd() * attiek[1];
      const c: V3 = [Math.sin(a) * (BREEDTE - 0.1), y + kroonY + 0.5 + hg / 2 + rnd() * 0.6, Math.cos(a) * (BREEDTE - 0.1)];
      b.blok(los(c, [0, a, 0], v, 0.25 + v * 0.5), [0.9, hg, 0.22], 0.75);
    }

    // Losse vlakken rond de kamer, buiten de zichtlijn van de camera.
    for (let k = 0; k < 7; k++) {
      let a = rnd() * Math.PI * 2;
      if (kamer && hoekAfstand(a, hk) < 0.6) a += 1.2;
      const r = BREEDTE + 3 + rnd() * 5;
      const hg = 2.5 + rnd() * 5;
      b.blok(mat([Math.sin(a) * r, y + 1 + rnd() * 7, Math.cos(a) * r], [sp(0.15), a + sp(0.6), sp(0.15)]), [1.4 + rnd() * 1.6, hg, 0.2], 0.8);
    }

    if (!kamer) continue;

    // Kaders: een paneel in een dunne lijst.
    for (let j = 0; j < KADERS[ki].length; j++) {
      const { pos, rotY } = kaderPlek(ki, j);
      const m = mat(pos, [0, rotY, 0]);
      const [w, h] = KADER_MAAT;
      b.blok(maal(m, mat([0, 0, -0.03])), [w, h, 0.04], 0.12, 0);
      // Onderste kaders (zonder kader eronder) in een kamer met meer dan twee: een kort paaltje van gestapelde stenen naar de vloer.
      if (KADERS[ki].length > 2 && j + 2 >= KADERS[ki].length) {
        const paal = pos[1] - h / 2 - y, n = 3;
        for (let k = 0; k < n; k++) {
          const yk = -h / 2 - paal + (paal / n) * (k + 0.5);
          b.steen(maal(m, mat([sp(0.02), yk, -0.12], [0, sp(0.08), 0])), [0.26, paal / n - 0.03, 0.26], 1);
        }
      }
      // Geen lijst van balken: de rand is één dun lijntje, getekend door KaderLicht.
    }

    // Inrichting: oud en sciencefiction door elkaar.
    if (ki === 0) {
      // Werkbank met gereedschap.
      const wb = mat(plek(hk, y, Math.PI + 0.75, 4.0, 0), [0, naarAs(hk, Math.PI + 0.75), 0]);
      b.blok(maal(wb, mat([0, 0.95, 0])), [2.4, 0.12, 0.9], 0.95);
      for (const [x, z] of [[-1.1, -0.35], [1.1, -0.35], [-1.1, 0.35], [1.1, 0.35]]) b.blok(maal(wb, mat([x, 0.45, z])), [0.1, 0.9, 0.1], 0.8);
      b.blok(maal(wb, mat([0, 0.25, 0])), [2.2, 0.06, 0.7], 0.7);
      for (let k = 0; k < 6; k++) b.blok(maal(wb, mat([sp(1), 1.05 + rnd() * 0.12, sp(0.3)], [0, sp(1), 0])), [0.12 + rnd() * 0.3, 0.08 + rnd() * 0.2, 0.1 + rnd() * 0.25], 0.9);
      // Armillairsfeer die boven de vloer zweeft.
      const ar = mat(plek(hk, y, Math.PI - 0.8, 3.8, 2.3));
      for (const [rx, ry] of [[0, 0], [Math.PI / 2, 0.4], [0.9, 1.3]]) b.ring(maal(ar, mat([0, 0, 0], [rx, ry, 0])), 0.75, 22, 0.05, 1);
      b.blok(maal(ar, mat([0, 0, 0], [0.6, 0.6, 0])), [0.22, 0.22, 0.22], 1);
      b.blok(mat(plek(hk, y, Math.PI - 0.8, 3.8, 0.4)), [0.5, 0.8, 0.5], 0.8);
      // Twee monolieten met sleuven, als serverkasten.
      for (const ao of [-1.45, 1.45]) {
        const mo = mat(plek(hk, y, ao, 4.5, 1.6), [0, naarAs(hk, ao), 0]);
        b.steen(mo, [0.8, 3.2, 0.4], 0.85);
        for (let k = 0; k < 9; k++) b.blok(maal(mo, mat([0, -1.3 + k * 0.3, 0.21])), [0.66, 0.025, 0.02], 1, 0);
      }
    } else if (ki === 1) {
      // Boekenkasten tussen de zuilen achterin.
      for (const ao of [Math.PI - 0.5, Math.PI + 0.5]) {
        const kast = mat(plek(hk, y, ao, 5.0, 0), [0, naarAs(hk, ao), 0]);
        const W = 2.2;
        for (const x of [-W / 2, W / 2]) b.blok(maal(kast, mat([x, 1.65, 0])), [0.08, 3.3, 0.45], 0.9);
        for (let pl = 0; pl < 6; pl++) {
          const py = pl * 0.64;
          b.blok(maal(kast, mat([0, py + 0.02, 0])), [W, 0.05, 0.45], 0.9, 0.2);
          if (pl === 5) continue;
          let x = -W / 2 + 0.08;
          while (x < W / 2 - 0.12) {
            const bw = 0.05 + rnd() * 0.08, bh = 0.32 + rnd() * 0.24;
            if (rnd() < 0.1) { x += 0.15; continue; }
            const kantel = rnd() < 0.12 ? sp(0.35) : 0;
            b.blok(maal(kast, mat([x + bw / 2, py + 0.05 + bh / 2, 0], [0, 0, kantel])), [bw, bh, 0.32 + rnd() * 0.08], 0.75 + rnd() * 0.25, 0.12);
            x += bw + 0.008;
          }
        }
      }
      // Lessenaar met een open boek.
      const le = mat(plek(hk, y, 1.45, 3.6, 0), [0, naarAs(hk, 1.45), 0]);
      b.blok(maal(le, mat([0, 0.6, 0])), [0.12, 1.2, 0.12], 0.85);
      b.blok(maal(le, mat([0, 1.22, 0], [-0.45, 0, 0])), [0.8, 0.05, 0.6], 0.9);
      for (const sx of [-1, 1]) b.blok(maal(le, mat([sx * 0.18, 1.28, 0.02], [-0.45, 0, sx * 0.12])), [0.34, 0.015, 0.46], 1, 0.15);
      // Schrijftafel met een zware machine erop.
      const st = mat(plek(hk, y, -1.45, 3.8, 0), [0, naarAs(hk, -1.45), 0]);
      b.blok(maal(st, mat([0, 0.8, 0])), [1.6, 0.08, 0.8], 0.9);
      for (const [x, z] of [[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]]) b.blok(maal(st, mat([x, 0.4, z])), [0.07, 0.8, 0.07], 0.8);
      b.blok(maal(st, mat([0, 0.95, 0.05], [-0.15, 0, 0])), [0.6, 0.2, 0.45], 0.95);
      b.blok(maal(st, mat([0, 1.12, -0.12])), [0.66, 0.12, 0.14], 0.95);
      b.blok(maal(st, mat([0, 1.3, -0.15], [0.2, 0, 0])), [0.42, 0.3, 0.01], 1, 0.15);
      // Zwevende bladzijden.
      for (let k = 0; k < 22; k++) {
        const ao = Math.PI + sp(1.3);
        b.blok(mat(plek(hk, y, ao, 2.8 + rnd() * 2, 1.5 + rnd() * 3.2), [sp(1.2), rnd() * 6, sp(1.2)]), [0.3, 0.006, 0.42], 1, 0.25);
      }
    } else {
      // Tribune achterin, in treden.
      for (let t = 0; t < 4; t++) {
        for (let k = 0; k < 5; k++) {
          const a0 = hk + Math.PI - 1.1 + k * 0.44, a1 = a0 + 0.44;
          const ri = 3.0 + t * 0.6;
          b.prisma(...wig(a0, a1, ri, ri + 0.6, y, 0, 0), 0, 0.28 * (t + 1), 0.9);
        }
      }
      // Podium met spreekgestoelte en microfoon.
      const po = mat(plek(hk, y, -1.4, 3.6, 0), [0, naarAs(hk, -1.4), 0]);
      b.prisma(po, Array.from({ length: 8 }, (_, k): V2 => [Math.sin((k / 8) * Math.PI * 2) * 0.9, Math.cos((k / 8) * Math.PI * 2) * 0.9]), 0, 0.22, 0.9);
      b.blok(maal(po, mat([0, 0.75, 0.2])), [0.6, 1.05, 0.4], 0.9);
      b.blok(maal(po, mat([0, 1.3, 0.12], [-0.3, 0, 0])), [0.7, 0.05, 0.5], 1);
      b.kegel(maal(po, mat([0.45, 0.22, -0.3])), 0.025, 0.02, 1.4, 6, 1, 0);
      b.blok(maal(po, mat([0.45, 1.66, -0.3], [0.5, 0, 0.5])), [0.09, 0.14, 0.09], 1);
      // Een halo die boven de tribune hangt.
      const ha = mat(plek(hk, y, Math.PI, 4.3, 4.2), [0, naarAs(hk, Math.PI), 0]);
      b.ring(ha, 1.9, 40, 0.07, 1);
      b.ring(maal(ha, mat([0, 0, 0], [0.35, 0, 0])), 1.45, 32, 0.04, 1);
    }
  }

  // Het landschap: rotswanden van de kloof, met bomen op de randen en uit de wand.
  b.vast = true;
  const As: V3 = [Math.sin(KLOOF_AS), 0, Math.cos(KLOOF_AS)];
  const Pv: V3 = [Math.cos(KLOOF_AS), 0, -Math.sin(KLOOF_AS)];
  const wereld = (a: number, p: number, y: number): V3 => [As[0] * a + Pv[0] * p, y, As[2] * a + Pv[2] * p];
  // Bomen: loofbomen die zich recursief vertakken, en naaldbomen met hangende takkransen.
  const OMHOOG = new THREE.Vector3(0, 1, 0);
  const richting = (pos: THREE.Vector3, dir: THREE.Vector3) =>
    new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromUnitVectors(OMHOOG, dir), new THREE.Vector3(1, 1, 1));
  const blad = (p: THREE.Vector3, schaal: number) => {
    for (let k = 0; k < 4; k++) {
      const m = mat([p.x + sp(0.45 * schaal), p.y + sp(0.35 * schaal), p.z + sp(0.45 * schaal)], [rnd() * 6, rnd() * 6, rnd() * 6]);
      const z = (0.35 + rnd() * 0.4) * schaal;
      b.nieuwStuk([p.x, p.y, p.z]);
      b.vlak(m, [[-z, 0, -z * 0.6], [z, 0, -z * 0.6], [z * 0.7, 0, z], [-z * 0.7, 0, z]], [[-z, -z], [z, -z], [z, z], [-z, z]], 0.95);
    }
  };
  const tak = (start: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, diepte: number, schaal: number) => {
    b.kegel(richting(start, dir), r, r * 0.66, len, 5, 0.8, diepte > 2 ? 0.1 : 0);
    const eind = start.clone().addScaledVector(dir, len);
    if (diepte === 0) { blad(eind, schaal); return; }
    const n = 2 + (rnd() < 0.45 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const as = new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).cross(dir).normalize();
      const nd = dir.clone().applyAxisAngle(as, 0.45 + rnd() * 0.5).applyAxisAngle(dir, rnd() * 6);
      nd.y += 0.15;
      tak(eind, nd.normalize(), len * (0.62 + rnd() * 0.18), r * 0.64, diepte - 1, schaal);
    }
  };
  const loofboom = (c: V3, schaal: number, diepte = 4) => {
    const dir = new THREE.Vector3(sp(0.15), 1, sp(0.15)).normalize();
    tak(new THREE.Vector3(...c), dir, 2.2 * schaal, 0.2 * schaal, diepte, schaal);
  };
  const naaldboom = (c: V3, schaal: number) => {
    const voet = new THREE.Vector3(...c);
    const h = 6 * schaal;
    b.kegel(richting(voet, new THREE.Vector3(sp(0.05), 1, sp(0.05)).normalize()), 0.16 * schaal, 0.03 * schaal, h, 5, 0.75, 0.1);
    for (let t = 0; t < 7; t++) {
      const ty = (0.8 + t * 0.72) * schaal, lengte = (1.9 - t * 0.24) * schaal;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + t * 0.6 + sp(0.3);
        const dir = new THREE.Vector3(Math.sin(a), -0.35 - rnd() * 0.2, Math.cos(a)).normalize();
        const m = richting(new THREE.Vector3(c[0], c[1] + ty, c[2]), dir);
        b.blok(maal(m, mat([0, lengte / 2, 0])), [0.32 * schaal * (1 - t * 0.08), lengte, 0.04 * schaal], 0.9, 0);
      }
    }
  };
  const boom = (c: V3, schaal: number, diepte = 4) => (rnd() < 0.55 ? loofboom(c, schaal, diepte) : naaldboom(c, schaal));

  const top = 40;
  const NA = 46;
  const as = (ia: number) => -120 + (ia / NA) * 185;
  const lichtPos: number[] = [], lichtKleur: number[] = [], lichtRand: number[] = [];
  let molen = { pos: [0, 0, 0] as V3, rotY: 0 };
  const wandVan = { vlak: b.midden.length, lijn: b.lijnMidden.length }, wandTot = { vlak: 0, lijn: 0, licht: 0 };
  const NEON: V3[] = [[0.25, 1, 0.95], [1, 0.3, 0.85], [1, 0.72, 0.3], [0.6, 0.45, 1], [0.4, 0.8, 1]];

  // Rechts: de berg als steile wand van opgestapelde rotsmassa's met uitstekende plateaus.
  // Op de plateaus kassen, tanks, bomen en struiken; langs de wand leidingen en clusters glasblokken.
  {
    const z = 1;
    const rotY = KLOOF_AS - Math.PI / 2;
    const wandR = (a: number, y: number) => 36 + (y + 40) * 0.05 + 5 * fbm(a * 0.035 + 7, y * 0.04 + 3);
    const licht = (pos: V3, kleur: V3) => { lichtPos.push(...pos); lichtKleur.push(...kleur); lichtRand.push(rnd()); };
    const KAS: V3[] = [[0.45, 1, 0.75], [0.3, 0.95, 1], [1, 0.55, 0.85], [0.75, 1, 0.5], [0.7, 0.55, 1]];
    const kiesK = () => KAS[Math.floor(rnd() * KAS.length)];
    const L = (a: number, p: number, y: number, rot: V3 = [0, 0, 0]) => mat(wereld(a, z * p, y), [rot[0], rotY + rot[1], rot[2]]);

    // Achterwand, grof: voorkomt doorkijkjes tussen de rotsblokken.
    const NY = 16;
    const ys = (iy: number) => -116 + (iy / NY) * (top + 116);
    for (let ia = 0; ia < NA; ia++) {
      for (let iy = 0; iy < NY; iy++) {
        const a0 = as(ia), a1 = as(ia + 1), y0 = ys(iy), y1 = ys(iy + 1);
        const pts: V3[] = [wereld(a0, wandR(a0, y0) + 2.5, y0), wereld(a1, wandR(a1, y0) + 2.5, y0), wereld(a1, wandR(a1, y1) + 2.5, y1), wereld(a0, wandR(a0, y1) + 2.5, y1)];
        b.nieuwStuk(pts[0]);
        b.vlak(new THREE.Matrix4(), pts, [[a0, y0], [a1, y0], [a1, y1], [a0, y1]], 0.4);
      }
    }

    // Rotsmassa's: rijen afgeschuinde blokken, elk iets anders naar voren of achteren.
    let y = -116;
    while (y < top) {
      const rh = 2.4 + rnd() * 3.2 + (y < -70 ? 2 : 0);
      let a = -122 + rnd() * 3;
      const rijLeun = sp(1.2);
      while (a < 66) {
        const bw = 2.6 + rnd() * 4.5 + (y < -70 ? 2 : 0);
        const am = a + bw / 2, ym = y + rh / 2;
        const voor = wandR(am, ym) - 0.4 - rnd() * 1.6 + rijLeun;
        b.steen(L(am, voor + 2.5, ym, [sp(0.06), sp(0.08), sp(0.05)]), [bw * 1.08, rh * 1.06, 5], 0.55 + rnd() * 0.15, 0.22);
        a += bw * (0.85 + rnd() * 0.2);
      }
      y += rh * 0.94;
    }

    // Glasblokken: onregelmatige clusters kubusjes in de wand, een deel verlicht.
    for (let k = 0; k < 46; k++) {
      const ca = -110 + rnd() * 170, cy = -95 + rnd() * 130, R = 1.2 + rnd() * 3.2;
      const kleur = kiesK(), g = 0.56;
      for (let gx = -R; gx <= R; gx += g) {
        for (let gy = -R; gy <= R; gy += g) {
          const d = Math.hypot(gx, gy * 1.3) / R + (h2(gx * 3 + k, gy * 3) - 0.5) * 0.5;
          if (d > 1) continue;
          const vp = wandR(ca + gx, cy + gy) - 2.1 - rnd() * 0.5;
          b.blok(L(ca + gx, vp, cy + gy), [g * 0.92, g * 0.92, g * 0.92], 0.85, 0.12);
          if (rnd() < 0.42) licht(wereld(ca + gx, z * (vp - g * 0.5 - 0.08), cy + gy), rnd() < 0.8 ? kleur : kiesK());
        }
      }
    }

    // Kas: een glazen koepel van ribben op een ringvormige voet, met groeilicht binnenin.
    const kas = (a: number, p: number, yb: number, w: number, d: number, h: number) => {
      const M = L(a, p, yb, [0, sp(0.15), 0]);
      const hw = w / 2, hd = d / 2, hk = Math.min(h * 1.1, Math.max(hw, hd) * 1.1);
      const nm = 14, nr = 5;
      const P = (i: number, j: number): V3 => {
        const t = (i / nm) * Math.PI * 2, f = (j / nr) * (Math.PI / 2);
        return [Math.cos(t) * hw * Math.cos(f), 0.22 + Math.sin(f) * hk, Math.sin(t) * hd * Math.cos(f)];
      };
      for (let i = 0; i < nm; i++) {
        b.blok(maal(M, mat([Math.cos(((i + 0.5) / nm) * Math.PI * 2) * hw * 0.98, 0.11, Math.sin(((i + 0.5) / nm) * Math.PI * 2) * hd * 0.98], [0, -((i + 0.5) / nm) * Math.PI * 2, 0])), [0.12, 0.22, (Math.PI * (w + d)) / 2 / nm], 0.85, 0.12);
        for (let j = 0; j < nr; j++) {
          b.lijn(M, P(i, j), P(i, j + 1), 0.34);
          if (j > 0) b.lijn(M, P(i, j), P(i + 1, j), j === 1 ? 0.4 : 0.28);
        }
      }
      // Een lichtring op de top.
      const kleurTop = kiesK();
      for (let i = 0; i < 10; i++) licht(new THREE.Vector3(Math.cos((i / 10) * Math.PI * 2) * 0.18, 0.22 + hk + 0.02, Math.sin((i / 10) * Math.PI * 2) * 0.18).applyMatrix4(M).toArray() as V3, kleurTop);
      // Plantentafels met groeilicht.
      const kleur = kiesK();
      for (const zz of [-hd * 0.45, hd * 0.45]) {
        b.blok(maal(M, mat([0, 0.75, zz])), [w * 0.8, 0.12, d * 0.3], 0.85, 0.1);
        for (let x = -hw * 0.75; x < hw * 0.75; x += 0.5) {
          if (rnd() < 0.6) blad(new THREE.Vector3(x, 1.05, zz).applyMatrix4(M), 0.35);
          licht(new THREE.Vector3(x + sp(0.2), 1.0 + rnd() * 0.5, zz + sp(0.3)).applyMatrix4(M).toArray() as V3, kleur);
        }
        for (let x = -hw * 0.8; x < hw * 0.8; x += 0.2) licht(new THREE.Vector3(x * 0.8, 0.22 + hk * 0.62, zz * 0.8).applyMatrix4(M).toArray() as V3, kleur);
      }
    };

    // Leiding: verticaal langs de wand, knik opzij, weer omlaag. Met klemmen.
    const buis = (a: number, y0: number, y1: number, r: number) => {
      const p = wandR(a, (y0 + y1) / 2) - 2.9;
      const mid = y1 + (y0 - y1) * (0.35 + rnd() * 0.3), opzij = sp(6);
      const seg = (aa: number, ya: number, yb: number) => {
        b.kegel(L(aa, p, yb), r, r, ya - yb, 6, 0.85, 0.15);
        for (let t = yb + 1.2; t < ya; t += 2.4) b.blok(L(aa, p + 0.15, t), [r * 3, 0.14, r * 3 + 0.3], 0.85, 0.1);
      };
      seg(a, y0, mid);
      b.kegel(L(a, p, mid, [0, 0, opzij > 0 ? -Math.PI / 2 : Math.PI / 2]), r, r, Math.abs(opzij), 6, 0.85, 0.15);
      seg(a + opzij, mid, y1);
      b.blok(L(a, p, mid), [r * 2.6, r * 2.6, r * 2.6], 0.85, 0.15);
      b.blok(L(a + opzij, p, mid), [r * 2.6, r * 2.6, r * 2.6], 0.85, 0.15);
    };

    // Plateaus: uitstekende rotsplaten met hangende brokken eronder.
    const niveaus: number[] = [];
    for (let yy = -96; yy < top - 3; yy += 8 + rnd() * 7) niveaus.push(yy);
    niveaus.push(top);
    for (let n = 0; n < niveaus.length; n++) {
      const Y = niveaus[n], bovenste = n === niveaus.length - 1;
      let a = -120 + rnd() * 8;
      while (a < 60) {
        const len = 6 + rnd() * 16;
        if (bovenste || rnd() < 0.62) {
          const am = a + len / 2, wp = wandR(am, Y);
          const e = bovenste ? 2 + rnd() * 4 : 2.5 + Math.pow(rnd(), 0.8) * 8;
          const dik = 1.2 + rnd() * 1.6;
          const voor = wp - e, diep = e + (bovenste ? 30 : 4);
          b.steen(L(am, voor + diep / 2, Y - dik / 2, [0, sp(0.04), 0]), [len, dik, diep], 0.7, 0.25);
          // Rotsbrokken die onder de overhang hangen.
          for (let k = 0; k < Math.ceil(len / 5); k++) {
            // Getrapte brokken, steeds kleiner naar beneden.
            const ka = a + 1 + rnd() * (len - 2);
            let kw = 1.4 + rnd() * Math.min(3.5, e * 0.5), ky = Y - dik + 0.1;
            const kp = voor + kw / 2 + 0.4 + rnd() * Math.max(0, e - kw - 0.8);
            for (let s = 0; s < 1 + Math.floor(rnd() * 3) && kw > 0.5; s++) {
              const kh = 0.6 + rnd() * 1.2;
              b.steen(L(ka + sp(0.3), kp + sp(0.3), ky - kh / 2, [0, rnd() * 6, 0]), [kw, kh, kw * (0.7 + rnd() * 0.4)], 0.6, 0.2);
              ky -= kh * 0.92; kw *= 0.55 + rnd() * 0.2;
            }
          }
          // Struiken en hangende ranken langs de voorrand.
          for (let t = a + 0.5; t < a + len - 0.5; t += 0.7 + rnd() * 1.4) {
            if (rnd() < 0.55) blad(new THREE.Vector3(...wereld(t, z * (voor + 0.4 + rnd() * 0.8), Y + 0.25)), 0.7 + rnd() * 0.6);
            if (rnd() < 0.35) {
              let vorig = wereld(t, z * (voor + 0.1), Y - dik * 0.3);
              const lengte = 1 + rnd() * 5;
              for (let s = 1; s <= 4; s++) {
                const nu = wereld(t + sp(0.3), z * (voor - 0.1 + Math.sin(s) * 0.2), Y - dik * 0.3 - (lengte * s) / 4);
                b.nieuwStuk(nu);
                b.lijn(new THREE.Matrix4(), vorig, nu, 0.2);
                vorig = nu;
              }
            }
          }
          // Wat er op staat.
          let pa = a + 1;
          while (pa < a + len - 2) {
            const keus = rnd(), plek = voor + 1.2 + rnd() * Math.max(0.2, e - 2.4);
            if (keus < 0.22 && e > 4.5 && pa + 5 < a + len) {
              const w = 3 + rnd() * 2.5, d = Math.min(e - 1.2, 2.4 + rnd() * 1.4);
              kas(pa + w / 2, voor + 0.6 + d / 2, Y, w, d, 1.8 + rnd() * 0.8);
              pa += w + 1;
            } else if (keus < 0.4) {
              const r = 0.5 + rnd() * 0.4;
              b.kegel(L(pa + r, plek, Y), r, r, 1.2 + rnd() * 1.4, 8, 0.85, 0.15);
              pa += r * 2 + 0.6;
            } else if (keus < 0.72) {
              boom(wereld(pa + 0.5, z * plek, Y), 0.5 + rnd() * 0.7, 3);
              pa += 2.5 + rnd() * 2;
            } else if (keus < 0.9) {
              // Struikgewas: een dichte pluk bladeren.
              const c = new THREE.Vector3(...wereld(pa + 0.8, z * plek, Y + 0.5));
              for (let k = 0; k < 4; k++) blad(c.clone().add(new THREE.Vector3(sp(0.8), rnd() * 0.6, sp(0.8))), 0.9 + rnd() * 0.5);
              pa += 1.8 + rnd() * 1.5;
            } else pa += 1.5 + rnd() * 2;
          }
          // Reling of looppad met lampjes.
          if (!bovenste && rnd() < 0.3) {
            const M = L(am, voor + 0.25, Y);
            b.lijn(M, [-len / 2, 0.9, 0], [len / 2, 0.9, 0], 0.3);
            for (let t = -len / 2; t <= len / 2; t += 1) b.lijn(M, [t, 0, 0], [t, 0.9, 0], 0.22);
            const k = kiesK();
            for (let t = -len / 2; t < len / 2; t += 0.25) licht(new THREE.Vector3(t, 0.12, -0.05).applyMatrix4(M).toArray() as V3, k);
          }
          // Leidingen die van dit plateau naar beneden lopen.
          if (!bovenste && n > 0 && rnd() < 0.45) {
            const rr = 0.12 + rnd() * 0.12, Yl = niveaus[n - 1];
            for (let k = 0; k < 2 + Math.floor(rnd() * 3); k++) buis(am + k * (rr * 3.2), Y - dik, Yl, rr);
          }
          // Trap omlaag langs de wand naar het vorige niveau.
          if (!bovenste && n > 0 && rnd() < 0.18) {
            const Yl = niveaus[n - 1], dir = rnd() < 0.5 ? -1 : 1, stap = 0.34;
            const nst = Math.round((Y - Yl) / stap);
            for (let k = 0; k < nst; k++) {
              const ta = (dir > 0 ? a + len : a) + dir * k * 0.42, ty = Y - (k + 0.5) * stap;
              b.blok(L(ta, wandR(ta, ty) - 2.8, ty), [0.44, stap, 1.1], 0.85, 0.12);
            }
          }
        }
        a += len + rnd() * 6;
      }
    }
    // Een Hollands plateau, goed zichtbaar vanuit het startbeeld: een stenen molen en een bollenveld.
    {
      const MA = 24, MY = -25;
      const wp = wandR(MA, MY);
      const voor = wp - 11;
      b.steen(L(MA + 3, voor + 9, MY - 1.1, [0, 0.02, 0]), [26, 2.2, 18], 0.7, 0.25);
      for (let k = 0; k < 5; k++) {
        const ka = MA - 8 + k * 5 + sp(1), kw = 2 + rnd() * 2;
        b.kegel(L(ka, voor + 1.5 + rnd() * 4, MY - 2.1, [Math.PI, rnd() * 6, 0]), kw, 0.2, kw * (1.5 + rnd()), 6, 0.6, 0.18);
      }
      // De molen: achtkantige stenen romp, stelling, kap; de wieken draaien apart (Molen.tsx).
      const mp = voor + 3.4;
      // De molen draait zijn wieken naar het startbeeld.
      // Niet te ver naar rechts: daar staat het blok met de koepels, waar de wieken anders doorheen draaien.
      const mpos = wereld(MA + 2.5, z * mp, MY);
      // Iets naar rechts gedraaid (met de klok mee, van boven, 0,7 rad): de rechterwiek komt zo naar voren, weg van het koepelblok.
      const naarCam = Math.atan2(38.4 - mpos[0], 105.2 - mpos[2]) - 0.7;
      const M = mat(mpos, [0, naarCam, 0]);
      b.kegel(M, 2.0, 1.25, 7.5, 8, 0.75, 0.22);
      b.ring(maal(M, mat([0, 2.6, 0], [Math.PI / 2, 0, 0])), 2.25, 24, 0.12, 0.85);
      for (let k = 0; k < 8; k++) {
        const t = (k / 8) * Math.PI * 2;
        b.blok(maal(M, mat([Math.sin(t) * 2.3, 1.3, Math.cos(t) * 2.3], [0, t, -0.35])), [0.08, 2.7, 0.08], 0.85, 0.12);
      }
      b.blok(maal(M, mat([0, 0.6, 1.95])), [0.6, 1.2, 0.1], 0.9, 0.2);
      b.blok(maal(M, mat([0, 4.4, 1.6], [-0.08, 0, 0])), [0.4, 0.5, 0.08], 0.9, 0.2);
      b.kegel(maal(M, mat([0, 7.5, 0])), 1.5, 0.25, 1.9, 8, 0.8, 0.2);
      // Lange as: de wieken draaien vóór de stelling langs (die steekt tot ~2,8 naar voren), niet erdoorheen.
      b.kegel(maal(M, mat([0, 8.3, 0.9], [Math.PI / 2 - 0.05, 0, 0])), 0.18, 0.15, 2.5, 6, 0.85, 0.15);
      // Lokale +z wijst de kloof in: daar kijken de wieken naartoe.
      molen = { pos: new THREE.Vector3(0, 8.35, 3.3).applyMatrix4(M).toArray() as V3, rotY: naarCam };
      // Bollenveld: stroken tulpen in felle kleuren, rij na rij, als gloeiende lichtjes.
      const TULP: V3[] = [[1, 0.15, 0.2], [1, 0.85, 0.15], [1, 0.4, 0.7], [1, 0.5, 0.1], [0.65, 0.25, 1], [1, 0.95, 0.9]];
      for (let r = 0; r < 12; r++) {
        const kleur = TULP[r % TULP.length];
        const rp = voor + 0.8 + r * 0.55;
        for (let a = MA - 11; a < MA - 1.5; a += 0.2) {
          licht(wereld(a + sp(0.05), z * (rp + sp(0.06)), MY + 0.12 + rnd() * 0.08), kleur);
        }
        if (r % 2 === 0) b.lijn(new THREE.Matrix4(), wereld(MA - 11, z * (rp + 0.27), MY + 0.02), wereld(MA - 1.5, z * (rp + 0.27), MY + 0.02), 0.15);
      }
    }

    // Bomen bovenop.
    for (let k = 0; k < 22; k++) {
      const a = -115 + rnd() * 175;
      boom(wereld(a, z * (wandR(a, top) + 2 + Math.pow(rnd(), 1.5) * 20), top), 0.9 + rnd() * 1.1);
    }
  }

  // Links: een stad van blokken die tegen en uit de rotswand gebouwd is, met looppaden,
  // uitkragende platforms, pijpen en antennes. Verlichte ramen worden een aparte lichtlaag.
  {
    const z = -1;
    const wandP = (a: number, y: number) => 34 + (y + 40) * 0.06 + 6 * fbm(a * 0.04 + 3, y * 0.05 + 11);
    const NY = 30;
    const ys = (iy: number) => -116 + (iy / NY) * (top + 116);
    for (let ia = 0; ia < NA; ia++) {
      for (let iy = 0; iy < NY; iy++) {
        const a0 = as(ia), a1 = as(ia + 1), y0 = ys(iy), y1 = ys(iy + 1);
        const pts: V3[] = [wereld(a0, z * wandP(a0, y0), y0), wereld(a1, z * wandP(a1, y0), y0), wereld(a1, z * wandP(a1, y1), y1), wereld(a0, z * wandP(a0, y1), y1)];
        b.nieuwStuk(pts[0]);
        b.vlak(new THREE.Matrix4(), pts, [[a0, y0], [a1, y0], [a1, y1], [a0, y1]], 0.45);
      }
    }
    const rotY = KLOOF_AS - Math.PI / 2; // lokale x langs de kloof, lokale +z de kloof in
    const raam = (a: number, p: number, y: number, kleur: V3) => {
      lichtPos.push(...wereld(a, p, y));
      lichtKleur.push(...kleur);
      lichtRand.push(rnd());
    };
    const kies = <T,>(l: T[]) => l[Math.floor(rnd() * l.length)];
    const WARM: V3[] = [[1, 0.72, 0.35], [1, 0.6, 0.3], [0.95, 0.85, 0.6]];
    const raamKleur = () => (rnd() < 0.45 ? kies(WARM) : kies(NEON));
    const doos = (a: number, p: number, y: number, s: V3, helder = 0.7) =>
      b.blok(mat(wereld(a, z * p, y), [0, rotY, 0]), s, helder, 0.18);

    // Dicht opeengestapelde modules in smalle lagen, zoals een stad die tegen de rots aan gegroeid is.
    let y = -104;
    while (y < 36) {
      const lh = 2.2 + rnd() * 1.4;
      let a = -118 + rnd() * 2;
      while (a < 62) {
        const bw = 1.4 + Math.pow(rnd(), 1.4) * 3.4;
        if (rnd() < 0.86) {
          const am = a + bw / 2;
          const wp = wandP(am, y + lh / 2);
          const d = 1.4 + Math.pow(rnd(), 1.4) * 6.5;
          const h = lh * (0.75 + rnd() * 0.4);
          const voor = wp - d;
          doos(am, wp - d / 2 + 0.5, y + h / 2, [bw - 0.12, h, d + 1]);
          // Ramen: rechthoekig raster, deels verlicht.
          const kleur = raamKleur(), dicht = 0.18 + rnd() * 0.45;
          for (let ry = y + 0.4; ry < y + h - 0.25; ry += 0.42) {
            for (let rx = a + 0.3; rx < a + bw - 0.25; rx += 0.34) {
              if (rnd() < dicht) raam(rx, z * (voor - 0.04), ry, rnd() < 0.85 ? kleur : raamKleur());
            }
          }
          if (rnd() < 0.3) doos(am + (rnd() - 0.5) * bw * 0.3, voor + d * 0.3, y + h + 0.45, [bw * (0.4 + rnd() * 0.3), 0.9, d * 0.4]);
          if (rnd() < 0.25) for (let k = 0; k < 2; k++) doos(a + 0.4 + rnd() * (bw - 0.8), voor - 0.25, y + 0.5 + rnd() * (h - 1), [0.45, 0.32, 0.5], 0.85);
          if (rnd() < 0.14) b.kegel(mat(wereld(am + (rnd() - 0.5) * bw * 0.5, z * (voor + d * 0.4), y + h)), 0.04, 0.01, 1.5 + rnd() * 3, 4, 0.9, 0.3);
          if (rnd() < 0.12) b.kegel(mat(wereld(a + 0.25, z * (voor - 0.15), y - lh * 1.5)), 0.08, 0.08, lh * 3, 6, 0.8, 0.12);
          // Balkon met een lichtstrip langs de rand.
          if (rnd() < 0.2) {
            const diep = 0.8 + rnd() * 1.6;
            doos(am, voor - diep / 2, y + 0.06, [bw * 0.95, 0.1, diep], 0.85);
            const k = raamKleur();
            for (let rx = a + 0.15; rx < a + bw - 0.1; rx += 0.16) raam(rx, z * (voor - diep - 0.03), y + 0.12, k);
          }
          // Lichtreclame: verticale of horizontale strook.
          if (rnd() < 0.07) {
            const k = kies(NEON);
            if (rnd() < 0.5) for (let ry = y + 0.3; ry < y + h; ry += 0.09) raam(a + 0.2, z * (voor - 0.3), ry, k);
            else for (let rx = a + 0.2; rx < a + bw - 0.2; rx += 0.09) raam(rx, z * (voor - 0.3), y + h - 0.3, k);
          }
          // Uitkragend dek met een schoor eronder.
          if (rnd() < 0.06) {
            const lang = 2.5 + rnd() * 4;
            doos(am, voor - lang / 2, y + 0.08, [bw * 1.2, 0.16, lang], 0.85);
            b.blok(mat(wereld(am, z * (voor - lang * 0.35), y - 0.9), [-0.65, rotY, 0]), [0.12, 0.12, lang * 0.7], 0.8, 0.2);
            const k = raamKleur();
            for (let t = 0; t < lang; t += 0.18) raam(am - bw * 0.6, z * (voor - t), y + 0.18, k);
          }
        }
        a += bw + rnd() * 0.5;
      }
      // Looppad met lampjes en een reling.
      if (rnd() < 0.45) {
        const a0 = -115 + rnd() * 70, a1 = Math.min(62, a0 + 25 + rnd() * 70);
        const k = raamKleur();
        for (let pa = a0; pa < a1; pa += 4) {
          const pw = wandP(pa + 2, y) - 7.6;
          doos(pa + 2, pw, y + 0.04, [4.02, 0.1, 1.1], 0.85);
          b.lijn(mat(wereld(pa + 2, z * pw, y), [0, rotY, 0]), [-2, 0.85, 0.55], [2, 0.85, 0.55], 0.3);
          for (let t = 0; t < 4; t += 0.5) raam(pa + t, z * (pw - 0.5), y + 0.12, k);
        }
      }
      y += lh;
    }
    // Kabels die tussen de gevels doorhangen.
    for (let k = 0; k < 40; k++) {
      const a0 = -110 + rnd() * 165, a1 = a0 + 3 + rnd() * 12, y0 = -90 + rnd() * 120;
      const p0 = wandP(a0, y0) - 2 - rnd() * 4, p1 = wandP(a1, y0) - 2 - rnd() * 4;
      let vorig = wereld(a0, z * p0, y0);
      for (let t = 1; t <= 8; t++) {
        const f = t / 8;
        const nu = wereld(a0 + (a1 - a0) * f, z * (p0 + (p1 - p0) * f), y0 - Math.sin(f * Math.PI) * (0.6 + (a1 - a0) * 0.08));
        b.nieuwStuk(nu);
        b.lijn(new THREE.Matrix4(), vorig, nu, 0.28);
        vorig = nu;
      }
    }
  }

  wandTot.vlak = b.midden.length; wandTot.lijn = b.lijnMidden.length; wandTot.licht = lichtPos.length;

  // Rotsnaalden in de kloof: gestapelde blokken, smaller naar boven, met bomen op de top.
  const vrij = (x: number, z: number, y0: number, y1: number) => {
    const a = Math.atan2(x, z), r = Math.hypot(x, z);
    return KAMER_HOEKEN.every((hk, i) => !(hoekAfstand(a, hk) < 0.75 && r < 40 && y1 > kamerY(i) - 6 && y0 < kamerY(i) + 10));
  };
  let naalden = 0;
  for (let poging = 0; poging < 60 && naalden < 8; poging++) {
    const a = -80 + rnd() * 75, p = (rnd() < 0.5 ? -1 : 1) * (16 + rnd() * 13);
    const [x, , z] = wereld(a, p, 0);
    const topY = -5 + rnd() * 35;
    if (!vrij(x, z, -110, topY) || Math.hypot(x, z) < 16) continue;
    naalden++;
    let y = -116;
    const w = 6 + rnd() * 3;
    while (y < topY) {
      const hg = 4 + rnd() * 5;
      const f = 1 - (y + 116) / (topY + 130);
      const bw = w * (0.45 + f * 0.55);
      b.steen(mat([x + sp(0.8), y + hg / 2, z + sp(0.8)], [sp(0.05), rnd() * 6, sp(0.05)]), [bw * (0.8 + rnd() * 0.4), hg, bw * (0.8 + rnd() * 0.4)], 0.6, 0.2);
      y += hg - 0.15;
    }
    for (let k = 0; k < 2 + Math.floor(rnd() * 3); k++) boom([x + sp(1.5), y, z + sp(1.5)], 0.7 + rnd() * 0.6);
  }

  // Zwevende rotseilanden: omgekeerde kegels met een vlakke top en een boom.
  for (let k = 0; k < 5; k++) {
    const a = -40 + rnd() * 80, p = (rnd() < 0.5 ? -1 : 1) * (18 + rnd() * 12);
    const [x, , z] = wereld(a, p, 0);
    const y = 12 + rnd() * 22;
    if (!vrij(x, z, y - 8, y + 6)) continue;
    const R = 2 + rnd() * 2.5;
    b.kegel(mat([x, y, z], [Math.PI, rnd() * 6, 0]), R, 0.3, R * 2.2, 7, 0.6, 0.2);
    b.kegel(mat([x, y, z], [0, rnd() * 6, 0]), R, R * 0.92, 0.35, 7, 0.6, 0.2);
    boom([x + sp(R * 0.4), y + 0.35, z + sp(R * 0.4)], 0.6 + rnd() * 0.5);
  }
  b.vast = false;

  // Koepel: panelen op een halve bol, een deel losgeraakt.
  const koepelY = 11.2, Rk = BREEDTE + 0.4;
  const lat = 5, lon = 16;
  for (let i = 0; i < lat; i++) {
    const f0 = (i / lat) * (Math.PI / 2) * 0.92, f1 = ((i + 1) / lat) * (Math.PI / 2) * 0.92;
    for (let j = 0; j < lon; j++) {
      if (rnd() < 0.1) continue;
      const t0 = (j / lon) * Math.PI * 2, t1 = ((j + 1) / lon) * Math.PI * 2;
      const P = (f: number, t: number): V3 => [Math.sin(t) * Math.cos(f) * Rk, koepelY + Math.sin(f) * Rk, Math.cos(t) * Math.cos(f) * Rk];
      const g = 0.06;
      const hoeken = [P(f0 + g * 0.5, t0 + g / 3), P(f0 + g * 0.5, t1 - g / 3), P(f1 - g * 0.5, t1 - g / 3), P(f1 - g * 0.5, t0 + g / 3)];
      const mid = new THREE.Vector3();
      hoeken.forEach((p) => mid.add(new THREE.Vector3(...p)));
      mid.multiplyScalar(0.25);
      const nrm = mid.clone().sub(new THREE.Vector3(0, koepelY, 0)).normalize();
      const weg = rnd() < 0.22 ? 0.4 + rnd() * 2.2 : 0;
      const m = maal(
        mat([mid.x + nrm.x * weg, mid.y + nrm.y * weg, mid.z + nrm.z * weg], weg ? [sp(0.25), sp(0.25), sp(0.25)] : [0, 0, 0]),
        mat([-mid.x, -mid.y, -mid.z]),
      );
      b.nieuwStuk([mid.x, mid.y, mid.z]);
      const bw = (f1 - f0) * Rk, bb = (t1 - t0) * Rk * Math.cos(f0);
      b.vlak(m, hoeken, [[0, 0], [bb, 0], [bb, bw], [0, bw]], 0.95);
      b.lijn(m, hoeken[0], hoeken[1], 0.25);
      b.lijn(m, hoeken[1], hoeken[2], 0.25);
    }
  }
  // Lantaarn op de koepel.
  b.boog(mat([0, koepelY + Rk - 0.6, 0], [0, 0.4, 0]), 1.2, 1.2, 0.25, 0.3, 0.9);
  b.boog(mat([0, koepelY + Rk - 0.6, 0], [0, 0.4 + Math.PI / 2, 0]), 1.2, 1.2, 0.25, 0.3, 0.9);

  // Wenteltrap door de hele toren, onderaan brokkelt hij af.
  for (let k = 0, y = TRAP_Y0; y > -54; k++, y -= TRAP_STAP) {
    const v = verval(y);
    if (rnd() < v * 0.55) continue;
    const phi = k * TRAP_DRAAI;
    const r = 1.35;
    const m = v > 0.05 && rnd() < v
      ? mat([Math.cos(phi) * (r + sp(v * 3)), y - rnd() * v * 4, Math.sin(phi) * (r + sp(v * 3))], [sp(v), -phi + sp(v), sp(v)])
      : mat([Math.cos(phi) * r, y, Math.sin(phi) * r], [0, -phi, 0]);
    b.blok(m, [1.9, 0.07, 0.5], 0.8, 0.22);
  }
  for (let y = koepelY - 1; y > -40; y -= 5) b.blok(mat([0, y - 2.4, 0], [0, 0, sp(verval(y) * 0.1)]), [0.28, 4.6, 0.28], 0.7, 0.2);

  // Fragmenten in de ruimte: platen, schotten, kleine bogen, lijsten. Meer naar onderen.
  for (let k = 0; k < 90; k++) {
    const y = 16 - 78 * Math.pow(rnd(), 0.75);
    const v = verval(y);
    let a = rnd() * Math.PI * 2;
    const r = BREEDTE + 4 + rnd() * (10 + v * 14);
    for (let i = 0; i < AANTAL_KAMERS; i++) {
      if (Math.abs(y - kamerY(i) - 2) < 6 && r < 17 && hoekAfstand(a, KAMER_HOEKEN[i]) < 0.55) a += 1.1;
    }
    const c: V3 = [Math.sin(a) * r, y, Math.cos(a) * r];
    const rot: V3 = [sp(0.3 + v), a + sp(0.8), sp(0.3 + v)];
    const soort = rnd();
    if (soort < 0.3) b.blok(mat(c, rot), [1.2 + rnd() * 2.5, 0.16, 0.8 + rnd() * 1.8], 0.8);
    else if (soort < 0.6) b.blok(mat(c, rot), [0.9 + rnd() * 1.4, 2 + rnd() * 5, 0.18], 0.85);
    else if (soort < 0.8) b.boog(mat(c, rot), 1 + rnd() * 1.4, 1 + rnd() * 2, 0.3, 0.35, 0.85);
    else b.blok(mat(c, rot), [3 + rnd() * 4, 0.3, 0.35], 0.75);
  }

  // Deeltjes: stof langs de randen dat afwaait, plus zwevend stof in de ruimte.
  const lp = b.lijnPos;
  const segs = lp.length / 6;
  const N = 22000, A = 6000, K = 7000;
  const dPos = new Float32Array((N + A + K) * 3);
  const dRand = new Float32Array((N + A + K) * 4);
  const cum = new Float64Array(segs);
  let tot = 0;
  for (let j = 0; j < segs; j++) {
    const o = j * 6;
    tot += Math.hypot(lp[o + 3] - lp[o], lp[o + 4] - lp[o + 1], lp[o + 5] - lp[o + 2]);
    cum[j] = tot;
  }
  const kies = (x: number) => {
    let lo = 0, hi = segs - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < x) lo = m + 1; else hi = m; }
    return lo;
  };
  for (let i = 0; i < N + A + K; i++) {
    if (i >= N + A) {
      // Stof dat in het licht van de kamers hangt.
      const kamer = Math.floor(rnd() * AANTAL_KAMERS), a = rnd() * Math.PI * 2, r = 1 + Math.sqrt(rnd()) * 8;
      dPos.set([Math.sin(a) * r, kamerY(kamer) - 0.3 + rnd() * 7.5, Math.cos(a) * r], i * 3);
      dRand.set([rnd(), rnd(), rnd(), -1], i * 4);
    } else if (i < N) {
      const o = kies(rnd() * tot) * 6, t = rnd();
      for (let c = 0; c < 3; c++) dPos[i * 3 + c] = lp[o + c] + (lp[o + 3 + c] - lp[o + c]) * t + sp(0.08);
      dRand.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    } else {
      const a = rnd() * Math.PI * 2, r = 4 + Math.pow(rnd(), 0.6) * 40;
      dPos.set([Math.sin(a) * r, 22 - rnd() * 95, Math.cos(a) * r], i * 3);
      dRand.set([rnd(), rnd(), rnd(), -1], i * 4);
    }
  }

  if (hogeWanden) {
    // Kopie van het bovenste deel van beide wanden, er bovenop gezet. Pas hier, zodat de toevalsgetallen gelijk blijven.
    const OP = 59, VAN = -20;
    const vrijVanMolen = (x: number, y: number, z: number) => Math.hypot(x - molen.pos[0], z - molen.pos[2]) > 16 || y > -6;
    const kopie = (van: number, tot: number, midden: number[], drie: number[][], anders: [number[], number][]) => {
      for (let i = van; i < tot; i += 3) {
        if (midden[i + 1] < VAN || !vrijVanMolen(midden[i], midden[i + 1], midden[i + 2])) continue;
        const v = i / 3;
        for (const l of drie) l.push(l[i], l[i + 1] + OP, l[i + 2]);
        for (const [l, n] of anders) for (let k = 0; k < n; k++) l.push(l[v * n + k]);
      }
    };
    kopie(wandVan.vlak, wandTot.vlak, b.midden, [b.pos, b.midden], [[b.norm, 3], [b.uv, 2], [b.helder, 1], [b.uit, 3], [b.draai, 4]]);
    kopie(wandVan.lijn, wandTot.lijn, b.lijnMidden, [b.lijnPos, b.lijnMidden], [[b.lijnAlpha, 1], [b.lijnUit, 3], [b.lijnDraai, 4]]);
    kopie(0, wandTot.licht, lichtPos, [lichtPos], [[lichtKleur, 3], [lichtRand, 1]]);
  }

  return {
    vlakPos: new Float32Array(b.pos),
    vlakNorm: new Float32Array(b.norm),
    vlakUV: new Float32Array(b.uv),
    vlakHelder: new Float32Array(b.helder),
    vlakMidden: new Float32Array(b.midden),
    vlakUit: new Float32Array(b.uit),
    vlakDraai: new Float32Array(b.draai),
    lijnPos: new Float32Array(b.lijnPos),
    lijnAlpha: new Float32Array(b.lijnAlpha),
    lijnMidden: new Float32Array(b.lijnMidden),
    lijnUit: new Float32Array(b.lijnUit),
    lijnDraai: new Float32Array(b.lijnDraai),
    deeltjesPos: dPos,
    deeltjesRand: dRand,
    lichtPos: new Float32Array(lichtPos),
    lichtKleur: new Float32Array(lichtKleur),
    lichtRand: new Float32Array(lichtRand),
    molen,
  };
}
