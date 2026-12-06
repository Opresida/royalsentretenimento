// Bar consignado (pedido do Humberto, 03/12/2026): leitura, pedido timbrado com assinatura eletrônica e a ligação com
// o Financeiro do evento. Só servidor. As contas puras ficam em bar.ts.
//
// Assinatura (molde do contrato com código por e-mail da BrandSquad, adaptado): o pedido é CONGELADO na emissão
// (JSON + SHA-256). Assinam as duas partes, cada uma pelo próprio link e com um código de 6 dígitos no próprio e-mail:
// 1º a Royals (padrão Ricardo Garrido, ver signatarioRoyals), depois o fornecedor confirma. O código vale 10 min,
// 5 tentativas, 5 envios por hora; no banco fica só o HMAC. Prova: nome digitado, e-mail, IP, aparelho, data/hora e o
// SHA-256 da assinatura (documento + prova).
//
// Financeiro: fechar o bar grava 3 linhas automáticas no evento (origem 'bar_consignado', chave única por bar):
// receita "Bar" (vendido × preço), custo "Bar" do vendido e custo "Bar" das perdas/quebras/cortesias (a pagar ao
// fornecedor). Idempotente (upsert pela chave); reabrir o bar tira as linhas. Evento fechado = nada muda.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { and, asc, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { EMPRESA } from '@/lib/site';
import { emailLigado, enviarEmail } from '@/lib/tickets/email';
import { baseSite, moldura, salvarLocal } from '@/lib/promoters/email';
import { CONDICOES_PEDIDO, fechamentoBar, numeroPedido, type DocPedido, type ProdutoCalc } from './bar';
import { dataLonga, hojeManaus, reais, totalUnidade } from './dinheiro';

const { finBar, finBarItens, finBarPerdas, finBarAssinaturas, finBarRegistros, finBarCardapio, finBarCardapioComp, finEventos, finLancamentos } = schema;

export const ORIGEM_BAR = 'bar_consignado';
export type Prova = { ip: string; aparelho: string };
type Bar = typeof finBar.$inferSelect;
type Assinatura = typeof finBarAssinaturas.$inferSelect;

// ——— leitura ———
export async function lerBar(eventoId: number) {
  const db = await getDb();
  const [bar] = await db.select().from(finBar).where(eq(finBar.eventoId, eventoId)).limit(1);
  if (!bar) return null;
  const [itens, perdas, assinaturas, registros] = await Promise.all([
    db.select().from(finBarItens).where(eq(finBarItens.barId, bar.id)).orderBy(asc(finBarItens.ordem), asc(finBarItens.id)),
    db.select().from(finBarPerdas).where(eq(finBarPerdas.barId, bar.id)).orderBy(asc(finBarPerdas.id)),
    db.select().from(finBarAssinaturas).where(and(eq(finBarAssinaturas.barId, bar.id), eq(finBarAssinaturas.versao, bar.versao))).orderBy(asc(finBarAssinaturas.id)),
    db.select().from(finBarRegistros).where(eq(finBarRegistros.barId, bar.id)).orderBy(desc(finBarRegistros.id)).limit(40),
  ]);
  const cardapio = await lerCardapio(bar.id);
  const vivas = bar.emitidoEm ? assinaturas.filter((a) => !a.canceladaEm) : [];
  return {
    bar, itens, perdas, registros, cardapio,
    royals: vivas.find((a) => a.papel === 'royals') ?? null,
    fornecedor: vivas.find((a) => a.papel === 'fornecedor') ?? null,
    doc: bar.conteudo ? (JSON.parse(bar.conteudo) as DocPedido) : null,
  };
}
export type DadosBar = NonNullable<Awaited<ReturnType<typeof lerBar>>>;

