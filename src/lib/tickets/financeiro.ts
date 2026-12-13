// Royals Tickets × Financeiro (pedido do Humberto, 28/11/2026: "acompanhamento na aba financeira, dentro do evento,
// na parte da ticketeira").
// - O evento de venda liga a uma edição do Financeiro (tk_eventos.fin_evento_id). Liga sozinho à edição da série com
//   a mesma data (serieFinanceiro + data em src/data/tickets.ts) ou pelo botão "Ligar" na aba Ingressos.
// - As vendas pagas viram lançamentos AUTOMÁTICOS (origem 'royals_tickets', uma linha por produto, chave única):
//   Bilheteria recebida, saldo dos 50% a receber na porta e as tarifas do Asaas. São recalculados a cada mudança,
//   não somam duas vezes e não são editáveis à mão. Pedidos de teste ficam de fora.
import { sql } from 'drizzle-orm';
import { corSetor, setorDe, type Setor } from '@/data/tickets';
import { carregarEvento, type EventoVenda } from './catalogo';
import { rodar, OCUPA } from './estoque';
import type { ItemPedido } from './pedidos';
import { pedidosAtuais } from './itens-atuais';

export const ORIGEM = 'royals_tickets';
export const ROTULO = 'Royals Tickets (automático)';
const PAGOS = ['pago', 'chargeback'];

type TkLinha = { id: number; slug: string; capacidade: number; ocupado: number; finEventoId: number | null };

// catálogo do evento (banco do /painel/eventos; reserva: src/data/tickets.ts)
async function config(slug: string): Promise<EventoVenda | undefined> { return carregarEvento(slug); }

async function lerTk(where: ReturnType<typeof sql>): Promise<TkLinha[]> {
  const r = await rodar(sql`select id, slug, capacidade, ocupado, fin_evento_id from tk_eventos ${where} order by id`);
  return r.map((l) => ({ id: Number(l.id), slug: String(l.slug), capacidade: Number(l.capacidade), ocupado: Number(l.ocupado), finEventoId: l.fin_evento_id == null ? null : Number(l.fin_evento_id) }));
}

/** confere a ligação com o Financeiro; sem ligação (ou edição apagada), procura a edição da série com a mesma data */
async function vincular(tk: TkLinha): Promise<number | null> {
  if (tk.finEventoId) {
    const [ok] = await rodar(sql`select id from fin_eventos where id = ${tk.finEventoId}`);
    if (ok) return tk.finEventoId;
  }
  const c = await config(tk.slug);
  let achado: number | null = null;
  if (c?.serieFinanceiro) {
    const [ed] = await rodar(sql`
      select e.id from fin_eventos e join fin_series s on s.id = e.serie_id
      where lower(s.nome) = lower(${c.serieFinanceiro}) and e.data = ${c.data} order by e.id limit 1`);
    if (ed) achado = Number(ed.id);
  }
  if (achado !== tk.finEventoId) await rodar(sql`update tk_eventos set fin_evento_id = ${achado} where id = ${tk.id}`);
  return achado;
}

export async function ligarEvento(tkId: number, finEventoId: number | null) {
  await rodar(sql`update tk_eventos set fin_evento_id = ${finEventoId} where id = ${tkId}`);
  if (finEventoId === null) await rodar(sql`delete from fin_lancamentos where origem = ${ORIGEM} and origem_chave like ${`tk:${tkId}:%`}`);
  await sincronizarFinanceiro(tkId);
}

type PedidoLinha = {
  id: number; codigo: string; status: string; itens: ItemPedido[]; pessoas: number; modalidade: string; metodo: string; total: number;
  valorCobrado: number; valorNaPorta: number; valorLiquido: number | null; saldoRecebido: boolean; nome: string; cpf: string; email: string;
  telefone: string; criadoEm: Date; pagoEm: Date | null; expiraEm: Date; asaasStatus: string | null; alerta: string | null; teste: boolean; pagamentoId: string | null;
  entraram: number; primeiraEntrada: Date | null; ultimaEntrada: Date | null;
};

