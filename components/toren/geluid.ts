// Ambient-geluid, volledig in de browser gemaakt (Web Audio, geen bestanden):
// diepe lucht zonder toonhoogte, wind die meebeweegt met scrollen, af en toe een klokje met echo, en een miauw.

type Klank = {
  ctx: AudioContext;
  uit: GainNode;
  filter: BiquadFilterNode;
  wind: GainNode;
  windFilter: BiquadFilterNode;
  echo: GainNode;
  klokTimer: number;
};

let k: Klank | null = null;
let aan = false;
// Even stil (bijvoorbeeld terwijl er een video speelt), los van de aan/uit-keuze van de bezoeker.
let stil = false;
// Na een hot reload in dev bestaat de oude klank nog en speelt door, los van deze module (de knop leek dan
// niets te doen). Ruim die op; er klinkt altijd maar één.
const G = globalThis as unknown as { __klank?: Klank };
if (G.__klank) { window.clearTimeout(G.__klank.klokTimer); G.__klank.ctx.close().catch(() => {}); G.__klank = undefined; }

const pentatoniek = [329.63, 369.99, 440, 493.88, 554.37, 659.25];

function maak(): Klank {
  const ctx = new AudioContext();
  const uit = ctx.createGain();
  uit.gain.value = 0;
  uit.connect(ctx.destination);

  // Galm: een paar vertragingen met terugkoppeling, licht gefilterd.
  const echo = ctx.createGain();
  echo.gain.value = 0.5;
  const vertraging = ctx.createDelay(2);
  vertraging.delayTime.value = 0.42;
  const terug = ctx.createGain();
  terug.gain.value = 0.45;
  const echoFilter = ctx.createBiquadFilter();
  echoFilter.type = "lowpass";
  echoFilter.frequency.value = 2600;
  echo.connect(vertraging).connect(echoFilter).connect(terug).connect(vertraging);
  echoFilter.connect(uit);

  // Ondergrond: diepe, warme lucht (bruine ruis) die traag aanzwelt en wegzakt. Bewust zonder toonhoogte:
  // een doorlopende toon gaat na een minuut irriteren.
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 260;
  filter.Q.value = 0.3;
  filter.connect(uit);
  const diepBuf = ctx.createBuffer(1, ctx.sampleRate * 8, ctx.sampleRate);
  const dd = diepBuf.getChannelData(0);
  for (let i = 0, v = 0; i < dd.length; i++) { v = (v + 0.02 * (Math.random() * 2 - 1)) / 1.02; dd[i] = v * 3.5; }
  // Begin en eind in elkaar laten overlopen, anders tikt de lus.
  const naad = ctx.sampleRate;
  for (let i = 0; i < naad; i++) { const f = i / naad, e = dd.length - naad + i; dd[e] = dd[e] * Math.sqrt(1 - f) + dd[i] * Math.sqrt(f); }
  const diep = ctx.createBufferSource();
  diep.buffer = diepBuf;
  diep.loop = true;
  diep.loopStart = 1;
  diep.loopEnd = 8;
  const diepG = ctx.createGain();
  diepG.gain.value = 0.1;
  const zwel = ctx.createOscillator();
  zwel.frequency.value = 0.04;
  const zwelDiepte = ctx.createGain();
  zwelDiepte.gain.value = 0.05;
  zwel.connect(zwelDiepte).connect(diepG.gain);
  zwel.start();
  diep.connect(diepG).connect(filter);
  diep.start();

  // Wind: ruis door een smal bandfilter dat langzaam verschuift.
  const ruis = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = ruis.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const bron = ctx.createBufferSource();
  bron.buffer = ruis;
  bron.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 500;
  windFilter.Q.value = 1.4;
  const wind = ctx.createGain();
  wind.gain.value = 0.022;
  bron.connect(windFilter).connect(wind).connect(uit);
  bron.start();
  const vlaag = ctx.createOscillator();
  vlaag.frequency.value = 0.07;
  const vlaagDiepte = ctx.createGain();
  vlaagDiepte.gain.value = 260;
  vlaag.connect(vlaagDiepte).connect(windFilter.frequency);
  vlaag.start();

  const klank: Klank = { ctx, uit, filter, wind, windFilter, echo, klokTimer: 0 };
  const klok = () => {
    if (aan) {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = pentatoniek[Math.floor(Math.random() * pentatoniek.length)];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.014, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      o.connect(g);
      g.connect(echo);
      g.connect(uit);
      o.start(t);
      o.stop(t + 3.3);
    }
    klank.klokTimer = window.setTimeout(klok, 12000 + Math.random() * 18000);
  };
  klank.klokTimer = window.setTimeout(klok, 8000);
  return klank;
}

