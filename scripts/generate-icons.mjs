/**
 * Generate the app/notification PNG icons from public/logo-master.svg.
 * Run: node scripts/generate-icons.mjs
 *
 * Why PNG and not SVG: Android/Chrome render notification `icon`/`badge`
 * from raster images — an SVG icon is drawn as the black-rectangle
 * fallback. The badge is a monochrome white glyph on transparency, as
 * required by the Android notification spec. The favicon / "any" PWA
 * icons are ROUND borderless discs (logo-master.svg is clipped to a
 * circle, transparent outside it). The maskable icon is a separate
 * full-bleed SQUARE (logo-maskable.svg) because Android needs bleed +
 * safe-zone padding to apply its own adaptive shapes.
 */
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';

const PUBLIC = new URL('../public/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const master = readFileSync(new URL('../public/logo-master.svg', import.meta.url));
// Full-bleed square source for the Android maskable icon only.
const maskable = readFileSync(new URL('../public/logo-maskable.svg', import.meta.url));

// Monochrome badge: wireframe globe silhouette, transparent background.
const BADGE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <g fill="none" stroke="#ffffff" stroke-width="26">
    <circle cx="256" cy="276" r="176"/>
    <ellipse cx="256" cy="276" rx="76" ry="176"/>
    <ellipse cx="256" cy="276" rx="176" ry="66"/>
    <line x1="80" y1="276" x2="432" y2="276"/>
  </g>
  <circle cx="370" cy="138" r="30" fill="#ffffff"/>
</svg>`;

async function render(svg, size) {
  return sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();
}

// Filenames carry a -vN suffix on purpose: browsers and the service
// worker cache favicons aggressively at a fixed URL, so a visual icon
// change must bump the suffix (and the references in layout.tsx /
// manifest.ts / travel-guardian.ts) instead of overwriting in place.
const jobs = [
  ['icon-192-v2.png', master, 192],
  ['icon-512-v2.png', master, 512],
  ['icon-maskable-512.png', maskable, 512],
  ['apple-touch-icon-v2.png', master, 180],
  ['badge-72.png', BADGE_SVG, 72],
];

for (const [name, svg, size] of jobs) {
  const buf = await render(svg, size);
  writeFileSync(`${PUBLIC}${name}`, buf);
  const meta = await sharp(buf).metadata();
  console.log(`${name}: ${meta.width}x${meta.height} ${meta.format} hasAlpha=${meta.hasAlpha} ${(buf.length / 1024).toFixed(1)}KB`);
}
