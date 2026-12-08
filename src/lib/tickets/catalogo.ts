// Catálogo da Royals Tickets: o evento à venda vem do BANCO (cadastrado no /painel/eventos: setores, produtos, lotes e
// comissões). Enquanto o evento não estiver no banco, vale o catálogo antigo no código (src/data/tickets.ts) como reserva.
// O formato devolvido é o mesmo EventoTicket que o checkout, o pedido, o e-mail e o Financeiro já usavam.
import { asc, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { ARTES_CHECKOUT, EVENTOS_TICKETS, type EventoTicket, type ProdutoTicket } from '@/data/tickets';

const { tkEventos, tkSetores, tkProdutos, tkLotes } = schema;

export type LoteAtual = {
  id: number | null;
  nome: string;
  preco: number;
  /** unidades que este lote ainda vende (null = sem limite por quantidade) */
  restam: number | null;
  /** vira por data (ISO) */
  viraEm: string | null;
  /** preço do próximo lote, se houver (aviso de virada) */
  proximoPreco: number | null;
  /** é o único lote do produto (o checkout não mostra o nome) */
  unico: boolean;
};

export type ProdutoVenda = ProdutoTicket & {
  /** desativado no painel: some do checkout, mas continua no Financeiro (pedidos antigos) */
  ativo: boolean;
  setorId: number | null;
  acompanha: string[];
  /** lote em vigor; null = o produto esgotou (todos os lotes viraram) */
  lote: LoteAtual | null;
  /** lugares que o setor ainda tem (null = setor sem lotação própria) */
  restantesSetor: number | null;
  /** limite do setor (para a reserva atômica) */
  capacidadeSetor: number | null;
  /** limite do lote em vigor (para a reserva atômica) */
  quantidadeLote: number | null;
};

export type EventoVenda = Omit<EventoTicket, 'produtos'> & {
  origem: 'banco' | 'codigo';
  tkId: number | null;
  produtos: ProdutoVenda[];
  programaPromoters: boolean;
  comboNoQr: boolean;
  finEventoId: number | null;
};

const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
export const diaDaSemana = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number);
  return a && m && d ? DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] : '';
};
/** "17:00" → "a partir das 17h"; "22:30" → "a partir das 22h30" */
export const aberturaDe = (hora: string | null | undefined) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hora ?? '');
  if (!m) return '';
  return `a partir das ${Number(m[1])}h${m[2] === '00' ? '' : m[2]}`;
};

export type Contadores = Record<string, number>;
export const lerContadores = (v: unknown): Contadores => {
  const o = (typeof v === 'string' ? JSON.parse(v) : v) as Record<string, unknown> | null;
  const r: Contadores = {};
  for (const [k, n] of Object.entries(o ?? {})) r[k] = Number(n) || 0;
  return r;
};

/** o lote em vigor: o primeiro (por ordem) que ainda não virou por data nem por quantidade */
export function loteEmVigor(lotes: { id: number; nome: string; preco: number; viraEm: Date | null; quantidade: number | null }[], cont: Contadores, agora = new Date()): LoteAtual | null {
  for (let i = 0; i < lotes.length; i++) {
    const l = lotes[i];
    const vendidos = cont[`l${l.id}`] ?? 0;
    if (l.viraEm && l.viraEm.getTime() <= agora.getTime()) continue;
    if (l.quantidade != null && (vendidos >= l.quantidade || (cont[`f${l.id}`] ?? 0) > 0)) continue; // fechou por quantidade: não reabre
    const prox = lotes[i + 1];
    return {
      id: l.id, nome: l.nome, preco: l.preco, restam: l.quantidade != null ? Math.max(0, l.quantidade - vendidos) : null,
      viraEm: l.viraEm ? l.viraEm.toISOString() : null, proximoPreco: prox ? prox.preco : null, unico: lotes.length === 1,
    };
  }
  return null;
}

/** evento do catálogo antigo (código) no formato novo: um lote único por produto, sem setor no banco */
function doCodigo(e: EventoTicket): EventoVenda {
  return {
    ...e, origem: 'codigo', tkId: null, programaPromoters: false, comboNoQr: false, finEventoId: null,
    produtos: e.produtos.map((p) => ({
      ...p, ativo: true, setorId: null, acompanha: [], restantesSetor: null, capacidadeSetor: null, quantidadeLote: null,
      lote: { id: null, nome: 'Lote único', preco: p.preco, restam: null, viraEm: null, proximoPreco: null, unico: true },
    })),
  };
}

