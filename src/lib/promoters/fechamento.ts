// Programa de promoters, fase 3 (01/12/2026): resultado por evento, fechamento e pagamento das comissões.
// Tela 10 do storyboard (Financeiro › evento › aba Promoters). SÓ ADMIN: aqui tem a chave Pix de cada promoter.
// Regras (CONCEITO FECHADO, 6423):
// - conta só pedido PAGO (status 'pago'); a reserva de 50% conta cheia quando paga; reembolsado, contestado (chargeback),
//   cancelado e não pago ficam fora. Pedido de teste e convidado free (cortesia) nunca entram;
// - comissão pela regra CONGELADA no pedido (comissoes.ts); ranking e top 3 pelo VALOR vendido (R$);
// - fechar = só depois da data do evento; congela o valor de cada promoter e lança UM custo "Comissões de promoters" na
//   edição do Financeiro ligada. Reabrir (com confirmação, sem pagamento marcado) apaga o lançamento.
// - mudança depois do fechamento (reembolso, contestação, pagamento atrasado) NUNCA recalcula sozinha: vira alerta.
import { sql } from 'drizzle-orm';
import { rodar, congelarRegrasFaltantes } from '@/lib/tickets/estoque';
import { codigoExibido } from '@/lib/tickets/codigo';
import { reais } from '@/lib/financeiro/dinheiro';
import type { ItemPedido } from '@/lib/tickets/pedidos';
import { lerRegrasCongeladas, partesDoPedido, tipoDe, type RegrasCongeladas } from './comissoes';
import { abreviarNome } from './area';

export const ORIGEM_PROMOTERS = 'promoters';
export const CATEGORIA_PROMOTERS = 'Promoters';
const chaveLancamento = (fechamentoId: number) => `pr:fech:${fechamentoId}`;
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date());

// ——— leitura dos pedidos ———
type PedidoPr = {
  id: number; codigo: string; status: string; itens: ItemPedido[]; total: number; valorCobrado: number; valorNaPorta: number; saldoRecebido: boolean;
  pessoas: number; promoterId: number; recrutadorId: number | null; regras: RegrasCongeladas | null;
};

async function regrasAtuais(tkId: number): Promise<RegrasCongeladas> {
  const r = await rodar(sql`select codigo, com_influencer_tipo, com_influencer_valor, com_recrutador_tipo, com_recrutador_valor, com_equipe_tipo, com_equipe_valor
    from tk_produtos where evento_id = ${tkId}`);
  const n = (v: unknown) => (v == null ? null : Number(v));
  return Object.fromEntries(r.map((l) => [String(l.codigo), {
    influencer: { tipo: tipoDe(l.com_influencer_tipo), valor: n(l.com_influencer_valor) },
    recrutador: { tipo: tipoDe(l.com_recrutador_tipo), valor: n(l.com_recrutador_valor) },
    equipe: { tipo: tipoDe(l.com_equipe_tipo), valor: n(l.com_equipe_valor) },
  }]));
}

/** pedidos do evento que vieram por um promoter (sem teste e sem convidado free) */
async function pedidosComPromoter(tkId: number): Promise<PedidoPr[]> {
  const r = await rodar(sql`
    select id, codigo, status, itens, total, valor_cobrado, valor_na_porta, saldo_recebido_em, pessoas, promoter_id, recrutador_id, regras_comissao
    from tk_pedidos where evento_id = ${tkId} and promoter_id is not null and convidado_de is null and not teste order by id`);
  return r.map((l) => ({
    id: Number(l.id), codigo: String(l.codigo), status: String(l.status),
    itens: (typeof l.itens === 'string' ? JSON.parse(l.itens) : l.itens) as ItemPedido[],
    total: Number(l.total), valorCobrado: Number(l.valor_cobrado), valorNaPorta: Number(l.valor_na_porta), saldoRecebido: l.saldo_recebido_em != null,
    pessoas: Number(l.pessoas), promoterId: Number(l.promoter_id), recrutadorId: l.recrutador_id == null ? null : Number(l.recrutador_id),
    regras: lerRegrasCongeladas(l.regras_comissao),
  }));
}

