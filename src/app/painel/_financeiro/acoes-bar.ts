'use server';
// Ações do bar consignado (aba Bar do evento; pedido do Humberto, 03/12/2026). TODA ação confere o admin
// (exigirAdmin) e o evento aberto: evento fechado = bar somente leitura.
import { and, eq, inArray } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/db';
import { exigirAdmin, type Admin } from '@/lib/financeiro/auth';
import { ehTipoCardapio, ehTipoPerda, fechamentoBar, signatarioRoyals, usadosNoCardapio, volumeMl } from '@/lib/financeiro/bar';
import { cancelarPedido, emailValido, emitirPedido, garantirBar, lerBar, registrarBar, reenviarConvite, sincronizarBar, type ResultadoEmail } from '@/lib/financeiro/bar-dados';
import { lerTabelaFornecedor, type LeituraTabela } from '@/lib/financeiro/bar-importar';
import { sociosDaRoyals } from '@/lib/financeiro/dados';
import { lerNumero, reais } from '@/lib/financeiro/dinheiro';
import { ehCsv, ErroImportar, MAX_IMPORTAR } from '@/lib/financeiro/importar';

const { finBar, finBarItens, finBarPerdas, finBarCardapio, finBarCardapioComp, finEventos, finHistorico, finComprovantes } = schema;
export type EstadoBar = { erro?: string; ok?: string } | null;

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const MAX_FOTO = 4 * 1024 * 1024;

async function eventoAberto(id: number) {
  const db = await getDb();
  const [ev] = await db.select().from(finEventos).where(eq(finEventos.id, id)).limit(1);
  return ev && ev.status !== 'fechado' ? ev : null;
}

async function historico(admin: Admin, eventoId: number, acao: string, descricao: string) {
  const db = await getDb();
  await db.insert(finHistorico).values({ eventoId, adminId: admin.id, acao, detalhe: { descricao } as never });
}

function atualizar(eventoId: number) {
  revalidatePath('/painel/financeiro', 'layout');
  revalidatePath(`/painel/financeiro/eventos/${eventoId}`);
}

const ABA = (id: number, extra = '') => `/painel/financeiro/eventos/${id}?aba=bar${extra}`;
const textoEmail = (r: ResultadoEmail | undefined) => r === 'enviado' ? 'E-mail enviado.' : r === 'salvo' ? 'E-mail de teste salvo em .data/emails (envio desligado neste ambiente).' : 'O envio de e-mail está desligado: copie o link e mande pelo WhatsApp.';

/** quantidade inteira ≥ 0 ("1.200" = mil e duzentos) */
function lerQtd(v: unknown): number {
  const n = lerNumero(String(v ?? '').trim() || '0');
  return Number.isFinite(n) && n >= 0 && Number.isInteger(n) && n <= 1e7 ? n : NaN;
}
/** valor unitário em reais (até 4 casas) ou null quando vazio */
function lerUnit(v: unknown): number | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  const n = lerNumero(s);
  return Number.isFinite(n) && n >= 0 && n <= 1e6 ? Math.round(n * 10000) / 10000 : NaN;
}

/** sócio da Royals escolhido como conferente (ou o admin logado, se ele for um deles) */
async function conferenteValido(nome: string) {
  const s = await sociosDaRoyals();
  return s.lista.some((p) => p.nome === nome) ? nome : null;
}

// ——— fornecedor ———
export async function salvarFornecedor(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  const bar = await garantirBar(eventoId);
  if (bar.emitidoEm) return { erro: 'O pedido já foi emitido com estes dados. Cancele o pedido para mudar o fornecedor.' };
  const nome = txt(f, 'fornecedorNome'), email = txt(f, 'fornecedorEmail').toLowerCase();
  if (!nome) return { erro: 'Escreva o nome do fornecedor.' };
  if (email && !emailValido(email)) return { erro: 'Confira o e-mail do fornecedor.' };
  const db = await getDb();
  await db.update(finBar).set({
    fornecedorNome: nome.slice(0, 140), fornecedorDoc: txt(f, 'fornecedorDoc').slice(0, 40) || null, fornecedorContato: txt(f, 'fornecedorContato').slice(0, 140) || null,
    fornecedorEmail: email || null, entregaPrevista: txt(f, 'entregaPrevista').slice(0, 120) || null, observacoes: txt(f, 'observacoes').slice(0, 1000) || null, atualizadoEm: new Date(),
  }).where(eq(finBar.id, bar.id));
  await historico(admin, eventoId, 'bar_fornecedor', nome);
  atualizar(eventoId);
  return { ok: 'Fornecedor salvo.' };
}

