// Programa de promoters, fase 4 (01/12/2026): bônus e mural. Telas 07 (mural) e 11 (lançar bônus) do storyboard.
// CRITÉRIO OFICIAL: VALOR VENDIDO (R$, valor cheio do pedido) em pedidos PAGOS e não reembolsados, sem pedido de teste e
// sem convidado free, com a hora do pagamento dentro do período do desafio (e no evento dele, se tiver). Os mesmos
// filtros do ranking da fase 2 (area.ts) e da apuração da fase 3 (fechamento.ts): status 'pago', not teste,
// convidado_de is null. Equipe = recrutador + influencers dele, pelo recrutador GRAVADO no pedido (trocar de equipe não
// muda o histórico). Empate: na frente quem chegou primeiro ao valor (a venda que completou o total foi paga antes).
// Encerrar (pelo prazo ou pelo botão) congela o placar e os vencedores numa instrução só; depois disso nada recalcula.
// O mural do promoter NUNCA recebe comissão nem dado pessoal: só nomes abreviados, valor vendido e posição.
import { sql } from 'drizzle-orm';
import { rodar } from '@/lib/tickets/estoque';
import { reais } from '@/lib/financeiro/dinheiro';
import { abreviarNome } from './area';

export type TipoCategoria = 'recrutador_campea' | 'influencer_campea' | 'top1_geral' | 'meta_equipe';
export const TIPOS_CATEGORIA: TipoCategoria[] = ['recrutador_campea', 'influencer_campea', 'top1_geral', 'meta_equipe'];
export const ROTULO_CATEGORIA: Record<TipoCategoria, string> = {
  recrutador_campea: 'Recrutador da equipe que mais vender',
  influencer_campea: 'Influencer top 1 da equipe campeã',
  top1_geral: 'Top 1 geral (qualquer equipe)',
  meta_equipe: 'Meta da equipe',
};
export const CURTO_CATEGORIA: Record<TipoCategoria, string> = {
  recrutador_campea: 'Recrutador campeão', influencer_campea: 'Influencer top 1 da campeã', top1_geral: 'Top 1 geral', meta_equipe: 'Meta da equipe',
};

export type Categoria = { tipo: TipoCategoria; premio: string; dinheiro: number | null; meta: number | null };
export type StatusDesafio = 'rascunho' | 'publicado' | 'encerrado' | 'cancelado';

export type EquipePlacar = {
  recrutadorId: number; nome: string; valor: number; pedidos: number; alcancouEm: string | null; metaEm: string | null;
  top1: { id: number; nome: string; valor: number; alcancouEm: string | null } | null;
};
export type Individual = { id: number; nome: string; equipeId: number | null; valor: number; pedidos: number; alcancouEm: string | null };
export type Vencedor = { categoria: TipoCategoria; promoterId: number; nome: string; equipeId: number | null; valor: number; desempate: string | null };
export type Placar = { ate: string; equipes: EquipePlacar[]; individuais: Individual[] };
export type Resultado = Placar & { vencedores: Vencedor[] };

export type Desafio = {
  id: number; nome: string; eventoId: number | null; eventoNome: string | null; eventoData: string | null; finEventoId: number | null;
  inicio: Date; fim: Date; status: StatusDesafio; categorias: Categoria[]; resultado: Resultado | null; fimEfetivo: Date | null;
  publicadoEm: Date | null; encerradoEm: Date | null; encerradoPor: string | null; automatico: boolean; canceladoEm: Date | null;
};

const json = <T,>(v: unknown, padrao: T): T => {
  if (v == null) return padrao;
  if (typeof v === 'string') { try { return JSON.parse(v) as T; } catch { return padrao; } }
  return v as T;
};
const data = (v: unknown) => (v == null ? null : new Date(String(v)));

/** "06/12 23:59" no horário de Manaus */
export function dataHora(d: Date | string | null): string {
  if (!d) return '—';
  const x = typeof d === 'string' ? new Date(d) : d;
  return x.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', '');
}

/** "AAAA-MM-DDTHH:MM" (campo datetime-local) no horário de Manaus */
export function paraCampo(d: Date | null): string {
  if (!d) return '';
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? '00';
  return `${g('year')}-${g('month')}-${g('day')}T${g('hour')}:${g('minute')}`;
}

