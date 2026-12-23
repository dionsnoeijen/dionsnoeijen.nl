"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { KAMER_HOEKEN, kamerY, LOSSE_VLOER, TRAP_DRAAI, TRAP_STAP, TRAP_Y0, trapHoek, vloerHoogte } from "./geometrie";
import { GAAS_HEX } from "./kleuren";
import { toren } from "./toestand";
import { geluid } from "./geluid";
import { uitVoor } from "./uit";

// Een kat die over de wenteltrap meeloopt naar de kamer waar je bent, en daar rondscharrelt.

type V3 = [number, number, number];
const RING = 2.8; // looppad rond het trapgat
const TRAP_R = 1.5;
const OP_TREDE = 0.04;

const punt = (hoek: number, r: number, y: number, opzij = 0): V3 => [
  Math.sin(hoek) * r + Math.cos(hoek) * opzij, y, Math.cos(hoek) * r - Math.sin(hoek) * opzij,
];
const hoekVan = (x: number, z: number) => Math.atan2(x, z);

const kortste = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const rnd = Math.random;

// Plekken om op te springen, per kamer: hoek t.o.v. de kamer, aanloopstraal, doelstraal, hoogte, zijwaartse verschuiving.
interface Plek { ao: number; aanloop: number; r: number; h: number; opzij?: number }
const PLEKKEN: Plek[][] = [
  [
    { ao: Math.PI + 0.75, aanloop: 3.2, r: 4.0, h: 1.03, opzij: 0.5 },
    { ao: Math.PI - 0.8, aanloop: 3.1, r: 3.8, h: 0.81 },
  ],
  [
    { ao: -1.45, aanloop: 3.0, r: 3.75, h: 0.85, opzij: 0.55 },
  ],
  [
    { ao: -1.4, aanloop: RING, r: 3.15, h: 0.23 },
  ],
];

export type Modus = "staan" | "loop" | "ren" | "zit" | "sprong";
interface Actie {
  soort: "boog" | "naar" | "sprong" | "zit" | "trap" | "uittrap" | "intrap";
  hoek?: number; r?: number; p?: V3; v?: number; duur?: number;
  // ingevuld bij de start
  t?: number; van?: V3; boogVan?: number;
}

// De toestand van de kat leeft buiten React: hij verandert elk frame.
export const nieuweKat = () => ({
  pos: new THREE.Vector3(...punt(KAMER_HOEKEN[0] - 0.25, 3.8, kamerY(0))),
  kop: 0,
  kamer: 0,
  opTrap: false,
  netBinnen: false, // net van de trap: eerst naar voren lopen
  modus: "zit" as Modus,
  wachtrij: [] as Actie[],
  nu: { soort: "zit", duur: 5 } as Actie | null,
  fase: 0,
  zitF: 1,
  sprongF: 0,
  snelheid: 0, // huidige snelheid in m/s, loopt geleidelijk op en af
  doel: 0,
  trapY: 0, // doorlopende hoogte op de trap; de kat zelf stapt van tree naar tree
  helling: 0, // -1 omhoog, 1 omlaag
  hellingF: 0,
});
export type KatToestand = ReturnType<typeof nieuweKat>;
const kat = nieuweKat();

// De kamer waar de kat heen wil. Hij vertrekt zodra je begint te scrollen, niet pas halverwege.
function doelKamer() {
  const d = toren.doel, c = kat.doel + 1;
  if (d > c + 0.15) kat.doel = Math.min(2, Math.ceil(d) - 1);
  else if (d < c - 0.15) kat.doel = Math.max(0, Math.floor(d) - 1);
  return kat.doel;
}

const LOOP = 0.85, REN = 2.4, TRAP_REN = 6; // maximale snelheden, m/s
const OPTREK = 2.2, REM = 3.5; // m/s²
// Snelheid bijsturen richting v, en op tijd afremmen voor een doel op afstand rest.
function versnel(v: number, rest: number, dt: number) {
  const max = Math.min(v, Math.sqrt(2 * REM * Math.max(rest, 0)) + 0.15);
  kat.snelheid += Math.sign(max - kat.snelheid) * Math.min(Math.abs(max - kat.snelheid), (max > kat.snelheid ? OPTREK : REM) * dt);
  return kat.snelheid * dt;
}