// ——— itens (digitar linha a linha) ———
type ItemForm = { id?: number | null; produto?: string; qtd?: string; custo?: string; preco?: string };

export async function salvarItens(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  let brutos: ItemForm[];
  try { brutos = JSON.parse(String(f.get('itens') ?? '[]')); } catch { return { erro: 'Não deu para ler a lista. Recarregue a página.' }; }
  if (!Array.isArray(brutos)) return { erro: 'Lista inválida.' };
  if (brutos.length > 300) return { erro: 'São mais de 300 itens. Agrupe antes.' };
  const bar = await garantirBar(eventoId);
  if (bar.fechadoEm) return { erro: 'O bar está fechado. Reabra o bar para mudar.' };
  const db = await getDb();
  const atuais = await db.select().from(finBarItens).where(eq(finBarItens.barId, bar.id));

  // pedido emitido: só o NOSSO preço muda (produto, quantidade e custo estão no documento assinado)
  if (bar.emitidoEm) {
    for (const b of brutos) {
      const it = atuais.find((a) => a.id === Number(b.id));
      if (!it) continue;
      const preco = lerUnit(b.preco);
      if (Number.isNaN(preco)) return { erro: `Confira o nosso preço de "${it.produto}".` };
      await db.update(finBarItens).set({ precoVenda: preco == null ? null : String(preco) }).where(eq(finBarItens.id, it.id));
    }
    await historico(admin, eventoId, 'bar_precos', 'preços de venda do bar');
    atualizar(eventoId);
    redirect(ABA(eventoId, '&salvos=precos')); // o editor remonta com os dados novos (a mensagem vem pela página)
  }

  const limpos: { id: number | null; produto: string; qtdPedida: number; custoUnit: string; precoVenda: string | null; ordem: number }[] = [];
  for (const [i, b] of brutos.entries()) {
    const produto = String(b.produto ?? '').trim().slice(0, 120);
    const vazio = !produto && !String(b.qtd ?? '').trim() && !String(b.custo ?? '').trim() && !String(b.preco ?? '').trim();
    if (vazio) continue;
    if (!produto) return { erro: `A linha ${i + 1} está sem o nome do produto.` };
    const qtd = lerQtd(b.qtd);
    if (Number.isNaN(qtd)) return { erro: `Quantidade de "${produto}": número inteiro de unidades.` };
    const custo = lerUnit(b.custo);
    // 04/12/2026 (Humberto): custo vazio = "a cotar" (pedido antes da tabela do fornecedor); só não aceita número inválido ou negativo
    if (custo != null && (Number.isNaN(custo) || custo < 0)) return { erro: `Confira o custo unitário de "${produto}".` };
    const preco = lerUnit(b.preco);
    if (Number.isNaN(preco)) return { erro: `Confira o nosso preço de "${produto}".` };
    const id = atuais.some((a) => a.id === Number(b.id)) ? Number(b.id) : null;
    limpos.push({ id, produto, qtdPedida: qtd, custoUnit: String(custo ?? 0), precoVenda: preco == null ? null : String(preco), ordem: i });
  }
  const manter = new Set(limpos.map((l) => l.id).filter((x): x is number => !!x));
  const sair = atuais.filter((a) => !manter.has(a.id)).map((a) => a.id);
  if (sair.length) await db.delete(finBarItens).where(and(eq(finBarItens.barId, bar.id), inArray(finBarItens.id, sair)));
  for (const l of limpos) {
    const { id, ...v } = l;
    if (id) await db.update(finBarItens).set(v).where(eq(finBarItens.id, id));
    else await db.insert(finBarItens).values({ ...v, barId: bar.id });
  }
  await historico(admin, eventoId, 'bar_itens', `${limpos.length} ${limpos.length === 1 ? 'item' : 'itens'} no pedido do bar`);
  atualizar(eventoId);
  redirect(ABA(eventoId, `&salvos=${limpos.length}`)); // o editor remonta com os ids novos (a mensagem vem pela página)
}