export const geluid = {
  get aan() { return aan; },
  // Voor controle in de browser: "running" als er echt geluid uit kan komen.
  get status() { return k ? k.ctx.state : "geen"; },
  zet(waarde: boolean) {
    aan = waarde;
    if (aan && !k) { k = maak(); G.__klank = k; }
    if (!k) return;
    if (aan) k.ctx.resume();
    const t = k.ctx.currentTime;
    k.uit.gain.cancelScheduledValues(t);
    k.uit.gain.setTargetAtTime(aan && !stil ? 0.9 : 0, t, aan && !stil ? 1.2 : 0.3);
  },
  // Site-geluid tijdelijk wegdraaien (video speelt) en daarna terug, zonder de knop te veranderen.
  stilte(waarde: boolean) {
    stil = waarde;
    if (!k) return;
    const t = k.ctx.currentTime;
    k.uit.gain.cancelScheduledValues(t);
    k.uit.gain.setTargetAtTime(aan && !stil ? 0.9 : 0, t, stil ? 0.15 : 1.0);
  },
  // Elk frame: scrollsnelheid opent de klank, een open kader dempt hem.
  stuur(snelheid: number, gedempt: number) {
    if (!k || !aan) return;
    const t = k.ctx.currentTime;
    k.filter.frequency.setTargetAtTime((260 + snelheid * 500) * (1 - gedempt * 0.55), t, 0.3);
    k.wind.gain.setTargetAtTime((0.022 + snelheid * 0.05) * (1 - gedempt * 0.7), t, 0.3);
  },
  // Het geheime akkoord: vier tonen die aanzwellen en in de echo uitklinken.
  akkoord() {
    if (!k || !aan) return;
    const { ctx } = k;
    const t = ctx.currentTime;
    [220, 261.63, 329.63, 493.88, 659.25].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i < 2 ? "triangle" : "sine";
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + i * 0.06);
      g.gain.linearRampToValueAtTime(0.05, t + i * 0.06 + 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
      o.connect(g);
      g.connect(k!.uit);
      g.connect(k!.echo);
      o.start(t + i * 0.06);
      o.stop(t + 4.6);
    });
  },
  // Een glitch: een paar korte, digitale tikjes en een flard gefilterde ruis, alsof het signaal even hapert.
  glitch(sterkte = 1) {
    if (!k || !aan || stil) return;
    const { ctx } = k;
    const t0 = ctx.currentTime;
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (0.018 + Math.random() * 0.035);
      const o = ctx.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime(180 + Math.random() * 2400, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.018 * sterkte, t + 0.002);
      g.gain.setValueAtTime(0.018 * sterkte, t + 0.012);
      g.gain.linearRampToValueAtTime(0, t + 0.016);
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 900 + Math.random() * 3000;
      f.Q.value = 2;
      o.connect(f).connect(g).connect(k.uit);
      o.start(t);
      o.stop(t + 0.02);
    }
    // Ruisflard.
    const len = Math.floor(ctx.sampleRate * 0.09);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (Math.floor(i / 220) % 2 ? 1 : 0.2);
    const bron = ctx.createBufferSource();
    bron.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2500;
    const g = ctx.createGain();
    g.gain.value = 0.012 * sterkte;
    bron.connect(hp).connect(g).connect(k.uit);
    bron.start(t0);
  },
  // Een gesynthetiseerde miauw: een zaagtand met glijdende toonhoogte door twee formantfilters.
  miauw() {
    if (!k || !aan) return;
    const { ctx } = k;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(420, t);
    o.frequency.linearRampToValueAtTime(760, t + 0.18);
    o.frequency.linearRampToValueAtTime(520, t + 0.62);
    const f1 = ctx.createBiquadFilter();
    f1.type = "bandpass";
    f1.Q.value = 6;
    f1.frequency.setValueAtTime(700, t);
    f1.frequency.linearRampToValueAtTime(1400, t + 0.2);
    f1.frequency.linearRampToValueAtTime(900, t + 0.6);
    const f2 = ctx.createBiquadFilter();
    f2.type = "bandpass";
    f2.Q.value = 8;
    f2.frequency.value = 2600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.05);
    g.gain.setValueAtTime(0.12, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(f1).connect(g);
    o.connect(f2).connect(g);
    g.connect(k.uit);
    g.connect(k.echo);
    o.start(t);
    o.stop(t + 0.75);
  },
};

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { __geluid?: typeof geluid }).__geluid = geluid;
