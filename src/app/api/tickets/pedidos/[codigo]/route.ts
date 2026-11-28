// GET /api/tickets/pedidos/<codigo> · situação do pedido (a página do pedido consulta a cada poucos segundos).
// Sem dados pessoais. Se o aviso do Asaas atrasar, confere direto no Asaas (no máximo a cada 20 s por pedido).
import { NextResponse } from 'next/server';
import { pedidoPublico } from '@/lib/tickets/pedidos';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ codigo: string }> }) {
  const p = await pedidoPublico((await params).codigo);
  if (!p) return NextResponse.json({ erro: 'Pedido não encontrado.' }, { status: 404 });
  return NextResponse.json(p, { headers: { 'Cache-Control': 'no-store' } });
}
