// OG exclusiva da /promoters: Chrome headless → src/app/promoters/opengraph-image.jpg e twitter-image.jpg (1200×630).
// Uso: node pecas/og-promoters/render.mjs   (precisa de internet para a fonte Archivo do Google Fonts)
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ROTA = path.join(AQUI, '..', '..', 'src', 'app', 'promoters');
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const png = path.join(AQUI, 'og.png');
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--allow-file-access-from-files',
  '--virtual-time-budget=8000', '--window-size=1200,630', `--screenshot=${png}`, 'file:///' + path.join(AQUI, 'og.html').split(path.sep).join('/')], { stdio: 'ignore' });
for (const nome of ['opengraph-image.jpg', 'twitter-image.jpg']) await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(ROTA, nome));
console.log('ok');
