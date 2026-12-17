// Leituras do Financeiro (só servidor). As contas saem de calculo.ts.
import { and, asc, desc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { calcular, type Conta } from './calculo';
import type { PagamentoParcial } from './pagamentos';

const { finEventos, finLancamentos, finSocios, finHistorico, finAdmins, finLancamentoPagamentos } = schema;

// Pagamentos parciais (sinal e parcelas, 17/12/2026) agrupados por lançamento, na ordem da data. Sem ids = todos.
async function pagamentosPorLancamento(ids?: number[]): Promise<Map<number, PagamentoParcial[]>> {
  const mapa = new Map<number, PagamentoParcial[]>();
  if (ids && !ids.length) return mapa;
  const db = await getDb();
  const cols = { id: finLancamentoPagamentos.id, lancamentoId: finLancamentoPagamentos.lancamentoId, valor: finLancamentoPagamentos.valor, data: finLancamentoPagamentos.data, descricao: finLancamentoPagamentos.descricao, comprovanteId: finLancamentoPagamentos.comprovanteId };
  const base = db.select(cols).from(finLancamentoPagamentos);
  const linhas = await (ids ? base.where(inArray(finLancamentoPagamentos.lancamentoId, ids)) : base).orderBy(asc(finLancamentoPagamentos.data), asc(finLancamentoPagamentos.id));
  for (const { lancamentoId, ...p } of linhas) mapa.set(lancamentoId, [...(mapa.get(lancamentoId) ?? []), p]);
  return mapa;
}

/** Junta a cada lançamento a lista dos pagamentos dele (vazia = segue o `quitado`). */
export async function comPagamentos<T extends { id: number }>(lancs: T[], todos = false): Promise<(T & { pagamentos: PagamentoParcial[] })[]> {
  const mapa = await pagamentosPorLancamento(todos ? undefined : lancs.map((l) => l.id));
  return lancs.map((l) => ({ ...l, pagamentos: mapa.get(l.id) ?? [] }));
}

export async function listarEventos() {
  const db = await getDb();
  const [eventos, lancsSemPag, socios] = await Promise.all([
    db.select().from(finEventos).orderBy(desc(finEventos.data), desc(finEventos.id)),
    db.select({ id: finLancamentos.id, eventoId: finLancamentos.eventoId, tipo: finLancamentos.tipo, valor: finLancamentos.valor, quitado: finLancamentos.quitado })
      .from(finLancamentos).where(isNotNull(finLancamentos.eventoId)),
    db.select().from(finSocios),
  ]);
  const lancs = await comPagamentos(lancsSemPag, true);
  return eventos.map((e) => {
    const conta = calcular(e, lancs.filter((l) => l.eventoId === e.id), socios.filter((s) => s.eventoId === e.id));
    return { ...e, conta, nSocios: socios.filter((s) => s.eventoId === e.id).length };
  });
}

export async function lancamentosDoCaixa() {
  const db = await getDb();
  return comPagamentos(await db.select().from(finLancamentos).where(isNull(finLancamentos.eventoId)).orderBy(desc(finLancamentos.data), desc(finLancamentos.id)));
}

export async function lerEvento(id: number) {
  const db = await getDb();
  const [ev] = await db.select().from(finEventos).where(eq(finEventos.id, id)).limit(1);
  if (!ev) return null;
  const [lancsSemPag, socios, historico] = await Promise.all([
    db.select().from(finLancamentos).where(eq(finLancamentos.eventoId, id)).orderBy(desc(finLancamentos.data), desc(finLancamentos.id)),
    db.select().from(finSocios).where(eq(finSocios.eventoId, id)).orderBy(desc(finSocios.cotaBp), asc(finSocios.id)),
    db.select({ id: finHistorico.id, acao: finHistorico.acao, detalhe: finHistorico.detalhe, em: finHistorico.em, admin: finAdmins.nome })
      .from(finHistorico).leftJoin(finAdmins, eq(finAdmins.id, finHistorico.adminId))
      .where(eq(finHistorico.eventoId, id)).orderBy(desc(finHistorico.id)).limit(30),
  ]);
  const lancs = await comPagamentos(lancsSemPag);
  const conta: Conta = calcular(ev, lancs, socios);
  return { ev, lancs, socios, historico, conta };
}

export async function lerLancamento(id: number) {
  const db = await getDb();
  const [l] = await db.select().from(finLancamentos).where(eq(finLancamentos.id, id)).limit(1);
  if (!l) return null;
  // todos os comprovantes do lançamento, na ordem: o principal e depois os extras
  const ids = [l.comprovanteId, ...(l.comprovantesExtras ?? [])].filter((x): x is number => !!x);
  const achados = ids.length ? await db.select({ id: schema.finComprovantes.id, nome: schema.finComprovantes.nome, mime: schema.finComprovantes.mime, tamanho: schema.finComprovantes.tamanho })
    .from(schema.finComprovantes).where(inArray(schema.finComprovantes.id, ids)) : [];
  const comprovantes = ids.map((i) => achados.find((c) => c.id === i)).filter((c): c is (typeof achados)[number] => !!c);
  const [comPag] = await comPagamentos([l]);
  // nome do comprovante de cada pagamento (o formulário mostra "ver" com o nome do arquivo)
  const idsPag = comPag.pagamentos.map((p) => p.comprovanteId).filter((x): x is number => !!x);
  const nomesPag = idsPag.length ? await db.select({ id: schema.finComprovantes.id, nome: schema.finComprovantes.nome }).from(schema.finComprovantes).where(inArray(schema.finComprovantes.id, idsPag)) : [];
  const pagamentos = comPag.pagamentos.map((p) => ({ ...p, comprovanteNome: nomesPag.find((c) => c.id === p.comprovanteId)?.nome ?? null }));
  return { l, comprovantes, pagamentos };
}

export async function socioPorToken(token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const db = await getDb();
  const [s] = await db.select().from(finSocios).where(and(eq(finSocios.token, token))).limit(1);
  return s ?? null;
}

// Pessoas que podem ser escolhidas como sócio num evento (pedido do Humberto, 26/11/2026): quem está na Equipe
// (ativos, inclusive quem ainda não criou a senha) + quem já foi sócio em outro evento. Sem repetir nome.
export type PessoaConhecida = { nome: string; contato: string | null; eRoyals: boolean; origem: 'royals' | 'equipe' | 'socio' };

export async function pessoasConhecidas(eventoId?: number): Promise<PessoaConhecida[]> {
  const db = await getDb();
  const [admins, socios] = await Promise.all([
    db.select({ nome: finAdmins.nome }).from(finAdmins).where(eq(finAdmins.ativo, true)).orderBy(asc(finAdmins.nome)),
    db.select({ nome: finSocios.nome, contato: finSocios.contato, eRoyals: finSocios.eRoyals, eventoId: finSocios.eventoId, id: finSocios.id })
      .from(finSocios).orderBy(desc(finSocios.id)),
  ]);
  const chave = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ');
  const jaNoEvento = new Set(socios.filter((s) => s.eventoId === eventoId).map((s) => chave(s.nome)));
  const mapa = new Map<string, PessoaConhecida>();
  // o sócio mais recente traz o WhatsApp mais atual
  for (const s of socios) {
    const k = chave(s.nome);
    if (!k || jaNoEvento.has(k)) continue;
    const atual = mapa.get(k);
    if (!atual) mapa.set(k, { nome: s.nome.trim(), contato: s.contato, eRoyals: s.eRoyals, origem: 'socio' });
    else if (!atual.contato && s.contato) atual.contato = s.contato;
  }
  for (const a of admins) {
    const k = chave(a.nome);
    if (!k || jaNoEvento.has(k)) continue;
    const atual = mapa.get(k);
    if (atual) atual.origem = 'equipe';
    else mapa.set(k, { nome: a.nome.trim(), contato: null, eRoyals: false, origem: 'equipe' });
  }
  const lista = [...mapa.values()];
  const ordem = { royals: 0, equipe: 1, socio: 2 };
  // a própria Royals sempre dá pra escolher (marca "É a própria Royals" sozinho), a não ser que já seja sócia deste evento
  const royalsNoEvento = socios.some((s) => s.eventoId === eventoId && s.eRoyals);
  if (!royalsNoEvento && !lista.some((p) => p.eRoyals)) lista.push({ nome: 'Royals Entretenimento', contato: null, eRoyals: true, origem: 'royals' });
  for (const p of lista) if (p.eRoyals) p.origem = 'royals';
  return lista.filter((p) => !(royalsNoEvento && p.eRoyals)).sort((a, b) => ordem[a.origem] - ordem[b.origem] || a.nome.localeCompare(b.nome, 'pt-BR'));
}

export async function listarAdmins() {
  const db = await getDb();
  return db.select({ id: finAdmins.id, usuario: finAdmins.usuario, nome: finAdmins.nome, ativo: finAdmins.ativo, criadoEm: finAdmins.criadoEm })
    .from(finAdmins).orderBy(asc(finAdmins.id));
}

export type SocioRoyals = { id: number; nome: string; usuario: string; cotaBp: number | null; pendente: boolean };

/** Sócios da Royals (Equipe ativa com % marcada na página Equipe). Sem divisão configurada, `configurada` é false e
 *  a lista traz a Equipe ativa inteira: é quem acompanha os eventos pelo login. */
export async function sociosDaRoyals(): Promise<{ configurada: boolean; somaBp: number; lista: SocioRoyals[] }> {
  const db = await getDb();
  const admins = await db.select().from(finAdmins).where(eq(finAdmins.ativo, true)).orderBy(asc(finAdmins.id));
  const todos = admins.map((a) => ({ id: a.id, nome: a.nome, usuario: a.usuario, cotaBp: a.cotaBp ?? null, pendente: a.senhaHash === '!' }));
  const com = todos.filter((a) => a.cotaBp !== null && a.cotaBp > 0);
  return com.length ? { configurada: true, somaBp: com.reduce((s, a) => s + (a.cotaBp ?? 0), 0), lista: com } : { configurada: false, somaBp: 0, lista: todos };
}

// ——— séries recorrentes ———
const { finSeries, finSerieSocios, finSerieCustos } = schema;

/** Séries com as edições (cada uma com a conta) e os números somados. */
export async function listarSeries() {
  const db = await getDb();
  const [series, eventos] = await Promise.all([
    db.select().from(finSeries).orderBy(desc(finSeries.ativa), asc(finSeries.nome)),
    listarEventos(),
  ]);
  return series.map((s) => {
    const edicoes = eventos.filter((e) => e.serieId === s.id).sort((a, b) => (a.data ?? '').localeCompare(b.data ?? '') || (a.edicao ?? 0) - (b.edicao ?? 0));
    return { ...s, edicoes, ...somaEdicoes(edicoes) };
  });
}

function somaEdicoes(edicoes: { status: string; data: string | null; conta: Conta }[]) {
  const receitas = edicoes.reduce((t, e) => t + e.conta.receitas, 0);
  const custos = edicoes.reduce((t, e) => t + e.conta.custos, 0);
  const lucro = edicoes.reduce((t, e) => t + e.conta.lucro, 0);
  const ultimaData = edicoes.reduce<string | null>((u, e) => (e.data && (!u || e.data > u) ? e.data : u), null);
  return { receitas, custos, lucro, ultimaData, abertas: edicoes.filter((e) => e.status !== 'fechado').length };
}

export async function lerSerie(id: number) {
  const db = await getDb();
  const [serie] = await db.select().from(finSeries).where(eq(finSeries.id, id)).limit(1);
  if (!serie) return null;
  const [socios, custosFixos, eventos] = await Promise.all([
    db.select().from(finSerieSocios).where(eq(finSerieSocios.serieId, id)).orderBy(desc(finSerieSocios.ativo), desc(finSerieSocios.cotaBp), asc(finSerieSocios.id)),
    db.select().from(finSerieCustos).where(eq(finSerieCustos.serieId, id)).orderBy(asc(finSerieCustos.id)),
    listarEventos(),
  ]);
  const edicoes = eventos.filter((e) => e.serieId === id).sort((a, b) => (b.data ?? '').localeCompare(a.data ?? '') || (b.edicao ?? 0) - (a.edicao ?? 0));
  return { serie, socios, custosFixos, edicoes, ...somaEdicoes(edicoes) };
}

export async function serieSocioPorToken(token: string) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;
  const db = await getDb();
  const [s] = await db.select().from(finSerieSocios).where(eq(finSerieSocios.token, token)).limit(1);
  return s ?? null;
}

/** Edições em que o sócio da série entrou (pelo vínculo serie_socio_id), com a parte dele em cada uma. */
export async function edicoesDoSocioDaSerie(serieSocioId: number) {
  const db = await getDb();
  const meus = await db.select().from(finSocios).where(eq(finSocios.serieSocioId, serieSocioId));
  const lidos = await Promise.all(meus.map(async (m) => ({ m, d: await lerEvento(m.eventoId) })));
  return lidos.filter((x) => x.d).map(({ m, d }) => {
    const parte = d!.conta.divisao.find((x) => x.id === m.id);
    return { socio: m, ev: d!.ev, conta: d!.conta, parte: parte ?? null };
  }).sort((a, b) => (b.ev.data ?? '').localeCompare(a.ev.data ?? '') || (b.ev.edicao ?? 0) - (a.ev.edicao ?? 0));
}

export async function lerSerieCurta(id: number) {
  const db = await getDb();
  const [s] = await db.select({ id: finSeries.id, nome: finSeries.nome, frequencia: finSeries.frequencia }).from(finSeries).where(eq(finSeries.id, id)).limit(1);
  return s ?? null;
}
