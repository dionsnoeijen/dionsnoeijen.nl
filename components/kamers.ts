// Per kamer een citaat; de bron staat erbij. Contact krijgt er ook een (CITAAT_CONTACT).
export const KAMERS = [
  { id: "maker", label: "Maker", citaat: "Men moet nog chaos in zich hebben om een dansende ster te kunnen baren.", bron: "Friedrich Nietzsche — Also sprach Zarathustra" },
  { id: "stem", label: "Stem", citaat: "De taal is het huis van het zijn.", bron: "Martin Heidegger — Brief über den Humanismus" },
  { id: "gids", label: "Gids", citaat: "Verwondering is het begin van de filosofie.", bron: "Plato — Theaetetus" },
] as const;

export const CITAAT_CONTACT = { citaat: "Alles wat voortreffelijk is, is even moeilijk als zeldzaam.", bron: "Baruch Spinoza — Ethica" };