/** campo datetime-local (horário de Manaus, UTC−4 o ano todo) → Date; inválido = null */
export function lerCampoData(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00-04:00`);
  return Number.isNaN(d.getTime()) || paraCampo(d) !== v ? null : d;
}

export function lerCategorias(v: unknown): Categoria[] {
  const lista = json<unknown[]>(v, []);
  if (!Array.isArray(lista)) return [];
  return lista.flatMap((c) => {
    const x = c as Record<string, unknown>;
    if (!TIPOS_CATEGORIA.includes(x?.tipo as TipoCategoria)) return [];
    const n = (k: string) => (x[k] == null ? null : Number(x[k]) || null);
    return [{ tipo: x.tipo as TipoCategoria, premio: String(x.premio ?? ''), dinheiro: n('dinheiro'), meta: n('meta') }];
  }).sort((a, b) => TIPOS_CATEGORIA.indexOf(a.tipo) - TIPOS_CATEGORIA.indexOf(b.tipo));
}

function linhaDesafio(l: Record<string, unknown>): Desafio {
  return {
    id: Number(l.id), nome: String(l.nome), eventoId: l.evento_id == null ? null : Number(l.evento_id),
    eventoNome: l.evento_nome ? String(l.evento_nome) : null, eventoData: l.evento_data ? String(l.evento_data) : null,
    finEventoId: l.fin_evento_id == null ? null : Number(l.fin_evento_id),
    inicio: new Date(String(l.inicio)), fim: new Date(String(l.fim)), status: String(l.status) as StatusDesafio,
    categorias: lerCategorias(l.categorias), resultado: json<Resultado | null>(l.resultado, null), fimEfetivo: data(l.fim_efetivo),
    publicadoEm: data(l.publicado_em), encerradoEm: data(l.encerrado_em), encerradoPor: l.admin ? String(l.admin) : null,
    automatico: l.encerrado_em != null && l.encerrado_por == null, canceladoEm: data(l.cancelado_em),
  };
}

const SELECT = sql`select d.*, coalesce(e.nome, e.slug) as evento_nome, e.data as evento_data, e.fin_evento_id, a.nome as admin
  from pr_desafios d left join tk_eventos e on e.id = d.evento_id left join fin_admins a on a.id = d.encerrado_por`;

export async function lerDesafio(id: number): Promise<Desafio | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const [l] = await rodar(sql`${SELECT} where d.id = ${id}`);
  return l ? linhaDesafio(l) : null;
}

export async function listarDesafios(status?: StatusDesafio[]): Promise<Desafio[]> {
  const r = await rodar(status?.length
    ? sql`${SELECT} where d.status in (${sql.join(status.map((s) => sql`${s}`), sql`, `)}) order by d.fim desc, d.id desc`
    : sql`${SELECT} order by d.fim desc, d.id desc`);
  return r.map(linhaDesafio);
}

/** eventos que podem ter desafio: os cadastrados no /painel/eventos com o programa de promoters ligado */
export async function eventosParaDesafio() {
  const r = await rodar(sql`select id, coalesce(nome, slug) as nome, data from tk_eventos where cadastrado and programa_promoters order by data desc nulls last, id desc`);
  return r.map((l) => ({ id: Number(l.id), nome: String(l.nome), data: l.data ? String(l.data) : null }));
}

// ——— placar ———
type VendaBonus = { promoterId: number; recrutadorId: number | null; total: number; em: string };

const ordem = (a: { valor: number; alcancouEm: string | null; id?: number; recrutadorId?: number }, b: typeof a) =>
  b.valor - a.valor || (a.alcancouEm ?? '9').localeCompare(b.alcancouEm ?? '9') || ((a.id ?? a.recrutadorId ?? 0) - (b.id ?? b.recrutadorId ?? 0));

/**
 * Placar do desafio até `ate` (agora, o fim do prazo ou a hora do encerramento manual). Só vendas PAGAS, sem teste e sem
 * convidado free, pagas dentro do período e no evento do desafio (se tiver). Equipes = recrutadores (os desligados só
 * se tiveram venda no período); individuais = cada promoter pelo próprio link.
 */
export async function calcularPlacar(d: { eventoId: number | null; inicio: Date; categorias?: Categoria[] }, ate: Date): Promise<Placar> {
  const filtroEvento = d.eventoId == null ? sql`` : sql` and x.evento_id = ${d.eventoId}`;
  const vendas: VendaBonus[] = (await rodar(sql`
    select x.promoter_id, x.recrutador_id, x.total, coalesce(x.pago_em, x.criado_em) as em
    from tk_pedidos x
    where x.status = 'pago' and not x.teste and x.convidado_de is null and x.promoter_id is not null${filtroEvento}
      and coalesce(x.pago_em, x.criado_em) >= ${d.inicio.toISOString()}::timestamptz and coalesce(x.pago_em, x.criado_em) <= ${ate.toISOString()}::timestamptz
    order by coalesce(x.pago_em, x.criado_em), x.id`)).map((l) => ({
    promoterId: Number(l.promoter_id), recrutadorId: l.recrutador_id == null ? null : Number(l.recrutador_id), total: Number(l.total), em: new Date(String(l.em)).toISOString(),
  }));
  const pessoas = await rodar(sql`select id, nome, tipo, status from pr_promoters`);
  const nome = new Map(pessoas.map((p) => [Number(p.id), String(p.nome)]));
  const meta = d.categorias?.find((c) => c.tipo === 'meta_equipe')?.meta ?? null;

  const equipes = new Map<number, EquipePlacar>();
  for (const p of pessoas) if (p.tipo === 'recrutador' && p.status !== 'desligado') equipes.set(Number(p.id), { recrutadorId: Number(p.id), nome: String(p.nome), valor: 0, pedidos: 0, alcancouEm: null, metaEm: null, top1: null });
  const indiv = new Map<number, Individual>();
  const naEquipe = new Map<string, { id: number; valor: number; alcancouEm: string | null }>(); // "<recrutador>:<influencer>"
  // as vendas vêm em ordem de pagamento: a última que soma é a que "chegou ao valor"
  for (const v of vendas) {
    if (v.recrutadorId != null) {
      const e = equipes.get(v.recrutadorId) ?? { recrutadorId: v.recrutadorId, nome: nome.get(v.recrutadorId) ?? `#${v.recrutadorId}`, valor: 0, pedidos: 0, alcancouEm: null, metaEm: null, top1: null };
      e.valor += v.total; e.pedidos += 1; e.alcancouEm = v.em;
      if (meta && !e.metaEm && e.valor >= meta) e.metaEm = v.em;
      equipes.set(v.recrutadorId, e);
      if (v.promoterId !== v.recrutadorId) {
        const k = `${v.recrutadorId}:${v.promoterId}`;
        const m = naEquipe.get(k) ?? { id: v.promoterId, valor: 0, alcancouEm: null };
        m.valor += v.total; m.alcancouEm = v.em;
        naEquipe.set(k, m);
      }
    }
    const i = indiv.get(v.promoterId) ?? { id: v.promoterId, nome: nome.get(v.promoterId) ?? `#${v.promoterId}`, equipeId: v.recrutadorId, valor: 0, pedidos: 0, alcancouEm: null };
    i.valor += v.total; i.pedidos += 1; i.alcancouEm = v.em; i.equipeId = v.recrutadorId;
    indiv.set(v.promoterId, i);
  }
  for (const e of equipes.values()) {
    const membros = [...naEquipe.entries()].filter(([k]) => k.startsWith(`${e.recrutadorId}:`)).map(([, m]) => m).sort(ordem);
    const t = membros[0];
    e.top1 = t && t.valor > 0 ? { id: t.id, nome: nome.get(t.id) ?? `#${t.id}`, valor: t.valor, alcancouEm: t.alcancouEm } : null;
  }
  return { ate: ate.toISOString(), equipes: [...equipes.values()].sort(ordem), individuais: [...indiv.values()].sort(ordem) };
}

