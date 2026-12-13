// Pedidos da Royals Tickets: criar (reserva + cobrança no Asaas), acompanhar, vencer e receber os avisos do Asaas.
// O navegador só manda produto, quantidade, modalidade, método e os dados do comprador: preço, 50%, total e
// lotação são calculados aqui, a partir do catálogo (banco do /painel/eventos; reserva: src/data/tickets.ts).
// Fase 1 dos promoters: o pedido guarda o setor e o lote de cada item e quem trouxe a venda (promoter + recrutador).
import { after } from 'next/server';
import { and, eq, gt } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { metadeAgora, vendaAberta } from '@/data/tickets';
import { carregarEvento, type EventoVenda } from './catalogo';
import { promoterDoCodigo } from '@/lib/promoters/promoters';
import { avisarEstorno } from '@/lib/promoters/avisos';
import { conferirPosFechamento } from '@/lib/promoters/fechamento';
import { clienteAsaas, criarCobranca, excluirCobranca, lerCobranca, qrPix, ErroAsaas, PAGO, type PagamentoAsaas } from './asaas';
import { codigoValido, novoCodigo, referenciaAsaas } from './codigo';
import { payloadQr } from './qr';
import { itensAtuais } from './itens-atuais';
import { garantirEvento, liberar, marcarPago, pendentesVencidos, reservar, reservarVerificacao, trocarStatus, lerEstoque, OCUPA } from './estoque';
import { celularValido, cpfValido, digitos, emailValido, nomeValido } from './validacao';
import { enviarConfirmacao } from './email';
import { sincronizarFinanceiro } from './financeiro';

const { tkPedidos, tkEventos, tkWebhookEventos } = schema;

export type ItemPedido = {
  produto: string; nome: string; qtd: number; preco: number; pessoas: number; subtotal: number; cobrado: number; naPorta: number;
  // desde a fase 1 dos promoters (pedidos antigos não têm): setor e lote do momento da compra
  setor?: string; setorId?: number | null; setorCor?: string | null; loteId?: number | null; lote?: string;
};

/** mínimo do Asaas para cobrança no cartão de crédito (centavos) */
export const MINIMO_CARTAO = 500;

export class ErroPedido extends Error {
  constructor(public codigoHttp: number, mensagem: string, public extra?: Record<string, unknown>) { super(mensagem); }
}

const hojeManaus = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date());

/** monta itens e valores a partir do catálogo (preço do lote em vigor); nada vem de preço do navegador */
export function calcularPedido(e: EventoVenda, entrada: { itens: { produto: string; qtd: number }[]; modalidade: string }) {
  const reserva = entrada.modalidade === 'reserva50';
  const itens: ItemPedido[] = [];
  const contadores: Record<string, number> = {};
  const limites: { chave: string; max: number; tipo: 'setor' | 'lote' }[] = [];
  for (const p of e.produtos) {
    const qtd = entrada.itens.filter((i) => i.produto === p.id).reduce((s, i) => s + (Number.isInteger(i.qtd) ? i.qtd : 0), 0);
    if (!qtd) continue;
    if (qtd < 0 || qtd > p.maxPorPedido) throw new ErroPedido(400, `${p.nome}: no máximo ${p.maxPorPedido} por pedido.`);
    if (!p.ativo) throw new ErroPedido(400, 'Produto inválido.');
    if (!p.lote) throw new ErroPedido(409, `${p.nome}: esgotado.`);
    const preco = p.lote.preco;
    const subtotal = preco * qtd;
    const cobrado = reserva && p.reserva50 ? metadeAgora(subtotal) : subtotal;
    itens.push({ produto: p.id, nome: p.nome, qtd, preco, pessoas: p.pessoas * qtd, subtotal, cobrado, naPorta: subtotal - cobrado,
      setor: p.setor, setorId: p.setorId, setorCor: p.setorCor ?? null, loteId: p.lote.id, lote: p.lote.unico ? undefined : p.lote.nome });
    if (p.setorId) {
      const k = `s${p.setorId}`;
      contadores[k] = (contadores[k] ?? 0) + p.pessoas * qtd;
      if (p.capacidadeSetor != null && !limites.some((l) => l.chave === k)) limites.push({ chave: k, max: p.capacidadeSetor, tipo: 'setor' });
    }
    if (p.lote.id) {
      const k = `l${p.lote.id}`;
      contadores[k] = (contadores[k] ?? 0) + qtd;
      if (p.quantidadeLote != null) limites.push({ chave: k, max: p.quantidadeLote, tipo: 'lote' });
    }
  }
  if (entrada.itens.some((i) => !e.produtos.some((p) => p.id === i.produto))) throw new ErroPedido(400, 'Produto inválido.');
  if (!itens.length) throw new ErroPedido(400, 'Escolha ao menos um ingresso ou mesa.');
  if (reserva && !itens.some((i) => i.naPorta > 0)) throw new ErroPedido(400, 'A reserva de 50% não vale para estes itens.');
  const total = itens.reduce((s, i) => s + i.subtotal, 0);
  const valorCobrado = itens.reduce((s, i) => s + i.cobrado, 0);
  return { itens, total, valorCobrado, valorNaPorta: total - valorCobrado, pessoas: itens.reduce((s, i) => s + i.pessoas, 0), modalidade: reserva ? 'reserva50' : 'integral', contadores, limites };
}

