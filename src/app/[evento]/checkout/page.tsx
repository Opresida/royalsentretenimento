import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { CheckoutTickets } from '@/components/checkout/CheckoutTickets';
import { carregarEvento } from '@/lib/tickets/catalogo';
import { disponibilidade } from '@/lib/tickets/pedidos';
import { COOKIE_CONVITE, nomeNaFaixa, promoterDoCodigo } from '@/lib/promoters/promoters';

// Royals Tickets · /<evento>/checkout (ex.: /varandinha/checkout). Venda real com o Asaas (Pix e cartão).
// Evento, setores, produtos e preço do lote vêm do banco (/painel/eventos); sem cadastro, de src/data/tickets.ts.
// Programa de promoters: com ?p=CODIGO (ou o cookie do último link), mostra "Você veio pelo convite de <nome>".
export const dynamic = 'force-dynamic';

const dataCurta = (iso: string) => iso.split('-').reverse().join('.');

export async function generateMetadata({ params }: { params: Promise<{ evento: string }> }): Promise<Metadata> {
  const e = await carregarEvento((await params).evento);
  if (!e) return {};
  const [, m, d] = e.data.split('-');
  const titulo = `Ingressos · ${e.nome} ${d}/${m}${e.local ? ` na ${e.local}` : ''}`;
  const onde = [e.local, [e.endereco, e.cidade].filter(Boolean).join(', ')].filter(Boolean);
  const descricao = e.slug === 'varandinha'
    ? `${e.diaSemana}, ${d}/${m}, ${e.abertura}, na ${e.local} (${e.endereco}, ${e.cidade}). Ingresso individual e mesa para 4 pessoas com narguilé. Reserve com 50% e pague o resto na entrada.`
    : `${e.diaSemana}, ${d}/${m}${e.abertura ? `, ${e.abertura}` : ''}${onde.length ? `, ${onde[0]}${onde[1] ? ` (${onde[1]})` : ''}` : ''}. Ingressos pela Royals Tickets.`;
  const og = e.og ? { images: [{ url: e.og, width: 1200, height: 630, alt: `${e.nome}${e.recorrencia ? ` · ${e.recorrencia}` : ''}` }] } : {};
  return {
    title: titulo, description: descricao, alternates: { canonical: `/${e.slug}/checkout` },
    openGraph: { title: titulo, description: descricao, url: `/${e.slug}/checkout`, ...og },
    twitter: { card: 'summary_large_image', title: titulo, description: descricao, ...(e.og ? { images: [e.og] } : {}) },
  };
}

export default async function PaginaCheckout({ params, searchParams }: { params: Promise<{ evento: string }>; searchParams: Promise<{ p?: string | string[] }> }) {
  const { evento } = await params;
  const e = await carregarEvento(evento);
  if (!e) notFound();
  const disp = await disponibilidade(e.slug);
  // convite: o ?p= desta visita vale mais que o cookie (último link); inválido ou pausado = sem faixa e sem erro
  let convite: { codigo: string; nome: string } | null = null;
  if (e.programaPromoters) {
    const sp = await searchParams;
    const doLink = Array.isArray(sp.p) ? sp.p[sp.p.length - 1] : sp.p;
    const c = (doLink ? await promoterDoCodigo(doLink) : null) ?? await promoterDoCodigo((await cookies()).get(COOKIE_CONVITE)?.value);
    if (c) convite = { codigo: c.codigo, nome: nomeNaFaixa(c) };
  }
  const produtos = e.produtos.filter((p) => p.ativo);
  return <CheckoutTickets evento={{ ...e, produtos }} restantes={disp?.aberta ? disp.restantes : 0} dataCurta={dataCurta(e.data)} convite={convite} />;
}
