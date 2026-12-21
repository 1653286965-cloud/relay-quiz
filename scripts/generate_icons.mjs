import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const output = path.join(root, "public", "icons");
await mkdir(output, { recursive: true });

function iconSvg(size, maskable = false) {
  const radius = maskable ? 0 : size * 0.22;
  const inset = maskable ? size * 0.12 : 0;
  const inner = size - inset * 2;
  const scale = inner / 512;
  const transform = `translate(${inset} ${inset}) scale(${scale})`;
  return `
  <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#1d567c"/>
        <stop offset="0.55" stop-color="#123d5e"/>
        <stop offset="1" stop-color="#0c6470"/>
      </linearGradient>
      <radialGradient id="glow" cx="0.72" cy="0.2" r="0.72">
        <stop offset="0" stop-color="#8fe3dc" stop-opacity=".34"/>
        <stop offset="1" stop-color="#8fe3dc" stop-opacity="0"/>
      </radialGradient>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="12" stdDeviation="11" flood-color="#061d30" flood-opacity=".38"/>
      </filter>
    </defs>
    <rect width="${size}" height="${size}" rx="${radius}" fill="url(#bg)"/>
    <rect width="${size}" height="${size}" rx="${radius}" fill="url(#glow)"/>
    <g transform="${transform}" filter="url(#shadow)">
      <circle cx="256" cy="256" r="164" fill="none" stroke="#a9ebe5" stroke-opacity=".34" stroke-width="10"/>
      <circle cx="256" cy="256" r="132" fill="#ffffff" fill-opacity=".09" stroke="#ffffff" stroke-opacity=".62" stroke-width="8" stroke-dasharray="255 575" stroke-linecap="round" transform="rotate(-48 256 256)"/>
      <path d="M256 123 364 164v92c0 82-43 143-108 177-65-34-108-95-108-177v-92z" fill="#ffffff" fill-opacity=".12" stroke="#ffffff" stroke-width="10" stroke-linejoin="round"/>
      <path d="m287 156-83 119h58l-18 96 91-133h-62z" fill="#ffe18a"/>
      <circle cx="145" cy="173" r="13" fill="#75d7cf"/>
      <circle cx="374" cy="351" r="11" fill="#ffe18a"/>
    </g>
  </svg>`;
}

const targets = [
  ["icon-192.png", 192, false],
  ["icon-512.png", 512, false],
  ["icon-maskable-512.png", 512, true],
  ["apple-touch-icon.png", 180, false]
];

for (const [name, size, maskable] of targets) {
  await sharp(Buffer.from(iconSvg(size, maskable))).png().toFile(path.join(output, name));
}

console.log(`Generated ${targets.length} icons in ${path.relative(root, output)}`);