/** há empate no topo de uma lista ordenada? devolve os empatados com o 1º (valor > 0) */
export function empatadosNoTopo<T extends { valor: number }>(lista: T[]): T[] {
  if (!lista.length || lista[0].valor <= 0) return [];
  const e = lista.filter((x) => x.valor === lista[0].valor);
  return e.length > 1 ? e : [];
}

/** texto do desempate: "Empate em R$ X: Equipe A chegou primeiro ao valor (06/12 21:10; Equipe B 06/12 22:05)" */
export function textoDesempate(itens: { nome: string; valor: number; alcancouEm: string | null }[]): string | null {
  if (itens.length < 2) return null;
  const [a, ...resto] = itens;
  return `Empate em ${reais(a.valor)}: ${a.nome} chegou primeiro ao valor (${dataHora(a.alcancouEm)}; ${resto.map((x) => `${x.nome} ${dataHora(x.alcancouEm)}`).join('; ')}).`;
}

export function apontarVencedores(categorias: Categoria[], p: Placar): Vencedor[] {
  const out: Vencedor[] = [];
  const campea = p.equipes[0] && p.equipes[0].valor > 0 ? p.equipes[0] : null;
  const empEq = empatadosNoTopo(p.equipes);
  const desEq = textoDesempate(empEq.map((e) => ({ nome: `Equipe de ${e.nome}`, valor: e.valor, alcancouEm: e.alcancouEm })));
  for (const c of categorias) {
    if (c.tipo === 'recrutador_campea' && campea) {
      out.push({ categoria: c.tipo, promoterId: campea.recrutadorId, nome: campea.nome, equipeId: campea.recrutadorId, valor: campea.valor, desempate: desEq });
    }
    if (c.tipo === 'influencer_campea' && campea?.top1) {
      out.push({ categoria: c.tipo, promoterId: campea.top1.id, nome: campea.top1.nome, equipeId: campea.recrutadorId, valor: campea.top1.valor, desempate: desEq });
    }
    if (c.tipo === 'top1_geral' && p.individuais[0] && p.individuais[0].valor > 0) {
      const t = p.individuais[0];
      out.push({ categoria: c.tipo, promoterId: t.id, nome: t.nome, equipeId: t.equipeId, valor: t.valor, desempate: textoDesempate(empatadosNoTopo(p.individuais)) });
    }
    if (c.tipo === 'meta_equipe' && c.meta) {
      for (const e of p.equipes.filter((x) => x.valor >= c.meta!)) out.push({ categoria: c.tipo, promoterId: e.recrutadorId, nome: e.nome, equipeId: e.recrutadorId, valor: e.valor, desempate: null });
    }
  }
  return out;
}