// ——— importar a tabela do fornecedor (CSV, PDF ou foto) ———
export type RespostaTabela = { erro: string } | { leitura: LeituraTabela };

export async function lerTabelaBar(f: FormData): Promise<RespostaTabela> {
  await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const ev = await eventoAberto(eventoId);
  if (!ev) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  const arq = f.get('arquivo');
  if (!(arq instanceof File) || !arq.size) return { erro: 'Escolha um arquivo.' };
  if (arq.size > MAX_IMPORTAR) return { erro: 'O arquivo passa de 4 MB. Mande um PDF mais leve ou só a parte das bebidas.' };
  const mime = arq.type || (/\.csv$/i.test(arq.name) ? 'text/csv' : '');
  if (/\.xlsx?$/i.test(arq.name) && !ehCsv(arq.name, mime)) return { erro: 'Planilha do Excel: no Excel, Arquivo › Salvar como › CSV, e suba o CSV. Ou mande em PDF.' };
  if (!/^(text\/csv|text\/plain|application\/vnd\.ms-excel|application\/pdf|image\/(jpeg|png|webp|heic|heif))$/.test(mime)) return { erro: 'Mande a tabela em CSV, PDF ou foto (JPG, PNG, WEBP, HEIC).' };
  try {
    return { leitura: await lerTabelaFornecedor({ nome: arq.name, mime, buf: Buffer.from(await arq.arrayBuffer()) }, { nome: ev.nome, data: ev.data }) };
  } catch (e) {
    if (e instanceof ErroImportar) return { erro: e.message };
    console.error('bar: falha ao ler a tabela', e instanceof Error ? e.name : 'erro'); // sem o conteúdo do arquivo no log
    return { erro: 'Não deu para ler o arquivo agora. Tente de novo em instantes.' };
  }
}

export async function adicionarImportados(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  const bar = await garantirBar(eventoId);
  if (bar.emitidoEm) return { erro: 'O pedido já foi emitido. Cancele o pedido para mudar os itens.' };
  let brutos: ItemForm[];
  try { brutos = JSON.parse(String(f.get('itens') ?? '[]')); } catch { return { erro: 'Não deu para ler a lista. Recarregue a página.' }; }
  if (!Array.isArray(brutos) || !brutos.length) return { erro: 'Marque pelo menos um item.' };
  if (brutos.length > 300) return { erro: 'São mais de 300 itens.' };
  const novos: { produto: string; qtdPedida: number; custoUnit: string; precoVenda: string | null }[] = [];
  for (const b of brutos) {
    const produto = String(b.produto ?? '').trim().slice(0, 120);
    if (!produto) return { erro: 'Tem item sem nome.' };
    const qtd = lerQtd(b.qtd);
    const custo = lerUnit(b.custo);
    const preco = lerUnit(b.preco);
    if (Number.isNaN(qtd)) return { erro: `Quantidade de "${produto}": número inteiro de unidades.` };
    if (custo == null || Number.isNaN(custo) || custo <= 0) return { erro: `Confira o custo de "${produto}".` };
    if (Number.isNaN(preco)) return { erro: `Confira o nosso preço de "${produto}".` };
    novos.push({ produto, qtdPedida: qtd, custoUnit: String(custo), precoVenda: preco == null ? null : String(preco) });
  }
  const db = await getDb();
  const substituir = txt(f, 'modo') === 'substituir';
  if (substituir) await db.delete(finBarItens).where(eq(finBarItens.barId, bar.id));
  const ja = substituir ? 0 : (await db.select({ id: finBarItens.id }).from(finBarItens).where(eq(finBarItens.barId, bar.id))).length;
  await db.insert(finBarItens).values(novos.map((n, i) => ({ ...n, barId: bar.id, ordem: ja + i })));
  await historico(admin, eventoId, 'bar_importado', `${novos.length} itens da tabela ${txt(f, 'arquivoNome') || 'do fornecedor'}`);
  atualizar(eventoId);
  redirect(ABA(eventoId, `&itensImportados=${novos.length}`));
}