/** monta o evento do banco (linha de tk_eventos com cadastrado = true) */
export async function montarDoBanco(ev: typeof tkEventos.$inferSelect, agora = new Date()): Promise<EventoVenda> {
  const db = await getDb();
  const setores = await db.select().from(tkSetores).where(eq(tkSetores.eventoId, ev.id)).orderBy(asc(tkSetores.ordem), asc(tkSetores.id));
  const produtos = await db.select().from(tkProdutos).where(eq(tkProdutos.eventoId, ev.id)).orderBy(asc(tkProdutos.ordem), asc(tkProdutos.id));
  const lotes = produtos.length ? await db.select().from(tkLotes).where(inArray(tkLotes.produtoId, produtos.map((p) => p.id))).orderBy(asc(tkLotes.ordem), asc(tkLotes.id)) : [];
  const cont = lerContadores(ev.contadores);
  const ordemSetor = new Map(setores.map((s, i) => [s.id, i]));
  const lista: ProdutoVenda[] = [];
  for (const p of [...produtos].sort((a, b) => (ordemSetor.get(a.setorId) ?? 0) - (ordemSetor.get(b.setorId) ?? 0) || a.ordem - b.ordem || a.id - b.id)) {
    const s = setores.find((x) => x.id === p.setorId);
    if (!s) continue;
    const doProduto = lotes.filter((l) => l.produtoId === p.id);
    const lote = loteEmVigor(doProduto, cont, agora);
    const ultimo = doProduto[doProduto.length - 1];
    const loteDb = lote?.id ? doProduto.find((l) => l.id === lote.id) : null;
    lista.push({
      id: p.codigo, ativo: p.ativo, nome: p.nome, descricao: p.vantagens ?? '', preco: lote?.preco ?? ultimo?.preco ?? 0, pessoas: p.pessoas,
      reserva50: p.reserva50, maxPorPedido: p.maxPorPedido, setor: s.nome.toUpperCase(), setorCor: s.cor, setorId: s.id,
      acompanha: Array.isArray(p.acompanha) ? (p.acompanha as unknown[]).map(String).filter(Boolean) : [],
      lote, capacidadeSetor: s.capacidade, quantidadeLote: loteDb?.quantidade ?? null,
      restantesSetor: s.capacidade != null ? Math.max(0, s.capacidade - (cont[`s${s.id}`] ?? 0)) : null,
    });
  }
  const data = ev.data ?? '';
  return {
    origem: 'banco', tkId: ev.id, slug: ev.slug, nome: ev.nome ?? ev.slug, data, diaSemana: diaDaSemana(data), abertura: aberturaDe(ev.hora),
    local: ev.local ?? '', endereco: ev.endereco ?? '', cidade: ev.cidade ?? '', recorrencia: ev.recorrencia ?? undefined,
    lineup: Array.isArray(ev.lineup) ? (ev.lineup as { grupo: string; nomes: string[] }[]) : [],
    capacidade: ev.capacidade, reservaMinutos: ev.reservaMinutos, vendasAbertas: ev.vendasAbertas, serieFinanceiro: ev.serieFinanceiro ?? undefined,
    produtos: lista, cor: ev.cor || '#BB9E38', sobreCor: ev.sobreCor || '#050505',
    hero: (ev.hero as EventoTicket['hero']) ?? ARTES_CHECKOUT[ev.slug]?.hero ?? null, og: ev.og ?? ARTES_CHECKOUT[ev.slug]?.og ?? null,
    programaPromoters: ev.programaPromoters, comboNoQr: ev.comboNoQr, finEventoId: ev.finEventoId,
  };
}

/** evento à venda pelo slug: banco primeiro, catálogo do código como reserva */
export async function carregarEvento(slug: string, agora = new Date()): Promise<EventoVenda | undefined> {
  if (!/^[a-z0-9-]{1,60}$/.test(slug)) return undefined;
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.slug, slug)).limit(1);
  if (ev?.cadastrado) return montarDoBanco(ev, agora);
  const c = EVENTOS_TICKETS[slug];
  return c ? doCodigo(c) : undefined;
}

/** todos os eventos à venda (sitemap): os do banco e os do código que ainda não foram para o banco */
export async function eventosDeVenda(): Promise<EventoVenda[]> {
  const db = await getDb();
  const linhas = await db.select().from(tkEventos).where(eq(tkEventos.cadastrado, true));
  const doBanco = await Promise.all(linhas.map((l) => montarDoBanco(l)));
  const slugs = new Set(doBanco.map((e) => e.slug));
  return [...doBanco, ...Object.values(EVENTOS_TICKETS).filter((e) => !slugs.has(e.slug)).map(doCodigo)];
}