/** cardápio do bar (combos, drinks e doses) com a composição de cada produto, no formato das contas de bar.ts */
export async function lerCardapio(barId: number): Promise<(ProdutoCalc & { ordem: number; comps: (ProdutoCalc['comps'][number] & { id: number })[] })[]> {
  const db = await getDb();
  const produtos = await db.select().from(finBarCardapio).where(eq(finBarCardapio.barId, barId)).orderBy(asc(finBarCardapio.ordem), asc(finBarCardapio.id));
  if (!produtos.length) return [];
  const comps = await db.select().from(finBarCardapioComp).where(inArray(finBarCardapioComp.cardapioId, produtos.map((p) => p.id))).orderBy(asc(finBarCardapioComp.id));
  return produtos.map((p) => ({
    id: p.id, nome: p.nome, tipo: p.tipo, preco: p.preco, qtdVendida: p.qtdVendida, ordem: p.ordem,
    comps: comps.filter((c) => c.cardapioId === p.id).map((c) => ({ id: c.id, itemIds: (Array.isArray(c.itemIds) ? c.itemIds : []).map(Number), qtd: c.qtd, doseMl: c.doseMl })),
  }));
}

export async function garantirBar(eventoId: number): Promise<Bar> {
  const db = await getDb();
  await db.insert(finBar).values({ eventoId }).onConflictDoNothing();
  const [bar] = await db.select().from(finBar).where(eq(finBar.eventoId, eventoId)).limit(1);
  return bar;
}

export async function registrarBar(barId: number, tipo: string, extra?: { quem?: string | null; assinaturaId?: number; prova?: Prova; dados?: unknown }) {
  const db = await getDb();
  await db.insert(finBarRegistros).values({
    barId, tipo, quem: extra?.quem ?? null, assinaturaId: extra?.assinaturaId ?? null,
    ip: extra?.prova?.ip ?? null, aparelho: extra?.prova?.aparelho?.slice(0, 300) ?? null, dados: (extra?.dados ?? null) as never,
  });
}

// ——— Financeiro ———
const chave = (barId: number, parte: string) => `bar:${barId}:${parte}`;