export type EntradaPedido = {
  evento: string; itens: { produto: string; qtd: number }[]; modalidade: string; metodo: string;
  nome: string; cpf: string; email: string; celular: string; termos: boolean;
  /** código do promoter (?p=CODIGO): vem do checkout ou do cookie do último link clicado */
  convite?: string | null;
};

export async function criarPedido(entrada: EntradaPedido, ctx: { ip: string | null; origem: string }) {
  let e = await carregarEvento(String(entrada.evento));
  if (!e) throw new ErroPedido(404, 'Evento não encontrado.');
  if (!vendaAberta(e)) throw new ErroPedido(409, 'As vendas deste evento estão encerradas.');
  const metodo = entrada.metodo === 'cartao' ? 'cartao' : entrada.metodo === 'pix' ? 'pix' : null;
  if (!metodo) throw new ErroPedido(400, 'Escolha Pix ou cartão.');
  const nome = String(entrada.nome ?? '').trim().replace(/\s+/g, ' ');
  const cpf = digitos(entrada.cpf, 11);
  const email = String(entrada.email ?? '').trim().toLowerCase();
  const celular = digitos(entrada.celular, 11);
  if (!nomeValido(nome)) throw new ErroPedido(400, 'Informe nome e sobrenome.');
  if (!cpfValido(cpf)) throw new ErroPedido(400, 'CPF inválido.');
  if (!emailValido(email)) throw new ErroPedido(400, 'E-mail inválido.');
  if (!celularValido(celular)) throw new ErroPedido(400, 'Celular inválido (DDD + 9 dígitos).');
  if (entrada.termos !== true) throw new ErroPedido(400, 'É preciso aceitar os termos de compra.');
  const pedidoItens = Array.isArray(entrada.itens) ? entrada.itens : [];
  let c = calcularPedido(e, { itens: pedidoItens, modalidade: String(entrada.modalidade) });
  // o Asaas recusa cartão abaixo de R$ 5,00 (lote barato ou reserva de 50% de um valor pequeno): avisa antes de reservar
  if (metodo === 'cartao' && c.valorCobrado < MINIMO_CARTAO) throw new ErroPedido(400, 'No cartão, o valor mínimo é R$ 5,00. Pague com Pix ou escolha pagar 100%.');
  // programa de promoters: só nos eventos com o programa ligado; código inválido ou promoter pausado = compra sem convite
  const conv = e.programaPromoters ? await promoterDoCodigo(entrada.convite).catch(() => null) : null;

  const est = await garantirEvento(e);
  const db = await getDb();
  // um pedido aguardando pagamento por CPF: quem clicou duas vezes volta para o mesmo pedido
  const [aberto] = await db.select({ codigo: tkPedidos.codigo }).from(tkPedidos)
    .where(and(eq(tkPedidos.eventoId, est.id), eq(tkPedidos.cpf, cpf), eq(tkPedidos.status, 'pendente'), gt(tkPedidos.expiraEm, new Date()))).limit(1);
  if (aberto) return { codigo: aberto.codigo, existente: true };

  const codigo = novoCodigo();
  const montar = () => ({ codigo, eventoId: est.id, itens: c.itens, pessoas: c.pessoas, modalidade: c.modalidade, metodo, total: c.total, valorCobrado: c.valorCobrado,
    valorNaPorta: c.valorNaPorta, nome, cpf, email, telefone: celular, minutos: e!.reservaMinutos, ip: ctx.ip, teste: /^teste\b/i.test(nome),
    contadores: c.contadores, limites: c.limites, promoterId: conv?.promoterId ?? null, recrutadorId: conv?.recrutadorId ?? null, promoterCodigo: conv?.codigo ?? null });
  let id = await reservar(montar());
  if (id === null) {
    // lotado (evento, setor) ou o lote virou agora: solta as reservas vencidas, relê o catálogo (preço do lote novo) e tenta de novo
    await expirarVencidos(est.id, 25);
    const fresco = await carregarEvento(e.slug);
    if (fresco) { e = fresco; c = calcularPedido(e, { itens: pedidoItens, modalidade: String(entrada.modalidade) }); }
    id = await reservar(montar());
  } else {
    after(() => expirarVencidos(est.id, 5).catch(() => {}));
  }
  if (id === null) {
    const { capacidade, ocupado } = await lerEstoque(est.id);
    const setorCheio = e.produtos.find((p) => c.itens.some((i) => i.produto === p.id) && p.restantesSetor != null && p.restantesSetor < c.itens.filter((i) => i.setorId === p.setorId).reduce((s, i) => s + i.pessoas, 0));
    if (setorCheio && capacidade - ocupado >= c.pessoas) {
      throw new ErroPedido(409, setorCheio.restantesSetor ? `Restam só ${setorCheio.restantesSetor} lugares em ${setorCheio.setor}. Diminua a quantidade.` : `${setorCheio.setor}: esgotado.`, { restantes: Math.max(0, capacidade - ocupado) });
    }
    throw new ErroPedido(409, capacidade - ocupado > 0 ? `Restam só ${capacidade - ocupado} lugares. Diminua a quantidade.` : 'Esgotado.', { restantes: Math.max(0, capacidade - ocupado) });
  }

  try {
    const cliente = await clienteAsaas({ nome, cpf, email, celular });
    const resumo = c.itens.map((i) => `${i.qtd}× ${i.nome}`).join(', ');
    const pg = await criarCobranca({
      cliente, metodo, valor: c.valorCobrado, vencimento: hojeManaus(), referencia: referenciaAsaas(codigo),
      descricao: `Royals Tickets · ${e.nome} ${e.data.split('-').reverse().slice(0, 2).join('/')} · ${resumo}${c.modalidade === 'reserva50' ? ` · Reserva 50% (na porta: R$ ${(c.valorNaPorta / 100).toFixed(2).replace('.', ',')})` : ''} · Pedido ${codigo}`,
      retorno: metodo === 'cartao' ? `${ctx.origem}/${e.slug}/pedido/${codigo}` : undefined,
    });
    let pix: { encodedImage: string; payload: string } | null = null;
    if (metodo === 'pix') pix = await qrPix(pg.id);
    await db.update(tkPedidos).set({
      asaasClienteId: cliente, asaasPagamentoId: pg.id, asaasStatus: pg.status, invoiceUrl: pg.invoiceUrl ?? null,
      pixPayload: pix?.payload ?? null, pixImagem: pix?.encodedImage ?? null, atualizadoEm: new Date(),
    }).where(eq(tkPedidos.id, id));
  } catch (err) {
    console.error('[tickets] falha ao cobrar no Asaas', codigo, err instanceof Error ? err.message : err);
    await liberar(id, ['pendente'], 'falhou', err instanceof ErroAsaas ? `Asaas: ${err.detalhe.slice(0, 200)}` : 'Falha ao criar a cobrança');
    throw new ErroPedido(502, 'Não conseguimos gerar o pagamento agora. Nenhum valor foi cobrado: tente de novo em instantes.');
  }
  return { codigo, existente: false };
}