// ——— pedido timbrado ———
export async function emitirPedidoAcao(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  const padrao = signatarioRoyals();
  const r = await emitirPedido(eventoId, admin, { nome: txt(f, 'signatarioNome') || padrao.nome, email: txt(f, 'signatarioEmail') || padrao.email });
  if (r.erro) return { erro: r.erro };
  await historico(admin, eventoId, 'bar_pedido_emitido', 'pedido timbrado do bar');
  atualizar(eventoId);
  redirect(ABA(eventoId, `&emitido=${r.email}`));
}

export async function cancelarPedidoAcao(f: FormData) {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) redirect(ABA(eventoId, '&erro=fechado'));
  if (f.get('confirmar') !== 'on') redirect(ABA(eventoId, '&erro=confirmar'));
  const r = await cancelarPedido(eventoId, admin);
  if (r.erro) redirect(ABA(eventoId, '&erro=cancelar'));
  await historico(admin, eventoId, 'bar_pedido_cancelado', 'pedido do bar (os links antigos param de valer)');
  atualizar(eventoId);
  redirect(ABA(eventoId, '&cancelado=1'));
}

export async function reenviarConviteAcao(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado.' };
  const r = await reenviarConvite(eventoId, txt(f, 'papel') === 'royals' ? 'royals' : 'fornecedor');
  if (r.erro) return { erro: r.erro };
  atualizar(eventoId);
  return { ok: textoEmail(r.email) };
}

// ——— conferência da entrega (celular) ———
export async function conferirEntrega(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  const d = await lerBar(eventoId);
  if (!d?.bar.emitidoEm) return { erro: 'Gere o pedido timbrado antes de conferir a entrega.' };
  if (d.bar.fechadoEm) return { erro: 'O bar já foi fechado. Reabra o bar para mudar a entrega.' };
  const conferente = await conferenteValido(txt(f, 'conferente'));
  if (!conferente) return { erro: 'Escolha quem conferiu (um dos sócios da Royals).' };
  let brutos: { id: number; entregue: string }[];
  try { brutos = JSON.parse(String(f.get('itens') ?? '[]')); } catch { return { erro: 'Não deu para ler a contagem. Recarregue a página.' }; }
  const valores = new Map<number, number>();
  for (const it of d.itens) {
    const b = Array.isArray(brutos) ? brutos.find((x) => Number(x.id) === it.id) : undefined;
    const n = lerQtd(b?.entregue);
    if (!b || !String(b.entregue ?? '').trim() || Number.isNaN(n)) return { erro: `Conte quanto chegou de "${it.produto}" (número inteiro).` };
    if (it.qtdDevolvida != null && n < it.qtdDevolvida + d.perdas.filter((p) => p.itemId === it.id).reduce((s, p) => s + p.qtd, 0)) return { erro: `"${it.produto}": a devolução e as perdas já lançadas passam do que chegou.` };
    valores.set(it.id, n);
  }
  const db = await getDb();
  let comprovanteId = d.bar.entregaComprovanteId;
  const arq = f.get('foto');
  if (arq instanceof File && arq.size > 0) {
    if (arq.size > MAX_FOTO) return { erro: 'A foto passa de 4 MB.' };
    if (!/^image\/(jpeg|png|webp|heic|heif)$|^application\/pdf$/.test(arq.type)) return { erro: 'A nota precisa ser foto (JPG, PNG, WEBP, HEIC) ou PDF.' };
    const [c] = await db.insert(finComprovantes).values({ nome: arq.name || 'nota-entrega', mime: arq.type, tamanho: arq.size, dados: Buffer.from(await arq.arrayBuffer()).toString('base64') }).returning({ id: finComprovantes.id });
    if (comprovanteId) await db.delete(finComprovantes).where(eq(finComprovantes.id, comprovanteId));
    comprovanteId = c.id;
  }
  for (const [id, n] of valores) await db.update(finBarItens).set({ qtdEntregue: n }).where(eq(finBarItens.id, id));
  await db.update(finBar).set({ entregaEm: new Date(), entregaPorNome: conferente, entregaRegistradoPor: admin.id, entregaComprovanteId: comprovanteId, atualizadoEm: new Date() }).where(eq(finBar.id, d.bar.id));
  const faltas = d.itens.map((it) => ({ produto: it.produto, dif: (valores.get(it.id) ?? 0) - it.qtdPedida })).filter((x) => x.dif !== 0);
  await registrarBar(d.bar.id, 'entrega_conferida', { quem: conferente, dados: { registradoPor: admin.nome, diferencas: faltas } });
  await historico(admin, eventoId, 'bar_entrega', `entrega conferida por ${conferente}${faltas.length ? ` (${faltas.length} com diferença)` : ''}`);
  atualizar(eventoId);
  redirect(ABA(eventoId, '&entrega=1'));
}

