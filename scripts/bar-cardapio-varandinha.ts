// Cardápio do bar da Varandinha 06/12 (Humberto, Telegram 8072): os 6 combos "garrafa + 4 Red Bull".
// "4 Red Bull" = qualquer um dos 3 sabores do pedido (itens 30, 31, 32). Idempotente por (bar, nome): rodar de novo só
// atualiza preço e composição; não mexe nos vendidos. Drinks e doses ficam de fora até o Humberto passar dose e receitas.
//   DATABASE_URL=<banco> pnpm exec tsx scripts/bar-cardapio-varandinha.ts <bar_id> [--valer]
// Sem --valer só mostra o que faria.
import { neon } from '@neondatabase/serverless';

const RED_BULL = [30, 31, 32];
const COMBOS: { nome: string; garrafa: number; preco: number }[] = [
  { nome: 'Combo Tanqueray + 4 Red Bull', garrafa: 33, preco: 380 },
  { nome: 'Combo Absolut + 4 Red Bull', garrafa: 34, preco: 380 },
  { nome: 'Combo Smirnoff + 4 Red Bull', garrafa: 35, preco: 250 },
  { nome: 'Combo Red Label + 4 Red Bull', garrafa: 36, preco: 300 },
  { nome: 'Combo Gold Label + 4 Red Bull', garrafa: 38, preco: 600 },
  { nome: 'Combo Chandon + 4 Red Bull', garrafa: 40, preco: 280 },
];

async function main() {
  const barId = Number(process.argv[2]);
  const valer = process.argv.includes('--valer');
  const url = process.env.DATABASE_URL?.trim();
  if (!url || !barId) throw new Error('uso: DATABASE_URL=… tsx scripts/bar-cardapio-varandinha.ts <bar_id> [--valer]');
  const sql = neon(url);
  const itens = (await sql`select id, produto from fin_bar_itens where bar_id = ${barId}`) as { id: number; produto: string }[];
  const tem = (id: number) => itens.find((i) => i.id === id);
  for (const id of [...RED_BULL, ...COMBOS.map((c) => c.garrafa)]) if (!tem(id)) throw new Error(`item ${id} não é do bar ${barId}`);
  for (const [k, c] of COMBOS.entries()) {
    console.log(`${valer ? '' : '(simulação) '}${c.nome} · R$ ${c.preco} = 1 ${tem(c.garrafa)!.produto} + 4 Red Bull (${RED_BULL.length} sabores)`);
    if (!valer) continue;
    const [p] = (await sql`
      insert into fin_bar_cardapio (bar_id, nome, tipo, preco, ordem) values (${barId}, ${c.nome}, 'combo', ${c.preco}, ${k})
      on conflict (bar_id, nome) do update set preco = excluded.preco, tipo = excluded.tipo, atualizado_em = now()
      returning id`) as { id: number }[];
    await sql`delete from fin_bar_cardapio_comp where cardapio_id = ${p.id}`;
    await sql`insert into fin_bar_cardapio_comp (cardapio_id, item_ids, qtd) values (${p.id}, ${JSON.stringify([c.garrafa])}::jsonb, 1), (${p.id}, ${JSON.stringify(RED_BULL)}::jsonb, 4)`;
  }
  console.log(valer ? 'Cardápio gravado.' : 'Nada gravado (use --valer).');
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