// convidados free do programa de promoters (convidado_de preenchido; cortesia ou convite cancelado) ficam fora: não são venda nem receita
async function pedidosDo(tkId: number): Promise<PedidoLinha[]> {
  const r = await rodar(sql`
    select id, codigo, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta, valor_liquido, saldo_recebido_em,
      nome, cpf, email, telefone, criado_em, pago_em, expira_em, asaas_status, alerta, teste, asaas_pagamento_id, entraram,
      (select min(em) from tk_entradas e where e.pedido_id = tk_pedidos.id and e.tipo = 'entrada') as primeira,
      (select max(em) from tk_entradas e where e.pedido_id = tk_pedidos.id and e.tipo = 'entrada') as ultima
    from tk_pedidos where evento_id = ${tkId} and convidado_de is null order by id desc`);
  // setor (nome, cor) e nome do produto atuais (aba Ingressos e CSV)
  return pedidosAtuais(tkId, r.map((l) => ({
    id: Number(l.id), codigo: String(l.codigo), status: String(l.status), itens: (typeof l.itens === 'string' ? JSON.parse(l.itens) : l.itens) as ItemPedido[],
    pessoas: Number(l.pessoas), modalidade: String(l.modalidade), metodo: String(l.metodo), total: Number(l.total), valorCobrado: Number(l.valor_cobrado),
    valorNaPorta: Number(l.valor_na_porta), valorLiquido: l.valor_liquido == null ? null : Number(l.valor_liquido), saldoRecebido: l.saldo_recebido_em != null,
    nome: String(l.nome), cpf: String(l.cpf), email: String(l.email), telefone: String(l.telefone), criadoEm: new Date(String(l.criado_em)),
    pagoEm: l.pago_em ? new Date(String(l.pago_em)) : null, expiraEm: new Date(String(l.expira_em)), asaasStatus: l.asaas_status ? String(l.asaas_status) : null,
    alerta: l.alerta ? String(l.alerta) : null, teste: l.teste === true || l.teste === 't', pagamentoId: l.asaas_pagamento_id ? String(l.asaas_pagamento_id) : null,
    entraram: Number(l.entraram ?? 0), primeiraEntrada: l.primeira ? new Date(String(l.primeira)) : null, ultimaEntrada: l.ultima ? new Date(String(l.ultima)) : null,
  })));
}

