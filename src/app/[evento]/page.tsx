import { notFound, redirect } from 'next/navigation';
import { carregarEvento } from '@/lib/tickets/catalogo';

// /<evento> → /<evento>/checkout para os eventos cadastrados no /painel/eventos (os do catálogo antigo já vão pelo
// redirects() do next.config). O ?p=CODIGO do link do promoter vai junto. Qualquer outro endereço continua 404.
export const dynamic = 'force-dynamic';

export default async function AtalhoEvento({ params, searchParams }: { params: Promise<{ evento: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { evento } = await params;
  const e = await carregarEvento(evento);
  if (!e || e.origem !== 'banco') notFound();
  const sp = await searchParams;
  const p = typeof sp.p === 'string' ? sp.p : Array.isArray(sp.p) ? sp.p[sp.p.length - 1] : null;
  redirect(`/${e.slug}/checkout${p && /^[A-Za-z0-9]{3,20}$/.test(p) ? `?p=${encodeURIComponent(p)}` : ''}`);
}
