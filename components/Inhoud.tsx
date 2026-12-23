import { CITAAT_CONTACT, KAMERS } from "@/components/kamers";
import { CONTACT } from "@/components/contact";
import { KADERS } from "@/components/toren/kaders";

// Alle inhoud van de toren als gewone HTML, voor zoekmachines, deelbare previews en schermlezers.
// Visueel verborgen: de 3D-scène toont dezelfde inhoud.
const verborgen: React.CSSProperties = {
  position: "absolute", width: 1, height: 1, padding: 0, margin: -1, overflow: "hidden",
  clip: "rect(0,0,0,0)", whiteSpace: "nowrap", border: 0,
};

const persoon = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Dion Snoeijen",
  jobTitle: "Digital craftsman",
  url: "https://dionsnoeijen.nl",
  image: "https://dionsnoeijen.nl/contact/dion.jpg",
  email: "mailto:dion@polysynergy.com",
  telephone: "+31621819181",
  address: { "@type": "PostalAddress", streetAddress: "Orion 4", postalCode: "5505 VM", addressLocality: "Veldhoven", addressCountry: "NL" },
  worksFor: { "@type": "Organization", name: "PolySynergy", url: "https://polysynergy.com" },
};

export default function Inhoud() {
  const email = CONTACT.regels.find((r) => r.includes("@"));
  return (
    <main style={verborgen}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(persoon) }} />
      <h1>Dion Snoeijen — Digital craftsman</h1>
      {KAMERS.map((kamer, i) => (
        <section key={kamer.id} aria-labelledby={`kamer-${kamer.id}`}>
          <h2 id={`kamer-${kamer.id}`}>{kamer.label}</h2>
          <blockquote><p>{kamer.citaat}</p><footer>{kamer.bron}</footer></blockquote>
          {KADERS[i].filter((k) => k.titel).map((k) => (
            <article key={k.code}>
              <h3>{k.titel}</h3>
              {k.intro && <p><strong>{k.intro}</strong></p>}
              {k.regels?.map((r) => <p key={r}>{r}</p>)}
              {k.link && <p><a href={k.link.url}>{k.link.label.replace(" \u2192", "")}</a></p>}
            </article>
          ))}
        </section>
      ))}
      <section aria-labelledby="kamer-contact">
        <h2 id="kamer-contact">Contact</h2>
        <blockquote><p>{CITAAT_CONTACT.citaat}</p><footer>{CITAAT_CONTACT.bron}</footer></blockquote>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={CONTACT.foto} alt="Portrait of Dion Snoeijen" width={430} height={540} />
        <address>
          {CONTACT.regels.filter((r) => r && !r.includes("@")).map((r) => <span key={r}>{r}<br /></span>)}
          {email && <a href={`mailto:${email}`}>{email}</a>}
        </address>
      </section>
    </main>
  );
}
