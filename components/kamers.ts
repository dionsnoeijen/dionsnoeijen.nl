// Per kamer een citaat; de bron staat erbij. Contact krijgt er ook een (CITAAT_CONTACT).
export const KAMERS = [
  { id: "maker", label: "Maker", citaat: "One must still have chaos in oneself to be able to give birth to a dancing star.", bron: "Friedrich Nietzsche — Thus Spoke Zarathustra" },
  { id: "stem", label: "Voice", citaat: "Language is the house of Being.", bron: "Martin Heidegger — Letter on Humanism" },
  { id: "gids", label: "Guide", citaat: "Philosophy begins in wonder.", bron: "Plato — Theaetetus" },
] as const;

export const CITAAT_CONTACT = { citaat: "All things excellent are as difficult as they are rare.", bron: "Baruch Spinoza — Ethics" };