type PromoterInfo = { id: number; nome: string; tipo: string; codigo: string; pix: string | null; status: string; recrutadorId: number | null };
async function promotersInfo(): Promise<Map<number, PromoterInfo>> {
  const r = await rodar(sql`select id, nome, tipo, codigo, pix, status, recrutador_id from pr_promoters`);
  return new Map(r.map((l) => [Number(l.id), { id: Number(l.id), nome: String(l.nome), tipo: String(l.tipo), codigo: String(l.codigo), pix: l.pix ? String(l.pix) : null, status: String(l.status), recrutadorId: l.recrutador_id == null ? null : Number(l.recrutador_id) }]));
}

// ——— apuração ———
export type LinhaPromoter = {
  id: number; nome: string; tipo: string; codigo: string; pix: string | null; status: string; equipeId: number | null;
  pedidos: number; itens: number; pessoas: number; vendido: number; recebido: number;
  comissaoPropria: number; comissaoEquipe: number; total: number; detalhe: { id: number; codigo: string; valor: number }[];
};
export type LinhaEquipe = {
  recrutadorId: number | null; nome: string; pix: string | null; status: string | null;
  pedidos: number; itens: number; pessoas: number; vendido: number; recebido: number; comissao: number;
  top3: { id: number; nome: string; valor: number }[]; membros: LinhaPromoter[];
};
export type Apuracao = {
  tkId: number; pedidos: number; itens: number; pessoas: number; vendido: number; recebido: number; naPorta: number; comissao: number;
  comissaoInfluencers: number; comissaoRecrutadores: number; comissaoExtra: number;
  equipes: LinhaEquipe[]; promoters: LinhaPromoter[];
  fora: { reembolsado: number; contestado: number; cancelado: number; aguardando: number; teste: number; convidados: number };
};

/**
 * Números do evento. `soPedidos` (fechamento): conta exatamente os pedidos que entraram no fechamento, como foram
 * congelados (a situação de hoje não muda o que foi fechado; a diferença aparece nos alertas).
 */
