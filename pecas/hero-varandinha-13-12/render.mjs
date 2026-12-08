// Renderiza as artes do topo do checkout da Varandinha 13/12 com o Chrome headless e exporta em webp/jpg para public/.
// Uso: node pecas/hero-varandinha-checkout/render.mjs   (precisa de internet para a fonte Manrope do Google Fonts)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SAIDA = path.join(AQUI, '..', '..', 'public', 'eventos', 'varandinha-13-12', 'checkout');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
fs.mkdirSync(SAIDA, { recursive: true });

function foto(html, w, h, png) {
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--allow-file-access-from-files',
    '--virtual-time-budget=8000', `--window-size=${w},${h}`, `--screenshot=${path.join(AQUI, png)}`, 'file:///' + path.join(AQUI, html).replace(/\\/g, '/')], { stdio: 'ignore' });
  return path.join(AQUI, png);
}

const so = process.argv[2];
if (!so || so === 'desktop') {
  const d = foto('desktop.html', 2400, 1000, 'desktop.png');
  await sharp(d).webp({ quality: 80 }).toFile(path.join(SAIDA, 'hero-desktop-2400.webp'));
  await sharp(d).resize(1440).webp({ quality: 82 }).toFile(path.join(SAIDA, 'hero-desktop-1440.webp'));
}
if (!so || so === 'celular') {
  const c = foto('celular.html', 1080, 1350, 'celular.png');
  await sharp(c).webp({ quality: 82 }).toFile(path.join(SAIDA, 'hero-celular-1080.webp'));
  await sharp(c).resize(720).webp({ quality: 82 }).toFile(path.join(SAIDA, 'hero-celular-720.webp'));
}
if (!so || so === 'og') {
  const o = foto('og.html', 1200, 630, 'og.png');
  await sharp(o).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(SAIDA, 'og.jpg'));
}
for (const f of fs.readdirSync(SAIDA)) console.log(f, Math.round(fs.statSync(path.join(SAIDA, f)).size / 1024) + ' KB');
