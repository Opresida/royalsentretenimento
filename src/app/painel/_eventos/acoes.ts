'use server';
// Ações do /painel/eventos (Royals Tickets pelo painel, fase 1 do programa de promoters).
// Toda ação confere o admin no banco (exigirAdmin) antes de mexer em qualquer coisa: o layout não protege.
// Valores em centavos; comissão em % guardada em pontos-base (1000 = 10%). Nada é preenchido sozinho: comissão vazia = null.
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/db';
import { exigirAdmin, type Admin } from '@/lib/financeiro/auth';
import { lerPct, lerReais } from '@/lib/financeiro/dinheiro';
import { recalcularContadores, rodar } from '@/lib/tickets/estoque';
import { sincronizarFinanceiro } from '@/lib/tickets/financeiro';

const { tkEventos, tkSetores, tkProdutos, tkLotes, finEventos, finHistorico } = schema;
export type Estado = { erro?: string; ok?: string } | null;

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const num = (f: FormData, k: string) => { const n = Number(txt(f, k)); return Number.isFinite(n) ? n : NaN; };
const marcado = (f: FormData, k: string) => f.get(k) === 'on' || f.get(k) === '1' || f.get(k) === 'true';
const inteiroOuNulo = (v: string) => { if (!v) return null; const n = Number(v); return Number.isInteger(n) && n >= 0 ? n : NaN; };
const corOk = (c: string) => !c || /^#[0-9a-fA-F]{6}$/.test(c);

// primeiro nível do site que já existe (páginas, APIs e pastas do public): o slug do evento não pode repetir
const RESERVADOS = new Set([
  'api', 'painel', 'financeiro', 'socio', 'portaria', 'eventos', 'relembre-momentos', 'melhores-momentos', 'promoters', 'promoter', 'obrigado',
  'sobre', 'contato', 'privacidade', 'termos', 'artistas', 'cadastro-artista', 'contratos', 'produtores', 'relatorio', 'logos',
  'mapeamento-casa', 'marca', 'parceiros', 'pessoas', 'robo', 'checkout', 'pedido', 'admin', 'login', 'entrar', 'sitemap', 'robots', 'manifest',
  'icon', 'apple-icon', 'opengraph-image', 'twitter-image', 'favicon', 'clube', 'bonus', 'pedido-bar', 'cortesia', '_next',
]);
const slugValido = (s: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length >= 2 && s.length <= 40 && !RESERVADOS.has(s);
const slugDe = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

async function registrar(admin: Admin, acao: string, detalhe?: unknown) {
  const db = await getDb();
  await db.insert(finHistorico).values({ eventoId: null, adminId: admin.id, acao, detalhe: (detalhe ?? null) as never });
}

function atualizar(id?: number) {
  revalidatePath('/painel/eventos', 'layout');
  if (id) revalidatePath(`/painel/eventos/${id}`);
}

/** pedidos (de qualquer status) que usam o produto: com venda, o produto não pode ser apagado, só desativado */
async function vendasDoProduto(eventoId: number, codigo: string): Promise<number> {
  const [l] = await rodar(sql`select count(*) as n from tk_pedidos p, jsonb_array_elements(p.itens) i where p.evento_id = ${eventoId} and i->>'produto' = ${codigo}`);
  return Number(l?.n ?? 0);
}
async function vendasDoLote(eventoId: number, loteId: number): Promise<number> {
  const [l] = await rodar(sql`select count(*) as n from tk_pedidos p, jsonb_array_elements(p.itens) i where p.evento_id = ${eventoId} and (i->>'loteId')::int = ${loteId}`);
  return Number(l?.n ?? 0);
}
async function pedidosDoEvento(eventoId: number): Promise<number> {
  const [l] = await rodar(sql`select count(*) as n from tk_pedidos where evento_id = ${eventoId}`);
  return Number(l?.n ?? 0);
}

/** depois de mudar a estrutura de venda: refaz os contadores (setor/lote) e as linhas automáticas do Financeiro */
async function depoisDeMudar(eventoId: number) {
  await recalcularContadores(eventoId);
  await sincronizarFinanceiro(eventoId).catch(() => {});
  atualizar(eventoId);
}

// ——— evento ———
type Lineup = { grupo: string; nomes: string[] }[];
/** "Sertanejo: Fulano, Ciclano" por linha → [{ grupo, nomes }] */
function lerLineup(t: string): Lineup {
  return t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.indexOf(':');
    const grupo = (i > 0 ? l.slice(0, i) : 'Atrações').trim();
    const nomes = (i > 0 ? l.slice(i + 1) : l).split(/[,·]/).map((n) => n.trim()).filter(Boolean);
    return { grupo, nomes };
  }).filter((g) => g.nomes.length).slice(0, 12);
}