// ——— devolução + perdas (celular) e fechamento do bar ———
type DevForm = { id: number; devolvido: string; perdas?: { tipo: string; qtd: string; motivo: string }[] };

export async function salvarDevolucao(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' };
  const d = await lerBar(eventoId);
  if (!d?.bar.entregaEm) return { erro: 'Confira a entrega antes da devolução.' };
  if (d.bar.fechadoEm) return { erro: 'O bar já foi fechado. Reabra o bar para mudar.' };
  const conferente = await conferenteValido(txt(f, 'conferente'));
  if (!conferente) return { erro: 'Escolha quem conferiu a devolução (um dos sócios da Royals).' };
  let brutos: DevForm[];
  try { brutos = JSON.parse(String(f.get('itens') ?? '[]')); } catch { return { erro: 'Não deu para ler a contagem. Recarregue a página.' }; }
  const dev = new Map<number, number>();
  const perdas: { itemId: number; tipo: string; qtd: number; motivo: string }[] = [];
  for (const it of d.itens) {
    const b = Array.isArray(brutos) ? brutos.find((x) => Number(x.id) === it.id) : undefined;
    const n = lerQtd(b?.devolvido);
    if (!b || !String(b.devolvido ?? '').trim() || Number.isNaN(n)) return { erro: `Conte quanto voltou de "${it.produto}" (número inteiro; nada voltou = 0).` };
    let soma = 0;
    for (const p of b.perdas ?? []) {
      const q = lerQtd(p.qtd);
      const motivo = String(p.motivo ?? '').trim().slice(0, 200);
      if (!ehTipoPerda(String(p.tipo))) return { erro: `"${it.produto}": escolha perda, quebra ou cortesia.` };
      if (Number.isNaN(q) || q <= 0) return { erro: `"${it.produto}": quantidade da ${p.tipo} maior que zero.` };
      if (!motivo) return { erro: `"${it.produto}": escreva o motivo da ${p.tipo}.` };
      soma += q;
      perdas.push({ itemId: it.id, tipo: String(p.tipo), qtd: q, motivo });
    }
    if (n + soma > (it.qtdEntregue ?? 0)) return { erro: `"${it.produto}": voltou ${n} + ${soma} de perdas passa do que chegou (${it.qtdEntregue ?? 0}).` };
    dev.set(it.id, n);
  }
  // vendidos do cardápio (combos, drinks e doses), contados junto com a devolução
  const vendidosCardapio = lerVendidos(f, d.cardapio);
  if ('erro' in vendidosCardapio) return { erro: vendidosCardapio.erro };
  const db = await getDb();
  for (const [id, n] of dev) await db.update(finBarItens).set({ qtdDevolvida: n }).where(eq(finBarItens.id, id));
  for (const [id, n] of vendidosCardapio.valores) await db.update(finBarCardapio).set({ qtdVendida: n, atualizadoEm: new Date() }).where(and(eq(finBarCardapio.id, id), eq(finBarCardapio.barId, d.bar.id)));
  await db.delete(finBarPerdas).where(eq(finBarPerdas.barId, d.bar.id));
  if (perdas.length) await db.insert(finBarPerdas).values(perdas.map((p) => ({ ...p, barId: d.bar.id, porNome: conferente })));
  await db.update(finBar).set({ devolucaoEm: new Date(), devolucaoPorNome: conferente, devolucaoRegistradoPor: admin.id, atualizadoEm: new Date() }).where(eq(finBar.id, d.bar.id));
  await registrarBar(d.bar.id, 'devolucao_conferida', { quem: conferente, dados: { registradoPor: admin.nome, perdas: perdas.length } });
  await historico(admin, eventoId, 'bar_devolucao', `devolução conferida por ${conferente}`);
  if (txt(f, 'acao') === 'fechar') {
    const r = await fechar(admin, eventoId);
    if (r) return r;
  }
  atualizar(eventoId);
  redirect(ABA(eventoId, txt(f, 'acao') === 'fechar' ? '&fechado=1' : '&devolucao=1'));
}

