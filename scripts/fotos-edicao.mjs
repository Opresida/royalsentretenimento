// Royals · fotos de UMA EDIÇÃO de um evento para o "Relembre momentos" com download (07/12/2026, pedido do Humberto:
// "subir as fotos das pessoas organizadas por edição, para que elas possam baixar").
// Para cada foto sobe no R2 royals-acervo, em eventos/<slug>/fotos/edicao-<NN>/<nn>-*:
//   -600.webp e -1600.webp (vitrine e visualizador), -moldura.jpg (a foto com a moldura do evento, 1080×1350, a do feed)
//   e -original.jpg (sem moldura, lado maior 2560). Grava src/data/fotos/<slug>-edicao-<NN>.json com a lista.
// Uso: node scripts/fotos-edicao.mjs <slug> <NN> <pasta-originais> <pasta-com-moldura>
//   As fotos com moldura têm o mesmo número no começo do nome que a original (1-DSC…jpg ↔ Varandinha-06-12-01.jpg).
import fs from 'fs';
import os from 'os';
import path from 'path';
import sharp from 'sharp';

const [slug, nn, pastaOrig, pastaMold] = process.argv.slice(2);
if (!slug || !nn || !pastaOrig) { console.error('uso: node scripts/fotos-edicao.mjs <slug> <NN> <originais> <com-moldura>'); process.exit(1); }
const ed = `edicao-${String(nn).padStart(2, '0')}`;
const env = Object.fromEntries(fs.readFileSync(path.join(os.homedir(), '.claude', 'secrets', 'cloudflare.env'), 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^'|'$/g, '')]));
const PUBLICO = 'https://pub-46e61d386ffa419b95ae09d732d774af.r2.dev';
const sobe = async (chave, corpo, tipo) => {
  for (let t = 1; ; t++) {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/r2/buckets/royals-acervo/objects/${chave}`, { method: 'PUT', headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': tipo }, body: corpo });
    if (r.ok) return `${PUBLICO}/${chave}`;
    if (t >= 3) throw new Error(`${chave}: ${r.status}`);
  }
};
const num = (f) => Number(path.basename(f).match(/^(\d+)/)?.[1] ?? path.basename(f).match(/(\d+)\.jpe?g$/i)?.[1]);
const origs = fs.readdirSync(pastaOrig).filter((f) => /\.jpe?g$/i.test(f)).sort((a, b) => num(a) - num(b));
const molds = pastaMold ? Object.fromEntries(fs.readdirSync(pastaMold).filter((f) => /\.jpe?g$/i.test(f)).map((f) => [num(f), path.join(pastaMold, f)])) : {};
const itens = [];
for (const f of origs) {
  const n = num(f); const id = String(n).padStart(2, '0');
  const base = `eventos/${slug}/fotos/${ed}/${id}`;
  const img = sharp(path.join(pastaOrig, f)).rotate();
  const { width: w, height: h } = await img.clone().toBuffer({ resolveWithObject: true }).then((r) => r.info);
  const p = await sobe(`${base}-600.webp`, await img.clone().resize({ width: 600 }).webp({ quality: 80 }).toBuffer(), 'image/webp');
  const g = await sobe(`${base}-1600.webp`, await img.clone().resize({ width: 1600, height: 1600, fit: 'inside' }).webp({ quality: 84 }).toBuffer(), 'image/webp');
  const original = await sobe(`${base}-original.jpg`, await img.clone().resize({ width: 2560, height: 2560, fit: 'inside' }).jpeg({ quality: 90, mozjpeg: true }).toBuffer(), 'image/jpeg');
  const moldura = molds[n] ? await sobe(`${base}-moldura.jpg`, fs.readFileSync(molds[n]), 'image/jpeg') : undefined;
  itens.push({ id: `${slug}-${ed}-${id}`, w, h, p, g, original, ...(moldura ? { moldura } : {}) });
  process.stdout.write(`${id} `);
}
fs.mkdirSync('src/data/fotos', { recursive: true });
const saida = `src/data/fotos/${slug}-${ed}.json`;
fs.writeFileSync(saida, JSON.stringify(itens, null, 1) + '\n');
console.log(`\n${itens.length} fotos → ${saida}`);