export async function apurar(tkId: number, soPedidos?: Set<number>): Promise<Apuracao> {
  await congelarRegrasFaltantes(tkId);
  const [todos, info, atuais] = await Promise.all([pedidosComPromoter(tkId), promotersInfo(), regrasAtuais(tkId)]);
  const conta = todos.filter((p) => (soPedidos ? soPedidos.has(p.id) : p.status === 'pago'));
  const linhas = new Map<number, LinhaPromoter>();
  const linha = (id: number): LinhaPromoter => {
    let l = linhas.get(id);
    if (!l) {
      const i = info.get(id);
      l = { id, nome: i?.nome ?? `Promoter #${id}`, tipo: i?.tipo ?? 'influencer', codigo: i?.codigo ?? '', pix: i?.pix ?? null, status: i?.status ?? '—',
        equipeId: i?.tipo === 'recrutador' ? id : (i?.recrutadorId ?? null),
        pedidos: 0, itens: 0, pessoas: 0, vendido: 0, recebido: 0, comissaoPropria: 0, comissaoEquipe: 0, total: 0, detalhe: [] };
      linhas.set(id, l);
    }
    return l;
  };
  type Eq = Omit<LinhaEquipe, 'nome' | 'pix' | 'status' | 'top3' | 'membros'>;
  const equipes = new Map<number, Eq>(); // 0 = sem equipe
  const a: Apuracao = { tkId, pedidos: 0, itens: 0, pessoas: 0, vendido: 0, recebido: 0, naPorta: 0, comissao: 0, comissaoInfluencers: 0, comissaoRecrutadores: 0,
    comissaoExtra: 0, equipes: [], promoters: [], fora: { reembolsado: 0, contestado: 0, cancelado: 0, aguardando: 0, teste: 0, convidados: 0 } };
  for (const p of conta) {
    const itens = p.itens.reduce((s, i) => s + (Number(i.qtd) || 0), 0);
    const recebido = p.valorCobrado + (p.saldoRecebido ? p.valorNaPorta : 0);
    a.pedidos += 1; a.itens += itens; a.pessoas += p.pessoas; a.vendido += p.total; a.recebido += recebido; a.naPorta += p.saldoRecebido ? 0 : p.valorNaPorta;
    // a venda é de quem tem o link (promoter_id); a equipe é a gravada no pedido (troca de equipe não muda o histórico)
    const dono = linha(p.promoterId);
    if (dono.tipo !== 'recrutador') dono.equipeId = p.recrutadorId; // a equipe da venda (a mais recente, se trocou)
    dono.pedidos += 1; dono.itens += itens; dono.pessoas += p.pessoas; dono.vendido += p.total; dono.recebido += recebido;
    const k = p.recrutadorId ?? 0;
    const eq = equipes.get(k) ?? { recrutadorId: p.recrutadorId, pedidos: 0, itens: 0, pessoas: 0, vendido: 0, recebido: 0, comissao: 0 };
    eq.pedidos += 1; eq.itens += itens; eq.pessoas += p.pessoas; eq.vendido += p.total; eq.recebido += recebido;
    for (const parte of partesDoPedido({ id: p.id, promoterId: p.promoterId, recrutadorId: p.recrutadorId, itens: p.itens, regras: p.regras }, atuais)) {
      const l = linha(parte.promoterId);
      if (parte.papel === 'equipe') { l.comissaoEquipe += parte.valor; a.comissaoExtra += parte.valor; }
      else { l.comissaoPropria += parte.valor; if (parte.papel === 'recrutador') a.comissaoRecrutadores += parte.valor; else a.comissaoInfluencers += parte.valor; }
      l.total += parte.valor;
      eq.comissao += parte.valor;
      a.comissao += parte.valor;
      if (parte.valor) {
        const d = l.detalhe.find((x) => x.id === p.id);
        if (d) d.valor += parte.valor; else l.detalhe.push({ id: p.id, codigo: p.codigo, valor: parte.valor });
      }
    }
    equipes.set(k, eq);
  }
  // o que ficou de fora (transparência: o admin vê por que um pedido não conta)
  if (!soPedidos) {
    for (const p of todos) {
      if (p.status === 'reembolsado') a.fora.reembolsado++;
      else if (p.status === 'chargeback') a.fora.contestado++;
      else if (p.status === 'pendente') a.fora.aguardando++;
      else if (p.status !== 'pago') a.fora.cancelado++;
    }
    const [x] = await rodar(sql`select count(*) filter (where teste and promoter_id is not null) as teste, count(*) filter (where convidado_de is not null) as convidados
      from tk_pedidos where evento_id = ${tkId}`);
    a.fora.teste = Number(x?.teste ?? 0); a.fora.convidados = Number(x?.convidados ?? 0);
  }
  // recrutadores sem venda também aparecem (no fim): o admin vê quem não deu resultado
  for (const i of info.values()) if (i.tipo === 'recrutador' && i.status !== 'desligado' && !equipes.has(i.id)) equipes.set(i.id, { recrutadorId: i.id, pedidos: 0, itens: 0, pessoas: 0, vendido: 0, recebido: 0, comissao: 0 });
  a.promoters = [...linhas.values()].sort((x, y) => y.vendido - x.vendido || y.total - x.total || x.nome.localeCompare(y.nome));
  a.equipes = [...equipes.entries()].map(([k, e]) => {
    const r = k ? info.get(k) : undefined;
    // membros: o recrutador (venda própria + extra), quem vendeu pela equipe e os influencers atuais da equipe
    const ids = new Set<number>();
    if (k) ids.add(k);
    for (const p of conta) if ((p.recrutadorId ?? 0) === k) ids.add(p.promoterId);
    if (k) for (const i of info.values()) if (i.tipo === 'influencer' && i.recrutadorId === k && i.status !== 'desligado') ids.add(i.id);
    const membros = [...ids].map((id) => linhas.get(id) ?? linha(id)).map((m) => ({ ...m }));
    // a linha de cada influencer na equipe conta só as vendas creditadas A ESTA equipe
    for (const m of membros) {
      if (m.id === k) continue;
      const vendas = conta.filter((p) => p.promoterId === m.id && (p.recrutadorId ?? 0) === k);
      m.pedidos = vendas.length; m.itens = vendas.reduce((s, p) => s + p.itens.reduce((t, i) => t + (Number(i.qtd) || 0), 0), 0);
      m.vendido = vendas.reduce((s, p) => s + p.total, 0);
      const ids2 = new Set(vendas.map((p) => p.id));
      m.comissaoPropria = m.detalhe.filter((d) => ids2.has(d.id)).reduce((s, d) => s + d.valor, 0);
      m.comissaoEquipe = 0; m.total = m.comissaoPropria;
    }
    membros.sort((x, y) => (x.id === k ? -1 : y.id === k ? 1 : y.vendido - x.vendido || x.nome.localeCompare(y.nome)));
    const top3 = membros.filter((m) => m.id !== k && m.vendido > 0).sort((x, y) => y.vendido - x.vendido || x.nome.localeCompare(y.nome)).slice(0, 3)
      .map((m) => ({ id: m.id, nome: abreviarNome(m.nome), valor: m.vendido }));
    return { ...e, nome: r?.nome ?? 'Sem equipe', pix: r?.pix ?? null, status: r?.status ?? null, top3, membros };
  }).sort((x, y) => y.vendido - x.vendido || (x.recrutadorId ? 0 : 1) - (y.recrutadorId ? 0 : 1) || x.nome.localeCompare(y.nome));
  // "linha()" pode ter criado linhas vazias para membros sem venda: fora da lista geral
  a.promoters = a.promoters.filter((p) => p.pedidos > 0 || p.total > 0);
  return a;
}