/** recalcula as linhas automáticas do bar no evento (não mexe em evento fechado) */
export async function sincronizarBar(eventoId: number) {
  const db = await getDb();
  const [ev] = await db.select().from(finEventos).where(eq(finEventos.id, eventoId)).limit(1);
  if (!ev || ev.status === 'fechado') return;
  const d = await lerBar(eventoId);
  if (!d) return;
  const { bar } = d;
  if (!bar.fechadoEm) {
    await db.delete(finLancamentos).where(and(eq(finLancamentos.eventoId, eventoId), eq(finLancamentos.origem, ORIGEM_BAR)));
    return;
  }
  const f = fechamentoBar(d.itens, d.perdas, d.cardapio);
  const data = ev.data ?? hojeManaus();
  const forn = bar.fornecedorNome?.trim() || 'fornecedor';
  const pago = !!bar.pagoFornecedorEm;
  const un = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'un.' : 'un.'}`;
  const linhas = [
    { chave: chave(bar.id, 'receita'), tipo: 'receita', valor: f.receita, quitado: true, descricao: `Bar consignado · vendas (${un(f.qtdVendida)}${f.qtdCardapio ? `; ${f.qtdCardapio.toLocaleString('pt-BR')} do cardápio` : ''})` },
    { chave: chave(bar.id, 'custo_vendido'), tipo: 'custo', valor: f.custoVendido, quitado: pago, descricao: `Bar consignado · custo do vendido, a pagar a ${forn} (${un(f.qtdVendida)})` },
    { chave: chave(bar.id, 'custo_perdas'), tipo: 'custo', valor: f.custoPerdas, quitado: pago, descricao: `Bar consignado · perdas, quebras e cortesias, a pagar a ${forn} (${un(f.qtdPerdas)})` },
  ];
  for (const l of linhas) {
    if (l.valor <= 0) { await db.delete(finLancamentos).where(eq(finLancamentos.origemChave, l.chave)); continue; }
    await db.execute(sql`
      insert into fin_lancamentos (evento_id, tipo, descricao, categoria, valor, quitado, data, vencimento, origem, origem_chave, mostrar_ao_socio)
      values (${eventoId}, ${l.tipo}, ${l.descricao}, 'Bar', ${l.valor}, ${l.quitado}, ${data}, ${l.quitado ? null : data}, ${ORIGEM_BAR}, ${l.chave}, false)
      on conflict (origem_chave) do update set evento_id = excluded.evento_id, descricao = excluded.descricao, valor = excluded.valor,
        quitado = excluded.quitado, data = excluded.data, vencimento = excluded.vencimento, atualizado_em = now()`);
  }
}

/** lançamentos "Bar" feitos à mão no evento (podem duplicar o bar consignado) */
export async function barManual(eventoId: number) {
  const db = await getDb();
  const r = await db.select({ tipo: finLancamentos.tipo, valor: finLancamentos.valor, origem: finLancamentos.origem, categoria: finLancamentos.categoria })
    .from(finLancamentos).where(eq(finLancamentos.eventoId, eventoId));
  const manuais = r.filter((l) => l.origem !== ORIGEM_BAR && l.categoria.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase() === 'bar');
  return { n: manuais.length, valor: manuais.reduce((s, l) => s + (l.tipo === 'receita' ? l.valor : -l.valor), 0) };
}

// ——— pedido timbrado ———
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const novoToken = () => randomBytes(24).toString('base64url');
function segredo(): string {
  const s = process.env.FIN_SESSAO_SEGREDO?.trim();
  if (s) return s;
  if (process.env.NODE_ENV === 'production') throw new Error('FIN_SESSAO_SEGREDO não definida');
  return 'segredo-local-de-desenvolvimento-royals';
}
const hashCodigo = (assinaturaId: number, codigo: string) => createHmac('sha256', segredo()).update(`bar-codigo|${assinaturaId}|${codigo}`).digest('hex');
export const linkAssinatura = (token: string) => `${baseSite()}/pedido-bar/${token}`;
const quando = (d: Date) => `${d.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (Manaus)`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

export type ResultadoEmail = 'enviado' | 'salvo' | 'desligado';
/** manda o e-mail (SMTP da Royals, TICKETS_EMAIL=1). Desligado e FORA de produção: grava em .data/emails/ (nada sai). */
async function mandar(para: string, nomeArq: string, msg: { assunto: string; html: string; texto: string }): Promise<ResultadoEmail> {
  if (!emailLigado()) return (await salvarLocal(nomeArq, `<!-- para: ${esc(para)} · assunto: ${esc(msg.assunto)} -->\n${msg.html}`)) ? 'salvo' : 'desligado';
  await enviarEmail(para, { ...msg, de: 'Royals Entretenimento' });
  return 'enviado';
}

/** monta e congela o documento a partir do bar e dos itens atuais */
function montarDoc(bar: Bar, ev: typeof finEventos.$inferSelect, itens: (typeof finBarItens.$inferSelect)[], emitidoPor: string, signatario: { nome: string; email: string }, versao: number): DocPedido {
  const linhas = itens.filter((i) => i.qtdPedida > 0).map((i) => ({ produto: i.produto, qtd: i.qtdPedida, custoUnit: String(Number(i.custoUnit)), total: totalUnidade(i.qtdPedida, Number(i.custoUnit)) }));
  return {
    numero: numeroPedido(ev.id, versao), versao, emitidoEm: new Date().toISOString(), emitidoPor,
    royals: { marca: EMPRESA.marca, razaoSocial: EMPRESA.razaoSocial, cnpj: EMPRESA.cnpj, endereco: EMPRESA.endereco, signatario },
    fornecedor: { nome: bar.fornecedorNome!.trim(), doc: bar.fornecedorDoc?.trim() || null, contato: bar.fornecedorContato?.trim() || null, email: bar.fornecedorEmail!.trim().toLowerCase() },
    evento: { nome: ev.nome, data: ev.data, local: ev.local },
    entrega: bar.entregaPrevista?.trim() || null, observacoes: bar.observacoes?.trim() || null,
    itens: linhas, total: linhas.reduce((s, l) => s + l.total, 0), qtdTotal: linhas.reduce((s, l) => s + l.qtd, 0),
    condicoes: CONDICOES_PEDIDO,
  };
}

export async function emitirPedido(eventoId: number, admin: { id: number; nome: string }, signatario: { nome: string; email: string }): Promise<{ erro?: string; email?: ResultadoEmail }> {
  const db = await getDb();
  const [ev] = await db.select().from(finEventos).where(eq(finEventos.id, eventoId)).limit(1);
  if (!ev || ev.status === 'fechado') return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  const d = await lerBar(eventoId);
  if (!d) return { erro: 'Cadastre o fornecedor e os itens antes.' };
  const { bar, itens } = d;
  if (bar.emitidoEm) return { erro: 'O pedido já foi emitido. Para mudar, cancele o pedido antes.' };
  if (!bar.fornecedorNome?.trim()) return { erro: 'Escreva o nome do fornecedor.' };
  if (!bar.fornecedorEmail?.trim() || !emailValido(bar.fornecedorEmail.trim())) return { erro: 'Falta o e-mail do fornecedor: é para onde vai o código da confirmação.' };
  if (!signatario.nome.trim() || !emailValido(signatario.email.trim())) return { erro: 'Confira o nome e o e-mail de quem assina pela Royals.' };
  if (!itens.some((i) => i.qtdPedida > 0)) return { erro: 'Coloque a quantidade de pelo menos um item.' };
  // 04/12/2026 (Humberto): o pedido pode sair SEM custo, para cotação; o item sem custo aparece como "a cotar" no documento.
  const versao = bar.versao + 1;
  const doc = montarDoc(bar, ev, itens, admin.nome, { nome: signatario.nome.trim(), email: signatario.email.trim().toLowerCase() }, versao);
  const conteudo = JSON.stringify(doc);
  // condicional: dois cliques em "Gerar" não emitem duas versões
  const feito = await db.update(finBar).set({ versao, numero: doc.numero, emitidoEm: new Date(), emitidoPor: admin.id, conteudo, sha256: sha256(conteudo), atualizadoEm: new Date() })
    .where(and(eq(finBar.id, bar.id), isNull(finBar.emitidoEm), eq(finBar.versao, bar.versao))).returning({ id: finBar.id });
  if (!feito.length) return { erro: 'O pedido já foi emitido.' };
  const [royals] = await db.insert(finBarAssinaturas).values([
    { barId: bar.id, versao, papel: 'royals', nome: doc.royals.signatario.nome, email: doc.royals.signatario.email, token: novoToken() },
    { barId: bar.id, versao, papel: 'fornecedor', nome: doc.fornecedor.nome, email: doc.fornecedor.email, token: novoToken() },
  ]).returning();
  await registrarBar(bar.id, 'pedido_emitido', { quem: admin.nome, dados: { numero: doc.numero, sha256: sha256(conteudo), total: reais(doc.total) } });
  const email = await convidar(royals, doc);
  return { email };
}

export async function cancelarPedido(eventoId: number, admin: { nome: string }) {
  const db = await getDb();
  const d = await lerBar(eventoId);
  if (!d?.bar.emitidoEm) return { erro: 'Não há pedido emitido.' };
  if (d.bar.entregaEm) return { erro: 'A entrega já foi conferida: o pedido não pode mais ser cancelado.' };
  await db.update(finBarAssinaturas).set({ canceladaEm: new Date(), codigoHash: null }).where(and(eq(finBarAssinaturas.barId, d.bar.id), isNull(finBarAssinaturas.canceladaEm)));
  await db.update(finBar).set({ emitidoEm: null, atualizadoEm: new Date() }).where(eq(finBar.id, d.bar.id));
  await registrarBar(d.bar.id, 'pedido_cancelado', { quem: admin.nome, dados: { numero: d.bar.numero } });
  return {};
}

/** convite para assinar: link pessoal do signatário */
export async function convidar(a: Assinatura, doc: DocPedido): Promise<ResultadoEmail> {
  const link = linkAssinatura(a.token);
  const royals = a.papel === 'royals';
  const corpo = `
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:24px;font-weight:bold">Pedido ${esc(doc.numero)} · ${esc(doc.evento.nome)}</td></tr>
<tr><td style="padding:16px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.55">Olá, ${esc(a.nome.split(' ')[0])}. ${royals
    ? `O pedido de bebidas em consignação para <b style="color:#F2EEE4">${esc(doc.fornecedor.nome)}</b> foi gerado no Financeiro da Royals e espera a sua assinatura.`
    : `A Royals Entretenimento emitiu e assinou o pedido de bebidas em consignação para <b style="color:#F2EEE4">${esc(doc.evento.nome)}</b>. Confira os itens e confirme o pedido.`}</td></tr>
<tr><td style="padding:12px 28px 0;color:#C9C4B8;font-size:15px">${doc.qtdTotal.toLocaleString('pt-BR')} unidades · ${doc.itens.some((i) => !(Number(i.custoUnit) > 0)) ? 'valores a cotar com o fornecedor' : `total do pedido ${reais(doc.total)}`}</td></tr>
<tr><td style="padding:22px 28px 0"><a href="${esc(link)}" style="display:inline-block;background:#BB9E38;color:#050505;text-decoration:none;font-weight:bold;padding:12px 20px;font-size:14px;letter-spacing:1px">${royals ? 'LER E ASSINAR' : 'CONFERIR E CONFIRMAR'}</a></td></tr>
<tr><td style="padding:16px 28px 0;color:#7D7A72;font-size:13px;line-height:1.5">Na hora de assinar, mandamos um código de 6 dígitos para este e-mail.</td></tr>`;
  const msg = { assunto: `Pedido ${doc.numero} · ${royals ? 'assinar pela Royals' : 'confirmar o pedido'} · ${doc.evento.nome}`, html: moldura('ROYALS · PEDIDO DE BEBIDAS EM CONSIGNAÇÃO', corpo), texto: `Pedido ${doc.numero} · ${doc.evento.nome}\nTotal ${reais(doc.total)}\n${royals ? 'Ler e assinar' : 'Conferir e confirmar'}: ${link}\n` };
  const r = await mandar(a.email, `bar-convite-${a.papel}-${a.id}`, msg);
  const db = await getDb();
  if (r !== 'desligado') await db.update(finBarAssinaturas).set({ conviteEnviadoEm: new Date() }).where(eq(finBarAssinaturas.id, a.id));
  await registrarBar(a.barId, r === 'desligado' ? 'convite_nao_enviado' : 'convite_enviado', { assinaturaId: a.id, dados: { papel: a.papel, email: a.email, envio: r } });
  return r;
}

export async function reenviarConvite(eventoId: number, papel: 'royals' | 'fornecedor') {
  const d = await lerBar(eventoId);
  const a = papel === 'royals' ? d?.royals : d?.fornecedor;
  if (!d?.doc || !a) return { erro: 'Não há pedido emitido.' };
  if (a.assinadoEm) return { erro: 'Esta parte já assinou.' };
  if (papel === 'fornecedor' && !d.royals?.assinadoEm) return { erro: 'O fornecedor recebe o link depois que a Royals assinar.' };
  return { email: await convidar(a, d.doc) };
}

/** link público: assinatura (qualquer versão) + bar + documento congelado + a outra parte */
export async function porToken(token: string) {
  if (!/^[A-Za-z0-9_-]{24,64}$/.test(token)) return null;
  const db = await getDb();
  const [a] = await db.select().from(finBarAssinaturas).where(eq(finBarAssinaturas.token, token)).limit(1);
  if (!a) return null;
  const [bar] = await db.select().from(finBar).where(eq(finBar.id, a.barId)).limit(1);
  if (!bar) return null;
  const partes = await db.select().from(finBarAssinaturas).where(and(eq(finBarAssinaturas.barId, a.barId), eq(finBarAssinaturas.versao, a.versao))).orderBy(asc(finBarAssinaturas.id));
  // documento desta versão: se o bar foi reemitido, a versão antiga não é mais a do bar (fica só como cancelada)
  const doc = bar.versao === a.versao && bar.conteudo ? (JSON.parse(bar.conteudo) as DocPedido) : null;
  return {
    a, bar, doc, sha256: bar.versao === a.versao ? bar.sha256 : null,
    royals: partes.find((p) => p.papel === 'royals') ?? null,
    fornecedor: partes.find((p) => p.papel === 'fornecedor') ?? null,
  };
}

export async function marcarVisualizado(a: Assinatura, prova: Prova) {
  if (a.visualizadoEm || a.canceladaEm) return;
  const db = await getDb();
  const r = await db.update(finBarAssinaturas).set({ visualizadoEm: new Date() }).where(and(eq(finBarAssinaturas.id, a.id), isNull(finBarAssinaturas.visualizadoEm))).returning({ id: finBarAssinaturas.id });
  if (r.length) await registrarBar(a.barId, 'link_aberto', { assinaturaId: a.id, quem: a.nome, prova, dados: { papel: a.papel } });
}

function podeAssinar(p: NonNullable<Awaited<ReturnType<typeof porToken>>>): string | null {
  if (p.a.canceladaEm || !p.doc || !p.bar.emitidoEm) return 'Este pedido foi cancelado pela Royals.';
  if (p.a.assinadoEm) return 'Você já assinou este pedido.';
  if (p.a.papel === 'fornecedor' && !p.royals?.assinadoEm) return 'O pedido ainda espera a assinatura da Royals. Você recebe um e-mail quando puder confirmar.';
  return null;
}

/** código de 6 dígitos no e-mail do signatário (10 min; no máximo 5 por hora) */
export async function enviarCodigo(token: string, prova: Prova): Promise<{ ok?: boolean; erro?: string; email?: ResultadoEmail }> {
  const p = await porToken(token);
  if (!p) return { erro: 'Link não encontrado.' };
  const bloqueio = podeAssinar(p);
  if (bloqueio) return { erro: bloqueio };
  const db = await getDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(finBarRegistros)
    .where(and(eq(finBarRegistros.assinaturaId, p.a.id), eq(finBarRegistros.tipo, 'codigo_enviado'), gt(finBarRegistros.em, new Date(Date.now() - 3600_000))));
  if (Number(n) >= 5) return { erro: 'Muitos códigos pedidos. Tente de novo em uma hora.' };
  if (!emailLigado() && process.env.NODE_ENV === 'production') return { erro: 'O envio de e-mail do site está desligado agora. Avise a Royals.' };
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, '0');
  await db.update(finBarAssinaturas).set({ codigoHash: hashCodigo(p.a.id, codigo), codigoExpira: new Date(Date.now() + 10 * 60_000), tentativas: 0 }).where(eq(finBarAssinaturas.id, p.a.id));
  const corpo = `
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:22px;font-weight:bold">Seu código é ${codigo}</td></tr>
<tr><td style="padding:16px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.55">Use o código <b style="color:#F2EEE4;font-size:22px;letter-spacing:4px">${codigo}</b> para ${p.a.papel === 'royals' ? 'assinar' : 'confirmar'} o pedido ${esc(p.doc!.numero)} (${esc(p.doc!.evento.nome)}). Ele vale por 10 minutos.</td></tr>
<tr><td style="padding:12px 28px 0;color:#7D7A72;font-size:13px">Se não foi você que pediu, ignore este e-mail.</td></tr>`;
  const r = await mandar(p.a.email, `bar-codigo-${p.a.papel}-${p.a.id}`, { assunto: `Código ${codigo} · pedido ${p.doc!.numero}`, html: moldura('ROYALS · ASSINATURA DO PEDIDO', corpo), texto: `Código ${codigo} para o pedido ${p.doc!.numero}. Vale 10 minutos.\n` });
  if (process.env.NODE_ENV !== 'production') console.log(`[bar] código de teste do pedido ${p.doc!.numero} (${p.a.papel}): ${codigo}`);
  await registrarBar(p.bar.id, 'codigo_enviado', { assinaturaId: p.a.id, quem: p.a.nome, prova, dados: { papel: p.a.papel, envio: r } });
  return { ok: true, email: r };
}

/** confere código, nome e aceite; grava a assinatura com a prova. A Royals assinando libera o link do fornecedor. */
export async function assinarPedido(token: string, f: { codigo: string; nome: string; aceite: boolean }, prova: Prova): Promise<{ ok?: boolean; erro?: string }> {
  const p = await porToken(token);
  if (!p) return { erro: 'Link não encontrado.' };
  const bloqueio = podeAssinar(p);
  if (bloqueio) return { erro: bloqueio };
  if (!f.aceite) return { erro: 'Marque que leu e concorda com o pedido.' };
  if (f.nome.trim().split(/\s+/).length < 2 || f.nome.trim().length < 5) return { erro: 'Digite o seu nome completo.' };
  const db = await getDb();
  const a = p.a;
  if (!a.codigoHash || !a.codigoExpira) return { erro: 'Peça o código primeiro.' };
  if (a.tentativas >= 5) return { erro: 'Muitas tentativas. Peça um código novo.' };
  if (a.codigoExpira.getTime() < Date.now()) return { erro: 'O código venceu. Peça um novo.' };
  const certo = Buffer.from(a.codigoHash, 'hex');
  const dado = Buffer.from(hashCodigo(a.id, f.codigo.replace(/\D/g, '')), 'hex');
  if (certo.length !== dado.length || !timingSafeEqual(certo, dado)) {
    await db.update(finBarAssinaturas).set({ tentativas: sql`${finBarAssinaturas.tentativas} + 1` }).where(eq(finBarAssinaturas.id, a.id));
    await registrarBar(p.bar.id, 'codigo_errado', { assinaturaId: a.id, quem: a.nome, prova });
    return { erro: 'Código errado. Confira o e-mail e tente de novo.' };
  }
  const agora = new Date();
  const provaAss = { documento: p.sha256, numero: p.doc!.numero, papel: a.papel, nome: f.nome.trim(), email: a.email, ip: prova.ip, aparelho: prova.aparelho.slice(0, 300), assinadoEm: agora.toISOString() };
  const assinaturaSha256 = sha256(`${p.bar.conteudo}\n---\n${JSON.stringify(provaAss)}`);
  const feito = await db.update(finBarAssinaturas)
    .set({ assinadoEm: agora, assinadoNome: f.nome.trim().slice(0, 120), ip: prova.ip, aparelho: prova.aparelho.slice(0, 300), assinaturaSha256, codigoHash: null })
    .where(and(eq(finBarAssinaturas.id, a.id), isNull(finBarAssinaturas.assinadoEm), isNull(finBarAssinaturas.canceladaEm))).returning({ id: finBarAssinaturas.id });
  if (!feito.length) return { erro: 'Este pedido já foi assinado ou cancelado.' };
  await registrarBar(p.bar.id, 'assinado', { assinaturaId: a.id, quem: f.nome.trim(), prova, dados: provaAss });
  if (a.papel === 'royals' && p.fornecedor && !p.fornecedor.assinadoEm) await convidar(p.fornecedor, p.doc!);
  if (a.papel === 'fornecedor') await copiaAssinada(p.doc!, [p.royals, p.fornecedor].filter((x): x is Assinatura => !!x), p.fornecedor?.token ?? token);
  return { ok: true };
}

async function copiaAssinada(doc: DocPedido, partes: Assinatura[], tokenFornecedor: string) {
  for (const a of partes) {
    const link = linkAssinatura(a.papel === 'fornecedor' ? tokenFornecedor : a.token);
    const corpo = `
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:22px;font-weight:bold">Pedido ${esc(doc.numero)} assinado pelas duas partes</td></tr>
<tr><td style="padding:16px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.55">O pedido de bebidas em consignação de ${esc(doc.evento.nome)} foi assinado pela Royals e confirmado por ${esc(doc.fornecedor.nome)}. O documento e o certificado da assinatura ficam no link, de onde dá para salvar em PDF.</td></tr>
<tr><td style="padding:22px 28px 0"><a href="${esc(link)}" style="display:inline-block;background:#BB9E38;color:#050505;text-decoration:none;font-weight:bold;padding:12px 20px;font-size:14px;letter-spacing:1px">VER O PEDIDO ASSINADO</a></td></tr>`;
    await mandar(a.email, `bar-assinado-${a.papel}-${a.id}`, { assunto: `Pedido ${doc.numero} assinado · ${doc.evento.nome}`, html: moldura('ROYALS · PEDIDO ASSINADO', corpo), texto: `Pedido ${doc.numero} assinado pelas duas partes.\n${link}\n` }).catch(() => 'desligado');
  }
}

export { quando, dataLonga };
