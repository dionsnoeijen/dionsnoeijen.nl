// Abstracte slides voor "Ontwerper": van idee via architectuur, flows, logica en vormgeving naar een
// applicatie. Eén doorlopende beweging op een canvas: zes vormen veranderen per stap van gedaante en
// plek, en per stap komt er een eigen laag overheen (verbindingen, pijlen, takken, palet, klik).

export const SLIDE_B = 1280;
export const SLIDE_H = 960;
const STAP = 4.6; // seconden per stap
const STAPPEN = ["IDEE", "ARCHITECTUUR", "FLOWS", "LOGICA", "VORMGEVING", "APPLICATIE"];
const N = 80; // punten per vorm

const GOUD = [255, 196, 92];
const PAARS = [150, 92, 255];
const WIT = [255, 255, 255];
const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a))})`;
const ruis = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const glad = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Vak = [number, number, number, number];
type Vorm = "krabbel" | "rect" | "pil" | "ruit";

// Het scherm-ontwerp (vormgeving en applicatie): binnen een scherm links, met rechts ruimte voor het palet.
const SCHERM = { x: 0.05, y: 0.06, b: 0.66, h: 0.74 };
const scherm = (x: number, y: number, b: number, h: number): Vak => [SCHERM.x + x * SCHERM.b, SCHERM.y + y * SCHERM.h, b * SCHERM.b, h * SCHERM.h];
const ONTWERP: Vak[] = [scherm(0.03, 0.04, 0.94, 0.1), scherm(0.03, 0.19, 0.22, 0.77), scherm(0.29, 0.19, 0.68, 0.36), scherm(0.29, 0.6, 0.2, 0.36), scherm(0.53, 0.6, 0.2, 0.36), scherm(0.77, 0.6, 0.2, 0.36)];

// Per stap: waar de zes vormen staan en welke gedaante ze hebben.
const INDELING: { vak: Vak[]; vorm: Vorm[] }[] = [
  { vak: Array.from({ length: 6 }, (_, k): Vak => [0.1 + ruis(k * 3.1) * 0.7, 0.08 + ruis(k * 5.7) * 0.62, 0.1 + ruis(k * 2.3) * 0.1, 0.08 + ruis(k * 7.9) * 0.08]), vorm: Array(6).fill("krabbel") },
  { vak: [[0.32, 0.08, 0.36, 0.12], [0.1, 0.34, 0.32, 0.12], [0.58, 0.34, 0.32, 0.12], [0.04, 0.6, 0.27, 0.12], [0.365, 0.6, 0.27, 0.12], [0.69, 0.6, 0.27, 0.12]], vorm: Array(6).fill("rect") },
  { vak: [[0.03, 0.36, 0.13, 0.1], [0.2, 0.2, 0.13, 0.1], [0.2, 0.52, 0.13, 0.1], [0.43, 0.36, 0.13, 0.1], [0.62, 0.36, 0.13, 0.1], [0.82, 0.36, 0.14, 0.1]], vorm: Array(6).fill("pil") },
  { vak: [[0.4, 0.04, 0.2, 0.09], [0.41, 0.2, 0.18, 0.2], [0.1, 0.48, 0.24, 0.1], [0.66, 0.48, 0.24, 0.1], [0.4, 0.68, 0.2, 0.09], [0.7, 0.04, 0.26, 0.3]], vorm: ["pil", "ruit", "rect", "rect", "pil", "rect"] },
  { vak: ONTWERP, vorm: Array(6).fill("rect") },
  { vak: ONTWERP, vorm: Array(6).fill("rect") },
];
const ARCH_LABELS = ["INTERFACE", "API", "AGENTS", "DATA", "AUTH", "QUEUE"];
const ARCH_LIJNEN = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [1, 2]];

function omtrek([x, y, b, h]: Vak, vorm: Vorm, k: number, t: number): [number, number][] {
  return Array.from({ length: N }, (_, i) => {
    const u = i / N;
    if (vorm === "krabbel") {
      const a = u * Math.PI * 2.25 + k, w = 1 + 0.18 * Math.sin(a * 3 + k * 4 + t * 0.8) + 0.08 * Math.sin(a * 7 - t);
      return [x + b / 2 + Math.cos(a) * (b / 2) * w, y + h / 2 + Math.sin(a) * (h / 2) * w];
    }
    if (vorm === "ruit") {
      const z = u * 4, s = Math.floor(z), f = z - s;
      const hoeken: [number, number][] = [[x + b / 2, y], [x + b, y + h / 2], [x + b / 2, y + h], [x, y + h / 2]];
      const [p, q] = [hoeken[s % 4], hoeken[(s + 1) % 4]];
      return [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    }
    // Rechthoek, of pil met ronde uiteinden.
    const r = vorm === "pil" ? Math.min(b, h) / 2 : 0;
    const rechtB = b - 2 * r, rechtH = h - 2 * r, boog = (Math.PI / 2) * r, tot = 2 * (rechtB + rechtH) + 4 * boog;
    let d = u * tot;
    const delen: [number, () => [number, number]][] = [
      [rechtB, () => [x + r + d, y]], [boog, () => { const a = -Math.PI / 2 + d / Math.max(r, 1e-6); return [x + b - r + Math.cos(a) * r, y + r + Math.sin(a) * r]; }],
      [rechtH, () => [x + b, y + r + d]], [boog, () => { const a = d / Math.max(r, 1e-6); return [x + b - r + Math.cos(a) * r, y + h - r + Math.sin(a) * r]; }],
      [rechtB, () => [x + b - r - d, y + h]], [boog, () => { const a = Math.PI / 2 + d / Math.max(r, 1e-6); return [x + r + Math.cos(a) * r, y + h - r + Math.sin(a) * r]; }],
      [rechtH, () => [x, y + h - r - d]], [boog, () => { const a = Math.PI + d / Math.max(r, 1e-6); return [x + r + Math.cos(a) * r, y + r + Math.sin(a) * r]; }],
    ];
    for (const [lengte, punt] of delen) { if (d <= lengte) return punt(); d -= lengte; }
    return [x, y];
  });
}

const midden = (v: Vak): [number, number] => [v[0] + v[2] / 2, v[1] + v[3] / 2];

export function tekenOntwerp(ctx: CanvasRenderingContext2D, tijd: number) {
  const W = SLIDE_B, H = SLIDE_H;
  const totaal = STAP * STAPPEN.length;
  const tt = tijd % totaal;
  const s = Math.floor(tt / STAP), p = (tt % STAP) / STAP;
  const vorige = (s + STAPPEN.length - 1) % STAPPEN.length;
  const m = glad(0, 0.3, p); // hoe ver de vormen al naar deze stap zijn
  const laag = glad(0.25, 0.42, p) * (1 - glad(0.9, 1, p)); // zichtbaarheid van de laag van deze stap

  ctx.fillStyle = "#05060a";
  ctx.fillRect(0, 0, W, H);
  const X = (v: number) => v * W, Y = (v: number) => v * H;

  // Achtergrondraster: zacht, sterker in architectuur en vormgeving.
  const rasterSterk = s === 1 || s === 4 ? laag : 0.25;
  ctx.lineWidth = 1;
  ctx.strokeStyle = rgba(WIT, 0.05 + 0.06 * rasterSterk);
  for (let x = 0; x <= 32; x++) { ctx.beginPath(); ctx.moveTo(X(x / 32), 0); ctx.lineTo(X(x / 32), Y(0.86)); ctx.stroke(); }
  for (let y = 0; y <= 22; y++) { ctx.beginPath(); ctx.moveTo(0, Y((y / 22) * 0.86)); ctx.lineTo(W, Y((y / 22) * 0.86)); ctx.stroke(); }

  const nu = INDELING[s], was = INDELING[vorige];
  const vakken = nu.vak.map((v, k): Vak => {
    const w = glad(k * 0.04, 0.75 + k * 0.04, m);
    return [0, 1, 2, 3].map((i) => was.vak[k][i] + (nu.vak[k][i] - was.vak[k][i]) * w) as Vak;
  });

  // Lagen onder de vormen.
  if (s === 0) {
    // Idee: een gedachtenkaart van stippellijnen en vonkjes.
    ctx.setLineDash([5, 9]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = rgba(GOUD, 0.5 * laag);
    for (let k = 1; k < 6; k++) {
      const [ax, ay] = midden(vakken[k - 1]), [bx, by] = midden(vakken[k]);
      ctx.beginPath(); ctx.moveTo(X(ax), Y(ay)); ctx.quadraticCurveTo(X((ax + bx) / 2), Y((ay + by) / 2 - 0.1), X(bx), Y(by)); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (let i = 0; i < 40; i++) {
      const g = 2 + 2 * Math.sin(tijd * 2 + i);
      ctx.fillStyle = rgba(i % 3 ? GOUD : PAARS, 0.6 * laag);
      ctx.fillRect(X(ruis(i * 9.1)), Y(ruis(i * 4.3) * 0.84), g, g);
    }
  }
  if (s === 1) {
    // Architectuur: verbindingen met datapakketjes die eroverheen lopen.
    ctx.lineWidth = 2;
    for (const [a, b] of ARCH_LIJNEN) {
      const [ax, ay] = midden(vakken[a]), [bx, by] = midden(vakken[b]);
      ctx.strokeStyle = rgba(PAARS, 0.7 * laag);
      ctx.beginPath(); ctx.moveTo(X(ax), Y(ay)); ctx.lineTo(X(bx), Y(by)); ctx.stroke();
      const f = (tijd * 0.6 + a * 0.3 + b * 0.17) % 1;
      ctx.fillStyle = rgba(GOUD, laag);
      ctx.fillRect(X(ax + (bx - ax) * f) - 4, Y(ay + (by - ay) * f) - 4, 8, 8);
    }
  }
  if (s === 2) {
    // Flows: pijlen van stap naar stap, met een stip die de route loopt.
    const route = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5]];
    ctx.lineWidth = 2.5;
    route.forEach(([a, b], i) => {
      const [ax, ay] = [vakken[a][0] + vakken[a][2], vakken[a][1] + vakken[a][3] / 2], [bx, by] = [vakken[b][0], vakken[b][1] + vakken[b][3] / 2];
      ctx.strokeStyle = rgba(WIT, 0.55 * laag);
      ctx.beginPath(); ctx.moveTo(X(ax), Y(ay)); ctx.bezierCurveTo(X((ax + bx) / 2), Y(ay), X((ax + bx) / 2), Y(by), X(bx), Y(by)); ctx.stroke();
      ctx.fillStyle = rgba(WIT, 0.7 * laag);
      ctx.beginPath(); ctx.moveTo(X(bx), Y(by)); ctx.lineTo(X(bx) - 12, Y(by) - 7); ctx.lineTo(X(bx) - 12, Y(by) + 7); ctx.fill();
      const f = (tijd * 0.5 - i * 0.18 + 10) % 1;
      const fx = ax + (bx - ax) * f, fy = ay + (by - ay) * glad(0, 1, f);
      ctx.fillStyle = rgba(GOUD, laag);
      ctx.beginPath(); ctx.arc(X(fx), Y(fy), 6, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (s === 3) {
    // Logica: takken uit de beslissing en code die zich uitschrijft in het paneel rechtsboven.
    const tak = (a: number, b: number, label: string) => {
      const [ax, ay] = midden(vakken[a]), [bx, by] = midden(vakken[b]);
      ctx.strokeStyle = rgba(GOUD, 0.75 * laag);
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(X(ax), Y(ay)); ctx.lineTo(X(bx), Y(ay)); ctx.lineTo(X(bx), Y(by)); ctx.stroke();
      if (label) { ctx.fillStyle = rgba(GOUD, 0.9 * laag); ctx.font = "600 22px ui-monospace, monospace"; ctx.fillText(label, X((ax + bx) / 2) - 16, Y(ay) - 12); }
    };
    tak(0, 1, ""); tak(1, 2, "JA"); tak(1, 3, "NEE"); tak(2, 4, ""); tak(3, 4, "");
    const [px, py, pb] = vakken[5];
    const regels = Math.floor(glad(0.3, 0.85, p) * 9);
    for (let r = 0; r < regels; r++) {
      const inspring = [0, 1, 2, 2, 1, 2, 2, 1, 0][r];
      ctx.fillStyle = rgba(r % 4 === 0 ? PAARS : WIT, (r % 4 === 0 ? 0.9 : 0.4) * laag);
      ctx.fillRect(X(px + 0.02 + inspring * 0.02), Y(py + 0.035 + r * 0.028), X(pb * (0.3 + 0.45 * ruis(r + 3))), 8);
    }
  }
  if (s === 4) {
    // Vormgeving: palet, letter en spatiëring naast het scherm.
    const kleuren = ["#05060a", "#1e1e2e", "#965cff", "#ffc45c", "#ffffff"];
    kleuren.forEach((c, i) => {
      const a = glad(0.3 + i * 0.06, 0.5 + i * 0.06, p) * laag;
      ctx.globalAlpha = a;
      ctx.fillStyle = c;
      ctx.fillRect(X(0.76), Y(0.08 + i * 0.075), X(0.07), Y(0.055));
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.strokeRect(X(0.76), Y(0.08 + i * 0.075), X(0.07), Y(0.055));
      ctx.fillStyle = "rgba(255,255,255,0.6)";
      ctx.font = "500 18px ui-monospace, monospace";
      ctx.fillText(c.toUpperCase(), X(0.85), Y(0.115 + i * 0.075));
    });
    ctx.globalAlpha = glad(0.5, 0.7, p) * laag;
    ctx.fillStyle = "#ffffff";
    ctx.font = "300 120px Geist, system-ui, sans-serif";
    ctx.fillText("Aa", X(0.76), Y(0.62));
    ctx.font = "500 18px ui-monospace, monospace";
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillText("8 · 16 · 24 · 48", X(0.76), Y(0.7));
    ctx.globalAlpha = 1;
  }

  // De zes vormen.
  const vulling = s === 5 ? glad(0.15, 0.4, p) * (1 - glad(0.9, 1, p)) : 0;
  vakken.forEach((v, k) => {
    const [x0, y0, b, h] = [X(v[0]), Y(v[1]), X(v[2]), Y(v[3])];
    const nuPts = omtrek(v, nu.vorm[k], k, tijd);
    const w = glad(k * 0.04, 0.75 + k * 0.04, m);
    // Van oude gedaante naar nieuwe: punten schuiven over, terwijl het vak al verplaatst.
    const oud = omtrek(v, was.vorm[k], k, tijd);
    const pts = nuPts.map((q, i) => [oud[i][0] + (q[0] - oud[i][0]) * w, oud[i][1] + (q[1] - oud[i][1]) * w]);

    if (vulling > 0.01) {
      const vk = glad(k * 0.08, 0.5 + k * 0.08, vulling), held = k === 2;
      const g = ctx.createLinearGradient(x0, y0, x0 + b, y0 + h);
      g.addColorStop(0, rgba(held ? PAARS : [30, 30, 46], (held ? 0.6 : 0.95) * vk));
      g.addColorStop(1, rgba(held ? GOUD : [18, 18, 28], (held ? 0.5 : 0.95) * vk));
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0, b, h);
      ctx.fillStyle = rgba(WIT, 0.22 * vk);
      if (k >= 3) for (let l = 0; l < 3; l++) ctx.fillRect(x0 + 14, y0 + 20 + l * 18, (b - 28) * (l === 2 ? 0.5 : 0.85), 7);
      if (k === 1) for (let l = 0; l < 7; l++) ctx.fillRect(x0 + 14, y0 + 22 + l * 30, (b - 28) * (0.5 + 0.3 * ruis(l)), 8);
      if (k === 0) { ctx.fillRect(x0 + 14, y0 + h / 2 - 5, 80, 10); for (let l = 0; l < 3; l++) ctx.fillRect(x0 + b - 70 - l * 64, y0 + h / 2 - 4, 46, 8); }
      if (held) {
        ctx.fillStyle = rgba(WIT, 0.8 * vk); ctx.fillRect(x0 + 28, y0 + 34, b * 0.42, 18);
        ctx.fillStyle = rgba(WIT, 0.3 * vk); ctx.fillRect(x0 + 28, y0 + 66, b * 0.3, 10);
        ctx.fillStyle = rgba(GOUD, vk); ctx.fillRect(x0 + 28, y0 + h - 56, 120, 30);
      }
    }

    ctx.beginPath();
    pts.forEach(([px, py], i) => (i ? ctx.lineTo(X(px), Y(py)) : ctx.moveTo(X(px), Y(py))));
    ctx.closePath();
    if (s === 1 || s === 2 || s === 3) { ctx.fillStyle = "rgba(10,10,18,0.9)"; ctx.fill(); }
    ctx.lineWidth = 3;
    ctx.strokeStyle = rgba(s === 0 ? GOUD : s === 3 && k === 1 ? GOUD : WIT, 0.95 - vulling * 0.5);
    ctx.stroke();

    // Namen in de architectuur, maten in de vormgeving.
    if (s === 1 && laag > 0.01) {
      ctx.fillStyle = rgba(WIT, 0.85 * laag);
      ctx.font = "600 20px ui-monospace, monospace";
      const tw = ctx.measureText(ARCH_LABELS[k]).width;
      ctx.fillText(ARCH_LABELS[k], x0 + b / 2 - tw / 2, y0 + h / 2 + 7);
    }
    if (s === 4 && (k === 2 || k === 3) && laag > 0.01) {
      ctx.strokeStyle = rgba(PAARS, 0.9 * laag);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0 - 12); ctx.lineTo(x0 + b, y0 - 12);
      ctx.moveTo(x0, y0 - 18); ctx.lineTo(x0, y0 - 6);
      ctx.moveTo(x0 + b, y0 - 18); ctx.lineTo(x0 + b, y0 - 6);
      ctx.stroke();
    }
  });

  // Applicatie: een cursor die op de knop klikt.
  if (s === 5 && vulling > 0.6) {
    const v = vakken[2];
    const kx = X(v[0]) + 88, ky = Y(v[1] + v[3]) - 41;
    const c = glad(0.42, 0.55, p), klik = glad(0.56, 0.66, p);
    const cx = kx + (1 - c) * 260, cy = ky + (1 - c) * 150;
    if (klik > 0 && klik < 1) { ctx.strokeStyle = rgba(GOUD, 1 - klik); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(kx, ky, 12 + klik * 80, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 16, cy + 38); ctx.lineTo(cx + 21, cy + 21); ctx.lineTo(cx + 38, cy + 16); ctx.closePath(); ctx.fill();
  }

  // Onderaan de zes stappen.
  ctx.font = "500 21px ui-monospace, monospace";
  ctx.textBaseline = "middle";
  STAPPEN.forEach((naam, i) => {
    const x = W * (0.03 + i * 0.163), y = H * 0.92, aan = i === s;
    ctx.fillStyle = aan ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.3)";
    ctx.fillText(`0${i + 1} ${naam}`, x, y);
    ctx.fillStyle = aan ? rgba(GOUD, 0.9) : "rgba(255,255,255,0.12)";
    ctx.fillRect(x, y + 20, aan ? 40 + 140 * p : 30, 2);
  });
  ctx.textBaseline = "alphabetic";
}