// ——— eventos de venda ligados a uma edição do Financeiro ———
export type EventoPromoters = { id: number; slug: string; nome: string; data: string | null; programa: boolean; finEventoId: number | null };
export async function eventosDaEdicao(finId: number): Promise<EventoPromoters[]> {
  const r = await rodar(sql`select id, slug, coalesce(nome, slug) as nome, data, programa_promoters, fin_evento_id from tk_eventos where fin_evento_id = ${finId} order by id`);
  return r.map((l) => ({ id: Number(l.id), slug: String(l.slug), nome: String(l.nome), data: l.data ? String(l.data) : null, programa: l.programa_promoters === true || l.programa_promoters === 't', finEventoId: l.fin_evento_id == null ? null : Number(l.fin_evento_id) }));
}

/** fechar só depois do evento: o dia do evento precisa ter passado (horário de Manaus) */
export function podeFecharPorData(data: string | null): { ok: boolean; motivo?: string } {
  if (!data) return { ok: false, motivo: 'O evento não tem data no cadastro (Eventos). Sem data não dá para saber se já aconteceu.' };
  if (data >= hoje()) return { ok: false, motivo: `Só depois do evento: o fechamento abre em ${data.split('-').reverse().join('/')} passado (a partir do dia seguinte). Até lá, vendas e reembolsos ainda mudam a conta.` };
  return { ok: true };
}

// ——— fechamento ———
export type ItemFechamento = {
  id: number; promoterId: number; tipo: string; nome: string; equipeId: number | null; equipeNome: string | null; pix: string | null;
  pedidos: number; itens: number; vendido: number; comissaoPropria: number; comissaoEquipe: number; total: number;
  detalhe: { id: number; codigo: string; valor: number }[]; pagoEm: string | null; comprovanteId: number | null;
};
export type Fechamento = {
  id: number; eventoId: number; finEventoId: number | null; total: number; fechadoEm: Date; fechadoPor: string | null; lancamentoChave: string | null;
  itens: ItemFechamento[]; pago: number; aPagar: number;
};