function planNaarKamer(van: number): Actie[] {
  const y = kamerY(van);
  const plan: Actie[] = [];
  if (kat.pos.y > y + 0.05) {
    // Eerst van het meubel af.
    const h = hoekVan(kat.pos.x, kat.pos.z);
    plan.push({ soort: "sprong", p: punt(h, RING + 0.3, y) });
  }
  if (Math.hypot(kat.pos.x, kat.pos.z) > RING + 0.15) plan.push({ soort: "naar", p: punt(hoekVan(kat.pos.x, kat.pos.z), RING, y), v: REN });
  plan.push({ soort: "boog", hoek: trapHoek(y), r: RING, v: REN });
  plan.push({ soort: "intrap" }, { soort: "trap" }, { soort: "uittrap" });
  return plan;
}

// Vanuit de kamer eerst recht naar het looppad rond het trapgat.
function naarRing(): Actie[] {
  if (Math.hypot(kat.pos.x, kat.pos.z) < RING + 0.15) return [];
  return [{ soort: "naar", p: punt(hoekVan(kat.pos.x, kat.pos.z), RING, kat.pos.y), v: LOOP }];
}

function planRondscharrelen(k: number): Actie[] {
  const y = kamerY(k), hk = KAMER_HOEKEN[k];
  const kans = rnd();
  if (kans < 0.6) {
    // Rondlopen, vooral in het voorste deel van de kamer waar je hem ziet.
    const ao = hk + (rnd() - 0.5) * 1.6, r = 3.0 + rnd() * 2.0;
    const plan: Actie[] = [];
    if (Math.hypot(kat.pos.x, kat.pos.z) < 2.9) plan.push({ soort: "boog", hoek: ao, r: RING, v: LOOP });
    plan.push({ soort: "naar", p: punt(ao, r, y), v: LOOP }, { soort: "zit", duur: 1.5 + rnd() * 4 });
    return plan;
  }
  if (kans < 0.8) {
    if (k === 2 && rnd() < 0.6) {
      // De tribune op, tree voor tree, en weer af.
      const ao = hk + Math.PI + (rnd() - 0.5) * 1.8;
      const plan: Actie[] = [...naarRing(), { soort: "boog", hoek: ao, r: RING, v: LOOP }];
      const top = 1 + Math.floor(rnd() * 4);
      for (let t = 0; t < top; t++) plan.push({ soort: "sprong", p: punt(ao, 3.3 + t * 0.6, y + 0.28 * (t + 1)) }, { soort: "zit", duur: 0.15 });
      plan.push({ soort: "zit", duur: 3 + rnd() * 5 });
      for (let t = top - 2; t >= 0; t--) plan.push({ soort: "sprong", p: punt(ao, 3.3 + t * 0.6, y + 0.28 * (t + 1)) });
      plan.push({ soort: "sprong", p: punt(ao, RING, y) });
      return plan;
    }
    const platen = verhoogdePlaten(k);
    if (platen.length && rnd() < 0.5) {
      const p = platen[Math.floor(rnd() * platen.length)];
      const aanloop = p.r - 1.6;
      return [
        ...naarRing(),
        { soort: "boog", hoek: p.ao, r: RING, v: LOOP },
        { soort: "naar", p: punt(p.ao, aanloop, y), v: LOOP * 0.7 },
        { soort: "zit", duur: 0.5 + rnd() * 0.5 },
        { soort: "sprong", p: opVloer(k, punt(p.ao, p.r - 0.4, y)) },
        { soort: "zit", duur: 4 + rnd() * 6 },
        { soort: "sprong", p: punt(p.ao, aanloop, y) },
      ];
    }
    const pl = PLEKKEN[k][Math.floor(rnd() * PLEKKEN[k].length)];
    const ao = hk + pl.ao;
    return [
      ...naarRing(),
      { soort: "boog", hoek: ao, r: RING, v: LOOP },
      { soort: "naar", p: punt(ao, pl.aanloop, y), v: LOOP * 0.7 },
      { soort: "zit", duur: 0.4 + rnd() * 0.6 },
      { soort: "sprong", p: punt(ao, pl.r, y + pl.h, pl.opzij ?? 0) },
      { soort: "zit", duur: 3 + rnd() * 6 },
      { soort: "sprong", p: punt(ao, pl.aanloop, y) },
      { soort: "naar", p: punt(ao, RING, y), v: LOOP * 0.7 },
    ];
  }
  return [{ soort: "zit", duur: 2 + rnd() * 5 }];
}

