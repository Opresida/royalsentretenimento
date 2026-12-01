import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StatusPedido } from '@/components/checkout/StatusPedido';
import { carregarEvento } from '@/lib/tickets/catalogo';
import { emailLigado } from '@/lib/tickets/email';
import { pedidoPublico } from '@/lib/tickets/pedidos';

// Página do pedido: Pix (QR + copia e cola) ou cartão (Asaas) enquanto aguarda; confirmação com o código depois.
// Fora do Google. Sem CPF, e-mail ou telefone na tela.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Seu pedido · Royals Tickets', robots: { index: false, follow: false } };

export default async function PaginaPedido({ params }: { params: Promise<{ evento: string; codigo: string }> }) {
  const { evento, codigo } = await params;
  const e = await carregarEvento(evento);
  if (!e) notFound();
  const p = await pedidoPublico(codigo);
  if (!p || p.evento !== e.slug) notFound();
  return <StatusPedido inicial={p} evento={e} dataCurta={e.data.split('-').reverse().join('.')} emailLigado={emailLigado()} />;
}
