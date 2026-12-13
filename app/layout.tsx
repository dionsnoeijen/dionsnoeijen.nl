import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, BBH_Bogle } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const bbhSansBogle = BBH_Bogle({
  weight: "400",
  variable: "--font-bbh-sans-bogle",
  subsets: ["latin"],
});

// Engels: de site wordt vooral gedeeld op X en LinkedIn.
const beschrijving = "Dion Snoeijen, digital craftsman. Maker of PolySynergy, Zwaluw and CommonAI, author of Door de weerstand.";

// Een gewone, vaste beeld-URL zonder hash-toevoeging, zodat X en anderen hem zonder omwegen ophalen.
const deelbeeld = { url: "/deelbeeld.jpg", width: 1200, height: 630, alt: "Logo en naam van Dion Snoeijen, digital craftsman, met een gouden ring van oplichtende brokstukken in een kloof." };

export const metadata: Metadata = {
  metadataBase: new URL("https://dionsnoeijen.nl"),
  title: "Dion Snoeijen — Digital craftsman",
  description: beschrijving,
  openGraph: {
    type: "website",
    locale: "nl_NL",
    siteName: "Dion Snoeijen",
    title: "Dion Snoeijen — Digital craftsman",
    description: beschrijving,
    images: [deelbeeld],
  },
  twitter: { card: "summary_large_image", title: "Dion Snoeijen — Digital craftsman", description: beschrijving, images: [deelbeeld] },
  icons: { icon: "/logo.svg" },
};

export const viewport: Viewport = {
  themeColor: "#070708",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="nl"
      className={`${geistSans.variable} ${geistMono.variable} ${bbhSansBogle.variable} h-full antialiased`}
    >
      {/* Geen zichtbare scrollbalk: de scrolllijn in de HUD neemt die rol over. Inline, want Turbopack
          serveert wijzigingen in globals.css soms verouderd. */}
      <head>
        <style>{"html{scrollbar-width:none}html::-webkit-scrollbar{display:none}@media (pointer:coarse){html{scroll-snap-type:y mandatory}.stop-snap{scroll-snap-align:start;scroll-snap-stop:always}}"}</style>
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