function trapPunt(y: number): V3 {
  return punt(trapHoek(y), TRAP_R, y + OP_TREDE);
}

// Buiten beeld boven of onder de camera (in een kamer kijk je ruwweg 4,5 m omhoog en 6,3 m omlaag).
function buitenBeeld(y: number) {
  if (!toren.camera) return false;
  const d = y - toren.camera.position.y;
  return d > 4.9 || d < -6.3;
}

// De bezoeker is sneller beneden dan de kat. Ziet niemand hem, dan slaat hij het lange stuk trap over
// en komt net buiten beeld de trap van de nieuwe kamer op, zodat je hem ziet binnenrennen.
function kortAf(doelY: number) {
  if (kat.nu?.soort === "sprong") return;
  const start = doelY + (kat.pos.y > doelY ? 7.3 : -5);
  if (Math.abs(kat.pos.y - doelY) < Math.abs(start - doelY) + 1 || !buitenBeeld(kat.pos.y) || !buitenBeeld(start)) return;
  kat.pos.set(...trapPunt(start));
  kat.opTrap = true;
  kat.snelheid = TRAP_REN * 0.6;
  kat.nu = null;
  kat.wachtrij = [{ soort: "trap" }, { soort: "uittrap" }];
}

// Net binnen: meteen naar voren, waar je hem ziet, en daar even gaan zitten.
function planAankomst(k: number): Actie[] {
  const ao = KAMER_HOEKEN[k] + (rnd() - 0.5) * 0.7;
  return [
    { soort: "boog", hoek: ao, r: RING, v: REN },
    { soort: "naar", p: punt(ao, 3.6 + rnd() * 0.8, kamerY(k)), v: LOOP * 1.4 },
    { soort: "zit", duur: 4 + rnd() * 3 },
  ];
}

const _a = new THREE.Vector3();

// Op de vloer blijven: losse tegels en platen stapt hij op in plaats van erdoorheen te lopen.
function volgVloer(dt: number) {
  const doel = vloerHoogte(kat.kamer, kat.pos.x, kat.pos.z);
  kat.pos.y += (doel - kat.pos.y) * Math.min(1, dt * 14);
}

const opVloer = (k: number, p: V3): V3 => [p[0], vloerHoogte(k, p[0], p[2]), p[2]];

// Een losse vloerplaat die duidelijk boven de vloer uitsteekt: een plek om op te springen.
function verhoogdePlaten(k: number) {
  const y0 = kamerY(k);
  return LOSSE_VLOER.filter((s) => s.kamer === k && s.top < -0.01).map((s) => {
    const c = new THREE.Vector3(0, s.top, 0).applyMatrix4(s.m);
    return { ao: hoekVan(c.x, c.z), r: Math.hypot(c.x, c.z), h: c.y - y0 };
  }).filter((p) => p.h > 0.2);
}

