// Cria (uma vez só) os links de cortesia dos sócios de um evento e mostra as URLs. Rodar de novo não duplica:
// o sócio que já tem link no evento só aparece na lista. Pedido do Humberto (Telegram 7752, 04/12/2026): Renan, Ricardo e Humberto
// na Varandinha. Precisa de DATABASE_URL (sem ela, usa o banco local) e NEXT_PUBLIC_SITE_URL para a URL certa.
// Uso: pnpm exec tsx scripts/cortesia-links.ts <slug> <Sócio 1> [Sócio 2] …   (ex.: varandinha Renan Ricardo Humberto)
import { sql } from 'drizzle-orm';
import { rodar } from '../src/lib/tickets/estoque';
import { criarLink, linkCortesia } from '../src/lib/tickets/cortesias';

async function main() {
  const [slug, ...socios] = process.argv.slice(2);
  if (!slug || !socios.length) throw new Error('uso: cortesia-links.ts <slug> <Sócio> [Sócio…]');
  const [ev] = await rodar(sql`select id, data, setor_convidados_id from tk_eventos where slug = ${slug}`);
  if (!ev) throw new Error(`evento ${slug} não encontrado`);
  console.log(`evento ${slug} id=${ev.id} data=${ev.data} setor das cortesias=${ev.setor_convidados_id ?? 'NÃO DEFINIDO'}`);
  for (const s of socios) {
    const [ja] = await rodar(sql`select token from tk_cortesia_links where evento_id = ${ev.id} and lower(socio) = lower(${s}) limit 1`);
    const token = ja ? String(ja.token) : (await criarLink(Number(ev.id), s, null)).token;
    console.log(`${s.padEnd(10)} ${linkCortesia(token)}${ja ? ' (já existia)' : ''}`);
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