async function fechar(admin: Admin, eventoId: number): Promise<EstadoBar> {
  const d = await lerBar(eventoId);
  if (!d) return { erro: 'Bar não encontrado.' };
  if (!d.bar.entregaEm) return { erro: 'Confira a entrega antes de fechar o bar.' };
  if (!d.bar.devolucaoEm) return { erro: 'Conte a devolução antes de fechar o bar.' };
  // item sem nosso preço só pode fechar se sair pelo cardápio (as garrafas dos combos e drinks); preço 0 vale (baldes, geleiras)
  const usados = usadosNoCardapio(d.cardapio);
  const semPreco = d.itens.filter((i) => i.precoVenda == null && !usados.has(i.id));
  if (semPreco.length) return { erro: `Falta o nosso preço de venda de ${semPreco.map((i) => `"${i.produto}"`).join(', ')}. Ponha na aba Bar antes de fechar (o que não é vendido leva 0; garrafa que só sai em combo/drink entra pelo cardápio).` };
  const semContagem = d.cardapio.filter((p) => p.qtdVendida == null);
  if (semContagem.length) return { erro: `Falta contar quantos foram vendidos de ${semContagem.map((p) => `"${p.nome}"`).join(', ')} (cardápio; nenhum = 0).` };
  const conta = fechamentoBar(d.itens, d.perdas, d.cardapio);
  if (conta.invalidos) return { erro: 'Tem item com devolução e perdas acima do que chegou. Confira a contagem.' };
  if (conta.excessos) return { erro: `O cardápio vendido consome mais do que saiu do estoque em ${conta.linhas.filter((l) => l.excesso > 0).map((l) => `"${l.produto}"`).join(', ')}. Confira os vendidos do cardápio e a devolução.` };
  const db = await getDb();
  await db.update(finBar).set({ fechadoEm: new Date(), fechadoPor: admin.id, atualizadoEm: new Date() }).where(eq(finBar.id, d.bar.id));
  await sincronizarBar(eventoId);
  await registrarBar(d.bar.id, 'bar_fechado', { quem: admin.nome, dados: { receita: reais(conta.receita), aPagar: reais(conta.aPagar), lucro: reais(conta.lucro) } });
  await historico(admin, eventoId, 'bar_fechado', `receita ${reais(conta.receita)}, a pagar ${reais(conta.aPagar)}, lucro ${reais(conta.lucro)}`);
  return null;
}

export async function fecharBarAcao(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado.' };
  const d = await lerBar(eventoId);
  if (d?.bar.fechadoEm) return { erro: 'O bar já está fechado.' };
  const r = await fechar(admin, eventoId);
  if (r) return r;
  atualizar(eventoId);
  redirect(ABA(eventoId, '&fechado=1'));
}

export async function reabrirBar(f: FormData) {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) redirect(ABA(eventoId, '&erro=fechado'));
  if (f.get('confirmar') !== 'on') redirect(ABA(eventoId, '&erro=confirmar'));
  const d = await lerBar(eventoId);
  if (!d?.bar.fechadoEm) redirect(ABA(eventoId));
  const db = await getDb();
  await db.update(finBar).set({ fechadoEm: null, fechadoPor: null, atualizadoEm: new Date() }).where(eq(finBar.id, d.bar.id));
  await sincronizarBar(eventoId); // tira as linhas do evento
  await registrarBar(d.bar.id, 'bar_reaberto', { quem: admin.nome });
  await historico(admin, eventoId, 'bar_reaberto', 'bar (as linhas do bar saíram do evento)');
  atualizar(eventoId);
  redirect(ABA(eventoId, '&reaberto=1'));
}

