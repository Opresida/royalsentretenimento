// Download de uma foto das edições (Relembre momentos). O R2 público não manda "attachment" e o atributo download do
// <a> não vale entre domínios: esta rota busca a foto no R2 e devolve como arquivo para baixar. Só aceita chaves das
// pastas de fotos das edições (eventos/<slug>/fotos/edicao-NN/<nn>-moldura|original.jpg): não é um proxy aberto.
import { NextResponse } from 'next/server';

const PUBLICO = 'https://pub-46e61d386ffa419b95ae09d732d774af.r2.dev';
const CHAVE = /^eventos\/([a-z0-9-]+)\/fotos\/edicao-(\d{2})\/(\d{2})-(moldura|original)\.jpg$/;

export async function GET(req: Request) {
  const k = new URL(req.url).searchParams.get('k') ?? '';
  const m = CHAVE.exec(k);
  if (!m) return NextResponse.json({ erro: 'foto inválida' }, { status: 400 });
  const r = await fetch(`${PUBLICO}/${k}`);
  if (!r.ok || !r.body) return NextResponse.json({ erro: 'foto não encontrada' }, { status: 404 });
  const [, slug, ed, n, tipo] = m;
  const nome = `${slug}-edicao-${Number(ed)}-foto-${n}${tipo === 'original' ? '-original' : ''}.jpg`;
  return new NextResponse(r.body, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Content-Disposition': `attachment; filename="${nome}"`,
      ...(r.headers.get('content-length') ? { 'Content-Length': r.headers.get('content-length')! } : {}),
      'Cache-Control': 'public, max-age=86400, s-maxage=604800',
    },
  });
}