export async function fechamentoAtivo(tkId: number): Promise<Fechamento | null> {
  const [f] = await rodar(sql`select f.*, a.nome as admin from pr_fechamentos f left join fin_admins a on a.id = f.fechado_por
    where f.evento_id = ${tkId} and f.status = 'fechado' limit 1`);
  if (!f) return null;
  const r = await rodar(sql`select i.*, p.pix, e.nome as equipe_nome from pr_fechamento_itens i
    left join pr_promoters p on p.id = i.promoter_id left join pr_promoters e on e.id = i.equipe_id
    where i.fechamento_id = ${Number(f.id)} order by i.total desc, i.nome`);
  const itens: ItemFechamento[] = r.map((l) => ({
    id: Number(l.id), promoterId: Number(l.promoter_id), tipo: String(l.tipo), nome: String(l.nome), equipeId: l.equipe_id == null ? null : Number(l.equipe_id),
    equipeNome: l.equipe_nome ? String(l.equipe_nome) : null, pix: l.pix ? String(l.pix) : null, pedidos: Number(l.pedidos), itens: Number(l.itens),
    vendido: Number(l.vendido), comissaoPropria: Number(l.comissao_propria), comissaoEquipe: Number(l.comissao_equipe), total: Number(l.total),
    detalhe: (typeof l.detalhe === 'string' ? JSON.parse(l.detalhe) : l.detalhe) as ItemFechamento['detalhe'],
    pagoEm: l.pago_em ? String(l.pago_em) : null, comprovanteId: l.comprovante_id == null ? null : Number(l.comprovante_id),
  }));
  const pago = itens.filter((i) => i.pagoEm).reduce((s, i) => s + i.total, 0);
  return {
    id: Number(f.id), eventoId: Number(f.evento_id), finEventoId: f.fin_evento_id == null ? null : Number(f.fin_evento_id), total: Number(f.total),
    fechadoEm: new Date(String(f.fechado_em)), fechadoPor: f.admin ? String(f.admin) : null, lancamentoChave: f.lancamento_chave ? String(f.lancamento_chave) : null,
    itens, pago, aPagar: Number(f.total) - pago,
  };
}

/** pedidos que entraram no fechamento (para a apuração congelada) */
export const pedidosDoFechamento = (f: Fechamento) => new Set(f.itens.flatMap((i) => i.detalhe.map((d) => d.id)));

// erros por CÓDIGO (a página mostra o texto): nada de texto livre vindo da URL na tela do admin
export const ERROS_FECHAMENTO = {
  evento: 'Evento não encontrado.',
  ligacao: 'Este evento de venda não está ligado a esta edição do Financeiro.',
  fin_fechado: 'A edição está fechada no Financeiro. Reabra o evento na aba Fechamento para mexer nas comissões (o custo delas fica nesta edição).',
  data: 'Só depois do evento: o fechamento abre no dia seguinte à data do evento.',
  ja_fechado: 'As comissões deste evento já estão fechadas.',
  nao_fechado: 'As comissões deste evento não estão fechadas.',
  pagos: 'Há pagamento marcado neste fechamento. Desfaça os pagamentos antes de reabrir.',
  confirmar: 'Para reabrir, marque a confirmação.',
  pagamento: 'Não deu para marcar: o pagamento já foi registrado, não há valor a pagar ou o fechamento foi reaberto.',
  desfazer: 'Este pagamento não está marcado.',
} as const;
export type ErroFechamento = keyof typeof ERROS_FECHAMENTO;
export type Resultado = { ok: true } | { ok: false; erro: ErroFechamento };

