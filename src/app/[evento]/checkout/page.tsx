import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CheckoutTickets } from '@/components/checkout/CheckoutTickets';
import { eventoTicket } from '@/data/tickets';
import { disponibilidade } from '@/lib/tickets/pedidos';

// Royals Tickets · /<evento>/checkout (ex.: /varandinha/checkout). Venda real com o Asaas (Pix e cartão).
// A lotação restante vem do banco a cada acesso; preços e produtos, de src/data/tickets.ts.
export const dynamic = 'force-dynamic';

const dataCurta = (iso: string) => iso.split('-').reverse().join('.');

export async function generateMetadata({ params }: { params: Promise<{ evento: string }> }): Promise<Metadata> {
  const e = eventoTicket((await params).evento);
  if (!e) return {};
  const [, m, d] = e.data.split('-');
  const titulo = `Ingressos · ${e.nome} ${d}/${m} na ${e.local}`;
  const descricao = `${e.diaSemana}, ${d}/${m}, ${e.abertura}, na ${e.local} (${e.endereco}, ${e.cidade}). Ingresso individual e mesa para 4 pessoas com narguilé. Reserve com 50% e pague o resto na entrada.`;
  return {
    title: titulo, description: descricao, alternates: { canonical: `/${e.slug}/checkout` },
    openGraph: { title: titulo, description: descricao, url: `/${e.slug}/checkout`, images: [{ url: e.og, width: 1200, height: 630, alt: `${e.nome} · ${e.recorrencia ?? ''}` }] },
    twitter: { card: 'summary_large_image', title: titulo, description: descricao, images: [e.og] },
  };
}

export default async function PaginaCheckout({ params }: { params: Promise<{ evento: string }> }) {
  const { evento } = await params;
  const e = eventoTicket(evento);
  if (!e) notFound();
  const disp = await disponibilidade(e.slug);
  return <CheckoutTickets evento={e} restantes={disp?.aberta ? disp.restantes : 0} dataCurta={dataCurta(e.data)} />;
}
