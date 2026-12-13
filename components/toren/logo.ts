import * as THREE from "three";

// SVG-logo's als textuur. Sommige svg's hebben width="100%", waardoor de browser er geen vaste maat
// voor heeft; daarom lezen we de viewBox en tekenen we het logo zelf op een canvas.
const cache = new Map<string, THREE.CanvasTexture>();
const MAAT = 512;

export function logoTextuur(url: string) {
  const bestaand = cache.get(url);
  if (bestaand) return bestaand;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = MAAT;
  const tex = new THREE.CanvasTexture(canvas);
  // Geen kleuromzetting: de renderer schrijft lineair en de eigen shaders ook schermkleuren.
  tex.colorSpace = THREE.NoColorSpace;
  tex.userData.verhouding = 1;
  cache.set(url, tex);
  fetch(url)
    .then((r) => r.text())
    .then((svg) => {
      const vb = svg.match(/viewBox="([\d.\s-]+)"/)?.[1].trim().split(/\s+/).map(Number) ?? [0, 0, 1, 1];
      const [, , vw, vh] = vb;
      const w = vw >= vh ? MAAT : Math.round((MAAT * vw) / vh);
      const h = vh > vw ? MAAT : Math.round((MAAT * vh) / vw);
      const vast = svg.replace(/<svg([^>]*?)\swidth="[^"]*"/, "<svg$1").replace(/<svg([^>]*?)\sheight="[^"]*"/, "<svg$1").replace("<svg", `<svg width="${w}" height="${h}"`);
      const img = new Image();
      img.onload = () => {
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d")?.drawImage(img, 0, 0, w, h);
        tex.userData.verhouding = w / h;
        tex.needsUpdate = true;
      };
      img.src = URL.createObjectURL(new Blob([vast], { type: "image/svg+xml" }));
    })
    .catch(() => {});
  return tex;
}
