// GET /api/tickets/qr/<RT1.código.assinatura> · PNG do QR do ingresso.
// O endereço só existe com a assinatura certa (120 bits, só o servidor gera) e só para pedido pago.
import { lerEntrada, payloadQr, pngQr } from '@/lib/tickets/qr';
import { rodar } from '@/lib/tickets/estoque';
import { sql } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = decodeURIComponent((await params).token).replace(/\.png$/i, '');
  const e = lerEntrada(token);
  if (!e || !e.viaQr) return new Response('Não encontrado', { status: 404 });
  const [p] = await rodar(sql`select status from tk_pedidos where codigo = ${e.codigo}`);
  if (!p || p.status !== 'pago') return new Response('Não encontrado', { status: 404 });
  const png = await pngQr(payloadQr(e.codigo));
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' } });
}
