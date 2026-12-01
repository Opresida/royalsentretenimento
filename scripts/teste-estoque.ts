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
  await rodar(sql`update tk_eventos set ocupado = 0, contadores = '{}'::jsonb where id = ${id}`);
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

  // D (fase 1 dos promoters): lotação própria de SETOR e lote que vira por QUANTIDADE, na mesma instrução da reserva
  await limpar(id);
  const SETOR = 50, LOTE = 30;
  const item = { produto: 'teste', nome: 'Teste', qtd: 1, preco: 5000, pessoas: 1, subtotal: 5000, cobrado: 5000, naPorta: 0, setorId: 999001, loteId: 999002 };
  // D0: só a lotação do setor (lote sem limite): aceita exatamente 50
  const soSetor = () => reservar({
    codigo: `S${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase(), eventoId: id, itens: [{ ...item, loteId: undefined }], pessoas: 1,
    modalidade: 'integral', metodo: 'pix', total: 5000, valorCobrado: 5000, valorNaPorta: 0, nome: 'TESTE Setor', cpf: '00000000000', email: 'teste@exemplo.com',
    telefone: '92900000000', minutos: 15, ip: null, teste: true, contadores: { s999001: 1 }, limites: [{ chave: 's999001', max: SETOR, tipo: 'setor' }],
  });
  const d0 = await Promise.allSettled(Array.from({ length: 120 }, soSetor));
  const ok0 = d0.filter((x) => x.status === 'fulfilled' && x.value !== null).length;
  const [l0] = await rodar(sql`select contadores, ocupado from tk_eventos where id = ${id}`);
  const s0 = Number(((typeof l0.contadores === 'string' ? JSON.parse(l0.contadores) : l0.contadores) as Record<string, number>).s999001 ?? 0);
  const passou0 = ok0 === SETOR && s0 === SETOR && Number(l0.ocupado) === SETOR;
  console.log(`${passou0 ? 'OK  ' : 'FALHOU'} D0 · 120 reservas num setor de ${SETOR} lugares: ${ok0} aceitas; contador do setor ${s0}; lotação do evento ${Number(l0.ocupado)}`);
  resultados.push(passou0);
  await limpar(id);
  const comSetor = () => reservar({
    codigo: `D${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase(), eventoId: id, itens: [item], pessoas: 1,
    modalidade: 'integral', metodo: 'pix', total: 5000, valorCobrado: 5000, valorNaPorta: 0, nome: 'TESTE Setor', cpf: '00000000000', email: 'teste@exemplo.com',
    telefone: '92900000000', minutos: 15, ip: null, teste: true,
    contadores: { s999001: 1, l999002: 1 }, limites: [{ chave: 's999001', max: SETOR, tipo: 'setor' }, { chave: 'l999002', max: LOTE, tipo: 'lote' }],
  });
  const lerCont = async () => { const [l] = await rodar(sql`select contadores from tk_eventos where id = ${id}`); const c = (typeof l.contadores === 'string' ? JSON.parse(l.contadores) : l.contadores) as Record<string, number>; return { s: Number(c.s999001 ?? 0), l: Number(c.l999002 ?? 0) }; };
  const d1 = await Promise.allSettled(Array.from({ length: 120 }, comSetor));
  const okD = d1.filter((x) => x.status === 'fulfilled' && x.value !== null).length;
  const c1 = await lerCont();
  // o lote (30) fecha antes do setor (50): tem que aceitar exatamente 30 e os contadores baterem
  const passouD = okD === LOTE && c1.l === LOTE && c1.s === LOTE && d1.every((x) => x.status === 'fulfilled');
  console.log(`${passouD ? 'OK  ' : 'FALHOU'} D · 120 reservas com setor de ${SETOR} e lote de ${LOTE}: ${okD} aceitas; contador do setor ${c1.s}, do lote ${c1.l}`);
  resultados.push(passouD);
  // E: libera 10 em paralelo (duas vezes cada) e confere que os contadores descem só 10
  const idsD = (await rodar(sql`select id from tk_pedidos where evento_id = ${id} and status = 'pendente' limit 10`)).map((x) => Number(x.id));
  await Promise.all([...idsD, ...idsD].map((pid) => liberar(pid, ['pendente'], 'expirado')));
  const c2 = await lerCont();
  const passouE = c2.s === LOTE - 10 && c2.l === LOTE - 10;
  console.log(`${passouE ? 'OK  ' : 'FALHOU'} E · 10 liberações repetidas: contador do setor ${c2.s}, do lote ${c2.l} (esperado ${LOTE - 10})`);
  resultados.push(passouE);

  // F: lote que fechou por quantidade não reabre quando a reserva vence (a marca "f<id>" fica)
  await limpar(id);
  const fecha = () => reservar({
    codigo: `F${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase(), eventoId: id, itens: [{ ...item, setorId: undefined }], pessoas: 1,
    modalidade: 'integral', metodo: 'pix', total: 5000, valorCobrado: 5000, valorNaPorta: 0, nome: 'TESTE Lote', cpf: '00000000000', email: 'teste@exemplo.com',
    telefone: '92900000000', minutos: 15, ip: null, teste: true, contadores: { l999002: 1 }, limites: [{ chave: 'l999002', max: 2, tipo: 'lote' }],
  });
  await Promise.all([fecha(), fecha(), fecha()]);
  const idsF = (await rodar(sql`select id from tk_pedidos where evento_id = ${id}`)).map((x) => Number(x.id));
  for (const pid of idsF) await liberar(pid, ['pendente'], 'expirado');
  const [lf] = await rodar(sql`select contadores from tk_eventos where id = ${id}`);
  const cf = (typeof lf.contadores === 'string' ? JSON.parse(lf.contadores) : lf.contadores) as Record<string, number>;
  const passouF = idsF.length === 2 && Number(cf.l999002 ?? 0) === 0 && Number(cf.f999002 ?? 0) === 1;
  console.log(`${passouF ? 'OK  ' : 'FALHOU'} F · lote de 2: ${idsF.length} aceitas de 3; depois de vencerem, contador ${cf.l999002 ?? 0} e marca de lote fechado ${cf.f999002 ?? 0} (tem que ficar 1)`);
  resultados.push(passouF);

  await limpar(id);
  await rodar(sql`delete from tk_eventos where id = ${id}`);
  console.log(resultados.every(Boolean) ? '\nTUDO CERTO: nenhuma venda passou da lotação.' : '\nHOUVE FALHA.');
  process.exit(resultados.every(Boolean) ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
