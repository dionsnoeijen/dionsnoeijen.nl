// Inhoud per kamer. Alleen wat vaststaat; de rest vullen we samen met Dion in.
// intro: vette openingszin; regels: alinea's; logo/video: paden onder public/. Zolang videoKlaar niet
// aan staat, toont het kader een gereserveerd videovlak. woordmerk: het logo bevat de naam en vervangt de titel.
export interface Kader { code: string; titel: string; intro?: string; regels?: string[]; logo?: string; video?: string; videoKlaar?: boolean; videoVersie?: number; woordmerk?: boolean; slides?: "ontwerp"; beeld?: string; link?: { label: string; url: string } }

export const KADERS: Kader[][] = [
  [
    {
      code: "01.A", titel: "PolySynergy", woordmerk: true, logo: "/logos/polysynergy.svg", video: "/video/polysynergy.mp4", videoKlaar: true,
      intro: "Mijn bedrijf, gespecialiseerd in AI-oplossingen die echt werken en in creatieve oplossingen voor echte problemen.",
      regels: ["PolySynergy werkt voor gerenommeerde bedrijven en heeft meer dan twintig innovatieve en complexe applicaties in beheer. En dat worden er meer."],
    },
    {
      code: "01.B", titel: "Zwaluw", logo: "/logos/zwaluw.svg", video: "/video/zwaluw.mp4", videoKlaar: true, videoVersie: 2,
      intro: "Zwaluw is AI voor tekenaars en calculators in de interieurbouw. Van een schets, foto, PDF of beschrijving maakt het een 3D-model, een werktekening en een stuklijst.",
      regels: [
        "Je beschrijft in een chat wat je wilt maken, of je geeft een tekening of foto mee. De assistent bouwt het model op uit echte onderdelen, elk met maten en materiaal. Werktekening en stuklijst komen uit datzelfde model. Daaronder draait een eigen parametrische CAD-kern op OpenCascade, die in de browser en op de server precies hetzelfde rekent.",
        "Zwaluw is voor interieurbouwers en projectinrichters: kastenwanden, keukens, balies, sporthallen en wellness. Dus voor mensen die een klantvraag moeten uitwerken voordat de opdracht binnen is.",
        "Het levert dezelfde dag een eerste uitwerking op. De stuklijst gaat als CSV naar je eigen calculatie, STEP en DXF gaan naar je CAD-pakket, en er is een beeld voor de klant. De controle op maten, verbindingen en belastbaarheid blijft bij de vakman, en je prijzen blijven leidend. Zwaluw is nog in ontwikkeling.",
      ],
    },
    {
      code: "01.C", titel: "CommonAI", woordmerk: true, logo: "/logos/commonai.svg", video: "/video/commonai.mp4", videoKlaar: true,
      intro: "CommonAI is een orchestrator voor AI-agents. Je bouwt er een bedrijfsproces mee als een visuele flow en je ziet precies wat je AI doet en waarom.",
      regels: [
        "Het begon vóór de AI-golf als no-code editor voor back-end logica. Toen in 2025 programmeren fundamenteel veranderde, zag ik weinig meer in visueel programmeren en heb ik het een jaar laten liggen. Eén ding bleef overeind: wie AI een proces laat uitvoeren, wil kunnen zien welke stappen er gebeuren, met welke data en hoe alles met elkaar verbonden is.",
        "Daar is CommonAI nu voor. Je beschrijft in een gesprek wat je wilt en een assistent bouwt de flow live met je mee in de editor. Elke node, elke verbinding en elke run blijft zichtbaar en aanpasbaar. Je krijgt dus geen black box, maar een schema dat je kunt lezen en waar je zelf aan kunt sleutelen.",
        "Het is bedoeld voor bedrijven die processen met AI willen automatiseren zonder de controle uit handen te geven.",
      ],
    },
  ],
  [
    {
      code: "02.A", titel: "Podcasts", beeld: "/podcast/still-neutraal.jpg",
      intro: "De Oneerlijke Voorsprong is mijn podcast: gesprekken over AI en wat je er vandaag al mee kunt.",
      regels: ["Bijvoorbeeld aflevering #003, \u201cStop met klikken: AI die je software voor je bestuurt\u201d."],
      link: { label: "KIJK OP YOUTUBE \u2192", url: "https://www.youtube.com/@deoneerlijkevoorsprong" },
    },
    {
      code: "02.B", titel: "Door de weerstand",
      intro: "Mijn boek over de overstap van developer naar AI-expert: niet omdat ik dat zo graag wilde, maar omdat het moest.",
      regels: ["Het gaat over wat die verandering met je doet, en over hoe bedrijven er zelf mee om kunnen gaan. Wil je het lezen? Vraag het me, dan krijg je het."],
      link: { label: "VRAAG HET BOEK AAN \u2192", url: "mailto:dion@polysynergy.com?subject=Door%20de%20weerstand" },
    },
    {
      code: "02.C", titel: "Ontwerper", slides: "ontwerp",
      intro: "Veel mensen kennen mij als ondernemer en ontwikkelaar. Maar ik ben nooit goed te kaderen geweest: ik ben net zo goed een ontwerper.",
      regels: ["Ik ontwerp alles zelf: de architectuur van een applicatie, de flows, de logica en de vormgeving. Van het eerste idee tot de software die mensen gebruiken."],
    },
  ],
  [
    {
      code: "03.A", titel: "Cursussen",
      intro: "Ik kom naar je bedrijf toe en we werken met jullie eigen vraagstukken, niet met voorbeelden uit een boekje.",
      regels: [
        "AI-assisted development: sneller en beter bouwen met AI naast je in de editor.",
        "AI gebruiken binnen je bedrijf: waar het werk oplevert, waar niet, en hoe je begint.",
        "AI voor creative coding: beeld, beweging en interactie maken met AI als materiaal.",
        "Een losse dag of een reeks sessies, voor developers, teams of management. Het programma stemmen we vooraf samen af.",
      ],
      link: { label: "VRAAG EEN CURSUS AAN \u2192", url: "mailto:dion@polysynergy.com?subject=Cursus" },
    },
    {
      code: "03.B", titel: "Spreken", regels: ["Nodig mij uit."],
      link: { label: "NODIG MIJ UIT \u2192", url: "mailto:dion@polysynergy.com?subject=Spreken" },
    },
  ],
];

export const kaderLijst = KADERS.flatMap((kamer, i) => kamer.map((k, j) => ({ ...k, kamer: i, j })));
