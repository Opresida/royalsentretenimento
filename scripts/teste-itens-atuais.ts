// Teste do selo de setor e do nome do produto ATUAIS nos pedidos (src/lib/tickets/itens-atuais.ts).
// Roda num Postgres EM MEMÓRIA (PGlite), sem tocar em banco nenhum: pnpm exec tsx scripts/teste-itens-atuais.ts
// Cenário real (12/12/2026): Varandinha 13/12, setor PISTA renomeado para VIP e cor esvaziada (ouro), produto
// "Pista · ingresso individual" → "VIP · ingresso individual". O pedido pago guardou PISTA/laranja/Pista.
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../src/db/schema';

async function main() {
  // o getDb() do site usa este banco em memória (mesmas migrations)
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: path.join(process.cwd(), 'drizzle') });
  (globalThis as unknown as { __royalsDb?: Promise<unknown> }).__royalsDb = Promise.resolve(db);

  const { itensAtuais, pedidosAtuais, aplicarAtuais } = await import('../src/lib/tickets/itens-atuais');
  const { seloSetor, corSetor } = await import('../src/data/tickets');
  const { payloadQr, lerEntrada } = await import('../src/lib/tickets/qr');
  const { novoCodigo } = await import('../src/lib/tickets/codigo');

  const [ev] = await db.insert(schema.tkEventos).values({ slug: 'teste-itens-atuais', capacidade: 400 }).returning();
  const [outro] = await db.insert(schema.tkEventos).values({ slug: 'teste-itens-atuais-outro', capacidade: 400 }).returning();
  const [vip] = await db.insert(schema.tkSetores).values({ eventoId: ev.id, nome: 'VIP', cor: null, ordem: 1 }).returning();
  const [mesa] = await db.insert(schema.tkSetores).values({ eventoId: ev.id, nome: 'MESA', cor: '#1F4FA3', ordem: 2 }).returning();
  const [pistaOutro] = await db.insert(schema.tkSetores).values({ eventoId: outro.id, nome: 'PISTA', cor: '#F28C28', ordem: 1 }).returning();
  await db.insert(schema.tkProdutos).values({ eventoId: ev.id, setorId: vip.id, codigo: 'ingresso', nome: 'VIP · ingresso individual', pessoas: 1 });
  await db.insert(schema.tkProdutos).values({ eventoId: outro.id, setorId: pistaOutro.id, codigo: 'ingresso', nome: 'Pista · ingresso individual', pessoas: 1 });

  const ok: [string, boolean][] = [];
  const conferir = (nome: string, v: boolean) => ok.push([nome, v]);

  // pedido pago antes da troca: cópia PISTA / laranja / "Pista · …"
  const pago = [{ produto: 'ingresso', nome: 'Pista · ingresso individual', qtd: 2, preco: 5000, pessoas: 2, subtotal: 10000, cobrado: 5000, naPorta: 5000, setor: 'PISTA', setorId: vip.id, setorCor: '#F28C28' }];
  const [i] = await itensAtuais(ev.id, pago);
  conferir('setor atual (VIP)', i.setor === 'VIP');
  conferir('cor vazia no setor → ouro da Royals', i.setorCor === null && corSetor(i.setor!, i.setorCor).cor === '#BB9E38');
  conferir('nome do produto atual', i.nome === 'VIP · ingresso individual');
  conferir('selo do pedido', seloSetor([i])[0].texto === 'VIP ×2' && seloSetor([i])[0].cor === '#BB9E38');
  conferir('resto do item intacto', i.qtd === 2 && i.subtotal === 10000 && i.naPorta === 5000 && i.setorId === vip.id);
  conferir('não altera o original', pago[0].setor === 'PISTA' && pago[0].nome === 'Pista · ingresso individual');

  // pedido antigo, sem setorId: só o nome do produto acompanha (mesmo código no mesmo evento); setor fica a cópia
  const [antigo] = await itensAtuais(ev.id, [{ produto: 'ingresso', nome: 'Pista · ingresso individual', qtd: 1, preco: 5000, pessoas: 1, subtotal: 5000, cobrado: 5000, naPorta: 0 }]);
  conferir('sem setorId: setor fica como estava', !('setor' in antigo) && seloSetor([antigo])[0].texto === 'PISTA');

  // o mesmo código de produto em OUTRO evento não é afetado
  const [doOutro] = await itensAtuais(outro.id, [{ produto: 'ingresso', nome: 'Pista · ingresso individual', setor: 'PISTA', setorId: pistaOutro.id, setorCor: '#F28C28' }]);
  conferir('outro evento intacto', doOutro.setor === 'PISTA' && doOutro.setorCor === '#F28C28' && doOutro.nome === 'Pista · ingresso individual');

  // setor apagado / produto inexistente (cortesia): fica a cópia
  const [cort] = await itensAtuais(ev.id, [{ produto: 'cortesia-socio', nome: 'Cortesia - Fulano', setor: 'CAMAROTE', setorId: 999999, setorCor: '#123456' }]);
  conferir('setor apagado e produto que não existe: cópia', cort.setor === 'CAMAROTE' && cort.setorCor === '#123456' && cort.nome === 'Cortesia - Fulano');

  // vários pedidos de uma vez (aba Ingressos / CSV)
  const lista = await pedidosAtuais(ev.id, [{ id: 1, itens: pago }, { id: 2, itens: [{ produto: 'mesa4', nome: 'Mesa', setor: 'MESA', setorId: mesa.id, setorCor: '#1F4FA3' }] }]);
  conferir('lista: VIP e MESA', lista[0].itens[0].setor === 'VIP' && lista[1].itens[0].setor === 'MESA' && lista[1].itens[0].setorCor === '#1F4FA3' && lista[1].itens[0].nome === 'Mesa');

  // sem nada para buscar
  conferir('sem evento nem setor: igual', (await itensAtuais(null, [{ produto: 'x', nome: 'X' }]))[0].nome === 'X');
  conferir('aplicar com mapa vazio: mesmo objeto', aplicarAtuais(pago, { setores: new Map(), produtos: new Map() })[0] === pago[0]);

  // QR: só o código do pedido entra na assinatura (setor/produto não fazem parte)
  const codigo = novoCodigo();
  conferir('QR continua válido', lerEntrada(payloadQr(codigo))?.codigo === codigo);

  for (const [nome, v] of ok) console.log(v ? 'ok  ' : 'FALHOU', nome);
  const falhas = ok.filter(([, v]) => !v).length;
  console.log(falhas ? `${falhas} falha(s)` : `todos os ${ok.length} passaram`);
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
