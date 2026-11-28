import type { MetadataRoute } from 'next';
import { passados, proximos } from '@/lib/acervo';
import { SITE_URL } from '@/lib/site';
import { EVENTOS_TICKETS, vendaAberta } from '@/data/tickets';

export default function sitemap(): MetadataRoute.Sitemap {
  const fixas = ['', '/artistas', '/artistas/lucco', '/artistas/bertolossi', '/produtores', '/eventos', '/relembre-momentos', '/melhores-momentos', '/promoters', '/sobre', '/contato', '/privacidade', '/termos'];
  return [
    ...fixas.map((p) => ({ url: `${SITE_URL}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.6 })),
    ...proximos().map((e) => ({ url: `${SITE_URL}/eventos/${e.slug}`, changeFrequency: 'daily' as const, priority: 0.9 })),
    ...Object.values(EVENTOS_TICKETS).filter((e) => vendaAberta(e)).map((e) => ({ url: `${SITE_URL}/${e.slug}/checkout`, changeFrequency: 'daily' as const, priority: 0.9 })),
    ...passados().map((e) => ({ url: `${SITE_URL}/relembre-momentos/${e.slug}`, changeFrequency: 'monthly' as const, priority: 0.5 })),
  ];
}
