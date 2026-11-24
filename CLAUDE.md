# dionsnoeijen — persoonlijke website dionsnoeijen.nl

Eigen werk van Dion. Doel: de site dionsnoeijen.nl vormgeven. Gestart 2026-11-24; alleen de basis staat er,
vorm en inhoud zijn nog niet bepaald. Bepaal die samen met Dion, verzin geen inhoud over hem.

@AGENTS.md

## Stack
- Next.js 16 (App Router, TypeScript, Turbopack), Tailwind 4, npm.
- three.js via `@react-three/fiber` en `@react-three/drei`. Voorbeeld: `components/Scene.tsx`.
- Next 16 wijkt af van oudere versies: lees eerst de gidsen in `node_modules/next/dist/docs/` (zie AGENTS.md).

## Draaien
- `docker compose up -d` start de dev-server; bereikbaar op http://dionsnoeijen.polysynergy.home/ (Traefik, alleen tailnet).
- De container is op 2026-11-24 nog niet gestart: starten vraagt bevestiging van Dion.
- Op de host werkt `npm` (pnpm via corepack is daar stuk).

## Bronnen voor toon en inhoud
- `~/brain/Areas/over-mij.md`: professioneel profiel.
- `~/brain/Areas/style-profile.md`: schrijfstem.
- Voorbeeld van een Next.js + three.js-site van Dion: `~/projects/polysynergy/website/` (alleen lezen).

## Nog open
- Wat de site moet doen en voor wie (portfolio, blog, boek, contact).
- Of er een bestaande site of bestaand materiaal is om van uit te gaan.
- Hosting en productie (de PolySynergy-site draait op AWS Amplify). Er is nog geen git-remote.

## Log
`decisions.md` en `snags.md` in `~/brain/Klanten/polysynergy/projecten/dionsnoeijen/`.
