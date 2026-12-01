// Dados do PAINEL DO PROMOTER (/painel/promoters), fase 2. Tudo é lido a partir do promoter da SESSÃO: nenhuma função
// aqui recebe "o id de outro" vindo da URL. Regras aprovadas (CONCEITO FECHADO, 01/12/2026):
// - comissão só sobre pedido PAGO (a reserva de 50% conta cheia quando paga); reembolsado/cancelado/contestado sai;
// - influencer ganha a comissão de influencer; o recrutador ganha a dele na venda própria + o EXTRA sobre cada venda da
//   equipe (pago por cima pela Royals, não sai do influencer); R$ por unidade ou % do valor cheio do item, por produto;
// - ranking e posição da equipe pelo VALOR VENDIDO (R$), nunca por pessoas;
// - comprador sempre ABREVIADO ("Ana P."): o promoter nunca vê CPF, e-mail nem telefone;
// - pedidos de teste e convidados free (cortesia) nunca contam.
// A comissão usa os valores ATUAIS do cadastro do produto (o fechamento com valores congelados é da fase 3).
import { randomBytes } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { rodar } from '@/lib/tickets/estoque';
import { reais } from '@/lib/financeiro/dinheiro';
import type { ItemPedido } from '@/lib/tickets/pedidos';
import { SITE_URL } from '@/lib/site';
import type { PromoterSessao } from './auth';

export type TipoValor = 'reais' | 'pct' | null;
export type Regra = { tipo: TipoValor; valor: number | null };
export type Papel = 'influencer' | 'recrutador' | 'equipe';

const tipoDe = (v: unknown): TipoValor => (v === 'reais' || v === 'pct' ? v : null);

/** comissão de UM item: R$ por unidade (centavos × qtd) ou % (pontos-base) do valor cheio do item */
export function comissaoItem(regra: Regra | undefined, item: { qtd: number; subtotal: number }): number {
  if (!regra?.tipo || regra.valor == null || regra.valor <= 0) return 0;
  if (regra.tipo === 'reais') return regra.valor * (Number(item.qtd) || 0);
  return Math.round(((Number(item.subtotal) || 0) * regra.valor) / 10000);
}