export async function fecharComissoes(tkId: number, finId: number, adminId: number): Promise<Resultado> {
  const [ev] = await rodar(sql`select e.id, coalesce(e.nome, e.slug) as nome, e.data, e.fin_evento_id, f.status as fin_status, f.nome as fin_nome
    from tk_eventos e left join fin_eventos f on f.id = e.fin_evento_id where e.id = ${tkId}`);
  if (!ev) return { ok: false, erro: 'evento' };
  if (ev.fin_evento_id == null || Number(ev.fin_evento_id) !== finId) return { ok: false, erro: 'ligacao' };
  if (ev.fin_status === 'fechado') return { ok: false, erro: 'fin_fechado' };
  if (!podeFecharPorData(ev.data ? String(ev.data) : null).ok) return { ok: false, erro: 'data' };
  const a = await apurar(tkId);
  // 1) reserva o fechamento: o índice único parcial deixa só UM 'fechado' por evento (dois cliques = um fechamento)
  const [f] = await rodar(sql`insert into pr_fechamentos (evento_id, fin_evento_id, status, total, fechado_por)
    values (${tkId}, ${finId}, 'fechado', ${a.comissao}, ${adminId}) on conflict (evento_id) where status = 'fechado' do nothing returning id`);
  if (!f) return { ok: false, erro: 'ja_fechado' };
  const fid = Number(f.id);
  try {
    const linhas = a.promoters.filter((p) => p.pedidos > 0 || p.total > 0);
    if (linhas.length) {
      await rodar(sql`insert into pr_fechamento_itens (fechamento_id, promoter_id, tipo, nome, equipe_id, pedidos, itens, vendido, comissao_propria, comissao_equipe, total, detalhe)
        values ${sql.join(linhas.map((p) => sql`(${fid}, ${p.id}, ${p.tipo}, ${p.nome}, ${p.equipeId}, ${p.pedidos}, ${p.itens}, ${p.vendido}, ${p.comissaoPropria}, ${p.comissaoEquipe}, ${p.total}, ${JSON.stringify(p.detalhe)}::jsonb)`), sql`, `)}`);
    }
    let chave: string | null = null;
    if (a.comissao > 0) {
      chave = chaveLancamento(fid);
      const n = linhas.filter((p) => p.total > 0).length;
      await rodar(sql`insert into fin_lancamentos (evento_id, tipo, descricao, categoria, valor, quitado, data, vencimento, origem, origem_chave, mostrar_ao_socio, criado_por)
        values (${finId}, 'custo', ${`Comissões de promoters · ${String(ev.nome)} · ${n} ${n === 1 ? 'promoter' : 'promoters'}`}, ${CATEGORIA_PROMOTERS}, ${a.comissao}, false,
          ${hoje()}, ${hoje()}, ${ORIGEM_PROMOTERS}, ${chave}, false, ${adminId})`);
    }
    await rodar(sql`update pr_fechamentos set lancamento_chave = ${chave} where id = ${fid}`);
    // alertas antigos (de um fechamento reaberto) já foram resolvidos na reabertura; nada a fazer aqui
    await rodar(sql`insert into fin_historico (evento_id, admin_id, acao, detalhe) values (${finId}, ${adminId}, 'comissoes_fechadas',
      ${JSON.stringify({ descricao: `Comissões de promoters · ${String(ev.nome)}`, valor: reais(a.comissao) })}::jsonb)`);
    return { ok: true };
  } catch (e) {
    // falhou no meio: desfaz o que entrou (Neon HTTP não tem transação interativa)
    await rodar(sql`delete from fin_lancamentos where origem_chave = ${chaveLancamento(fid)}`).catch(() => {});
    await rodar(sql`delete from pr_fechamentos where id = ${fid}`).catch(() => {});
    throw e;
  }
}

export async function reabrirComissoes(tkId: number, adminId: number): Promise<Resultado> {
  const f = await fechamentoAtivo(tkId);
  if (!f) return { ok: false, erro: 'nao_fechado' };
  if (f.finEventoId) {
    const [fin] = await rodar(sql`select status from fin_eventos where id = ${f.finEventoId}`);
    if (fin?.status === 'fechado') return { ok: false, erro: 'fin_fechado' };
  }
  // só reabre sem pagamento registrado (a condição está na própria instrução: dois cliques não reabrem duas vezes)
  const [ok] = await rodar(sql`update pr_fechamentos set status = 'reaberto', reaberto_em = now(), reaberto_por = ${adminId}
    where id = ${f.id} and status = 'fechado' and not exists (select 1 from pr_fechamento_itens i where i.fechamento_id = ${f.id} and i.pago_em is not null)
    returning id`);
  if (!ok) return { ok: false, erro: 'pagos' };
  if (f.lancamentoChave) await rodar(sql`delete from fin_lancamentos where origem_chave = ${f.lancamentoChave} and origem = ${ORIGEM_PROMOTERS}`);
  // os alertas deste fechamento perdem o sentido: o próximo fechamento já conta a situação de agora
  await rodar(sql`update pr_alertas set resolvido_em = now(), resolvido_por = ${adminId} where fechamento_id = ${f.id} and resolvido_em is null`);
  if (f.finEventoId) await rodar(sql`insert into fin_historico (evento_id, admin_id, acao, detalhe) values (${f.finEventoId}, ${adminId}, 'comissoes_reabertas',
    ${JSON.stringify({ descricao: 'Comissões de promoters', valor: reais(f.total) })}::jsonb)`);
  return { ok: true };
}

