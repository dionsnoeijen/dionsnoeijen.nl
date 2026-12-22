import type { Tekening } from "./KaderTekening";

// Inhoud per kamer. Alleen wat vaststaat; de rest vullen we samen met Dion in.
// intro: vette openingszin; regels: alinea's; logo/video: paden onder public/. Zolang videoKlaar niet
// aan staat, toont het kader een gereserveerd videovlak. tekening: lijntekening op het gesloten kader. woordmerk: het logo bevat de naam en vervangt de titel.
export interface Kader { code: string; titel: string; intro?: string; regels?: string[]; logo?: string; video?: string; videoKlaar?: boolean; videoVersie?: number; woordmerk?: boolean; slides?: "ontwerp"; beeld?: string; tekening?: Tekening; link?: { label: string; url: string } }

export const KADERS: Kader[][] = [
  [
    {
      code: "01.A", titel: "PolySynergy", woordmerk: true, logo: "/logos/polysynergy.svg", video: "/video/polysynergy.mp4", videoKlaar: true,
      intro: "My company, specialised in AI solutions that actually work and in creative solutions to real problems.",
      regels: ["PolySynergy works for renowned companies and has more than twenty innovative and complex applications under management. And counting."],
    },
    {
      code: "01.B", titel: "Zwaluw", logo: "/logos/zwaluw.svg", video: "/video/zwaluw.mp4", videoKlaar: true, videoVersie: 2,
      intro: "Zwaluw is AI for draughtsmen and estimators in interior construction. From a sketch, photo, PDF or description it makes a 3D model, a shop drawing and a parts list.",
      regels: [
        "You describe in a chat what you want to make, or you add a drawing or photo. The assistant builds the model from real parts, each with dimensions and material. The shop drawing and parts list come from that same model. Underneath runs its own parametric CAD kernel on OpenCascade, which computes exactly the same in the browser and on the server.",
        "Zwaluw is for interior builders and fit-out companies: wall units, kitchens, counters, sports halls and wellness. In other words, for people who have to work out a customer request before the order is in.",
        "It delivers a first design the same day. The parts list goes to your own costing as CSV, STEP and DXF go to your CAD package, and there is an image for the client. Checking dimensions, joints and load capacity stays with the craftsman, and your prices stay leading.",
      ],
    },
    {
      code: "01.C", titel: "CommonAI", woordmerk: true, logo: "/logos/commonai.svg", video: "/video/commonai.mp4", videoKlaar: true,
      intro: "CommonAI is an orchestrator for AI agents. You build a business process as a visual flow, and you see exactly what your AI does and why.",
      regels: [
        "It started before the AI wave as a no-code editor for back-end logic. When programming changed fundamentally in 2025, I saw little future in visual programming and left it alone for a year. One thing still stood: whoever lets AI run a process wants to see which steps happen, with which data, and how everything connects.",
        "That is what CommonAI is for now. You describe in a conversation what you want, and an assistant builds the flow live with you in the editor. Every node, every connection and every run stays visible and adjustable. So you don't get a black box, but a diagram you can read and tinker with yourself.",
        "It is meant for companies that want to automate processes with AI without giving up control.",
      ],
    },
  ],
  [
    {
      code: "02.A", titel: "Podcasts", tekening: "podcast", beeld: "/podcast/still-neutraal.jpg",
      intro: "De Oneerlijke Voorsprong (The Unfair Advantage) is my podcast: conversations about AI and what you can already do with it today. In Dutch.",
      regels: ["For example episode #003, \u201cStop met klikken: AI die je software voor je bestuurt\u201d (Stop clicking: AI that runs your software for you)."],
      link: { label: "WATCH ON YOUTUBE \u2192", url: "https://www.youtube.com/@deoneerlijkevoorsprong" },
    },
    {
      code: "02.B", titel: "Door de weerstand", tekening: "boek",
      intro: "My book about the move from developer to AI expert: not because I wanted to so badly, but because I had to.",
      regels: ["It is about what that change does to you, and about how companies can deal with it themselves. It is in Dutch. Want to read it? Ask me and you'll get a copy."],
      link: { label: "REQUEST THE BOOK \u2192", url: "mailto:dion@polysynergy.com?subject=Door%20de%20weerstand" },
    },
    {
      code: "02.C", titel: "Designer", tekening: "ontwerp", slides: "ontwerp",
      intro: "Many people know me as an entrepreneur and developer. But I have never been easy to pin down: I am just as much a designer.",
      regels: ["I design everything myself: the architecture of an application, the flows, the logic and the visual design. From the first idea to the software people use."],
    },
  ],
  [
    {
      code: "03.A", titel: "Courses", tekening: "cursus",
      intro: "I come to your company and we work on your own challenges, not on textbook examples.",
      regels: [
        "AI-assisted development: building faster and better with AI next to you in the editor.",
        "Using AI in your company: where it pays off, where it doesn't, and how to start.",
        "AI for creative coding: making image, motion and interaction with AI as your material.",
        "A single day or a series of sessions, for developers, teams or management. We agree on the programme together in advance.",
      ],
      link: { label: "ASK ABOUT A COURSE \u2192", url: "mailto:dion@polysynergy.com?subject=Course" },
    },
    {
      code: "03.B", titel: "Speaking", tekening: "spreken", regels: ["Invite me."],
      link: { label: "INVITE ME \u2192", url: "mailto:dion@polysynergy.com?subject=Speaking" },
    },
  ],
];

export const kaderLijst = KADERS.flatMap((kamer, i) => kamer.map((k, j) => ({ ...k, kamer: i, j })));
