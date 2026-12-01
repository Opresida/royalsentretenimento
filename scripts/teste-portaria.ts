// Teste de concorrência da portaria: vários celulares lendo o MESMO ingresso ao mesmo tempo, só um passa.
// Roda contra um banco de TESTE: DATABASE_URL=<banco de teste> pnpm exec tsx scripts/teste-portaria.ts
// Cria um evento "teste-portaria" com pedidos pagos de mentira, testa e apaga tudo no fim.
import { sql } from 'drizzle-orm';
import { garantirEvento, rodar } from '../src/lib/tickets/estoque';
import { novoCodigo } from '../src/lib/tickets/codigo';
import { payloadQr } from '../src/lib/tickets/qr';
import { ler, registrarEntrada, registrarSaldo } from '../src/lib/tickets/portaria';
import type { EventoTicket } from '../src/data/tickets';

async function pedidoPago(eventoId: number, pessoas: number, naPorta = 0) {
  const codigo = novoCodigo();
  const [l] = await rodar(sql`
    insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
      nome, cpf, email, telefone, expira_em, aceite_em, teste, pago_em)
    values (${codigo}, ${eventoId}, 'pago', ${JSON.stringify([{ produto: 'x', nome: 'Teste', qtd: 1, pessoas }])}::jsonb, ${pessoas}, ${naPorta ? 'reserva50' : 'integral'}, 'pix',
      1000, 1000, ${naPorta}, 'TESTE Portaria', '00000000000', 'teste@exemplo.com', '92900000000', now(), now(), true, now())
    returning id`);
  return { id: Number(l.id), codigo };
}

const conta = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length;

async function main() {
  if (/royals(\?|$)/.test(new URL(process.env.DATABASE_URL ?? 'x://x/x').pathname + '?')) throw new Error('Isto parece o banco de PRODUÇÃO. Use o banco de teste.');
  const ev = await garantirEvento({ slug: 'teste-portaria', capacidade: 400 } as EventoTicket);
  const ok: boolean[] = [];

  const a = await pedidoPago(ev.id, 1);
  const r1 = await Promise.all([registrarEntrada(a.id, 1, 'cel-1'), registrarEntrada(a.id, 1, 'cel-2')]);
  ok.push(conta(r1, (x) => x !== null) === 1);
  console.log(`${ok.at(-1) ? 'OK  ' : 'FALHOU'} A · 2 celulares no mesmo ingresso individual ao mesmo tempo → ${conta(r1, (x) => x !== null)} entrada(s) (tem que ser 1)`);

  const b = await pedidoPago(ev.id, 4);
  const r2 = await Promise.all(Array.from({ length: 10 }, (_, i) => registrarEntrada(b.id, 1, `cel-${i}`)));
  const [eb] = await rodar(sql`select entraram from tk_pedidos where id = ${b.id}`);
  ok.push(conta(r2, (x) => x !== null) === 4 && Number(eb.entraram) === 4);
  console.log(`${ok.at(-1) ? 'OK  ' : 'FALHOU'} B · mesa de 4, 10 leituras simultâneas → ${conta(r2, (x) => x !== null)} entradas, contador ${eb.entraram}/4`);

  const c = await pedidoPago(ev.id, 1, 2500);
  const antes = await registrarEntrada(c.id, 1, 'cel-1');
  const saldos = await Promise.all(Array.from({ length: 5 }, (_, i) => registrarSaldo(c.id, `cel-${i}`)));
  const depois = await registrarEntrada(c.id, 1, 'cel-1');
  ok.push(antes === null && conta(saldos, Boolean) === 1 && depois !== null);
  console.log(`${ok.at(-1) ? 'OK  ' : 'FALHOU'} C · reserva 50%: entrada antes do saldo ${antes ? 'PASSOU (erro)' : 'barrada'}; 5 "recebido" simultâneos → ${conta(saldos, Boolean)} registrado; depois entrou: ${depois ? 'sim' : 'não'}`);

  const d = await pedidoPago(ev.id, 1);
  const r4 = await Promise.all(Array.from({ length: 20 }, (_, i) => ler(payloadQr(d.codigo), `cel-${i}`)));
  ok.push(conta(r4, (x) => x.situacao === 'liberado') === 1 && conta(r4, (x) => x.situacao === 'ja_entrou') === 19);
  console.log(`${ok.at(-1) ? 'OK  ' : 'FALHOU'} D · 20 leituras do QR ao mesmo tempo → ${conta(r4, (x) => x.situacao === 'liberado')} LIBERADO, ${conta(r4, (x) => x.situacao === 'ja_entrou')} JÁ ENTROU`);

  const forjado = await ler(`RT1.${d.codigo}.AAAAAAAAAAAAAAAAAAAAAAAA`, 'cel-1');
  ok.push(forjado.situacao === 'invalido');
  console.log(`${ok.at(-1) ? 'OK  ' : 'FALHOU'} E · QR com assinatura falsa → ${forjado.situacao}`);

  // F · convidado free do programa de promoters (fase 2): pedido 'cortesia' de valor 0 entra uma vez só, mostra de quem é o
  // convite e, cancelado pela Royals, o QR deixa de valer
  const codF = novoCodigo();
  const [f] = await rodar(sql`
    insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
      nome, cpf, email, telefone, expira_em, aceite_em, teste, pago_em, convidado_de)
    values (${codF}, ${ev.id}, 'cortesia', ${JSON.stringify([{ produto: 'convidado', nome: 'Convidado free', qtd: 1, pessoas: 1, setor: 'CONVIDADOS' }])}::jsonb, 1, 'convidado', 'cortesia',
      0, 0, 0, 'TESTE Convidado', '', 'teste@exemplo.com', '', now(), now(), true, now(), -1)
    returning id`);
  const r6 = await Promise.all(Array.from({ length: 10 }, (_, i) => ler(payloadQr(codF), `cel-${i}`)));
  await rodar(sql`update tk_pedidos set status = 'cancelado' where id = ${Number(f.id)}`);
  const cancelado = await ler(payloadQr(codF), 'cel-1');
  ok.push(conta(r6, (x) => x.situacao === 'liberado') === 1 && conta(r6, (x) => x.situacao === 'ja_entrou') === 9 && !!r6[0].convidadoDe && cancelado.situacao === 'cancelado');
  console.log(`${ok.at(-1) ? 'OK  ' : 'FALHOU'} F · convidado free, 10 leituras ao mesmo tempo → ${conta(r6, (x) => x.situacao === 'liberado')} LIBERADO, ${conta(r6, (x) => x.situacao === 'ja_entrou')} JÁ ENTROU ("${r6[0].convidadoDe}"); convite cancelado → ${cancelado.situacao}`);

  await rodar(sql`delete from tk_pedidos where evento_id = ${ev.id}`);
  await rodar(sql`delete from tk_eventos where id = ${ev.id}`);
  console.log(ok.every(Boolean) ? '\nTUDO CERTO: nenhuma entrada dupla.' : '\nHOUVE FALHA.');
  process.exit(ok.every(Boolean) ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