export async function alternarPagoFornecedor(f: FormData) {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  if (!(await eventoAberto(eventoId))) redirect(ABA(eventoId, '&erro=fechado'));
  const d = await lerBar(eventoId);
  if (!d?.bar.fechadoEm) redirect(ABA(eventoId));
  const db = await getDb();
  const pago = !d.bar.pagoFornecedorEm;
  await db.update(finBar).set({ pagoFornecedorEm: pago ? new Date() : null, atualizadoEm: new Date() }).where(eq(finBar.id, d.bar.id));
  await sincronizarBar(eventoId);
  await registrarBar(d.bar.id, pago ? 'fornecedor_pago' : 'fornecedor_pago_desfeito', { quem: admin.nome });
  await historico(admin, eventoId, pago ? 'bar_pago' : 'bar_pago_desfeito', `pagamento ao fornecedor do bar`);
  atualizar(eventoId);
  redirect(ABA(eventoId));
}

// ——— cardápio do bar: combos, drinks e doses (Humberto, 06/12/2026) ———
// Cada produto tem preço e composição em itens do bar; o que ele consome sai do disponível para venda solta. Editável
// enquanto o bar não fecha (o cardápio é nosso: não entra no pedido timbrado, então muda mesmo depois de emitido).
type CompForm = { itemIds?: unknown; modo?: string; qtd?: string; doseMl?: string; garrafaMl?: string };

/** "vendidos do cardápio" do formulário: [{ id, qtd }] (vazio = ainda não contado) */
function lerVendidos(f: FormData, cardapio: { id: number; nome: string }[]): { valores: Map<number, number | null> } | { erro: string } {
  const bruto = f.get('cardapio');
  const valores = new Map<number, number | null>();
  if (bruto == null) return { valores };
  let lista: { id: number; qtd: string }[];
  try { lista = JSON.parse(String(bruto)); } catch { return { erro: 'Não deu para ler os vendidos do cardápio. Recarregue a página.' }; }
  if (!Array.isArray(lista)) return { erro: 'Lista do cardápio inválida.' };
  for (const p of cardapio) {
    const b = lista.find((x) => Number(x.id) === p.id);
    if (!b) continue;
    const t = String(b.qtd ?? '').trim();
    if (!t) { valores.set(p.id, null); continue; }
    const n = lerQtd(t);
    if (Number.isNaN(n)) return { erro: `"${p.nome}": quantos foram vendidos (número inteiro; nenhum = 0).` };
    valores.set(p.id, n);
  }
  return { valores };
}

async function barEditavel(eventoId: number) {
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer no bar.' } as const;
  const d = await lerBar(eventoId);
  if (!d) return { erro: 'Cadastre os itens do bar antes do cardápio.' } as const;
  if (d.bar.fechadoEm) return { erro: 'O bar está fechado. Reabra o bar para mudar o cardápio.' } as const;
  return { d } as const;
}