/** o placar que a tela mostra: congelado (encerrado) ou ao vivo (até agora, sem passar do prazo) */
export async function placarDe(d: Desafio): Promise<Resultado> {
  if (d.status === 'encerrado' && d.resultado) return d.resultado;
  const ate = new Date(Math.min(Date.now(), d.fim.getTime()));
  const p = await calcularPlacar(d, ate);
  return { ...p, vencedores: apontarVencedores(d.categorias, p) };
}

// ——— encerramento ———
/** congela placar + vencedores numa instrução só (status publicado → encerrado). false = já não estava publicado. */
export async function encerrarDesafio(id: number, adminId: number | null): Promise<boolean> {
  const d = await lerDesafio(id);
  if (!d || d.status !== 'publicado') return false;
  const ate = adminId == null ? d.fim : new Date(Math.min(Date.now(), d.fim.getTime()));
  const p = await calcularPlacar(d, ate);
  const vencedores = apontarVencedores(d.categorias, p);
  const resultado = JSON.stringify({ ...p, vencedores } satisfies Resultado);
  const atualizar = sql`update pr_desafios set status = 'encerrado', resultado = ${resultado}::jsonb, fim_efetivo = ${ate.toISOString()}::timestamptz,
    encerrado_em = now(), encerrado_por = ${adminId}, atualizado_em = now() where id = ${id} and status = 'publicado' returning id`;
  if (!vencedores.length) return (await rodar(atualizar)).length > 0;
  const premio = (t: TipoCategoria) => d.categorias.find((c) => c.tipo === t)!;
  const linhas = vencedores.map((v) => sql`(${v.categoria}::text, ${v.promoterId}::int, ${v.nome}::text, ${v.equipeId}::int, ${v.valor}::bigint,
    ${premio(v.categoria).premio}::text, ${premio(v.categoria).dinheiro}::bigint, ${v.desempate}::text)`);
  const r = await rodar(sql`with u as (${atualizar})
    insert into pr_desafio_vencedores (desafio_id, categoria, promoter_id, nome, equipe_id, valor, premio, dinheiro, desempate)
    select u.id, v.categoria, v.promoter_id, v.nome, v.equipe_id, v.valor, v.premio, v.dinheiro, v.desempate
    from u cross join (values ${sql.join(linhas, sql`, `)}) as v(categoria, promoter_id, nome, equipe_id, valor, premio, dinheiro, desempate)
    on conflict (desafio_id, categoria, promoter_id) do nothing returning id`);
  return r.length > 0;
}

