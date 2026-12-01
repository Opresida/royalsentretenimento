import type { MetadataRoute } from 'next';
import { passados, proximos } from '@/lib/acervo';
import { SITE_URL } from '@/lib/site';
import { EVENTOS_TICKETS, vendaAberta, type EventoTicket } from '@/data/tickets';
import { eventosDeVenda } from '@/lib/tickets/catalogo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // eventos à venda: os do banco (/painel/eventos) e os do catálogo antigo; sem banco no build, só o catálogo antigo
  let venda: EventoTicket[] = Object.values(EVENTOS_TICKETS);
  try { venda = await eventosDeVenda(); } catch { /* sem banco: fica o catálogo do código */ }
  const fixas = ['', '/artistas', '/artistas/lucco', '/artistas/bertolossi', '/produtores', '/eventos', '/relembre-momentos', '/melhores-momentos', '/promoters', '/sobre', '/contato', '/privacidade', '/termos'];
  return [
    ...fixas.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.6 })),
    ...proximos().map((e) => ({ url: `${SITE_URL}/eventos/${e.slug}`, changeFrequency: 'daily' as const, priority: 0.9 })),
    ...venda.filter((e) => vendaAberta(e)).map((e) => ({ url: `${SITE_URL}/${e.slug}/checkout`, changeFrequency: 'daily' as const, priority: 0.9 })),
    ...passados().map((e) => ({ url: `${SITE_URL}/relembre-momentos/${e.slug}`, changeFrequency: 'monthly' as const, priority: 0.5 })),
  ];
}
