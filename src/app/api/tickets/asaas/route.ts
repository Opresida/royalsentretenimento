// POST /api/tickets/asaas · avisos (webhook) do Asaas para a Royals Tickets.
// - Confere o cabeçalho asaas-access-token (ASAAS_WEBHOOK_TOKEN), em tempo constante.
// - A conta é compartilhada: aviso de cobrança sem referência "RT-" recebe 200 e é ignorado (nada é guardado).
// - Idempotente: o id de cada aviso fica em tk_webhook_eventos (único); repetido recebe 200 sem processar.
// - Responde rápido: e-mail e Financeiro rodam depois da resposta. Campos desconhecidos são ignorados.
// - Erro nosso no meio do processamento → 500 para o Asaas reenviar (o registro do aviso é desfeito).
import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { processarAviso } from '@/lib/tickets/pedidos';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function tokenOk(recebido: string | null) {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim();
  if (!esperado || !recebido) return false;
  const a = Buffer.from(recebido), b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!tokenOk(req.headers.get('asaas-access-token'))) return NextResponse.json({ erro: 'token inválido' }, { status: 401 });
  let corpo: unknown;
  try { corpo = await req.json(); } catch { return NextResponse.json({ ignorado: 'corpo inválido' }); }
  if (!corpo || typeof corpo !== 'object') return NextResponse.json({ ignorado: 'corpo inválido' });
  try {
    return NextResponse.json(await processarAviso(corpo as never));
  } catch (e) {
    console.error('[tickets] webhook', e);
    return NextResponse.json({ erro: 'falha temporária' }, { status: 500 });
  }
}

export function GET() {
  return NextResponse.json({ servico: 'Royals Tickets · avisos do Asaas' });
}