/** sem cron: quem abre o mural ou o admin do bônus encerra os desafios cujo prazo passou (o resultado é o do prazo) */
export async function encerrarVencidos() {
  const r = await rodar(sql`select id from pr_desafios where status = 'publicado' and fim <= now()`);
  for (const l of r) await encerrarDesafio(Number(l.id), null);
}

// ——— vencedores, entrega e Financeiro ———
export type VencedorSalvo = {
  id: number; categoria: TipoCategoria; promoterId: number; nome: string; equipeId: number | null; equipeNome: string | null; valor: number; premio: string;
  dinheiro: number | null; desempate: string | null; entregueEm: Date | null; lancamentoChave: string | null; finEventoId: number | null;
};

export async function vencedoresDe(desafioId: number): Promise<VencedorSalvo[]> {
  const r = await rodar(sql`select v.*, e.nome as equipe_nome from pr_desafio_vencedores v left join pr_promoters e on e.id = v.equipe_id
    where v.desafio_id = ${desafioId} order by v.id`);
  return r.map((l) => ({
    id: Number(l.id), categoria: String(l.categoria) as TipoCategoria, promoterId: Number(l.promoter_id), nome: String(l.nome),
    equipeId: l.equipe_id == null ? null : Number(l.equipe_id), equipeNome: l.equipe_nome ? String(l.equipe_nome) : null, valor: Number(l.valor),
    premio: String(l.premio), dinheiro: l.dinheiro == null ? null : Number(l.dinheiro), desempate: l.desempate ? String(l.desempate) : null,
    entregueEm: data(l.entregue_em), lancamentoChave: l.lancamento_chave ? String(l.lancamento_chave) : null, finEventoId: l.fin_evento_id == null ? null : Number(l.fin_evento_id),
  })).sort((a, b) => TIPOS_CATEGORIA.indexOf(a.categoria) - TIPOS_CATEGORIA.indexOf(b.categoria) || a.id - b.id);
}

export const ORIGEM_BONUS = 'bonus';
const chaveBonus = (vencedorId: number) => `pr:bonus:${vencedorId}`;
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date());

export const ERROS_BONUS = {
  nao_encontrado: 'Desafio ou vencedor não encontrado.',
  ja_entregue: 'Este prêmio já estava marcado como entregue.',
  nao_entregue: 'Este prêmio não está marcado como entregue.',
  sem_dinheiro: 'Só prêmio com valor em dinheiro vai para o Financeiro.',
  sem_edicao: 'O evento do desafio não está ligado a uma edição do Financeiro. Ligue na aba Ingressos da edição e tente de novo.',
  fin_fechado: 'A edição do Financeiro está fechada. Reabra o evento no Financeiro para lançar ou tirar o custo do bônus.',
  ja_lancado: 'Este prêmio já foi lançado no Financeiro.',
  publicar_data: 'O fim do desafio já passou: ajuste as datas antes de publicar.',
  publicar: 'Só rascunho pode ser publicado.',
  encerrar: 'Só desafio publicado pode ser encerrado.',
  encerrar_inicio: 'O desafio ainda não começou: para tirar do ar, cancele.',
  cancelar: 'Desafio encerrado não pode ser cancelado (o resultado já foi congelado).',
  confirmar: 'Marque a confirmação.',
} as const;
export type ErroBonus = keyof typeof ERROS_BONUS;

/** para onde vai o custo do bônus: a edição do Financeiro ligada ao evento do desafio; desafio só de período = caixa da Royals */
async function destinoFinanceiro(desafioId: number): Promise<{ ok: true; finId: number | null; nomeEvento: string | null } | { ok: false; erro: ErroBonus }> {
  const [l] = await rodar(sql`select d.evento_id, e.fin_evento_id, f.status as fin_status, coalesce(e.nome, e.slug) as nome
    from pr_desafios d left join tk_eventos e on e.id = d.evento_id left join fin_eventos f on f.id = e.fin_evento_id where d.id = ${desafioId}`);
  if (!l) return { ok: false, erro: 'nao_encontrado' };
  if (l.evento_id == null) return { ok: true, finId: null, nomeEvento: null };
  if (l.fin_evento_id == null) return { ok: false, erro: 'sem_edicao' };
  if (l.fin_status === 'fechado') return { ok: false, erro: 'fin_fechado' };
  return { ok: true, finId: Number(l.fin_evento_id), nomeEvento: String(l.nome) };
}