/** o custo no Financeiro fica "pago" quando todo mundo com valor a receber foi pago (só o status; o valor não muda) */
async function atualizarQuitado(fechamentoId: number) {
  await rodar(sql`update fin_lancamentos set quitado = not exists (select 1 from pr_fechamento_itens i where i.fechamento_id = ${fechamentoId} and i.total > 0 and i.pago_em is null),
    vencimento = case when exists (select 1 from pr_fechamento_itens i where i.fechamento_id = ${fechamentoId} and i.total > 0 and i.pago_em is null) then vencimento else null end,
    atualizado_em = now()
    where origem_chave = ${chaveLancamento(fechamentoId)} and origem = ${ORIGEM_PROMOTERS}`);
}

export async function marcarComissaoPaga(itemId: number, data: string, comprovanteId: number | null, adminId: number): Promise<{ ok: true; fechamentoId: number; nome: string; total: number } | { ok: false; erro: ErroFechamento }> {
  const [l] = await rodar(sql`update pr_fechamento_itens set pago_em = ${data}, pago_registrado_em = now(), pago_por = ${adminId}, comprovante_id = ${comprovanteId}
    where id = ${itemId} and pago_em is null and total > 0 and fechamento_id in (select id from pr_fechamentos where status = 'fechado')
    returning fechamento_id, nome, total`);
  if (!l) return { ok: false, erro: 'pagamento' };
  await atualizarQuitado(Number(l.fechamento_id));
  return { ok: true, fechamentoId: Number(l.fechamento_id), nome: String(l.nome), total: Number(l.total) };
}

export async function desfazerPagamento(itemId: number): Promise<{ ok: true; comprovanteId: number | null; nome: string } | { ok: false; erro: ErroFechamento }> {
  const [antes] = await rodar(sql`select comprovante_id from pr_fechamento_itens where id = ${itemId}`);
  const [l] = await rodar(sql`update pr_fechamento_itens set pago_em = null, pago_registrado_em = null, pago_por = null, comprovante_id = null
    where id = ${itemId} and pago_em is not null and fechamento_id in (select id from pr_fechamentos where status = 'fechado') returning fechamento_id, nome`);
  if (!l) return { ok: false, erro: 'desfazer' };
  await atualizarQuitado(Number(l.fechamento_id));
  return { ok: true, comprovanteId: antes?.comprovante_id == null ? null : Number(antes.comprovante_id), nome: String(l.nome) };
}

// ——— alertas depois do fechamento ———
export type Alerta = { id: number; pedidoId: number; tipo: string; valor: number; texto: string; criadoEm: Date };

export async function alertasPendentes(tkId: number): Promise<Alerta[]> {
  const r = await rodar(sql`select a.* from pr_alertas a join pr_fechamentos f on f.id = a.fechamento_id
    where a.evento_id = ${tkId} and a.resolvido_em is null and f.status = 'fechado' order by a.id`);
  return r.map((l) => ({ id: Number(l.id), pedidoId: Number(l.pedido_id), tipo: String(l.tipo), valor: Number(l.valor), texto: String(l.texto), criadoEm: new Date(String(l.criado_em)) }));
}

export async function resolverAlerta(id: number, adminId: number): Promise<string | null> {
  const [l] = await rodar(sql`update pr_alertas set resolvido_em = now(), resolvido_por = ${adminId} where id = ${id} and resolvido_em is null returning texto`);
  return l ? String(l.texto) : null;
}

// ——— tudo o que a aba Promoters mostra para uma edição do Financeiro ———
export async function painelPromoters(finId: number) {
  const eventos = await eventosDaEdicao(finId);
  const lista = [];
  for (const ev of eventos) {
    const fechamento = await fechamentoAtivo(ev.id);
    const apuracao = await apurar(ev.id, fechamento ? pedidosDoFechamento(fechamento) : undefined);
    lista.push({ ev, fechamento, apuracao, alertas: fechamento ? await alertasPendentes(ev.id) : [], quando: podeFecharPorData(ev.data) });
  }
  return lista;
}
export type PainelPromoters = Awaited<ReturnType<typeof painelPromoters>>;