export async function salvarEventoVenda(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const nome = txt(f, 'nome');
  const slug = txt(f, 'slug').toLowerCase() || slugDe(nome);
  const data = txt(f, 'data');
  const hora = txt(f, 'hora');
  const capacidade = num(f, 'capacidade');
  if (!nome || nome.length > 80) return { erro: 'Escreva o nome do evento (até 80 letras).' };
  if (!slugValido(slug)) return { erro: 'Endereço inválido ou já usado pelo site: só letras minúsculas, números e traço (ex.: varandinha-13-12).' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return { erro: 'Escolha a data do evento.' };
  if (hora && !/^\d{2}:\d{2}$/.test(hora)) return { erro: 'Horário inválido.' };
  if (!Number.isInteger(capacidade) || capacidade < 1 || capacidade > 100000) return { erro: 'Lotação total: um número inteiro de pessoas.' };
  const cor = txt(f, 'cor');
  if (!corOk(cor)) return { erro: 'Cor inválida.' };
  const finEventoId = Number(txt(f, 'finEventoId')) || null;
  const reservaMinutos = Number(txt(f, 'reservaMinutos') || 15);
  if (!Number.isInteger(reservaMinutos) || reservaMinutos < 5 || reservaMinutos > 60) return { erro: 'Reserva enquanto paga: de 5 a 60 minutos.' };
  const db = await getDb();
  if (finEventoId) {
    const [fe] = await db.select({ id: finEventos.id }).from(finEventos).where(eq(finEventos.id, finEventoId)).limit(1);
    if (!fe) return { erro: 'Essa edição do Financeiro não existe mais.' };
  }
  const valores = {
    nome, data, hora: hora || null, capacidade, local: txt(f, 'local') || null, endereco: txt(f, 'endereco') || null, cidade: txt(f, 'cidade') || null,
    recorrencia: txt(f, 'recorrencia') || null, lineup: lerLineup(txt(f, 'lineup')), reservaMinutos, vendasAbertas: marcado(f, 'vendasAbertas'),
    cor: cor || null, comboNoQr: marcado(f, 'comboNoQr'), finEventoId, atualizadoEm: new Date(),
  };
  const [outro] = await db.select({ id: tkEventos.id, cadastrado: tkEventos.cadastrado }).from(tkEventos).where(eq(tkEventos.slug, slug)).limit(1);
  let eventoId: number;
  let copiado = false;
  if (id) {
    const [atual] = await db.select().from(tkEventos).where(eq(tkEventos.id, id)).limit(1);
    if (!atual?.cadastrado) return { erro: 'Evento não encontrado.' };
    if (slug !== atual.slug) {
      if (outro) return { erro: 'Já existe um evento com esse endereço.' };
      if (await pedidosDoEvento(id)) return { erro: 'Este evento já tem pedidos: o endereço não pode mudar (os links de pedido usam ele).' };
    }
    const ocupado = atual.ocupado;
    if (capacidade < ocupado) return { erro: `Há ${ocupado} lugares ocupados (pedidos pagos e reservas): a lotação não pode ficar abaixo disso.` };
    await db.update(tkEventos).set({ ...valores, slug }).where(eq(tkEventos.id, id));
    eventoId = id;
    await registrar(admin, 'tk_evento_editado', { id, slug });
  } else {
    if (outro?.cadastrado) return { erro: 'Já existe um evento com esse endereço.' };
    if (outro) {
      // linha de estoque de um evento do catálogo antigo: passa a ser o cadastro dele (mantém os pedidos)
      await db.update(tkEventos).set({ ...valores, cadastrado: true }).where(eq(tkEventos.id, outro.id));
      eventoId = outro.id;
    } else {
      const [novo] = await db.insert(tkEventos).values({ ...valores, slug, cadastrado: true }).returning({ id: tkEventos.id });
      eventoId = novo.id;
    }
    await registrar(admin, 'tk_evento_criado', { id: eventoId, slug });
    const origem = Number(txt(f, 'duplicarDe')) || 0;
    copiado = origem > 0 && (await copiarEstrutura(origem, eventoId)) > 0;
  }
  await depoisDeMudar(eventoId);
  if (!id) redirect(`/painel/eventos/${eventoId}?aba=venda${copiado ? '&duplicado=1' : ''}`);
  return { ok: 'Evento salvo.' };
}

// ——— duplicar de outro evento ———
async function copiarEstrutura(origemId: number, destinoId: number) {
  const db = await getDb();
  const [o] = await db.select().from(tkEventos).where(eq(tkEventos.id, origemId)).limit(1);
  if (!o?.cadastrado || origemId === destinoId) return 0;
  const setores = await db.select().from(tkSetores).where(eq(tkSetores.eventoId, origemId)).orderBy(asc(tkSetores.ordem), asc(tkSetores.id));
  const produtos = await db.select().from(tkProdutos).where(eq(tkProdutos.eventoId, origemId));
  const lotes = produtos.length ? await db.select().from(tkLotes).where(inArray(tkLotes.produtoId, produtos.map((p) => p.id))) : [];
  const mapaSetor = new Map<number, number>();
  for (const s of setores) {
    const [n] = await db.insert(tkSetores).values({ eventoId: destinoId, nome: s.nome, capacidade: s.capacidade, cor: s.cor, ordem: s.ordem }).returning({ id: tkSetores.id });
    mapaSetor.set(s.id, n.id);
  }
  for (const p of produtos) {
    const setorId = mapaSetor.get(p.setorId);
    if (!setorId) continue;
    const { id: _id, eventoId: _ev, setorId: _s, criadoEm: _c, ...resto } = p;
    void _id; void _ev; void _s; void _c;
    const [n] = await db.insert(tkProdutos).values({ ...resto, eventoId: destinoId, setorId }).returning({ id: tkProdutos.id });
    // lotes: preço e quantidade vêm junto; a data de virada fica vazia (era do outro evento)
    for (const l of lotes.filter((x) => x.produtoId === p.id)) await db.insert(tkLotes).values({ produtoId: n.id, nome: l.nome, preco: l.preco, ordem: l.ordem, quantidade: l.quantidade, viraEm: null });
  }
  // programa de promoters e setor dos convidados acompanham (o setor é o equivalente no evento novo)
  const setorConv = o.setorConvidadosId ? mapaSetor.get(o.setorConvidadosId) ?? null : null;
  await db.update(tkEventos).set({ programaPromoters: o.programaPromoters, setorConvidadosId: setorConv, comboNoQr: o.comboNoQr, convidadosLimite: o.convidadosLimite }).where(eq(tkEventos.id, destinoId));
  return setores.length;
}

export async function duplicarDeOutro(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const destino = Number(txt(f, 'id'));
  const origem = Number(txt(f, 'origem'));
  if (!destino || !origem) return { erro: 'Escolha de qual evento copiar.' };
  const db = await getDb();
  const ja = await db.select({ id: tkSetores.id }).from(tkSetores).where(eq(tkSetores.eventoId, destino)).limit(1);
  if (ja.length) return { erro: 'Este evento já tem setores. Duplicar só funciona num evento ainda vazio.' };
  const n = await copiarEstrutura(origem, destino);
  if (!n) return { erro: 'O evento escolhido não tem setores para copiar.' };
  await registrar(admin, 'tk_evento_duplicado', { origem, destino });
  await depoisDeMudar(destino);
  return { ok: `${n} ${n === 1 ? 'setor copiado' : 'setores copiados'}, com produtos, lotes e comissões. Confira as datas de virada dos lotes.` };
}

// ——— setores ———
export async function salvarSetor(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const id = Number(txt(f, 'id')) || null;
  const nome = txt(f, 'nome').toUpperCase();
  const capacidade = inteiroOuNulo(txt(f, 'capacidade'));
  const cor = txt(f, 'cor');
  if (!nome || nome.length > 30) return { erro: 'Nome do setor: até 30 letras (ex.: PISTA, FRONT, CAMAROTE).' };
  if (Number.isNaN(capacidade)) return { erro: 'Lotação do setor: número inteiro (ou vazio para usar só a lotação do evento).' };
  if (!corOk(cor)) return { erro: 'Cor inválida.' };
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, eventoId)).limit(1);
  if (!ev?.cadastrado) return { erro: 'Evento não encontrado.' };
  if (capacidade != null && capacidade > ev.capacidade) return { erro: `A lotação do setor passa da lotação do evento (${ev.capacidade}).` };
  const [igual] = await db.select({ id: tkSetores.id }).from(tkSetores).where(and(eq(tkSetores.eventoId, eventoId), eq(tkSetores.nome, nome), id ? ne(tkSetores.id, id) : undefined)).limit(1);
  if (igual) return { erro: 'Já existe um setor com esse nome neste evento.' };
  if (id) {
    const [s] = await db.select().from(tkSetores).where(and(eq(tkSetores.id, id), eq(tkSetores.eventoId, eventoId))).limit(1);
    if (!s) return { erro: 'Setor não encontrado.' };
    const ocupados = Number(((await rodar(sql`select coalesce((contadores->>${`s${id}`}::text)::int, 0) as n from tk_eventos where id = ${eventoId}`))[0]?.n) ?? 0);
    if (capacidade != null && capacidade < ocupados) return { erro: `Há ${ocupados} lugares ocupados neste setor: a lotação não pode ficar abaixo disso.` };
    await db.update(tkSetores).set({ nome, capacidade, cor: cor || null }).where(eq(tkSetores.id, id));
  } else {
    const [{ n }] = await rodar(sql`select coalesce(max(ordem), 0) + 1 as n from tk_setores where evento_id = ${eventoId}`) as { n: number }[];
    await db.insert(tkSetores).values({ eventoId, nome, capacidade, cor: cor || null, ordem: Number(n) });
  }
  await registrar(admin, id ? 'tk_setor_editado' : 'tk_setor_criado', { eventoId, nome });
  await depoisDeMudar(eventoId);
  return { ok: id ? 'Setor salvo.' : `Setor ${nome} criado. Agora coloque os produtos dele.` };
}