/** lança o prêmio em dinheiro como custo automático (não editável à mão), uma vez por vencedor */
export async function lancarBonus(vencedorId: number, adminId: number): Promise<{ ok: true } | { ok: false; erro: ErroBonus }> {
  const [v] = await rodar(sql`select v.*, d.nome as desafio from pr_desafio_vencedores v join pr_desafios d on d.id = v.desafio_id where v.id = ${vencedorId} and d.status = 'encerrado'`);
  if (!v) return { ok: false, erro: 'nao_encontrado' };
  if (v.entregue_em == null) return { ok: false, erro: 'nao_entregue' };
  if (v.dinheiro == null || Number(v.dinheiro) <= 0) return { ok: false, erro: 'sem_dinheiro' };
  if (v.lancamento_chave) return { ok: false, erro: 'ja_lancado' };
  const destino = await destinoFinanceiro(Number(v.desafio_id));
  if (!destino.ok) return destino;
  const chave = chaveBonus(vencedorId);
  const desc = `Bônus Royals Club · ${String(v.desafio)} · ${CURTO_CATEGORIA[String(v.categoria) as TipoCategoria] ?? 'prêmio'} · ${abreviarNome(String(v.nome))}`;
  const [n] = await rodar(sql`insert into fin_lancamentos (evento_id, tipo, descricao, categoria, valor, quitado, data, origem, origem_chave, mostrar_ao_socio, criado_por)
    values (${destino.finId}, 'custo', ${desc}, 'Promoters', ${Number(v.dinheiro)}, true, ${hoje()}, ${ORIGEM_BONUS}, ${chave}, false, ${adminId})
    on conflict (origem_chave) do nothing returning id`);
  if (!n) return { ok: false, erro: 'ja_lancado' };
  const [u] = await rodar(sql`update pr_desafio_vencedores set lancamento_chave = ${chave}, fin_evento_id = ${destino.finId} where id = ${vencedorId} and lancamento_chave is null returning id`);
  if (!u) { await rodar(sql`delete from fin_lancamentos where origem_chave = ${chave} and origem = ${ORIGEM_BONUS}`); return { ok: false, erro: 'ja_lancado' }; }
  await rodar(sql`insert into fin_historico (evento_id, admin_id, acao, detalhe) values (${destino.finId}, ${adminId}, 'bonus_lancado',
    ${JSON.stringify({ descricao: desc, valor: reais(Number(v.dinheiro)) })}::jsonb)`);
  return { ok: true };
}

/** marca "prêmio entregue" (uma vez); com `lancar`, já lança o custo no Financeiro (se não der, desfaz a marca) */
export async function marcarEntregue(vencedorId: number, adminId: number, lancar: boolean): Promise<{ ok: true } | { ok: false; erro: ErroBonus }> {
  const [v] = await rodar(sql`select v.dinheiro, v.desafio_id from pr_desafio_vencedores v join pr_desafios d on d.id = v.desafio_id where v.id = ${vencedorId} and d.status = 'encerrado'`);
  if (!v) return { ok: false, erro: 'nao_encontrado' };
  if (lancar) {
    if (v.dinheiro == null || Number(v.dinheiro) <= 0) return { ok: false, erro: 'sem_dinheiro' };
    const destino = await destinoFinanceiro(Number(v.desafio_id));
    if (!destino.ok) return destino;
  }
  const [u] = await rodar(sql`update pr_desafio_vencedores set entregue_em = now(), entregue_por = ${adminId} where id = ${vencedorId} and entregue_em is null returning id`);
  if (!u) return { ok: false, erro: 'ja_entregue' };
  if (lancar) {
    const r = await lancarBonus(vencedorId, adminId);
    if (!r.ok) { await rodar(sql`update pr_desafio_vencedores set entregue_em = null, entregue_por = null where id = ${vencedorId}`); return r; }
  }
  return { ok: true };
}