/** números do evento de venda (só pedidos reais; os de teste ficam fora) */
function resumir(c: EventoVenda | undefined, tk: TkLinha, todos: PedidoLinha[]) {
  const reais = todos.filter((p) => !p.teste);
  const pagos = reais.filter((p) => PAGOS.includes(p.status));
  const produtos = (c?.produtos ?? []).map((pr) => {
    let qtd = 0, bruto = 0, cobrado = 0, liquido = 0, naPorta = 0, portaRecebida = 0;
    for (const p of pagos) for (const i of p.itens) {
      if (i.produto !== pr.id) continue;
      qtd += i.qtd; bruto += i.subtotal; cobrado += i.cobrado; naPorta += i.naPorta;
      if (p.saldoRecebido) portaRecebida += i.naPorta;
      // o líquido do Asaas é por cobrança: divide entre os itens na proporção do que cada um cobrou
      liquido += p.valorLiquido != null && p.valorCobrado ? Math.round((p.valorLiquido * i.cobrado) / p.valorCobrado) : i.cobrado;
    }
    const cor = corSetor(pr.setor, pr.setorCor);
    return { id: pr.id, nome: pr.nome, preco: pr.preco, pessoas: pr.pessoas, setor: pr.setor, cor: cor.cor, corTexto: cor.texto, qtd, bruto, cobrado, liquido, naPorta, portaRecebida };
  });
  const pendentes = reais.filter((p) => p.status === 'pendente');
  const reservas50 = pagos.filter((p) => p.modalidade === 'reserva50');
  const pessoasPagas = pagos.reduce((s, p) => s + p.pessoas, 0);
  const pessoasPendentes = pendentes.reduce((s, p) => s + p.pessoas, 0);
  const tarifas = pagos.reduce((s, p) => s + (p.valorLiquido != null ? p.valorCobrado - p.valorLiquido : 0), 0);
  return {
    capacidade: tk.capacidade, ocupado: tk.ocupado, pessoasPagas, pessoasPendentes, produtos, tarifas,
    pendentes, reservas50, saldoPorta: reservas50.reduce((s, p) => s + (p.saldoRecebido ? 0 : p.valorNaPorta), 0),
    saldoPortaRecebido: reservas50.reduce((s, p) => s + (p.saldoRecebido ? p.valorNaPorta : 0), 0),
    estornos: reais.filter((p) => ['reembolsado', 'chargeback'].includes(p.status) || p.alerta),
    testes: todos.filter((p) => p.teste).length,
    // cortesias lançadas pela Royals (não são venda): pessoas por rótulo do item, ex. "Cortesia - Aniversário Wildson"
    cortesias: Object.values(reais.filter((p) => p.status === 'cortesia').reduce<Record<string, { rotulo: string; pessoas: number; entraram: number }>>((m, p) => {
      const rotulo = p.itens[0]?.nome ?? 'Cortesia';
      const g = (m[rotulo] ??= { rotulo, pessoas: 0, entraram: 0 });
      g.pessoas += p.pessoas; g.entraram += p.entraram;
      return m;
    }, {})),
    pedidos: reais,
    // portaria
    entraram: pagos.reduce((s, p) => s + p.entraram, 0),
    // por setor: vendidos (pessoas) e entraram. Pedido com os dois setores conta as entradas à parte ("misto").
    // setores do catálogo (na ordem do evento) + os que só aparecem em pedidos antigos
    porSetor: [...new Set<Setor>([...(c?.produtos ?? []).map((pr) => pr.setor), ...pagos.flatMap((p) => p.itens.map((i) => setorDe(i)))])].map((setor) => {
      let vendidos = 0, entraram = 0;
      for (const p of pagos) {
        const set = new Set(p.itens.map((i) => setorDe(i)));
        vendidos += p.itens.filter((i) => setorDe(i) === setor).reduce((s, i) => s + i.pessoas, 0);
        if (set.size === 1 && set.has(setor)) entraram += p.entraram;
      }
      const cor = corSetor(setor, c?.produtos.find((pr) => pr.setor === setor)?.setorCor);
      return { setor, vendidos, entraram, cor: cor.cor, corTexto: cor.texto };
    }),
    entraramMistos: pagos.filter((p) => new Set(p.itens.map((i) => setorDe(i))).size > 1).reduce((s, p) => s + p.entraram, 0),
    faltam: pagos.filter((p) => p.entraram < p.pessoas),
  };
}

/** recalcula os lançamentos automáticos do evento ligado (não mexe em evento fechado) */
export async function sincronizarFinanceiro(tkId: number) {
  const [tk] = await lerTk(sql`where id = ${tkId}`);
  if (!tk) return;
  const finId = await vincular(tk);
  // linhas automáticas que ficaram em outra edição (ligação trocada) saem
  await rodar(sql`delete from fin_lancamentos where origem = ${ORIGEM} and origem_chave like ${`tk:${tk.id}:%`}
    and (evento_id is distinct from ${finId}) and evento_id in (select id from fin_eventos where status <> 'fechado')`);
  if (!finId) return;
  const [fin] = await rodar(sql`select status from fin_eventos where id = ${finId}`);
  if (!fin || fin.status === 'fechado') return;
  const c = await config(tk.slug);
  const r = resumir(c, tk, await pedidosDo(tk.id));
  const data = c?.data ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date());
  const linhas: { chave: string; tipo: string; descricao: string; categoria: string; valor: number; quitado: boolean }[] = [];
  for (const p of r.produtos) {
    linhas.push({ chave: `tk:${tk.id}:produto:${p.id}`, tipo: 'receita', categoria: 'Bilheteria', quitado: true, valor: p.cobrado + p.portaRecebida,
      descricao: `${ROTULO} · ${p.nome} · ${p.qtd} ${p.qtd === 1 ? 'vendido' : 'vendidos'}` });
  }
  linhas.push({ chave: `tk:${tk.id}:saldo_porta`, tipo: 'receita', categoria: 'Bilheteria', quitado: false, valor: r.saldoPorta,
    descricao: `${ROTULO} · Saldo das reservas de 50% a receber na porta` });
  linhas.push({ chave: `tk:${tk.id}:tarifas`, tipo: 'custo', categoria: 'Taxas', quitado: true, valor: r.tarifas, descricao: `${ROTULO} · Tarifas do Asaas` });
  for (const l of linhas) {
    if (l.valor <= 0) { await rodar(sql`delete from fin_lancamentos where origem_chave = ${l.chave}`); continue; }
    await rodar(sql`
      insert into fin_lancamentos (evento_id, tipo, descricao, categoria, valor, quitado, data, vencimento, origem, origem_chave, mostrar_ao_socio)
      values (${finId}, ${l.tipo}, ${l.descricao}, ${l.categoria}, ${l.valor}, ${l.quitado}, ${data}, ${l.quitado ? null : data}, ${ORIGEM}, ${l.chave}, false)
      on conflict (origem_chave) do update set evento_id = excluded.evento_id, descricao = excluded.descricao, valor = excluded.valor,
        quitado = excluded.quitado, data = excluded.data, vencimento = excluded.vencimento, atualizado_em = now()`);
  }
}