export async function excluirSetor(f: FormData) {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const produtos = await db.select().from(tkProdutos).where(and(eq(tkProdutos.setorId, id), eq(tkProdutos.eventoId, eventoId)));
  for (const p of produtos) if (await vendasDoProduto(eventoId, p.codigo)) redirect(`/painel/eventos/${eventoId}?aba=venda&erro=setor-com-vendas`);
  await db.delete(tkSetores).where(and(eq(tkSetores.id, id), eq(tkSetores.eventoId, eventoId)));
  await db.update(tkEventos).set({ setorConvidadosId: null }).where(and(eq(tkEventos.id, eventoId), eq(tkEventos.setorConvidadosId, id)));
  await registrar(admin, 'tk_setor_excluido', { eventoId, id });
  await depoisDeMudar(eventoId);
  redirect(`/painel/eventos/${eventoId}?aba=venda`);
}

// ——— produtos, lotes e comissão ———
type LoteForm = { id?: number | null; nome: string; preco: string; viraEm: string; quantidade: string };
type Comissao = { tipo: 'reais' | 'pct' | null; valor: number | null };

function lerComissao(f: FormData, k: string): Comissao | string {
  const v = txt(f, `${k}Valor`);
  const tipo = txt(f, `${k}Tipo`) === 'pct' ? 'pct' : 'reais';
  if (!v) return { tipo: null, valor: null };
  const n = tipo === 'pct' ? lerPct(v) : lerReais(v);
  if (!Number.isFinite(n) || n < 0) return 'valor';
  if (tipo === 'pct' && n > 10000) return 'pct';
  return { tipo, valor: n };
}

