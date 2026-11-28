// Teste de concorrência do estoque da Royals Tickets (aceite da Fase 1 do PLANO: compras simultâneas nunca passam da lotação).
// Roda contra um banco Postgres de verdade (NUNCA o de produção): DATABASE_URL=<banco de teste> pnpm exec tsx scripts/teste-estoque.ts
// Cria um evento "teste-concorrencia" (400 lugares), dispara reservas em paralelo, confere e apaga tudo no fim.
import { sql } from 'drizzle-orm';
import { conferirEstoque, garantirEvento, liberar, lerEstoque, reservar, rodar } from '../src/lib/tickets/estoque';
import type { EventoTicket } from '../src/data/tickets';

const SLUG = 'teste-concorrencia';
const CAP = 400;
const ev = { slug: SLUG, capacidade: CAP } as EventoTicket;

async function limpar(id: number) {
  await rodar(sql`delete from tk_pedidos where evento_id = ${id}`);
  await rodar(sql`update tk_eventos set ocupado = 0 where id = ${id}`);
}

let n = 0;
const pedido = (eventoId: number, pessoas: number) => reservar({
  codigo: `T${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase(), eventoId, itens: [], pessoas,
  modalidade: 'integral', metodo: 'pix', total: pessoas * 5000, valorCobrado: pessoas * 5000, valorNaPorta: 0, nome: 'TESTE Concorrencia',
  cpf: '00000000000', email: 'teste@exemplo.com', telefone: '92900000000', minutos: 15, ip: null, teste: true,
});

async function rodada(nome: string, id: number, tamanhos: number[]) {
  await limpar(id);
  const t0 = Date.now();
  const r = await Promise.allSettled(tamanhos.map((p) => pedido(id, p)));
  const ok = r.filter((x) => x.status === 'fulfilled' && x.value !== null).length;
  const recusados = r.filter((x) => x.status === 'fulfilled' && x.value === null).length;
  const erros = r.filter((x) => x.status === 'rejected');
  const { ocupado } = await lerEstoque(id);
  const c = await conferirEstoque(id);
  const pedidas = tamanhos.reduce((a, b) => a + b, 0);
  const passou = ocupado <= CAP && c.contador === c.somaPedidos && erros.length === 0;
  console.log(`${passou ? 'OK  ' : 'FALHOU'} ${nome}: ${tamanhos.length} reservas em paralelo (${pedidas} pessoas pedidas) → ${ok} aceitas, ${recusados} recusadas, ${erros.length} erros; lotação ${ocupado}/${CAP}; soma dos pedidos ${c.somaPedidos}; ${Date.now() - t0} ms`);
  if (erros.length) console.log('  1º erro:', (erros[0] as PromiseRejectedResult).reason?.message);
  return passou;
}

async function main() {
  if (/royals(\?|$)/.test(new URL(process.env.DATABASE_URL ?? 'x://x/x').pathname + '?')) throw new Error('Isto parece o banco de PRODUÇÃO. Use o banco de teste.');
  const { id } = await garantirEvento(ev);
  const resultados: boolean[] = [];
  resultados.push(await rodada('A · 450 × 1 pessoa', id, Array(450).fill(1)));
  const a = await lerEstoque(id);
  if (a.ocupado !== CAP) { console.log(`FALHOU A: esperava lotar exatamente ${CAP}, ficou ${a.ocupado}`); resultados.push(false); }
  resultados.push(await rodada('B · 300 mistas (1 ingresso ou mesa de 4)', id, Array.from({ length: 300 }, (_, i) => (i % 3 === 0 ? 4 : 1))));
  // C: com a casa cheia, solta 100 pedidos em paralelo e, ao mesmo tempo, tenta 150 novas reservas
  await rodada('C0 · enche de novo', id, Array(400).fill(1));
  const ids = (await rodar(sql`select id from tk_pedidos where evento_id = ${id} limit 100`)).map((x) => Number(x.id));
  const t0 = Date.now();
  const [lib, novas] = await Promise.all([
    Promise.all(ids.map((pid) => liberar(pid, ['pendente'], 'expirado'))),
    Promise.allSettled(Array.from({ length: 150 }, () => pedido(id, 1))),
  ]);
  const ok = novas.filter((x) => x.status === 'fulfilled' && x.value !== null).length;
  // liberar de novo o mesmo pedido não pode soltar lugar duas vezes
  const repetidas = await Promise.all(ids.slice(0, 20).map((pid) => liberar(pid, ['pendente'], 'expirado')));
  const c = await conferirEstoque(id);
  const passouC = c.contador === c.somaPedidos && c.contador <= CAP && repetidas.every((x) => !x);
  console.log(`${passouC ? 'OK  ' : 'FALHOU'} C · 100 liberações + 150 reservas ao mesmo tempo: ${lib.filter(Boolean).length} liberadas, ${ok} novas aceitas; liberar de novo: ${repetidas.filter(Boolean).length} (tem que ser 0); lotação ${c.contador}/${CAP}, soma ${c.somaPedidos}; ${Date.now() - t0} ms`);
  resultados.push(passouC);
  await limpar(id);
  await rodar(sql`delete from tk_eventos where id = ${id}`);
  console.log(resultados.every(Boolean) ? '\nTUDO CERTO: nenhuma venda passou da lotação.' : '\nHOUVE FALHA.');
  process.exit(resultados.every(Boolean) ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