// Eén stap van de actie; geeft true als hij klaar is.
function voerUit(a: Actie, dt: number): boolean {
  const doelY = kamerY(doelKamer());
  if (a.t === undefined) {
    a.t = 0;
    a.van = [kat.pos.x, kat.pos.y, kat.pos.z];
    a.boogVan = hoekVan(kat.pos.x, kat.pos.z);
    if (a.soort === "intrap") { a.soort = "sprong"; a.p = trapPunt(kat.pos.y); kat.opTrap = true; }
    if (a.soort === "uittrap") { a.soort = "sprong"; a.p = punt(trapHoek(doelY), RING, doelY); }
    if (a.soort === "sprong") {
      const [x, y, z] = a.p!;
      a.duur = 0.38 + Math.min(0.35, Math.hypot(x - kat.pos.x, z - kat.pos.z) * 0.12 + Math.abs(y - kat.pos.y) * 0.15);
    }
  }
  a.t += dt;
  switch (a.soort) {
    case "boog": {
      const r = a.r!, y = kat.pos.y;
      const rest = kortste(hoekVan(kat.pos.x, kat.pos.z), a.hoek!);
      const stap = versnel(a.v!, Math.abs(rest) * r, dt) / r;
      const h = hoekVan(kat.pos.x, kat.pos.z) + Math.sign(rest) * Math.min(Math.abs(rest), stap);
      // Ook naar de ringstraal toe bewegen als hij er niet precies op zit.
      const huidigR = Math.hypot(kat.pos.x, kat.pos.z);
      const nr = huidigR + (r - huidigR) * Math.min(1, dt * 3);
      kat.pos.set(...punt(h, nr, y));
      volgVloer(dt);
      kat.kop = h + Math.sign(rest) * Math.PI / 2;
      kat.modus = kat.snelheid > 1.3 ? "ren" : "loop";
      return Math.abs(rest) < 0.004 && Math.abs(r - huidigR) < 0.02;
    }
    case "naar": {
      _a.set(...a.p!).sub(kat.pos);
      const l = Math.hypot(_a.x, _a.z);
      const stap = versnel(a.v!, l, dt);
      if (l > 1e-3) kat.kop = Math.atan2(_a.x, _a.z);
      _a.y = 0;
      kat.pos.addScaledVector(_a, Math.min(1, stap / Math.max(l, 1e-4)));
      volgVloer(dt);
      kat.modus = kat.snelheid > 1.3 ? "ren" : "loop";
      return l < 0.01;
    }
    case "sprong": {
      const f = Math.min(1, a.t / a.duur!);
      const [x0, y0, z0] = a.van!, [x1, y1, z1] = a.p!;
      const boog = 0.25 + Math.max(0, y1 - y0) * 0.5;
      kat.pos.set(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f + Math.sin(f * Math.PI) * boog, z0 + (z1 - z0) * f);
      if (Math.hypot(x1 - x0, z1 - z0) > 0.05) kat.kop = Math.atan2(x1 - x0, z1 - z0);
      kat.modus = "sprong";
      kat.sprongF = f;
      kat.snelheid = 0;
      if (f >= 1 && kat.opTrap && Math.hypot(x1, z1) > TRAP_R + 0.5) {
        kat.opTrap = false;
        // De verdieping waar hij werkelijk landt; is het doel intussen veranderd, dan neemt hij opnieuw de trap.
        kat.kamer = Math.min(2, Math.max(0, Math.round(-y1 / 14)));
        kat.netBinnen = true;
      }
      return f >= 1;
    }
    case "trap": {
      // Over de treden naar de verdieping van de doelkamer; die kan onderweg nog veranderen.
      // Langs de wenteling is de weg ruim twee keer zo lang als het hoogteverschil.
      if (a.t === dt) kat.trapY = kat.pos.y - OP_TREDE;
      const dy = doelY - kat.trapY;
      const per = Math.hypot(TRAP_R * (TRAP_DRAAI / TRAP_STAP), 1);
      const stap = versnel(TRAP_REN, Math.abs(dy) * per, dt) / per;
      kat.trapY += Math.sign(dy) * Math.min(Math.abs(dy), stap);
      // Van tree naar tree: even staan, dan afstappen naar de volgende.
      const q = (TRAP_Y0 - kat.trapY) / TRAP_STAP, k = Math.floor(q), f = q - k;
      const g = f * f * (3 - 2 * f), hop = Math.sin(Math.PI * g) * 0.05;
      const yTree = TRAP_Y0 - (k + Math.min(1, Math.max(0, (g - 0.3) / 0.6))) * TRAP_STAP;
      const vorig = kat.pos.clone();
      const [x, y, z] = trapPunt(yTree);
      kat.pos.set(x, y + hop, z);
      _a.copy(kat.pos).sub(vorig);
      if (_a.x * _a.x + _a.z * _a.z > 1e-10) kat.kop = Math.atan2(_a.x, _a.z);
      kat.helling = -Math.sign(dy);
      kat.modus = kat.snelheid > 1.3 ? "ren" : "loop";
      if (Math.abs(dy) < 0.002) { kat.helling = 0; return true; }
      return false;
    }
    case "zit": {
      kat.modus = "zit";
      kat.snelheid = 0;
      return a.t >= a.duur!;
    }
  }
  return true;
}