/** "2026-12-10T23:59" no horário de Manaus (UTC−4, sem horário de verão) → Date */
function lerDataManaus(v: string): Date | null | 'erro' {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return 'erro';
  const d = new Date(`${v}:00-04:00`);
  return Number.isNaN(d.getTime()) ? 'erro' : d;
}

export async function salvarProduto(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const id = Number(txt(f, 'id')) || null;
  const setorId = Number(txt(f, 'setorId'));
  const nome = txt(f, 'nome');
  const pessoas = num(f, 'pessoas');
  const maxPorPedido = num(f, 'maxPorPedido');
  const acompanha = txt(f, 'acompanha').split(/\r?\n|·/).map((x) => x.trim()).filter(Boolean).slice(0, 20);
  const vantagens = txt(f, 'vantagens');
  if (!nome || nome.length > 80) return { erro: 'Escreva o nome do produto (até 80 letras).' };
  if (!Number.isInteger(pessoas) || pessoas < 1 || pessoas > 100) return { erro: 'Quantas pessoas entram: número inteiro de 1 a 100.' };
  if (!Number.isInteger(maxPorPedido) || maxPorPedido < 1 || maxPorPedido > 50) return { erro: 'Máximo por pedido: de 1 a 50.' };
  if (vantagens.length > 300) return { erro: 'Vantagens: até 300 letras.' };
  let lotesForm: LoteForm[];
  try { lotesForm = JSON.parse(txt(f, 'lotes') || '[]'); } catch { return { erro: 'Lotes inválidos.' }; }
  if (!Array.isArray(lotesForm) || !lotesForm.length) return { erro: 'Coloque ao menos um lote com o preço.' };
  if (lotesForm.length > 10) return { erro: 'No máximo 10 lotes por produto.' };
  const lotes: { id: number | null; nome: string; preco: number; viraEm: Date | null; quantidade: number | null }[] = [];
  for (const [i, l] of lotesForm.entries()) {
    const preco = lerReais(String(l.preco ?? ''));
    const viraEm = lerDataManaus(String(l.viraEm ?? ''));
    const quantidade = inteiroOuNulo(String(l.quantidade ?? '').trim());
    if (!Number.isFinite(preco) || preco < 0) return { erro: `Lote ${i + 1}: preço inválido.` };
    if (viraEm === 'erro') return { erro: `Lote ${i + 1}: data de virada inválida.` };
    if (Number.isNaN(quantidade) || quantidade === 0) return { erro: `Lote ${i + 1}: quantidade inválida (vazio = sem limite).` };
    lotes.push({ id: Number(l.id) || null, nome: String(l.nome ?? '').trim().slice(0, 40) || `${i + 1}º lote`, preco, viraEm, quantidade });
  }
  const coms: Record<string, Comissao> = {};
  for (const [k, rot] of [['comInfluencer', 'influencer'], ['comRecrutador', 'recrutador (venda própria)'], ['comEquipe', 'extra do recrutador sobre a equipe']] as const) {
    const c = lerComissao(f, k);
    if (typeof c === 'string') return { erro: c === 'pct' ? `Comissão do ${rot}: no máximo 100%.` : `Comissão do ${rot}: valor inválido.` };
    coms[k] = c;
  }
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, eventoId)).limit(1);
  if (!ev?.cadastrado) return { erro: 'Evento não encontrado.' };
  const [s] = await db.select().from(tkSetores).where(and(eq(tkSetores.id, setorId), eq(tkSetores.eventoId, eventoId))).limit(1);
  if (!s) return { erro: 'Setor não encontrado.' };
  const base = {
    setorId, nome, pessoas, maxPorPedido, acompanha, vantagens: vantagens || null, reserva50: marcado(f, 'reserva50'), ativo: id ? marcado(f, 'ativo') : true,
    comInfluencerTipo: coms.comInfluencer.tipo, comInfluencerValor: coms.comInfluencer.valor,
    comRecrutadorTipo: coms.comRecrutador.tipo, comRecrutadorValor: coms.comRecrutador.valor,
    comEquipeTipo: coms.comEquipe.tipo, comEquipeValor: coms.comEquipe.valor,
  };
  let produtoId: number;
  if (id) {
    const [p] = await db.select().from(tkProdutos).where(and(eq(tkProdutos.id, id), eq(tkProdutos.eventoId, eventoId))).limit(1);
    if (!p) return { erro: 'Produto não encontrado.' };
    if (p.pessoas !== pessoas && (await vendasDoProduto(eventoId, p.codigo))) return { erro: 'Este produto já tem pedidos: quantas pessoas entram não pode mudar (crie outro produto).' };
    await db.update(tkProdutos).set(base).where(eq(tkProdutos.id, id));
    produtoId = id;
    // lote que saiu da lista: só se nunca vendeu
    const atuais = await db.select().from(tkLotes).where(eq(tkLotes.produtoId, id));
    for (const l of atuais.filter((a) => !lotes.some((x) => x.id === a.id))) {
      if (await vendasDoLote(eventoId, l.id)) return { erro: `O lote "${l.nome}" já vendeu e não pode sair. Para encerrar, ponha uma data de virada no passado.` };
      await db.delete(tkLotes).where(eq(tkLotes.id, l.id));
    }
  } else {
    // código do produto no pedido: do nome, único no evento, nunca muda depois
    let codigo = slugDe(nome).slice(0, 30) || 'produto';
    const usados = new Set((await db.select({ c: tkProdutos.codigo }).from(tkProdutos).where(eq(tkProdutos.eventoId, eventoId))).map((x) => x.c));
    for (let n = 2; usados.has(codigo); n++) codigo = `${slugDe(nome).slice(0, 26) || 'produto'}-${n}`;
    const [{ n }] = await rodar(sql`select coalesce(max(ordem), 0) + 1 as n from tk_produtos where setor_id = ${setorId}`) as { n: number }[];
    const [novo] = await db.insert(tkProdutos).values({ ...base, eventoId, codigo, ordem: Number(n) }).returning({ id: tkProdutos.id });
    produtoId = novo.id;
  }
  const reabrir: string[] = [];
  for (const [i, l] of lotes.entries()) {
    const v = { nome: l.nome, preco: l.preco, viraEm: l.viraEm, quantidade: l.quantidade, ordem: i + 1 };
    if (l.id) {
      const [antes] = await db.select({ q: tkLotes.quantidade }).from(tkLotes).where(and(eq(tkLotes.id, l.id), eq(tkLotes.produtoId, produtoId))).limit(1);
      // o admin mudou a quantidade do lote: a marca de "fechado" sai (o lote abre de novo se ainda couber)
      if (antes && antes.q !== l.quantidade) reabrir.push(`f${l.id}`);
      await db.update(tkLotes).set(v).where(and(eq(tkLotes.id, l.id), eq(tkLotes.produtoId, produtoId)));
    } else await db.insert(tkLotes).values({ ...v, produtoId });
  }
  for (const f of reabrir) await rodar(sql`update tk_eventos set contadores = contadores - ${f}::text where id = ${eventoId}`);
  await registrar(admin, id ? 'tk_produto_editado' : 'tk_produto_criado', { eventoId, produtoId, nome });
  await depoisDeMudar(eventoId);
  return { ok: id ? 'Produto salvo.' : 'Produto criado.' };
}