/** "Ana Paula Pereira" → "Ana P." (LGPD: o promoter vê que vendeu, não os dados da pessoa) */
export function abreviarNome(nome: string): string {
  const partes = String(nome ?? '').trim().split(/\s+/).filter(Boolean).map((p) => p.replace(/[^\p{L}'-]/gu, '')).filter(Boolean);
  if (!partes.length) return '—';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  const primeiro = cap(partes[0]).slice(0, 20);
  return partes.length > 1 ? `${primeiro} ${partes[partes.length - 1].charAt(0).toUpperCase()}.` : primeiro;
}

/** texto da regra para "quanto ganho": "R$ 5,00 por unidade" · "10% do valor" */
export function textoRegra(r: Regra): string | null {
  if (!r.tipo || r.valor == null || r.valor <= 0) return null;
  if (r.tipo === 'reais') return `${reais(r.valor)} por unidade`;
  const pct = r.valor / 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(2).replace('.', ',')}% do valor`;
}

export const hojeManaus = (desloc = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date(Date.now() + desloc * 864e5));

/** "hoje 14:02" · "ontem 22:15" · "28/11 19:03" (horário de Manaus) */
export function quando(d: Date): string {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(d);
  const hora = d.toLocaleTimeString('pt-BR', { timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit' });
  if (dia === hojeManaus(0)) return `hoje ${hora}`;
  if (dia === hojeManaus(-1)) return `ontem ${hora}`;
  const [, m, dd] = dia.split('-');
  return `${dd}/${m} ${hora}`;
}

export const dataCurta = (iso: string | null) => (iso ? iso.split('-').reverse().slice(0, 2).join('/') : 'sem data');

// ——— eventos ———
export type EventoPromoter = {
  id: number; slug: string; nome: string; data: string | null; hora: string | null; ativo: boolean;
  setorConvidados: string | null; convidadosLimite: number; link: string;
};

/** eventos que o promoter vê: os ATIVOS com o programa ligado (data de hoje em diante) + os passados em que ele vendeu */
export async function eventosDoPromoter(p: PromoterSessao): Promise<EventoPromoter[]> {
  const hoje = hojeManaus(0);
  const r = await rodar(sql`
    select e.id, e.slug, coalesce(e.nome, e.slug) as nome, e.data, e.hora, e.convidados_limite, s.nome as setor_convidados,
      (e.programa_promoters and (e.data is null or e.data >= ${hoje})) as ativo
    from tk_eventos e left join tk_setores s on s.id = e.setor_convidados_id and s.evento_id = e.id
    where e.cadastrado and (
      (e.programa_promoters and (e.data is null or e.data >= ${hoje}))
      or exists (select 1 from tk_pedidos x where x.evento_id = e.id and (x.promoter_id = ${p.id} or x.recrutador_id = ${p.id}) and not x.teste)
    )
    order by (e.data is null or e.data >= ${hoje}) desc, e.data asc nulls last, e.id`);
  return r.map((l) => ({
    id: Number(l.id), slug: String(l.slug), nome: String(l.nome), data: l.data ? String(l.data) : null, hora: l.hora ? String(l.hora) : null,
    ativo: l.ativo === true || l.ativo === 't', setorConvidados: l.setor_convidados ? String(l.setor_convidados) : null,
    convidadosLimite: Number(l.convidados_limite ?? 2), link: `${SITE_URL}/${String(l.slug)}?p=${p.codigo}`,
  }));
}

/** escolhe o evento da tela: o pedido na URL (só se for um dos eventos DELE) ou o primeiro ativo */
export function escolherEvento(eventos: EventoPromoter[], pedido: string | undefined): EventoPromoter | null {
  const id = Number(pedido);
  return eventos.find((e) => e.id === id) ?? eventos.find((e) => e.ativo) ?? eventos[0] ?? null;
}

// ——— regras de comissão do evento ———
export type RegrasProduto = { codigo: string; nome: string; setor: string; influencer: Regra; recrutador: Regra; equipe: Regra };

export async function regrasDoEvento(eventoId: number): Promise<RegrasProduto[]> {
  const r = await rodar(sql`
    select p.codigo, p.nome, s.nome as setor, p.com_influencer_tipo, p.com_influencer_valor, p.com_recrutador_tipo, p.com_recrutador_valor,
      p.com_equipe_tipo, p.com_equipe_valor
    from tk_produtos p join tk_setores s on s.id = p.setor_id
    where p.evento_id = ${eventoId} order by s.ordem, s.id, p.ordem, p.id`);
  const n = (v: unknown) => (v == null ? null : Number(v));
  return r.map((l) => ({
    codigo: String(l.codigo), nome: String(l.nome), setor: String(l.setor),
    influencer: { tipo: tipoDe(l.com_influencer_tipo), valor: n(l.com_influencer_valor) },
    recrutador: { tipo: tipoDe(l.com_recrutador_tipo), valor: n(l.com_recrutador_valor) },
    equipe: { tipo: tipoDe(l.com_equipe_tipo), valor: n(l.com_equipe_valor) },
  }));
}

// ——— pedidos (indicações) ———
export type SituacaoVenda = 'pago' | 'aguardando' | 'nao_pago' | 'cancelado' | 'reembolsado' | 'contestado';
export const ROTULO_VENDA: Record<SituacaoVenda, string> = {
  pago: 'pago', aguardando: 'aguardando', nao_pago: 'não pago', cancelado: 'cancelado', reembolsado: 'reembolsado', contestado: 'contestado',
};

export type Venda = {
  id: number; quando: string; em: number; comprador: string; itens: string; qtdItens: number; situacao: SituacaoVenda; valor: number;
  papel: Papel; comissao: number; /** venda da equipe: quem vendeu (abreviado) */ de: string | null;
};

function situacaoDe(status: string, expiraEm: Date): SituacaoVenda {
  if (status === 'pago') return 'pago';
  if (status === 'pendente') return expiraEm.getTime() > Date.now() ? 'aguardando' : 'nao_pago';
  if (status === 'reembolsado') return 'reembolsado';
  if (status === 'chargeback') return 'contestado';
  if (status === 'cancelado') return 'cancelado';
  return 'nao_pago';
}

/** indicações do promoter no evento: as dele (promoter_id) e, se for recrutador, as da equipe (recrutador_id) */
export async function vendasDoPromoter(p: PromoterSessao, eventoId: number, regras?: RegrasProduto[]): Promise<Venda[]> {
  const rg = new Map((regras ?? (await regrasDoEvento(eventoId))).map((x) => [x.codigo, x]));
  const linhas = await rodar(sql`
    select x.id, x.status, x.itens, x.total, x.nome, x.criado_em, x.expira_em, x.promoter_id, x.recrutador_id, pr.nome as vendedor
    from tk_pedidos x left join pr_promoters pr on pr.id = x.promoter_id
    where x.evento_id = ${eventoId} and not x.teste and x.status <> 'cortesia'
      and (x.promoter_id = ${p.id} or (x.recrutador_id = ${p.id} and ${p.tipo === 'recrutador'}))
    order by x.criado_em desc, x.id desc`);
  return linhas.map((l) => {
    const itens = (typeof l.itens === 'string' ? JSON.parse(l.itens) : l.itens) as ItemPedido[];
    const propria = Number(l.promoter_id) === p.id;
    const papel: Papel = propria ? (Number(l.recrutador_id) === p.id ? 'recrutador' : 'influencer') : 'equipe';
    const situacao = situacaoDe(String(l.status), new Date(String(l.expira_em)));
    const comissao = itens.reduce((s, i) => s + comissaoItem(rg.get(i.produto)?.[papel], i), 0);
    const em = new Date(String(l.criado_em));
    return {
      id: Number(l.id), em: em.getTime(), quando: quando(em), comprador: abreviarNome(String(l.nome)),
      itens: itens.map((i) => `${i.qtd}× ${i.nome}`).join(' + '), qtdItens: itens.reduce((s, i) => s + (Number(i.qtd) || 0), 0), situacao, valor: Number(l.total), papel, comissao,
      de: propria ? null : abreviarNome(String(l.vendedor ?? '')),
    };
  });
}

export type Resumo = {
  proprias: { pedidos: number; itens: number; valor: number; comissao: number };
  equipe: { pedidos: number; itens: number; valor: number; comissao: number };
  aReceber: number; aguardando: number;
};

export function resumir(vendas: Venda[]): Resumo {
  const r: Resumo = { proprias: { pedidos: 0, itens: 0, valor: 0, comissao: 0 }, equipe: { pedidos: 0, itens: 0, valor: 0, comissao: 0 }, aReceber: 0, aguardando: 0 };
  for (const v of vendas) {
    if (v.situacao === 'aguardando') r.aguardando += v.comissao;
    if (v.situacao !== 'pago') continue;
    const alvo = v.papel === 'equipe' ? r.equipe : r.proprias;
    alvo.pedidos += 1;
    alvo.itens += v.qtdItens;
    alvo.valor += v.valor;
    alvo.comissao += v.comissao;
  }
  r.aReceber = r.proprias.comissao + r.equipe.comissao;
  return r;
}

// ——— ranking (por VALOR vendido) ———
export type LinhaRanking = { id: number; nome: string; pedidos: number; valor: number; eu: boolean };

/** ranking dos influencers de UMA equipe no evento: vendas creditadas à equipe (recrutador do pedido) + membros atuais */
export async function rankingDaEquipe(recrutadorId: number, eventoId: number, euId: number): Promise<LinhaRanking[]> {
  const r = await rodar(sql`
    with v as (
      select promoter_id as id, count(*) as pedidos, coalesce(sum(total), 0) as valor from tk_pedidos
      where evento_id = ${eventoId} and recrutador_id = ${recrutadorId} and promoter_id is not null and promoter_id <> ${recrutadorId}
        and status = 'pago' and not teste
      group by promoter_id
    ), m as (
      select id from pr_promoters where tipo = 'influencer' and recrutador_id = ${recrutadorId} and status <> 'desligado'
    )
    select p.id, p.nome, coalesce(v.pedidos, 0) as pedidos, coalesce(v.valor, 0) as valor
    from pr_promoters p left join v on v.id = p.id
    where p.id in (select id from v union select id from m)
    order by coalesce(v.valor, 0) desc, p.nome`);
  return r.map((l) => ({ id: Number(l.id), nome: abreviarNome(String(l.nome)), pedidos: Number(l.pedidos), valor: Number(l.valor), eu: Number(l.id) === euId }));
}

/** posição (1 = primeiro): empate fica na mesma posição */
export function posicao<T extends { valor: number }>(lista: T[], valor: number): number {
  return 1 + lista.filter((x) => x.valor > valor).length;
}

/** posição da equipe entre as equipes no evento (só a posição: os números das outras equipes não saem daqui) */
export async function posicaoDaEquipe(recrutadorId: number, eventoId: number): Promise<{ posicao: number; total: number }> {
  const r = await rodar(sql`
    with v as (
      select recrutador_id as id, coalesce(sum(total), 0) as valor from tk_pedidos
      where evento_id = ${eventoId} and recrutador_id is not null and status = 'pago' and not teste group by recrutador_id
    )
    select p.id, coalesce(v.valor, 0) as valor from pr_promoters p left join v on v.id = p.id
    where p.tipo = 'recrutador' and (p.status <> 'desligado' or v.id is not null)`);
  const lista = r.map((l) => ({ id: Number(l.id), valor: Number(l.valor) }));
  const minha = lista.find((x) => x.id === recrutadorId)?.valor ?? 0;
  return { posicao: posicao(lista, minha), total: Math.max(lista.length, 1) };
}

/** posição do influencer na equipe dele e quanto falta (em R$) para passar quem está logo acima */
export async function posicaoNaEquipe(p: PromoterSessao, eventoId: number) {
  if (p.tipo !== 'influencer' || !p.recrutadorId) return null;
  const lista = await rankingDaEquipe(p.recrutadorId, eventoId, p.id);
  const eu = lista.find((x) => x.eu);
  const meu = eu?.valor ?? 0;
  const pos = posicao(lista, meu);
  const acima = lista.filter((x) => x.valor > meu).sort((a, b) => a.valor - b.valor)[0];
  // falta = distância em R$ para quem está logo acima (0 = já é o 1º)
  return { posicao: pos, total: Math.max(lista.length, 1), falta: acima ? acima.valor - meu : 0 };
}

// ——— avisos e convidados ———
export async function avisosDoPromoter(promoterId: number) {
  const r = await rodar(sql`select id, texto, criado_em, lido_em from pr_avisos where promoter_id = ${promoterId} order by id desc limit 30`);
  return r.map((l) => ({ id: Number(l.id), texto: String(l.texto), quando: quando(new Date(String(l.criado_em))), lido: l.lido_em != null }));
}

export type ConvidadoPromoter = { id: number; nome: string; email: string; status: string; quando: string };

/** convidados que ESTE promoter pediu no evento (e-mail mascarado: ele mesmo digitou, mas a tela não precisa mostrar inteiro) */
export async function convidadosDoPromoter(promoterId: number, eventoId: number): Promise<ConvidadoPromoter[]> {
  const r = await rodar(sql`select id, nome, email, status, criado_em from pr_convidados where promoter_id = ${promoterId} and evento_id = ${eventoId} order by id`);
  return r.map((l) => ({ id: Number(l.id), nome: String(l.nome), email: mascararEmail(String(l.email)), status: String(l.status), quando: quando(new Date(String(l.criado_em))) }));
}

export function mascararEmail(e: string): string {
  const [u, d] = e.split('@');
  if (!d) return '•••';
  return `${u.slice(0, 2)}•••@${d}`;
}

/** link de convite do recrutador para a equipe (cria na primeira vez). Só para o recrutador DA SESSÃO (não é Server Action). */
export async function linkDaEquipe(p: PromoterSessao): Promise<string | null> {
  if (p.tipo !== 'recrutador') return null;
  const [l] = await rodar(sql`update pr_promoters set convite_equipe = coalesce(convite_equipe, ${randomBytes(16).toString('base64url')})
    where id = ${p.id} and tipo = 'recrutador' returning convite_equipe`);
  return l?.convite_equipe ? String(l.convite_equipe) : null;
}
