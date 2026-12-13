// GET /ingresso/<token>/qr · PNG do QR da cortesia (página do ingresso e gerador do sócio). ?baixar=1 → baixa o arquivo.
// Só existe com o token certo (HMAC, só o servidor gera) e só enquanto a cortesia vale (cancelada = 404).
import { ingressoPublico } from '@/lib/tickets/gerador-cortesia';
import { limite } from '@/lib/tickets/portaria';
import { payloadQr, pngQr } from '@/lib/tickets/qr';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '?';
  if (limite(`ingresso-qr:${ip}`, 240, 10 * 60_000)) return new Response('Muitas tentativas', { status: 429 });
  const ing = await ingressoPublico((await params).token);
  if (!ing || ing.situacao !== 'valida') return new Response('Não encontrado', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  const png = await pngQr(payloadQr(ing.codigo), 720);
  const baixar = new URL(req.url).searchParams.get('baixar') === '1';
  const nome = `cortesia-${ing.evento.slug}-${ing.codigoExibido}.png`.replace(/[^A-Za-z0-9._-]/g, '');
  return new Response(new Uint8Array(png), {
    headers: {
      'Content-Type': 'image/png', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex',
      ...(baixar ? { 'Content-Disposition': `attachment; filename="${nome}"` } : {}),
    },
  });
}