/** pagamento confirmado: marca, manda o e-mail e atualiza o Financeiro (depois da resposta) */
async function aoPagar(id: number, p: { status: string; netValue?: number }) {
  const r = await marcarPago(id, { asaasStatus: p.status, liquido: p.netValue != null ? Math.round(p.netValue * 100) : null });
  if (r !== 'ja_pago') after(() => enviarConfirmacao(id).catch((e) => console.error('[tickets] e-mail', e)));
  // fase 3 dos promoters: pago DEPOIS de as comissões do evento fecharem → alerta para o admin (nunca recalcula sozinho)
  if (r !== 'ja_pago') await posFechamento(id, 'pago');
  return r;
}

/** alerta de comissão depois do fechamento: falhar aqui não pode derrubar o aviso do Asaas */
async function posFechamento(id: number, motivo: 'reembolso' | 'contestacao' | 'pago') {
  await conferirPosFechamento(id, motivo).catch((e) => console.error('[promoters] alerta pós-fechamento', e instanceof Error ? e.message : e));
}

/** consulta o Asaas sobre um pedido pendente (quando o aviso demora ou a reserva venceu) */
export async function conferirNoAsaas(pedido: { id: number; asaasPagamentoId: string | null; expiraEm: Date; eventoId: number }, vencido: boolean) {
  if (!pedido.asaasPagamentoId) {
    if (vencido) await liberar(pedido.id, ['pendente'], 'expirado');
    return;
  }
  let pg: PagamentoAsaas | null = null;
  try { pg = await lerCobranca(pedido.asaasPagamentoId); } catch (e) { if (!(e instanceof ErroAsaas && e.status === 404)) throw e; }
  if (pg && PAGO.has(pg.status)) { await aoPagar(pedido.id, pg); return; }
  if (!vencido) return;
  if (pg?.status === 'AWAITING_RISK_ANALYSIS') {
    // cartão em análise antifraude: segura a reserva mais 15 min
    const db = await getDb();
    await db.update(tkPedidos).set({ expiraEm: new Date(Date.now() + 15 * 60000), asaasStatus: pg.status }).where(eq(tkPedidos.id, pedido.id));
    return;
  }
  await excluirCobranca(pedido.asaasPagamentoId); // o Pix/fatura deixa de valer antes de soltar o lugar
  await liberar(pedido.id, ['pendente'], 'expirado');
}