/** desfaz a entrega: tira o custo do Financeiro (se a edição estiver aberta) e volta para "a entregar" */
export async function desfazerEntrega(vencedorId: number, adminId: number): Promise<{ ok: true } | { ok: false; erro: ErroBonus }> {
  const [v] = await rodar(sql`select v.*, f.status as fin_status from pr_desafio_vencedores v left join fin_eventos f on f.id = v.fin_evento_id where v.id = ${vencedorId}`);
  if (!v) return { ok: false, erro: 'nao_encontrado' };
  if (v.entregue_em == null) return { ok: false, erro: 'nao_entregue' };
  if (v.lancamento_chave && v.fin_status === 'fechado') return { ok: false, erro: 'fin_fechado' };
  const [u] = await rodar(sql`update pr_desafio_vencedores set entregue_em = null, entregue_por = null, lancamento_chave = null, fin_evento_id = null
    where id = ${vencedorId} and entregue_em is not null returning id`);
  if (!u) return { ok: false, erro: 'nao_entregue' };
  if (v.lancamento_chave) {
    await rodar(sql`delete from fin_lancamentos where origem_chave = ${String(v.lancamento_chave)} and origem = ${ORIGEM_BONUS}`);
    await rodar(sql`insert into fin_historico (evento_id, admin_id, acao, detalhe) values (${v.fin_evento_id == null ? null : Number(v.fin_evento_id)}, ${adminId}, 'bonus_desfeito',
      ${JSON.stringify({ descricao: 'Bônus Royals Club', valor: reais(Number(v.dinheiro ?? 0)) })}::jsonb)`);
  }
  return { ok: true };
}

// ——— mural do promoter (tela 07): só posição, valor vendido e nomes ABREVIADOS ———
export type MuralEquipe = { posicao: number; nome: string; valor: number; minha: boolean; top1: { nome: string; valor: number } | null; bateuMeta: boolean };
export type MuralDesafio = {
  id: number; nome: string; evento: string | null; inicio: string; fim: string; situacao: 'ativo' | 'agendado' | 'encerrado';
  premios: { rotulo: string; premio: string; meta: number | null }[];
  equipes: MuralEquipe[]; top1Geral: { nome: string; valor: number; eu: boolean } | null; desempate: string | null;
  vencedores: { rotulo: string; nome: string; equipe: string | null; premio: string }[]; minhaPosicao: number | null;
};

const nomeEquipe = (nome: string) => `Equipe de ${abreviarNome(nome)}`;

/** monta o mural para UM promoter (a equipe dele destacada). Nada de comissão, contato ou nome completo sai daqui. */
export async function muralPara(d: Desafio, eu: { id: number; equipeId: number | null }): Promise<MuralDesafio> {
  const r = await placarDe(d);
  const agora = Date.now();
  const situacao = d.status === 'encerrado' ? 'encerrado' : d.inicio.getTime() > agora ? 'agendado' : 'ativo';
  const meta = d.categorias.find((c) => c.tipo === 'meta_equipe')?.meta ?? null;
  // posição com empate desfeito pela ordem do placar (quem chegou primeiro ao valor fica na frente)
  const equipes: MuralEquipe[] = r.equipes.map((e, i) => ({
    posicao: i + 1, nome: nomeEquipe(e.nome), valor: e.valor, minha: e.recrutadorId === eu.equipeId,
    top1: e.top1 ? { nome: abreviarNome(e.top1.nome), valor: e.top1.valor } : null, bateuMeta: meta != null && e.valor >= meta,
  }));
  const t = r.individuais[0];
  const temTop1 = d.categorias.some((c) => c.tipo === 'top1_geral');
  const emp = empatadosNoTopo(r.equipes);
  return {
    id: d.id, nome: d.nome, evento: d.eventoNome, inicio: dataHora(d.inicio), fim: dataHora(d.fimEfetivo ?? d.fim), situacao,
    premios: d.categorias.map((c) => ({ rotulo: ROTULO_CATEGORIA[c.tipo], premio: c.premio, meta: c.tipo === 'meta_equipe' ? c.meta : null })),
    equipes, top1Geral: temTop1 && t && t.valor > 0 ? { nome: abreviarNome(t.nome), valor: t.valor, eu: t.id === eu.id } : null,
    desempate: textoDesempate(emp.map((e) => ({ nome: nomeEquipe(e.nome), valor: e.valor, alcancouEm: e.alcancouEm }))),
    vencedores: d.status === 'encerrado' ? r.vencedores.map((v) => ({
      rotulo: CURTO_CATEGORIA[v.categoria], nome: abreviarNome(v.nome), equipe: v.equipeId != null && (v.categoria === 'influencer_campea' || v.categoria === 'top1_geral') ? nomeEquipe(r.equipes.find((e) => e.recrutadorId === v.equipeId)?.nome ?? '') : null,
      premio: d.categorias.find((c) => c.tipo === v.categoria)?.premio ?? '',
    })) : [],
    minhaPosicao: equipes.find((e) => e.minha)?.posicao ?? null,
  };
}