/** tudo o que a aba "Ingressos · Royals Tickets" mostra para uma edição do Financeiro */
export async function painelIngressos(finEventoId: number) {
  // liga sozinho o que ainda não tem edição (série + mesma data)
  for (const tk of await lerTk(sql`where fin_evento_id is null`)) await vincular(tk);
  const ligados = await lerTk(sql`where fin_evento_id = ${finEventoId}`);
  const soltos = await Promise.all((await lerTk(sql`where fin_evento_id is null`)).map(async (t) => ({ ...t, config: await config(t.slug) })));
  const vendas = [];
  for (const tk of ligados) {
    const c = await config(tk.slug);
    const todos = await pedidosDo(tk.id);
    const [conf] = await rodar(sql`select coalesce(sum(pessoas), 0) as soma from tk_pedidos where evento_id = ${tk.id} and status in (${sql.join(OCUPA.map((s) => sql`${s}`), sql`, `)})`);
    // entradas por meia hora (horário de Manaus), sem os pedidos de teste
    const faixas = await rodar(sql`
      select to_char(date_trunc('hour', e.em at time zone 'America/Manaus')
               + floor(extract(minute from e.em at time zone 'America/Manaus') / 30) * interval '30 minutes', 'DD/MM HH24:MI') as faixa,
             sum(case when e.tipo = 'entrada' then e.pessoas when e.tipo = 'desfeita' then -e.pessoas else 0 end) as n,
             min(e.em) as ordem
      from tk_entradas e join tk_pedidos p on p.id = e.pedido_id
      where p.evento_id = ${tk.id} and not p.teste and e.tipo in ('entrada', 'desfeita')
      group by 1 order by 3`);
    const porMeiaHora = faixas.map((f) => ({ faixa: String(f.faixa), n: Number(f.n) }));
    vendas.push({ tk, config: c, ...resumir(c, tk, todos), conferencia: Number(conf.soma), porMeiaHora });
  }
  const [manuais] = await rodar(sql`select count(*) as n, coalesce(sum(valor), 0) as v from fin_lancamentos
    where evento_id = ${finEventoId} and tipo = 'receita' and categoria = 'Bilheteria' and origem <> ${ORIGEM}`);
  return { vendas, soltos, bilheteriaManual: { n: Number(manuais.n), valor: Number(manuais.v) } };
}
export type PainelIngressos = Awaited<ReturnType<typeof painelIngressos>>;

/** saldo dos 50% recebido na porta (ou desfaz) */
export async function marcarSaldoPorta(pedidoId: number, recebido: boolean) {
  const [p] = await rodar(sql`update tk_pedidos set saldo_recebido_em = ${recebido ? sql`now()` : sql`null`}, atualizado_em = now()
    where id = ${pedidoId} and modalidade = 'reserva50' and status in ('pago', 'chargeback') returning evento_id`);
  if (p) await sincronizarFinanceiro(Number(p.evento_id));
  return !!p;
}

export async function pedidosCsv(tkId: number) {
  return pedidosDo(tkId);
}