/** solta reservas vencidas (preguiçoso: roda nas compras, nas consultas do pedido e na aba do Financeiro) */
export async function expirarVencidos(eventoId?: number, limite = 10) {
  const ids = await pendentesVencidos(eventoId, limite);
  const db = await getDb();
  let mudou = false;
  for (const id of ids) {
    if (!(await reservarVerificacao(id, 20, true))) continue;
    const [p] = await db.select().from(tkPedidos).where(eq(tkPedidos.id, id)).limit(1);
    if (!p) continue;
    try { await conferirNoAsaas(p, true); mudou = true; } catch (e) { console.error('[tickets] expirar', p.codigo, e instanceof Error ? e.message : e); }
  }
  if (mudou && eventoId) await sincronizarFinanceiro(eventoId).catch(() => {});
}

/** dados do pedido para a página pública /<evento>/pedido/<codigo> (sem CPF, e-mail ou telefone) */
export async function pedidoPublico(codigoBruto: string) {
  const codigo = codigoValido(codigoBruto);
  if (!codigo) return null;
  const db = await getDb();
  let [p] = await db.select().from(tkPedidos).where(eq(tkPedidos.codigo, codigo)).limit(1);
  if (!p) return null;
  if (p.status === 'pendente') {
    const vencido = p.expiraEm.getTime() < Date.now();
    // o aviso do Asaas pode atrasar: a cada 20 s alguém que está olhando o pedido confere direto no Asaas
    if (await reservarVerificacao(p.id, vencido ? 0 : 20, vencido)) {
      try { await conferirNoAsaas(p, vencido); } catch (e) { console.error('[tickets] conferir', codigo, e instanceof Error ? e.message : e); }
      [p] = await db.select().from(tkPedidos).where(eq(tkPedidos.id, p.id)).limit(1);
      if (p.status !== 'pendente') await sincronizarFinanceiro(p.eventoId).catch(() => {});
    }
  }
  const [ev] = await db.select({ slug: tkEventos.slug }).from(tkEventos).where(eq(tkEventos.id, p.eventoId)).limit(1);
  return {
    codigo: p.codigo, evento: ev?.slug ?? '', status: p.status, itens: await itensAtuais(p.eventoId, p.itens as ItemPedido[]), modalidade: p.modalidade, metodo: p.metodo,
    total: p.total, valorCobrado: p.valorCobrado, valorNaPorta: p.valorNaPorta, primeiroNome: p.nome.split(' ')[0],
    expiraEm: p.expiraEm.toISOString(), pagoEm: p.pagoEm?.toISOString() ?? null,
    pix: p.status === 'pendente' && p.pixPayload ? { payload: p.pixPayload, imagem: p.pixImagem } : null,
    invoiceUrl: p.status === 'pendente' ? p.invoiceUrl : null,
    emAnalise: p.asaasStatus === 'AWAITING_RISK_ANALYSIS',
    // QR do ingresso: só para pedido pago (vale também na reserva de 50%, com o saldo pago na entrada)
    qr: p.status === 'pago' ? payloadQr(p.codigo) : null,
    entraram: p.entraram, pessoas: p.pessoas, saldoRecebido: p.saldoRecebidoEm != null,
  };
}
export type PedidoPublico = NonNullable<Awaited<ReturnType<typeof pedidoPublico>>>;

// ——— avisos (webhook) do Asaas ———
type Aviso = { id?: string; event?: string; payment?: PagamentoAsaas & { externalReference?: string | null } };