function denk(dt: number) {
  const doel = doelKamer();
  const onderweg = kat.opTrap || kat.wachtrij.some((a) => a.soort === "trap" || a.soort === "intrap");
  if (doel !== kat.kamer && !onderweg && kat.nu?.soort !== "sprong") {
    kat.nu = null;
    kat.wachtrij = planNaarKamer(kat.kamer);
  }
  if (doel !== kat.kamer) kortAf(kamerY(doel));
  if (!kat.nu) {
    if (kat.wachtrij.length === 0) {
      kat.wachtrij = kat.netBinnen ? planAankomst(kat.kamer) : planRondscharrelen(kat.kamer);
      kat.netBinnen = false;
    }
    kat.nu = kat.wachtrij.shift()!;
  }
  if (voerUit(kat.nu, dt)) kat.nu = null;
}

// ——— Het lichaam ———
// Zwarte blokjes met witte randen, in de stijl van de toren; gelede poten voor een katachtige gang.

interface Poot { schouder: THREE.Group; knie: THREE.Group; fase: number }
export interface Delen {
  wortel: THREE.Group; lijf: THREE.Group; borst: THREE.Group; kop: THREE.Group;
  voor: Poot[]; achter: Poot[]; staart: THREE.Group[];
}

export function bouwKat(): Delen {
  const vul = new THREE.MeshBasicMaterial({ color: 0x050506, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const lijn = new THREE.LineBasicMaterial({ color: GAAS_HEX, transparent: true, opacity: 0.9 });
  const oogMat = new THREE.MeshBasicMaterial({ color: 0xffd36a });
  const kubus = new THREE.BoxGeometry(1, 1, 1);
  const kubusRand = new THREE.EdgesGeometry(kubus);
  const piramide = new THREE.ConeGeometry(0.5, 1, 4);
  const piramideRand = new THREE.EdgesGeometry(piramide);
  // Een blokje met witte randen; maat in meters, positie t.o.v. de ouder.
  const blok = (maat: V3, pos: V3, ouder: THREE.Object3D, rot: V3 = [0, 0, 0], geo: THREE.BufferGeometry = kubus, rand: THREE.BufferGeometry = kubusRand) => {
    const m = new THREE.Mesh(geo, vul);
    m.scale.set(...maat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.add(new THREE.LineSegments(rand, lijn));
    ouder.add(m);
    return m;
  };

  const wortel = new THREE.Group();
  wortel.scale.setScalar(1.5);
  // Het lijf draait om de heupen, zodat de kat kan gaan zitten.
  const lijf = new THREE.Group();
  wortel.add(lijf);
  blok([0.11, 0.11, 0.13], [0, 0.005, -0.01], lijf);
  blok([0.095, 0.09, 0.16], [0, 0.0, 0.11], lijf);
  const borst = new THREE.Group();
  borst.position.set(0, 0.012, 0.21);
  lijf.add(borst);
  blok([0.105, 0.12, 0.11], [0, 0, 0], borst);
  // Hals en kop.
  blok([0.065, 0.075, 0.07], [0, 0.065, 0.055], borst, [-0.5, 0, 0]);
  const kop = new THREE.Group();
  kop.position.set(0, 0.105, 0.105);
  borst.add(kop);
  blok([0.105, 0.085, 0.09], [0, 0, 0], kop);
  blok([0.055, 0.035, 0.04], [0, -0.018, 0.06], kop);
  for (const x of [-1, 1]) {
    blok([0.05, 0.065, 0.04], [x * 0.032, 0.07, -0.01], kop, [0, Math.PI / 4, -x * 0.25], piramide, piramideRand);
    const oog = new THREE.Mesh(kubus, oogMat);
    oog.scale.set(0.02, 0.013, 0.006);
    oog.position.set(x * 0.024, 0.012, 0.046);
    kop.add(oog);
  }
  // Poten in drie delen: boven, onder en het pootje.
  const poot = (x: number, z: number, fase: number, achter: boolean) => {
    const schouder = new THREE.Group();
    schouder.position.set(x, -0.02, z);
    lijf.add(schouder);
    blok([achter ? 0.05 : 0.042, 0.1, achter ? 0.06 : 0.045], [0, -0.045, 0], schouder);
    const knie = new THREE.Group();
    knie.position.set(0, -0.095, 0);
    schouder.add(knie);
    blok([0.032, 0.085, 0.034], [0, -0.042, 0], knie);
    blok([0.04, 0.02, 0.05], [0, -0.088, 0.008], knie);
    return { schouder, knie, fase };
  };
  const voor = [poot(-0.035, 0.22, 0.25, false), poot(0.035, 0.22, 0.75, false)];
  const achter = [poot(-0.04, 0.0, 0.0, true), poot(0.04, 0.0, 0.5, true)];
  const staart: THREE.Group[] = [];
  let ouder: THREE.Object3D = lijf;
  let p: V3 = [0, 0.03, -0.075];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    g.position.set(...p);
    const d = 0.026 - i * 0.0013;
    blok([d, d, 0.042], [0, 0, -0.02], g);
    ouder.add(g);
    staart.push(g);
    ouder = g;
    p = [0, 0, -0.04];
  }
  return { wortel, lijf, borst, kop, voor, achter, staart };
}

const meng = (a: number, b: number, f: number) => a + (b - a) * f;

// Zet de kat in zijn houding voor dit frame: zitten, lopen, rennen of springen.
export function poseer(d: Delen, k: KatToestand, t: number, dt: number, camera: THREE.Camera | null) {
    const zitDoel = k.modus === "zit" ? 1 : 0;
    k.zitF += (zitDoel - k.zitF) * Math.min(1, dt * 3);
    const z = k.zitF * k.zitF * (3 - 2 * k.zitF);
    const v = k.snelheid;
    const ren = Math.min(1, Math.max(0, (v - 1.0) / 1.0));
    // Stapfrequentie groeit minder hard dan de snelheid: bij rennen langere passen.
    k.fase += dt * (v > 0.02 ? (2.2 + v * 1.6) : 0) * Math.PI * 2 * 0.5;
    const amp = Math.min(1, v / 0.4) * meng(0.45, 0.85, ren);

    let kopDoel = k.kop;
    if (k.modus === "zit" && camera) {
      const c = camera.position;
      kopDoel = Math.atan2(c.x - k.pos.x, c.z - k.pos.z) + 0.55;
    }
    const huidig = d.wortel.rotation.y;
    d.wortel.rotation.y = huidig + kortste(huidig, kopDoel) * Math.min(1, dt * (k.modus === "zit" ? 1.5 : 7));
    d.wortel.position.copy(k.pos);

    const sprong = k.modus === "sprong" ? k.sprongF : -1;
    const lucht = sprong >= 0 ? Math.sin(sprong * Math.PI) : 0;
    const f = k.fase;
    // Lijf: zachte golf in de rug, schouders die rollen, bij zitten de heupen omlaag.
    d.lijf.position.y = meng(0.19, 0.075, z) + Math.sin(f * 2) * 0.006 * amp;
    k.hellingF += (k.helling - k.hellingF) * Math.min(1, dt * 4);
    d.lijf.rotation.x = -0.55 * z + k.hellingF * 0.32 + (sprong >= 0 ? (sprong < 0.5 ? -0.25 : 0.2) * lucht : 0) + Math.sin(f * 2 + 1) * 0.02 * amp;
    d.lijf.rotation.z = Math.sin(f) * 0.04 * amp;
    d.borst.rotation.y = Math.sin(f) * 0.06 * amp;
    // De kop blijft rustig: hij compenseert het lijf, en kijkt rond als hij zit.
    d.kop.rotation.x = -d.lijf.rotation.x * 0.8 + 0.1 + Math.sin(t * 0.6) * 0.04 * z;
    d.kop.rotation.y = -d.borst.rotation.y + Math.sin(t * 0.31) * 0.45 * z;
    d.kop.rotation.z = Math.sin(t * 0.23) * 0.12 * z;

    const pootStand = (pt: Poot, achter: boolean) => {
      const c = (f / (Math.PI * 2) + pt.fase) * Math.PI * 2;
      const zwaai = -Math.sin(c) * amp * 0.55;
      const til = Math.max(0, Math.cos(c)) * amp;
      let boven: number, onder: number;
      if (achter) {
        boven = -0.25 + zwaai - til * 0.2;
        onder = 0.45 + til * 0.7;
        boven = meng(boven, -1.25, z);
        onder = meng(onder, 2.5, z);
      } else {
        boven = zwaai;
        onder = til * 1.1;
        boven = meng(boven, 0.55, z);
        onder = meng(onder, 0, z);
      }
      if (sprong >= 0) {
        // Afzetten: alles gestrekt; landen: voorpoten vooruit.
        boven = meng(boven, achter ? 0.9 : -0.9, lucht);
        onder = meng(onder, achter ? 0.2 : 0.3, lucht);
      }
      pt.schouder.rotation.x = boven;
      pt.knie.rotation.x = onder;
    };
    d.voor.forEach((pt) => pootStand(pt, false));
    d.achter.forEach((pt) => pootStand(pt, true));

    // Staart: omhoog met een krul in het puntje bij lopen, om de pootjes gelegd bij zitten.
    for (const [i, g] of d.staart.entries()) {
      const golf = Math.sin(t * meng(1.3, 3.2, Math.min(1, v)) - i * 0.55);
      const lopen = i < 3 ? 0.42 : i > 6 ? -0.35 : 0.05;
      const zitten = i === 0 ? -0.9 : 0.04;
      g.rotation.x = meng(lopen, zitten, z) + golf * 0.05 * (1 - z);
      g.rotation.y = golf * meng(0.1, 0.05, z) + z * 0.36;
    }
}

// Voor controle in de browser.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") Object.assign(window, { __kat: kat, __toren: toren });

export default function Kat() {
  const groep = useRef<THREE.Group>(null);
  const delen = useRef<Delen | null>(null);

  useEffect(() => {
    const d = bouwKat();
    delen.current = d;
    groep.current?.add(d.wortel);
    // Grapje: klik op de kat en hij miauwt en kijkt je even aan.
    const ray = new THREE.Raycaster();
    const klik = (e: MouseEvent) => {
      if (!toren.camera || !groep.current?.visible) return;
      ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), toren.camera);
      if (ray.intersectObject(d.wortel, true).length === 0) return;
      geluid.miauw();
      if (!kat.opTrap && kat.nu?.soort !== "sprong") {
        kat.nu = { soort: "zit", duur: 3.5 };
        kat.wachtrij = [];
      }
    };
    window.addEventListener("click", klik);
    return () => { window.removeEventListener("click", klik); d.wortel.removeFromParent(); };
  }, []);

  useFrame(({ clock }, dtRuw) => {
    const d = delen.current;
    if (!d || !groep.current) return;
    const dt = Math.min(dtRuw, 0.1);
    const t = clock.getElapsedTime();
    groep.current.visible = uitVoor(toren.u) < 0.08;
    // Zolang de toren nog niet staat blijft hij vooraan zitten wachten, zodat hij er is als je binnenkomt.
    if (groep.current.visible || kat.kamer !== 0 || doelKamer() !== 0) denk(dt);

    poseer(d, kat, t, dt, toren.camera);
  });

  return <group ref={groep} />;
}