export async function excluirProduto(f: FormData) {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const [p] = await db.select().from(tkProdutos).where(and(eq(tkProdutos.id, id), eq(tkProdutos.eventoId, eventoId))).limit(1);
  if (p) {
    if (await vendasDoProduto(eventoId, p.codigo)) redirect(`/painel/eventos/${eventoId}?aba=venda&erro=produto-com-vendas`);
    await db.delete(tkProdutos).where(eq(tkProdutos.id, id));
    await registrar(admin, 'tk_produto_excluido', { eventoId, id });
    await depoisDeMudar(eventoId);
  }
  redirect(`/painel/eventos/${eventoId}?aba=venda`);
}

// ——— programa de promoters no evento ———
export async function salvarPrograma(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const ligado = marcado(f, 'programaPromoters');
  const setorConvidadosId = Number(txt(f, 'setorConvidadosId')) || null;
  const convidadosLimite = Number(txt(f, 'convidadosLimite') || '2');
  if (!Number.isInteger(convidadosLimite) || convidadosLimite < 0 || convidadosLimite > 20) return { erro: 'Convidados por promoter: um número de 0 a 20.' };
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, eventoId)).limit(1);
  if (!ev?.cadastrado) return { erro: 'Evento não encontrado.' };
  if (setorConvidadosId) {
    const [s] = await db.select({ id: tkSetores.id }).from(tkSetores).where(and(eq(tkSetores.id, setorConvidadosId), eq(tkSetores.eventoId, eventoId))).limit(1);
    if (!s) return { erro: 'Escolha um setor deste evento.' };
  }
  await db.update(tkEventos).set({ programaPromoters: ligado, setorConvidadosId, convidadosLimite, atualizadoEm: new Date() }).where(eq(tkEventos.id, eventoId));
  await registrar(admin, 'tk_programa_promoters', { eventoId, ligado, setorConvidadosId, convidadosLimite });
  atualizar(eventoId);
  return { ok: ligado ? 'Programa de promoters ligado neste evento.' : 'Programa de promoters desligado neste evento.' };
}