export async function processarAviso(aviso: Aviso): Promise<{ ignorado?: string; ok?: string }> {
  const pg = aviso.payment;
  const tipo = String(aviso.event ?? '');
  const ref = pg?.externalReference ?? '';
  // a conta é compartilhada (DGFlow): o que não é nosso é ignorado sem guardar nada
  if (!pg || !ref.startsWith('RT-')) return { ignorado: 'não é da Royals Tickets' };
  const codigo = codigoValido(ref.slice(3));
  if (!codigo) return { ignorado: 'referência inválida' };
  const db = await getDb();
  const [p] = await db.select().from(tkPedidos).where(eq(tkPedidos.codigo, codigo)).limit(1);
  const idAviso = String(aviso.id ?? `${tipo}:${pg.id}:${pg.status}`);
  // idempotência: o mesmo aviso nunca é processado duas vezes
  const [novo] = await db.insert(tkWebhookEventos).values({ asaasEventoId: idAviso, tipo, pagamentoId: pg.id, pedidoId: p?.id ?? null, payload: aviso as never })
    .onConflictDoNothing().returning({ id: tkWebhookEventos.id });
  if (!novo) return { ignorado: 'aviso repetido' };
  if (!p) return { ignorado: 'pedido não encontrado' };
  try {
    if (p.asaasPagamentoId && p.asaasPagamentoId !== pg.id) {
      await db.update(tkPedidos).set({ alerta: `Aviso de outra cobrança (${pg.id}) para este pedido.` }).where(eq(tkPedidos.id, p.id));
      return { ignorado: 'cobrança diferente da do pedido' };
    }
    const liquido = pg.netValue != null ? Math.round(pg.netValue * 100) : null;
    await db.update(tkPedidos).set({ asaasStatus: pg.status, ...(liquido != null ? { valorLiquido: liquido } : {}), atualizadoEm: new Date() }).where(eq(tkPedidos.id, p.id));
    if (Math.round(pg.value * 100) !== p.valorCobrado) {
      await db.update(tkPedidos).set({ alerta: `Valor no Asaas (${pg.value}) diferente do pedido.` }).where(eq(tkPedidos.id, p.id));
    }
    switch (tipo) {
      case 'PAYMENT_CONFIRMED':
      case 'PAYMENT_RECEIVED':
        await aoPagar(p.id, pg);
        break;
      case 'PAYMENT_DELETED':
      case 'PAYMENT_OVERDUE':
        await liberar(p.id, ['pendente'], 'cancelado');
        break;
      case 'PAYMENT_REFUNDED':
        // fase 2 dos promoters: a venda sai da comissão e o promoter (e o recrutador da equipe) vê o aviso no painel
        if (await liberar(p.id, ['pago', 'chargeback'], 'reembolsado')) {
          await avisarEstorno(p.id, 'reembolso').catch((e) => console.error('[promoters] aviso', e instanceof Error ? e.message : e));
          await posFechamento(p.id, 'reembolso');
        }
        break;
      case 'PAYMENT_PARTIALLY_REFUNDED':
        await db.update(tkPedidos).set({ alerta: 'Reembolso parcial no Asaas: confira o valor.' }).where(eq(tkPedidos.id, p.id));
        break;
      case 'PAYMENT_CHARGEBACK_REQUESTED':
      case 'PAYMENT_CHARGEBACK_DISPUTE':
      case 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL':
        if (await trocarStatus(p.id, ['pago'], 'chargeback', `Chargeback: ${tipo}`)) {
          await avisarEstorno(p.id, 'contestacao').catch((e) => console.error('[promoters] aviso', e instanceof Error ? e.message : e));
          await posFechamento(p.id, 'contestacao');
        }
        break;
      case 'PAYMENT_RESTORED':
        await db.update(tkPedidos).set({ alerta: 'Cobrança restaurada no Asaas depois de excluída.' }).where(eq(tkPedidos.id, p.id));
        break;
      default:
        // CREATED, UPDATED, análise de risco, recusa do cartão, reembolso em andamento: só o status do Asaas muda
        if (PAGO.has(pg.status) && OCUPA.includes(p.status)) await aoPagar(p.id, pg);
    }
    after(() => sincronizarFinanceiro(p.eventoId).catch((e) => console.error('[tickets] financeiro', e)));
    return { ok: tipo };
  } catch (e) {
    // falhou no meio: apaga o registro para o Asaas mandar de novo
    await db.delete(tkWebhookEventos).where(eq(tkWebhookEventos.id, novo.id));
    throw e;
  }
}

/** disponibilidade por evento para o checkout (lugares livres) */
export async function disponibilidade(slug: string) {
  const e = await carregarEvento(slug);
  if (!e) return null;
  const est = await garantirEvento(e);
  return { restantes: Math.max(0, est.capacidade - est.ocupado), aberta: vendaAberta(e) };
}

