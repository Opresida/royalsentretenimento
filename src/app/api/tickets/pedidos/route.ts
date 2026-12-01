// POST /api/tickets/pedidos · cria o pedido: reserva os lugares (15 min) e gera a cobrança no Asaas.
// Tudo é validado e calculado no servidor; o navegador só manda as escolhas e os dados do comprador.
import { NextResponse, type NextRequest } from 'next/server';
import { criarPedido, ErroPedido, type EntradaPedido } from '@/lib/tickets/pedidos';
import { COOKIE_CONVITE } from '@/lib/promoters/promoters';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// limite simples por IP (por instância): 8 pedidos por 10 minutos
const tentativas = new Map<string, number[]>();
function muitoRapido(ip: string) {
  const agora = Date.now();
  const lista = (tentativas.get(ip) ?? []).filter((t) => agora - t < 10 * 60000);
  lista.push(agora);
  tentativas.set(ip, lista);
  if (tentativas.size > 5000) tentativas.clear();
  return lista.length > 8;
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  if (ip && muitoRapido(ip)) return NextResponse.json({ erro: 'Muitas tentativas seguidas. Espere alguns minutos.' }, { status: 429 });
  let corpo: EntradaPedido & { site?: string };
  try { corpo = await req.json(); } catch { return NextResponse.json({ erro: 'Pedido inválido.' }, { status: 400 }); }
  if (corpo?.site) return NextResponse.json({ erro: 'Pedido inválido.' }, { status: 400 }); // campo-isca
  try {
    const origem = `${req.headers.get('x-forwarded-proto') ?? 'https'}://${req.headers.get('host')}`;
    // programa de promoters: o código do convite vem do checkout; sem ele, o do cookie do último link (?p=) clicado
    const convite = (typeof corpo.convite === 'string' && corpo.convite) || req.cookies.get(COOKIE_CONVITE)?.value || null;
    const r = await criarPedido({ ...corpo, convite }, { ip, origem });
    return NextResponse.json(r, { status: r.existente ? 200 : 201 });
  } catch (e) {
    if (e instanceof ErroPedido) return NextResponse.json({ erro: e.message, ...e.extra }, { status: e.codigoHttp });
    console.error('[tickets] criar pedido', e);
    return NextResponse.json({ erro: 'Não foi possível criar o pedido agora. Nenhum valor foi cobrado.' }, { status: 500 });
  }
}
