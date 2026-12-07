import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { PaginaEvento } from '@/components/PaginaEvento';
import { FOTOS_EDICOES } from '@/data/fotos-edicoes';
import { capaDoEvento, dataExtensa, evento, nomeCompleto, passados, proximos } from '@/lib/acervo';

export function generateStaticParams() {
  return passados().map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const e = evento((await params).slug);
  if (!e) return {};
  const capa = capaDoEvento(e);
  if (FOTOS_EDICOES[e.slug]) {
    // página da série com as fotos das edições para baixar: OG própria (pedido do Humberto, 07/12/2026)
    const n = FOTOS_EDICOES[e.slug].reduce((t, x) => t + x.fotos.length, 0);
    const titulo = `${e.nome} · Relembre e baixe sua foto`;
    const desc = `${n} fotos ${FOTOS_EDICOES[e.slug].length > 1 ? 'das edições' : `da ${FOTOS_EDICOES[e.slug][0].titulo}`} da ${e.nome}${e.local ? `, na ${e.local}` : ''}. Encontre a sua e baixe com a moldura. Uma produção Royals.`;
    const img = e.ogRelembre ?? e.og;
    return {
      title: titulo, description: desc, alternates: { canonical: `/relembre-momentos/${e.slug}` },
      openGraph: { title: titulo, description: desc, url: `/relembre-momentos/${e.slug}`, images: img ? [{ url: img, width: 1200, height: 630, alt: titulo }] : capa ? [capa.g] : undefined },
      twitter: { card: 'summary_large_image', title: titulo, description: desc, ...(img ? { images: [img] } : {}) },
    };
  }
  const descricao = `Fotos e vídeos de ${nomeCompleto(e)}, ${dataExtensa(e.data)}${e.local ? `, no ${e.local}` : ''}. ${e.atracoes.join(', ')}. Uma produção Royals.`;
  return { title: `${nomeCompleto(e)} · ${e.data.slice(0, 4)}`, description: descricao, alternates: { canonical: `/relembre-momentos/${e.slug}` }, openGraph: { title: nomeCompleto(e), description: descricao, images: capa ? [capa.g] : undefined } };
}

export default async function Edicao({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = evento(slug);
  if (!e) notFound();
  if (proximos().some((x) => x.slug === slug)) permanentRedirect(`/eventos/${slug}`);
  if (e.serie) permanentRedirect(`/relembre-momentos/${e.serie}`); // edição de série: as fotos ficam na página da série
  return <PaginaEvento e={e} passado />;
}
