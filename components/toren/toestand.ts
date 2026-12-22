import type { Camera } from "three";

// Gedeelde, per frame bijgewerkte toestand. Bewust geen React-state: dit verandert 60x per seconde.
export const toren = {
  doel: 0, // scroll-positie in "stops" (0 = overzicht, 1..4 = kamers, 5 = onderaanzicht)
  u: 0, // gedempte versie daarvan
  camera: null as Camera | null,
  focus: 10,
  muis: { x: 9, y: 9 }, // cursor in schermcoördinaten (-1..1), gedempt
  klaar: false,
  // Kaders: welke onder de cursor hangt, welke open staat (index in kaderLijst), en hoe ver je erin leest.
  dag: 1, // 1 overdag, 0 's nachts (echte tijd)
  puls: 0, // verborgen glitch-uitbarsting
  kaderOnder: -1,
  contactOnder: -1,
  open: -1,
  openF: 0,
  ooitOpen: false, // zodra er een kader open is geweest, verdwijnt de hint
  lees: 0,
  leesDoel: 0,
  leesMax: 0,
  tijd: 0, // klok van de scène (seconden)
  golf0: -1, // moment waarop de golf vanaf het logo begint (zodra het laden klaar is)
  paneelH: 4.8, // hoogte van het open paneel, gemeten aan de inhoud
  naFrame: new Set<() => void>(),
};