export async function salvarProdutoCardapio(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const r = await barEditavel(eventoId);
  if ('erro' in r) return { erro: r.erro };
  const { d } = r;
  const id = Number(txt(f, 'id')) || null;
  if (id && !d.cardapio.some((p) => p.id === id)) return { erro: 'Produto não encontrado. Recarregue a página.' };
  const nome = txt(f, 'nome').slice(0, 120);
  if (!nome) return { erro: 'Dê um nome ao produto (ex.: Combo Tanqueray + 4 Red Bull).' };
  if (d.cardapio.some((p) => p.id !== id && p.nome.trim().toLowerCase() === nome.toLowerCase())) return { erro: `Já existe "${nome}" no cardápio.` };
  const tipo = txt(f, 'tipo');
  if (!ehTipoCardapio(tipo)) return { erro: 'Escolha o tipo: combo, drink, dose ou outro.' };
  const preco = lerUnit(txt(f, 'preco'));
  if (preco == null || Number.isNaN(preco)) return { erro: 'Confira o preço de venda.' };
  let brutos: CompForm[];
  try { brutos = JSON.parse(String(f.get('comps') ?? '[]')); } catch { return { erro: 'Não deu para ler a composição. Recarregue a página.' }; }
  if (!Array.isArray(brutos) || !brutos.length) return { erro: 'Diga o que vai no produto (pelo menos um item do bar).' };
  if (brutos.length > 12) return { erro: 'São mais de 12 componentes.' };
  const comps: { itemIds: number[]; qtd: string; doseMl: number | null }[] = [];
  for (const [k, b] of brutos.entries()) {
    const ids = [...new Set((Array.isArray(b.itemIds) ? b.itemIds : []).map(Number))];
    if (!ids.length) return { erro: `Componente ${k + 1}: escolha o item do bar.` };
    const itens = ids.map((x) => d.itens.find((i) => i.id === x));
    if (itens.some((i) => !i)) return { erro: `Componente ${k + 1}: item que não é deste bar. Recarregue a página.` };
    if (b.modo === 'dose') {
      const dose = lerQtd(b.doseMl);
      if (Number.isNaN(dose) || dose <= 0 || dose > 3000) return { erro: `Componente ${k + 1}: tamanho da dose em ml (ex.: 50).` };
      const garrafa = volumeMl(itens[0]!.produto) ?? lerQtd(b.garrafaMl);
      if (Number.isNaN(garrafa) || garrafa <= 0) return { erro: `Componente ${k + 1}: quantos ml tem a garrafa de "${itens[0]!.produto}"?` };
      comps.push({ itemIds: ids, qtd: String(Math.round((dose / garrafa) * 10000) / 10000), doseMl: dose });
    } else {
      const q = lerUnit(b.qtd);
      if (q == null || Number.isNaN(q) || q <= 0 || q > 1000) return { erro: `Componente ${k + 1}: quantidade maior que zero (ex.: 4).` };
      comps.push({ itemIds: ids, qtd: String(q), doseMl: null });
    }
  }
  const db = await getDb();
  let pid = id;
  if (pid) {
    await db.update(finBarCardapio).set({ nome, tipo, preco: String(preco), atualizadoEm: new Date() }).where(and(eq(finBarCardapio.id, pid), eq(finBarCardapio.barId, d.bar.id)));
    await db.delete(finBarCardapioComp).where(eq(finBarCardapioComp.cardapioId, pid));
  } else {
    const [novo] = await db.insert(finBarCardapio).values({ barId: d.bar.id, nome, tipo, preco: String(preco), ordem: d.cardapio.length }).returning({ id: finBarCardapio.id });
    pid = novo.id;
  }
  await db.insert(finBarCardapioComp).values(comps.map((c) => ({ ...c, cardapioId: pid! })));
  await historico(admin, eventoId, 'bar_cardapio', `${id ? 'editou' : 'pôs'} "${nome}" no cardápio do bar (${reais(Math.round(preco * 100))})`);
  atualizar(eventoId);
  redirect(ABA(eventoId, `&cardapio=${id ? 'editado' : 'novo'}#cardapio`));
}

export async function excluirProdutoCardapio(f: FormData) {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const r = await barEditavel(eventoId);
  if ('erro' in r) redirect(ABA(eventoId, '&erro=fechado'));
  const p = r.d.cardapio.find((x) => x.id === Number(txt(f, 'id')));
  if (!p) redirect(ABA(eventoId, '#cardapio'));
  const db = await getDb();
  await db.delete(finBarCardapio).where(and(eq(finBarCardapio.id, p.id), eq(finBarCardapio.barId, r.d.bar.id)));
  await historico(admin, eventoId, 'bar_cardapio', `tirou "${p.nome}" do cardápio do bar`);
  atualizar(eventoId);
  redirect(ABA(eventoId, '&cardapio=tirado#cardapio'));
}

/** quantos de cada produto do cardápio já foram vendidos (pode contar durante o evento: o disponível baixa na hora) */
export async function salvarVendidosCardapio(_: EstadoBar, f: FormData): Promise<EstadoBar> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const r = await barEditavel(eventoId);
  if ('erro' in r) return { erro: r.erro };
  const v = lerVendidos(f, r.d.cardapio);
  if ('erro' in v) return { erro: v.erro };
  const db = await getDb();
  for (const [id, n] of v.valores) await db.update(finBarCardapio).set({ qtdVendida: n, atualizadoEm: new Date() }).where(and(eq(finBarCardapio.id, id), eq(finBarCardapio.barId, r.d.bar.id)));
  const total = [...v.valores.values()].reduce<number>((s, n) => s + (n ?? 0), 0);
  await historico(admin, eventoId, 'bar_cardapio_vendidos', `vendidos do cardápio: ${total.toLocaleString('pt-BR')}`);
  atualizar(eventoId);
  return { ok: 'Vendidos do cardápio salvos. O disponível para venda solta já baixou.' };
}