/**
 * Chamado pelo webhook quando um pedido muda DEPOIS do fechamento: reembolso/contestação de um pedido que entrou no
 * fechamento, ou pagamento de um pedido que ficou de fora. Só cria o alerta ("ajustar R$ Y"); nunca muda o fechamento.
 */
export async function conferirPosFechamento(pedidoId: number, motivo: 'reembolso' | 'contestacao' | 'pago') {
  const [p] = await rodar(sql`select id, evento_id, codigo, status, itens, promoter_id, recrutador_id, regras_comissao, teste, convidado_de from tk_pedidos where id = ${pedidoId}`);
  if (!p || p.promoter_id == null || p.teste === true || p.teste === 't' || p.convidado_de != null) return null;
  const tkId = Number(p.evento_id);
  const [f] = await rodar(sql`select id from pr_fechamentos where evento_id = ${tkId} and status = 'fechado' limit 1`);
  if (!f) return null;
  const fid = Number(f.id);
  const dentro = await rodar(sql`select i.promoter_id, i.nome, (d->>'valor')::bigint as valor from pr_fechamento_itens i, jsonb_array_elements(i.detalhe) d
    where i.fechamento_id = ${fid} and (d->>'id')::int = ${pedidoId}`);
  let partes: { nome: string; valor: number }[] = [];
  if (motivo === 'pago') {
    if (dentro.length || p.status !== 'pago') return null;
    const atuais = await regrasAtuais(tkId);
    const nomes = await promotersInfo();
    partes = partesDoPedido({ id: pedidoId, promoterId: Number(p.promoter_id), recrutadorId: p.recrutador_id == null ? null : Number(p.recrutador_id),
      itens: (typeof p.itens === 'string' ? JSON.parse(p.itens) : p.itens) as ItemPedido[], regras: lerRegrasCongeladas(p.regras_comissao) }, atuais)
      .filter((x) => x.valor > 0).map((x) => ({ nome: nomes.get(x.promoterId)?.nome ?? `#${x.promoterId}`, valor: x.valor }));
  } else {
    if (!dentro.length) return null;
    // contestação que depois vira reembolso é a MESMA venda saindo: um alerta só
    const [ja] = await rodar(sql`select id from pr_alertas where fechamento_id = ${fid} and pedido_id = ${pedidoId} and tipo in ('reembolso', 'contestacao') limit 1`);
    if (ja) return null;
    partes = dentro.map((d) => ({ nome: String(d.nome), valor: -Number(d.valor) }));
  }
  const total = partes.reduce((s, x) => s + x.valor, 0);
  if (!total) return null;
  const verbo = motivo === 'reembolso' ? 'reembolsada' : motivo === 'contestacao' ? 'contestada no cartão' : 'paga';
  const texto = `Venda ${codigoExibido(String(p.codigo))} ${verbo} depois do fechamento: ajustar ${reais(total, { sinal: true })} (${partes.map((x) => `${x.nome} ${reais(x.valor, { sinal: true })}`).join(' · ')}).`;
  const tipo = motivo === 'pago' ? 'pago_depois' : motivo;
  const [n] = await rodar(sql`insert into pr_alertas (evento_id, fechamento_id, pedido_id, tipo, valor, texto) values (${tkId}, ${fid}, ${pedidoId}, ${tipo}, ${total}, ${texto})
    on conflict (fechamento_id, pedido_id, tipo) do nothing returning id`);
  return n ? Number(n.id) : null;
}

// ——— painel do promoter ———
/** o valor do fechamento DESTE promoter no evento (só o dele): null = evento ainda sem fechamento */
export async function fechamentoDoPromoter(promoterId: number, tkId: number): Promise<{ total: number; pagoEm: string | null } | null> {
  const [l] = await rodar(sql`select i.total, i.pago_em from pr_fechamentos f left join pr_fechamento_itens i on i.fechamento_id = f.id and i.promoter_id = ${promoterId}
    where f.evento_id = ${tkId} and f.status = 'fechado' limit 1`);
  if (!l) return null;
  return { total: Number(l.total ?? 0), pagoEm: l.pago_em ? String(l.pago_em) : null };
}
