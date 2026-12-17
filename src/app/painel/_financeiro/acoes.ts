'use server';
// Ações do Financeiro Royals. Toda ação confere o admin (exigirAdmin) antes de mexer no banco.
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/db';
import { apagarSessao, conferirSenha, exigirAdmin, gravarSessao, hashSenha, novoTokenSocio, type Admin } from '@/lib/financeiro/auth';
import { CATEGORIAS, calcular } from '@/lib/financeiro/calculo';
import { ehCsv, ErroImportar, lerComIA, MAX_IMPORTAR, TIPOS_ACEITOS, type Leitura } from '@/lib/financeiro/importar';
import { hojeManaus, lerNumero, lerPct, lerReais, reais, totalUnidade } from '@/lib/financeiro/dinheiro';
import { nomeEdicao } from '@/lib/financeiro/serie';
import { proximaDescricao } from '@/lib/financeiro/pagamentos';

const { finAdmins, finEventos, finLancamentos, finSocios, finComprovantes, finHistorico, finLancamentoPagamentos } = schema;
export type Estado = { erro?: string; ok?: string } | null;

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const dataOk = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const MAX_ARQUIVO = 4 * 1024 * 1024;
const MAX_ENVIO = 4 * 1024 * 1024; // vários comprovantes no mesmo envio: a Vercel recusa corpo acima de ~4,5 MB
const MAX_COMPROVANTES = 10;
const MAX_PAGAMENTOS = 30; // sinal + parcelas de um lançamento
const TIPO_ARQ = /^image\/(jpeg|png|webp|heic|heif|gif)$|^application\/pdf$/;

// comprovantes dos pagamentos parciais (sinal/parcelas) de lançamentos: nunca são divididos, apagam junto
async function comprovantesDosPagamentos(lancIds: number[]): Promise<number[]> {
  if (!lancIds.length) return [];
  const db = await getDb();
  const r = await db.select({ c: finLancamentoPagamentos.comprovanteId }).from(finLancamentoPagamentos).where(inArray(finLancamentoPagamentos.lancamentoId, lancIds));
  return r.map((x) => x.c).filter((x): x is number => !!x);
}

async function registrar(admin: Admin, eventoId: number | null, acao: string, detalhe?: unknown) {
  const db = await getDb();
  await db.insert(finHistorico).values({ eventoId, adminId: admin.id, acao, detalhe: (detalhe ?? null) as never });
}

function atualizar(eventoId?: number | null) {
  revalidatePath('/painel/financeiro', 'layout');
  if (eventoId) revalidatePath(`/painel/financeiro/eventos/${eventoId}`);
}

// o comprovante de uma importação é dividido por vários lançamentos: só apaga quando ninguém mais usa
async function apagarComprovanteSeSolto(id: number | null | undefined, menosLancamento?: number) {
  if (!id) return;
  const db = await getDb();
  const usos = await db.select({ id: finLancamentos.id }).from(finLancamentos).where(eq(finLancamentos.comprovanteId, id));
  if (usos.some((u) => u.id !== menosLancamento)) return;
  await db.delete(finComprovantes).where(eq(finComprovantes.id, id));
}

async function eventoAberto(id: number) {
  const db = await getDb();
  const [ev] = await db.select().from(finEventos).where(eq(finEventos.id, id)).limit(1);
  return ev && ev.status !== 'fechado' ? ev : null;
}

// ——— login ———
export async function entrar(_: Estado, f: FormData): Promise<Estado> {
  const usuario = txt(f, 'usuario').toLowerCase();
  const senha = String(f.get('senha') ?? '');
  const db = await getDb();
  const [a] = usuario ? await db.select().from(finAdmins).where(eq(finAdmins.usuario, usuario)).limit(1) : [];
  const ok = a && a.ativo && (await conferirSenha(senha, a.senhaHash));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 700)); // freia tentativa em sequência
    return { erro: 'Usuário ou senha incorretos.' };
  }
  await gravarSessao(a.id);
  redirect('/painel');
}

export async function sair() {
  await apagarSessao();
  redirect('/painel/entrar');
}

// ——— eventos ———
export async function salvarEvento(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const nome = txt(f, 'nome');
  const data = txt(f, 'data');
  const local = txt(f, 'local') || null;
  const status = ['montagem', 'ao_vivo', 'fechado'].includes(txt(f, 'status')) ? txt(f, 'status') : 'montagem';
  const taxaTipo = ['nenhuma', 'pct_receita', 'pct_lucro', 'fixo'].includes(txt(f, 'taxaTipo')) ? txt(f, 'taxaTipo') : 'nenhuma';
  let taxaValor = 0;
  if (taxaTipo === 'fixo') taxaValor = lerReais(txt(f, 'taxaValor'));
  else if (taxaTipo !== 'nenhuma') taxaValor = lerPct(txt(f, 'taxaValor'));
  if (!nome) return { erro: 'Dê um nome ao evento.' };
  if (data && !dataOk(data)) return { erro: 'Data inválida.' };
  if (taxaTipo !== 'nenhuma' && (!Number.isFinite(taxaValor) || taxaValor < 0)) return { erro: 'Confira o valor da taxa de produção.' };
  if (taxaTipo.startsWith('pct') && taxaValor > 10000) return { erro: 'A taxa não pode passar de 100%.' };
  const db = await getDb();
  const valores = { nome, data: data || null, local, taxaTipo, taxaValor: taxaTipo === 'nenhuma' ? 0 : taxaValor, observacoes: txt(f, 'observacoes') || null };
  let eventoId = id;
  if (id) {
    const [ev] = await db.select().from(finEventos).where(eq(finEventos.id, id)).limit(1);
    if (!ev) return { erro: 'Evento não encontrado.' };
    // fechar/reabrir tem ação própria (mexe no caixa); aqui só muda entre montagem e ao vivo
    const novoStatus = ev.status === 'fechado' ? 'fechado' : status === 'fechado' ? ev.status : status;
    await db.update(finEventos).set({ ...valores, status: novoStatus }).where(eq(finEventos.id, id));
    await registrar(admin, id, 'evento_editado', { nome, status: novoStatus });
  } else {
    const [novo] = await db.insert(finEventos).values({ ...valores, status: status === 'fechado' ? 'montagem' : status }).returning({ id: finEventos.id });
    eventoId = novo.id;
    await registrar(admin, eventoId, 'evento_criado', { nome });
  }
  atualizar(eventoId);
  redirect(`/painel/financeiro/eventos/${eventoId}`);
}

export async function excluirEvento(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  if (txt(f, 'confirmar').toUpperCase() !== 'EXCLUIR') redirect(`/painel/financeiro/eventos/${id}/editar?erro=confirmar`);
  const db = await getDb();
  const lancsEv = await db.select({ id: finLancamentos.id, c: finLancamentos.comprovanteId, e: finLancamentos.comprovantesExtras }).from(finLancamentos).where(eq(finLancamentos.eventoId, id));
  const comps = lancsEv.flatMap((x) => [x.c, ...(x.e ?? [])]).filter((x): x is number => !!x);
  // + os comprovantes do sinal/parcelas (os pagamentos em si vão junto com o lançamento, cascade)
  const compsUnicos = [...new Set([...comps, ...(await comprovantesDosPagamentos(lancsEv.map((x) => x.id)))])];
  await db.delete(finLancamentos).where(eq(finLancamentos.origemEventoId, id));
  await db.delete(finEventos).where(eq(finEventos.id, id)); // lançamentos e sócios vão junto (cascade)
  if (compsUnicos.length) await db.delete(finComprovantes).where(inArray(finComprovantes.id, compsUnicos));
  await registrar(admin, null, 'evento_excluido', { id });
  atualizar();
  redirect('/painel/financeiro');
}

// ——— lançamentos ———
export async function salvarLancamento(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const eventoId = Number(txt(f, 'eventoId')) || null;
  const tipo = txt(f, 'tipo') === 'receita' ? 'receita' : 'custo';
  // por unidade: o servidor recalcula o total (quantidade × unitário), não confia no total mostrado na tela
  const porUnidade = txt(f, 'modo') === 'unidade';
  const qtd = porUnidade ? lerNumero(txt(f, 'quantidade')) : NaN;
  const unit = porUnidade ? lerNumero(txt(f, 'valorUnitario')) : NaN;
  if (porUnidade && (!Number.isFinite(qtd) || qtd <= 0 || qtd > 1e9)) return { erro: 'Informe a quantidade (maior que zero).' };
  if (porUnidade && (!Number.isFinite(unit) || unit <= 0 || unit > 1e9)) return { erro: 'Informe o valor da unidade (maior que zero).' };
  const valor = porUnidade ? totalUnidade(qtd, unit) : lerReais(txt(f, 'valor'));
  const quantidade = porUnidade ? String(Math.round(qtd * 1000) / 1000) : null;
  const valorUnitario = porUnidade ? String(Math.round(unit * 10000) / 10000) : null;
  const descricao = txt(f, 'descricao');
  const categoria = txt(f, 'categoriaOutra') || txt(f, 'categoria') || 'Outros';
  const quitado = txt(f, 'quitado') !== 'nao';
  const data = txt(f, 'data') || hojeManaus();
  const vencimento = txt(f, 'vencimento') || null;
  const mostrarAoSocio = f.get('mostrarAoSocio') === 'on';
  if (!Number.isFinite(valor) || valor <= 0) return { erro: 'Informe um valor maior que zero.' };
  if (!descricao) return { erro: 'Escreva uma descrição.' };
  if (!dataOk(data) || (vencimento && !dataOk(vencimento))) return { erro: 'Data inválida.' };
  if (eventoId && !(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para lançar.' };

  const db = await getDb();
  let anterior: typeof finLancamentos.$inferSelect | undefined;
  if (id) {
    [anterior] = await db.select().from(finLancamentos).where(eq(finLancamentos.id, id)).limit(1);
    if (!anterior) return { erro: 'Lançamento não encontrado.' };
    if (anterior.origem === 'fechamento') return { erro: 'Este lançamento foi criado pelo fechamento de um evento.' };
    if (anterior.origem === 'royals_tickets') return { erro: 'Este lançamento é automático (vendas da Royals Tickets) e se atualiza sozinho.' };
    if (anterior.origem === 'promoters') return { erro: 'Este custo vem do fechamento das comissões de promoters. Para mudar, reabra as comissões na aba Promoters.' };
    if (anterior.origem === 'bar_consignado') return { erro: 'Este lançamento vem do fechamento do bar consignado. Para mudar, reabra o bar na aba Bar.' };
    if (anterior.origem === 'bonus') return { erro: 'Este custo vem do bônus dos promoters (prêmio entregue). Para mudar, desfaça a entrega em Bônus.' };
    if (anterior.eventoId && !(await eventoAberto(anterior.eventoId))) return { erro: 'Este evento está fechado. Reabra para editar.' };
  }

  // Comprovantes (vários por lançamento, 07/12/2026): o 1º fica em comprovanteId, os outros em comprovantesExtras.
  // Arquivo novo SOMA aos que já existem; para tirar um, marca "remover" nele. Valida tudo antes de gravar qualquer arquivo.
  const novos = f.getAll('comprovante').filter((a): a is File => a instanceof File && a.size > 0);
  if (novos.length > MAX_COMPROVANTES) return { erro: `Mande até ${MAX_COMPROVANTES} comprovantes de uma vez.` };
  for (const a of novos) {
    if (a.size > MAX_ARQUIVO) return { erro: `O comprovante "${a.name}" passa de 4 MB. Mande uma foto ou um PDF menor.` };
    if (!/^image\/(jpeg|png|webp|heic|heif|gif)$|^application\/pdf$/.test(a.type)) return { erro: `"${a.name}" precisa ser foto (JPG, PNG, WEBP, HEIC) ou PDF.` };
  }
  if (novos.reduce((t, a) => t + a.size, 0) > MAX_ENVIO) return { erro: 'Os comprovantes juntos passam de 4 MB. Salve com parte deles e adicione o resto editando o lançamento.' };

  // ——— Pagamentos parciais: sinal e parcelas (pedido do Humberto em 17/12/2026) ———
  // O lançamento guarda o TOTAL; cada pagamento é o que já saiu. Os novos chegam como pag_<k>_valor/_data/_desc/_arq
  // (as chaves em "pagNovos"); para tirar um que já existe, "removerPagamento=<id>". Tudo validado antes de gravar.
  const pagAtuais = id ? await db.select().from(finLancamentoPagamentos).where(eq(finLancamentoPagamentos.lancamentoId, id)) : [];
  const removerPag = new Set(f.getAll('removerPagamento').map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0));
  const pagFicam = pagAtuais.filter((p) => !removerPag.has(p.id));
  const pagSaem = pagAtuais.filter((p) => removerPag.has(p.id));
  const pagNovos: { valor: number; data: string; descricao: string; arquivo: File | null }[] = [];
  for (const k of txt(f, 'pagNovos').split(',').map((x) => x.trim()).filter((x) => /^\d{1,6}$/.test(x))) {
    const valorTxt = txt(f, `pag_${k}_valor`);
    const desc = txt(f, `pag_${k}_desc`).slice(0, 60);
    const arq = f.get(`pag_${k}_arq`);
    const arquivo = arq instanceof File && arq.size > 0 ? arq : null;
    if (!valorTxt && !desc && !arquivo) continue; // linha deixada em branco
    const v = lerReais(valorTxt);
    const dt = txt(f, `pag_${k}_data`) || hojeManaus();
    if (!Number.isFinite(v) || v <= 0) return { erro: 'Informe o valor de cada pagamento (maior que zero).' };
    if (!dataOk(dt)) return { erro: 'Data do pagamento inválida.' };
    if (arquivo && arquivo.size > MAX_ARQUIVO) return { erro: `O comprovante "${arquivo.name}" passa de 4 MB. Mande uma foto ou um PDF menor.` };
    if (arquivo && !TIPO_ARQ.test(arquivo.type)) return { erro: `"${arquivo.name}" precisa ser foto (JPG, PNG, WEBP, HEIC) ou PDF.` };
    pagNovos.push({ valor: v, data: dt, descricao: desc || proximaDescricao(pagFicam.length + pagNovos.length), arquivo });
  }
  const comPag = pagFicam.length + pagNovos.length > 0;
  if (comPag && tipo !== 'custo') return { erro: 'Sinal e parcelas são só para custos. Remova os pagamentos antes de mudar para receita.' };
  if (pagFicam.length + pagNovos.length > MAX_PAGAMENTOS) return { erro: `Até ${MAX_PAGAMENTOS} pagamentos por lançamento.` };
  if (novos.reduce((t, a) => t + a.size, 0) + pagNovos.reduce((t, p) => t + (p.arquivo?.size ?? 0), 0) > MAX_ENVIO) return { erro: 'Os comprovantes juntos (do lançamento e dos pagamentos) passam de 4 MB. Salve com parte deles e adicione o resto editando o lançamento.' };
  const somaPag = pagFicam.reduce((t, p) => t + p.valor, 0) + pagNovos.reduce((t, p) => t + p.valor, 0);
  if (somaPag > valor) return { erro: `Os pagamentos somam ${reais(somaPag)} e passam do total do lançamento (${reais(valor)}). Confira os valores.` };
  // Situação com pagamentos: derivada. Soma = total → pago. Marcou "Pago" com saldo → registra o pagamento do saldo
  // (hoje, "Saldo (quitação)"), para o histórico mostrar quando e quanto saiu. Senão, segue a pagar (parcial).
  let quitadoFinal = quitado;
  let quitacao = 0;
  if (comPag) {
    if (somaPag >= valor) quitadoFinal = true;
    else if (quitado) { quitacao = valor - somaPag; quitadoFinal = true; }
    else quitadoFinal = false;
  }

  const remover = new Set(f.getAll('removerComprovante').map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0));
  const atuais = [anterior?.comprovanteId ?? null, ...(anterior?.comprovantesExtras ?? [])].filter((x): x is number => !!x);
  const ficam = atuais.filter((c) => !remover.has(c));
  for (const a of novos) {
    const dados = Buffer.from(await a.arrayBuffer()).toString('base64');
    const [c] = await db.insert(finComprovantes).values({ nome: a.name || 'comprovante', mime: a.type, tamanho: a.size, dados }).returning({ id: finComprovantes.id });
    ficam.push(c.id);
  }
  const removidos = atuais.filter((c) => remover.has(c));
  const comprovanteId = ficam[0] ?? null;
  const comprovantesExtras = ficam.slice(1);

  const valores = { eventoId, tipo, descricao, categoria, valor, quantidade, valorUnitario, quitado: quitadoFinal, data, vencimento: quitadoFinal ? null : vencimento, comprovanteId, comprovantesExtras, mostrarAoSocio, atualizadoEm: new Date() };
  let lancId: number;
  if (id) {
    lancId = id;
    await db.update(finLancamentos).set(valores).where(eq(finLancamentos.id, id));
    await registrar(admin, eventoId, 'lancamento_editado', { id, descricao, de: anterior ? reais(anterior.valor) : null, para: reais(valor), tipo });
  } else {
    const [n] = await db.insert(finLancamentos).values({ ...valores, criadoPor: admin.id }).returning({ id: finLancamentos.id });
    lancId = n.id;
    await registrar(admin, eventoId, 'lancamento_criado', { id: n.id, descricao, valor: reais(valor), tipo });
  }
  // pagamentos parciais: tira os marcados (e os comprovantes deles), grava os novos e, se for o caso, a quitação do saldo
  if (pagSaem.length) {
    await db.delete(finLancamentoPagamentos).where(inArray(finLancamentoPagamentos.id, pagSaem.map((p) => p.id)));
    const compsSaem = pagSaem.map((p) => p.comprovanteId).filter((x): x is number => !!x);
    if (compsSaem.length) await db.delete(finComprovantes).where(inArray(finComprovantes.id, compsSaem));
    for (const p of pagSaem) await registrar(admin, eventoId, 'pagamento_removido', { id: lancId, descricao: `${p.descricao} de ${descricao}`, valor: reais(p.valor) });
  }
  const aGravar = [...pagNovos, ...(quitacao ? [{ valor: quitacao, data: hojeManaus(), descricao: 'Saldo (quitação)', arquivo: null }] : [])];
  for (const p of aGravar) {
    let compPag: number | null = null;
    if (p.arquivo) {
      const dados = Buffer.from(await p.arquivo.arrayBuffer()).toString('base64');
      const [c] = await db.insert(finComprovantes).values({ nome: p.arquivo.name || 'comprovante', mime: p.arquivo.type, tamanho: p.arquivo.size, dados }).returning({ id: finComprovantes.id });
      compPag = c.id;
    }
    await db.insert(finLancamentoPagamentos).values({ lancamentoId: lancId, valor: p.valor, data: p.data, descricao: p.descricao, comprovanteId: compPag, criadoPor: admin.id });
    await registrar(admin, eventoId, 'pagamento_registrado', { id: lancId, descricao: `${p.descricao} de ${descricao}`, valor: reais(p.valor), data: p.data });
  }
  // o 1º comprovante pode ter vindo de uma importação (dividido com outros lançamentos): só apaga se ninguém mais usa
  for (const c of removidos) await apagarComprovanteSeSolto(c, id ?? undefined);
  atualizar(eventoId);
  redirect(eventoId ? `/painel/financeiro/eventos/${eventoId}?aba=${tipo === 'receita' ? 'receitas' : 'custos'}&salvo=1` : '/painel/financeiro?salvo=1');
}

export async function excluirLancamento(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const [l] = await db.select().from(finLancamentos).where(eq(finLancamentos.id, id)).limit(1);
  if (!l) redirect('/painel/financeiro');
  if (l.eventoId && !(await eventoAberto(l.eventoId))) redirect(`/painel/financeiro/eventos/${l.eventoId}?erro=fechado`);
  if (l.origem === 'fechamento') redirect('/painel/financeiro');
  if (l.origem === 'royals_tickets') redirect(`/painel/financeiro/eventos/${l.eventoId}?aba=ingressos`);
  if (l.origem === 'promoters') redirect(`/painel/financeiro/eventos/${l.eventoId}?aba=promoters#fechamento`);
  if (l.origem === 'bonus') redirect('/painel/bonus?aba=historico');
  if (l.origem === 'bar_consignado') redirect(`/painel/financeiro/eventos/${l.eventoId}?aba=bar#fechamento-bar`);
  const compsPag = await comprovantesDosPagamentos([id]);
  await db.delete(finLancamentos).where(eq(finLancamentos.id, id)); // os pagamentos parciais vão junto (cascade)
  await apagarComprovanteSeSolto(l.comprovanteId);
  if (l.comprovantesExtras?.length) await db.delete(finComprovantes).where(inArray(finComprovantes.id, l.comprovantesExtras));
  if (compsPag.length) await db.delete(finComprovantes).where(inArray(finComprovantes.id, compsPag));
  await registrar(admin, l.eventoId, 'lancamento_excluido', { id, descricao: l.descricao, valor: reais(l.valor), tipo: l.tipo });
  atualizar(l.eventoId);
  redirect(l.eventoId ? `/painel/financeiro/eventos/${l.eventoId}?aba=${l.tipo === 'receita' ? 'receitas' : 'custos'}` : '/painel/financeiro');
}

// o Humberto escolhe quais comprovantes o sócio vê
export async function alternarMostrar(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const [l] = await db.select().from(finLancamentos).where(eq(finLancamentos.id, id)).limit(1);
  if (!l) return;
  await db.update(finLancamentos).set({ mostrarAoSocio: !l.mostrarAoSocio }).where(eq(finLancamentos.id, id));
  await registrar(admin, l.eventoId, l.mostrarAoSocio ? 'comprovante_ocultado' : 'comprovante_mostrado', { id, descricao: l.descricao });
  atualizar(l.eventoId);
}

// ——— importar com IA ———
// 1º passo: a IA lê o arquivo e devolve a proposta (nada é gravado). O admin confere na tela.
export type RespostaLeitura = { erro: string } | { leitura: Leitura };

export async function lerArquivoImportar(f: FormData): Promise<RespostaLeitura> {
  await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const ev = await eventoAberto(eventoId);
  if (!ev) return { erro: 'Este evento está fechado. Reabra para importar.' };
  const arq = f.get('arquivo');
  if (!(arq instanceof File) || !arq.size) return { erro: 'Escolha um arquivo.' };
  if (arq.size > MAX_IMPORTAR) return { erro: 'O arquivo passa de 4 MB. Separe em partes menores ou mande um PDF mais leve.' };
  const mime = arq.type || (/\.csv$/i.test(arq.name) ? 'text/csv' : '');
  if (/\.xlsx?$/i.test(arq.name) && !ehCsv(arq.name, mime)) return { erro: 'Planilha do Excel ainda não. No Excel: Arquivo › Salvar como › CSV, e suba o CSV. Ou mande em PDF.' };
  if (!TIPOS_ACEITOS.test(mime)) return { erro: 'Mande um CSV, PDF ou foto (JPG, PNG, WEBP, HEIC).' };
  try {
    const leitura = await lerComIA({ nome: arq.name, mime, buf: Buffer.from(await arq.arrayBuffer()) }, { nome: ev.nome, data: ev.data });
    if (!leitura.itens.length) return { erro: `A IA não achou lançamentos neste arquivo.${leitura.observacoes ? ` ${leitura.observacoes}` : ''}` };
    return { leitura };
  } catch (e) {
    if (e instanceof ErroImportar) return { erro: e.message };
    console.error('importar: falha inesperada', e instanceof Error ? e.name : 'erro'); // sem conteúdo do arquivo no log
    return { erro: 'Não deu para ler o arquivo agora. Tente de novo em instantes.' };
  }
}

// 2º passo: grava só os itens que o admin marcou, com o arquivo original anexado UMA vez como comprovante.
export async function lancarImportados(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const ev = await eventoAberto(eventoId);
  if (!ev) return { erro: 'Este evento está fechado. Reabra para importar.' };
  let brutos: unknown;
  try { brutos = JSON.parse(String(f.get('itens') ?? '[]')); } catch { return { erro: 'Não deu para ler a lista. Recarregue a página.' }; }
  if (!Array.isArray(brutos) || !brutos.length) return { erro: 'Marque pelo menos um lançamento.' };
  if (brutos.length > 300) return { erro: 'São mais de 300 lançamentos. Agrupe antes de importar.' };
  const hoje = hojeManaus();
  const itens: { tipo: string; descricao: string; categoria: string; valor: number; quitado: boolean; data: string }[] = [];
  for (const b of brutos) {
    const o = (b ?? {}) as Record<string, unknown>;
    const tipo = o.tipo === 'custo' ? 'custo' : 'receita';
    const valor = lerReais(String(o.valor ?? ''));
    const descricao = String(o.descricao ?? '').trim().slice(0, 120);
    const lista: string[] = tipo === 'custo' ? CATEGORIAS.custo : CATEGORIAS.receita;
    const categoria = lista.includes(String(o.categoria)) ? String(o.categoria) : 'Outros';
    const data = typeof o.data === 'string' && dataOk(o.data) ? o.data : ev.data && dataOk(ev.data) ? ev.data : hoje;
    if (!descricao) return { erro: 'Tem lançamento sem descrição.' };
    if (!Number.isFinite(valor) || valor <= 0) return { erro: `Confira o valor de "${descricao}".` };
    itens.push({ tipo, descricao, categoria, valor, quitado: o.quitado !== false, data });
  }
  const db = await getDb();
  let comprovanteId: number | null = null;
  const arq = f.get('arquivo');
  if (arq instanceof File && arq.size > 0 && arq.size <= MAX_IMPORTAR) {
    const mime = arq.type || (/\.csv$/i.test(arq.name) ? 'text/csv' : 'application/octet-stream');
    const [c] = await db.insert(finComprovantes).values({ nome: arq.name || 'importado', mime, tamanho: arq.size, dados: Buffer.from(await arq.arrayBuffer()).toString('base64') }).returning({ id: finComprovantes.id });
    comprovanteId = c.id;
  }
  await db.insert(finLancamentos).values(itens.map((i) => ({ ...i, eventoId, comprovanteId, mostrarAoSocio: false, origem: 'importacao', criadoPor: admin.id })));
  const total = itens.reduce((s, i) => s + (i.tipo === 'receita' ? i.valor : -i.valor), 0);
  await registrar(admin, eventoId, 'lancamentos_importados', { descricao: `${itens.length} lançamento${itens.length > 1 ? 's' : ''} de ${arq instanceof File ? arq.name : 'arquivo'}`, valor: reais(total) });
  atualizar(eventoId);
  const soReceita = itens.every((i) => i.tipo === 'receita');
  redirect(`/painel/financeiro/eventos/${eventoId}?aba=${soReceita ? 'receitas' : itens.every((i) => i.tipo === 'custo') ? 'custos' : 'resumo'}&importados=${itens.length}`);
}

// ——— sócios ———
export async function salvarSocio(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const eventoId = Number(txt(f, 'eventoId'));
  const nome = txt(f, 'nome');
  const aporte = lerReais(txt(f, 'aporte') || '0');
  const cotaBp = lerPct(txt(f, 'cota'));
  const eRoyals = f.get('eRoyals') === 'on';
  if (!nome) return { erro: 'Escreva o nome do sócio.' };
  if (!Number.isFinite(aporte) || aporte < 0) return { erro: 'Confira o aporte.' };
  if (!Number.isFinite(cotaBp) || cotaBp < 0 || cotaBp > 10000) return { erro: 'A cota vai de 0 a 100%.' };
  if (!(await eventoAberto(eventoId))) return { erro: 'Este evento está fechado. Reabra para mexer nos sócios.' };
  const db = await getDb();
  const valores = { nome, contato: txt(f, 'contato') || null, aporte, cotaBp, eRoyals };
  if (id) {
    await db.update(finSocios).set(valores).where(and(eq(finSocios.id, id), eq(finSocios.eventoId, eventoId)));
    await registrar(admin, eventoId, 'socio_editado', { nome, aporte: reais(aporte), cota: cotaBp / 100 });
  } else {
    await db.insert(finSocios).values({ ...valores, eventoId, token: novoTokenSocio() });
    await registrar(admin, eventoId, 'socio_criado', { nome, aporte: reais(aporte), cota: cotaBp / 100 });
  }
  atualizar(eventoId);
  if (eRoyals) return { ok: id ? 'Royals atualizada.' : 'Royals adicionada. Os sócios da Royals acompanham tudo pelo login, sem link.' };
  return { ok: id ? 'Sócio atualizado.' : 'Sócio adicionado. O link dele já está pronto.' };
}

export async function excluirSocio(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const [s] = await db.select().from(finSocios).where(eq(finSocios.id, id)).limit(1);
  if (!s || !(await eventoAberto(s.eventoId))) return;
  await db.delete(finSocios).where(eq(finSocios.id, id));
  await registrar(admin, s.eventoId, 'socio_excluido', { nome: s.nome });
  atualizar(s.eventoId);
}

export async function gerenciarLink(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const acao = txt(f, 'acao');
  const db = await getDb();
  const [s] = await db.select().from(finSocios).where(eq(finSocios.id, id)).limit(1);
  if (!s) return;
  if (acao === 'revogar') await db.update(finSocios).set({ linkAtivo: false }).where(eq(finSocios.id, id));
  else if (acao === 'novo') await db.update(finSocios).set({ linkAtivo: true, token: novoTokenSocio() }).where(eq(finSocios.id, id));
  else if (acao === 'reativar') await db.update(finSocios).set({ linkAtivo: true }).where(eq(finSocios.id, id));
  await registrar(admin, s.eventoId, `link_${acao}`, { nome: s.nome });
  atualizar(s.eventoId);
}

// ——— fechamento ———
// Fechar trava os lançamentos e registra no caixa da Royals o que ela ganha no evento (taxa + parte do lucro).
export async function fecharEvento(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const ev = await eventoAberto(id);
  if (!ev) redirect(`/painel/financeiro/eventos/${id}?aba=fechamento`);
  const [lancs, socios] = await Promise.all([
    db.select().from(finLancamentos).where(eq(finLancamentos.eventoId, id)),
    db.select().from(finSocios).where(eq(finSocios.eventoId, id)),
  ]);
  const conta = calcular(ev, lancs, socios);
  if (!conta.cotasOk) redirect(`/painel/financeiro/eventos/${id}?aba=fechamento&erro=cotas`);
  const hoje = hojeManaus();
  const parteRoyals = conta.divisao.filter((d) => d.eRoyals).reduce((s, d) => s + d.lucro, 0);
  const novos: (typeof finLancamentos.$inferInsert)[] = [];
  if (conta.taxa > 0) novos.push({ eventoId: null, tipo: 'receita', descricao: `Taxa de produção · ${ev.nome}`, categoria: 'Taxa de produção', valor: conta.taxa, quitado: true, data: hoje, origem: 'fechamento', origemEventoId: id, criadoPor: admin.id });
  if (parteRoyals !== 0) novos.push({ eventoId: null, tipo: parteRoyals > 0 ? 'receita' : 'custo', descricao: `${parteRoyals > 0 ? 'Lucro' : 'Prejuízo'} da Royals · ${ev.nome}`, categoria: 'Resultado de evento', valor: Math.abs(parteRoyals), quitado: true, data: hoje, origem: 'fechamento', origemEventoId: id, criadoPor: admin.id });
  if (novos.length) await db.insert(finLancamentos).values(novos);
  await db.update(finEventos).set({ status: 'fechado', fechadoEm: new Date() }).where(eq(finEventos.id, id));
  await registrar(admin, id, 'evento_fechado', { lucro: reais(conta.lucro), taxa: reais(conta.taxa) });
  atualizar(id);
  redirect(`/painel/financeiro/eventos/${id}?aba=fechamento`);
}

export async function reabrirEvento(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  await db.delete(finLancamentos).where(and(eq(finLancamentos.origemEventoId, id), isNull(finLancamentos.eventoId)));
  await db.update(finEventos).set({ status: 'ao_vivo', fechadoEm: null }).where(eq(finEventos.id, id));
  await registrar(admin, id, 'evento_reaberto');
  atualizar(id);
  redirect(`/painel/financeiro/eventos/${id}?aba=fechamento`);
}

// ——— equipe (admins) ———
// Pessoa nova da Royals: ganha um link de uso único (7 dias) para criar a própria senha.
export async function criarAdmin(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const usuario = txt(f, 'usuario').toLowerCase();
  const nome = txt(f, 'nome');
  if (!/^[a-z0-9._-]{3,32}$/.test(usuario)) return { erro: 'Usuário: 3 a 32 letras minúsculas, números, ponto ou traço.' };
  if (!nome) return { erro: 'Escreva o nome.' };
  const db = await getDb();
  const [existe] = await db.select({ id: finAdmins.id }).from(finAdmins).where(eq(finAdmins.usuario, usuario)).limit(1);
  if (existe) return { erro: 'Esse usuário já existe.' };
  const convite = novoTokenSocio();
  await db.insert(finAdmins).values({ usuario, nome, senhaHash: '!', convite, conviteExpira: new Date(Date.now() + 7 * 864e5) });
  await registrar(admin, null, 'admin_criado', { usuario });
  revalidatePath('/painel/financeiro/equipe');
  return { ok: `Convite criado para ${nome} (usuário "${usuario}"). Mande o link de primeiro acesso, que aparece na lista ao lado e vale por 7 dias.` };
}

export async function renovarConvite(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  await db.update(finAdmins).set({ convite: novoTokenSocio(), conviteExpira: new Date(Date.now() + 7 * 864e5) }).where(eq(finAdmins.id, id));
  await registrar(admin, null, 'convite_renovado', { id });
  revalidatePath('/painel/financeiro/equipe');
}

export async function definirSenha(_: Estado, f: FormData): Promise<Estado> {
  const convite = txt(f, 'convite');
  const senha = String(f.get('senha') ?? '');
  const conf = String(f.get('confirmar') ?? '');
  if (senha.length < 10) return { erro: 'A senha precisa de pelo menos 10 caracteres.' };
  if (senha !== conf) return { erro: 'As duas senhas não são iguais.' };
  const db = await getDb();
  const [a] = convite ? await db.select().from(finAdmins).where(eq(finAdmins.convite, convite)).limit(1) : [];
  if (!a || !a.ativo || !a.conviteExpira || a.conviteExpira.getTime() < Date.now()) return { erro: 'Este link expirou ou já foi usado. Peça um novo.' };
  await db.update(finAdmins).set({ senhaHash: await hashSenha(senha), convite: null, conviteExpira: null }).where(eq(finAdmins.id, a.id));
  await db.insert(finHistorico).values({ adminId: a.id, acao: 'senha_definida' });
  await gravarSessao(a.id);
  redirect('/painel');
}

export async function trocarSenha(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const atual = String(f.get('atual') ?? '');
  const nova = String(f.get('nova') ?? '');
  if (nova.length < 10) return { erro: 'A nova senha precisa de pelo menos 10 caracteres.' };
  const db = await getDb();
  const [a] = await db.select().from(finAdmins).where(eq(finAdmins.id, admin.id)).limit(1);
  if (!a || !(await conferirSenha(atual, a.senhaHash))) return { erro: 'A senha atual não confere.' };
  await db.update(finAdmins).set({ senhaHash: await hashSenha(nova) }).where(eq(finAdmins.id, admin.id));
  await registrar(admin, null, 'senha_trocada');
  return { ok: 'Senha trocada.' };
}

export async function alternarAdmin(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  if (id === admin.id) return; // ninguém se desativa sozinho
  const db = await getDb();
  const [a] = await db.select().from(finAdmins).where(eq(finAdmins.id, id)).limit(1);
  if (!a) return;
  await db.update(finAdmins).set({ ativo: !a.ativo }).where(eq(finAdmins.id, id));
  await registrar(admin, null, a.ativo ? 'admin_desativado' : 'admin_reativado', { usuario: a.usuario });
  revalidatePath('/painel/financeiro/equipe');
}

// ——— sócios da Royals (divisão do Caixa Royals entre eles) ———
export async function salvarSociosRoyals(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const db = await getDb();
  const ativos = await db.select({ id: finAdmins.id, nome: finAdmins.nome }).from(finAdmins).where(eq(finAdmins.ativo, true));
  const cotas = ativos.map((a) => {
    const t = txt(f, `cota_${a.id}`);
    return { ...a, bp: t ? lerPct(t) : null };
  });
  if (cotas.some((c) => c.bp !== null && (!Number.isFinite(c.bp) || c.bp < 0 || c.bp > 10000))) return { erro: 'Cada % vai de 0 a 100.' };
  const marcados = cotas.filter((c) => c.bp);
  const soma = marcados.reduce((s, c) => s + (c.bp ?? 0), 0);
  if (marcados.length && soma !== 10000) return { erro: `As % somam ${String(soma / 100).replace('.', ',')}%. A divisão precisa fechar 100%.` };
  for (const c of cotas) await db.update(finAdmins).set({ cotaBp: c.bp ? c.bp : null }).where(eq(finAdmins.id, c.id));
  await registrar(admin, null, 'socios_royals', { divisao: marcados.map((c) => `${c.nome} ${String((c.bp ?? 0) / 100).replace('.', ',')}%`).join(' · ') || 'sem divisão' });
  revalidatePath('/painel/financeiro', 'layout');
  return { ok: marcados.length ? 'Divisão salva.' : 'Divisão removida.' };
}

// ——— séries recorrentes (pedido do Humberto, 26/11/2026) ———
// A série guarda o MODELO (sócios, custos fixos, taxa). "Próxima edição" cria um evento normal copiando o modelo.
const { finSeries, finSerieSocios, finSerieCustos } = schema;
const FREQS = ['semanal', 'quinzenal', 'mensal'];

function lerTaxa(f: FormData): { taxaTipo: string; taxaValor: number } | { erro: string } {
  const taxaTipo = ['nenhuma', 'pct_receita', 'pct_lucro', 'fixo'].includes(txt(f, 'taxaTipo')) ? txt(f, 'taxaTipo') : 'nenhuma';
  let taxaValor = 0;
  if (taxaTipo === 'fixo') taxaValor = lerReais(txt(f, 'taxaValor'));
  else if (taxaTipo !== 'nenhuma') taxaValor = lerPct(txt(f, 'taxaValor'));
  if (taxaTipo !== 'nenhuma' && (!Number.isFinite(taxaValor) || taxaValor < 0)) return { erro: 'Confira o valor da taxa de produção.' };
  if (taxaTipo.startsWith('pct') && taxaValor > 10000) return { erro: 'A taxa não pode passar de 100%.' };
  return { taxaTipo, taxaValor: taxaTipo === 'nenhuma' ? 0 : taxaValor };
}

export async function salvarSerie(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const nome = txt(f, 'nome');
  const frequencia = FREQS.includes(txt(f, 'frequencia')) ? txt(f, 'frequencia') : 'semanal';
  const primeiraData = txt(f, 'primeiraData') || null;
  if (!nome) return { erro: 'Dê um nome à série.' };
  if (primeiraData && !dataOk(primeiraData)) return { erro: 'Data inválida.' };
  const taxa = lerTaxa(f);
  if ('erro' in taxa) return taxa;
  const valores = { nome, frequencia, primeiraData, local: txt(f, 'local') || null, ...taxa, observacoes: txt(f, 'observacoes') || null };
  const db = await getDb();
  let serieId = id;
  if (id) {
    await db.update(finSeries).set({ ...valores, ativa: txt(f, 'ativa') !== 'nao' }).where(eq(finSeries.id, id));
    await registrar(admin, null, 'serie_editada', { nome, frequencia });
  } else {
    const [n] = await db.insert(finSeries).values(valores).returning({ id: finSeries.id });
    serieId = n.id;
    await registrar(admin, null, 'serie_criada', { nome, frequencia });
  }
  atualizar();
  redirect(`/painel/financeiro/series/${serieId}${id ? '' : '?aba=socios&nova=1'}`);
}

export async function excluirSerie(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  if (txt(f, 'confirmar').toUpperCase() !== 'EXCLUIR') redirect(`/painel/financeiro/series/${id}/editar?erro=confirmar`);
  const db = await getDb();
  const ed = await db.select({ id: finEventos.id }).from(finEventos).where(eq(finEventos.serieId, id)).limit(1);
  if (ed.length) redirect(`/painel/financeiro/series/${id}/editar?erro=edicoes`);
  const [s] = await db.select().from(finSeries).where(eq(finSeries.id, id)).limit(1);
  await db.delete(finSeries).where(eq(finSeries.id, id)); // sócios e custos fixos vão junto (cascade)
  await registrar(admin, null, 'serie_excluida', { nome: s?.nome });
  atualizar();
  redirect('/painel/financeiro/eventos');
}

export async function salvarSocioSerie(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const serieId = Number(txt(f, 'serieId'));
  const nome = txt(f, 'nome');
  const aporte = lerReais(txt(f, 'aporte') || '0');
  const cotaBp = lerPct(txt(f, 'cota'));
  const eRoyals = f.get('eRoyals') === 'on';
  if (!nome) return { erro: 'Escreva o nome do sócio.' };
  if (!Number.isFinite(aporte) || aporte < 0) return { erro: 'Confira o aporte.' };
  if (!Number.isFinite(cotaBp) || cotaBp < 0 || cotaBp > 10000) return { erro: 'A cota vai de 0 a 100%.' };
  const db = await getDb();
  const [serie] = await db.select().from(finSeries).where(eq(finSeries.id, serieId)).limit(1);
  if (!serie) return { erro: 'Série não encontrada.' };
  const valores = { nome, contato: txt(f, 'contato') || null, aporte, cotaBp, eRoyals };
  if (id) {
    await db.update(finSerieSocios).set(valores).where(and(eq(finSerieSocios.id, id), eq(finSerieSocios.serieId, serieId)));
    await registrar(admin, null, 'serie_socio_editado', { serie: serie.nome, nome, cota: cotaBp / 100 });
  } else {
    await db.insert(finSerieSocios).values({ ...valores, serieId, token: novoTokenSocio() });
    await registrar(admin, null, 'serie_socio_criado', { serie: serie.nome, nome, cota: cotaBp / 100 });
  }
  atualizar();
  return { ok: id ? 'Sócio atualizado. Vale a partir da próxima edição.' : 'Sócio adicionado à série. Entra a partir da próxima edição.' };
}

// sair/voltar da série (quem sai não entra nas próximas edições; o histórico fica) e o link do sócio da série
export async function gerenciarSocioSerie(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const acao = txt(f, 'acao');
  const db = await getDb();
  const [s] = await db.select().from(finSerieSocios).where(eq(finSerieSocios.id, id)).limit(1);
  if (!s) return;
  const mudar: Partial<typeof finSerieSocios.$inferInsert> =
    acao === 'sair' ? { ativo: false } : acao === 'voltar' ? { ativo: true } : acao === 'revogar' ? { linkAtivo: false }
    : acao === 'reativar' ? { linkAtivo: true } : acao === 'novo' ? { linkAtivo: true, token: novoTokenSocio() } : {};
  if (!Object.keys(mudar).length) return;
  // quem ainda não entrou em nenhuma edição sai de vez; quem já entrou fica inativo (o link da série mostra o histórico)
  if (acao === 'sair') {
    const usado = await db.select({ id: finSocios.id }).from(finSocios).where(eq(finSocios.serieSocioId, id)).limit(1);
    if (!usado.length) await db.delete(finSerieSocios).where(eq(finSerieSocios.id, id));
    else await db.update(finSerieSocios).set(mudar).where(eq(finSerieSocios.id, id));
  } else await db.update(finSerieSocios).set(mudar).where(eq(finSerieSocios.id, id));
  await registrar(admin, null, `serie_socio_${acao}`, { nome: s.nome });
  atualizar();
}

export async function salvarCustoSerie(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const serieId = Number(txt(f, 'serieId'));
  const descricao = txt(f, 'descricao');
  const categoria = txt(f, 'categoria') || 'Outros';
  const porUnidade = txt(f, 'modo') === 'unidade';
  const qtd = porUnidade ? lerNumero(txt(f, 'quantidade')) : NaN;
  const unit = porUnidade ? lerNumero(txt(f, 'valorUnitario')) : NaN;
  if (!descricao) return { erro: 'Escreva a descrição do custo.' };
  if (porUnidade && (!Number.isFinite(qtd) || qtd <= 0 || !Number.isFinite(unit) || unit <= 0)) return { erro: 'Confira o valor unitário e a quantidade.' };
  const valor = porUnidade ? totalUnidade(qtd, unit) : lerReais(txt(f, 'valor'));
  if (!Number.isFinite(valor) || valor <= 0) return { erro: 'Informe um valor maior que zero.' };
  const valores = {
    descricao: descricao.slice(0, 140), categoria: categoria.slice(0, 40), valor,
    quantidade: porUnidade ? String(Math.round(qtd * 1000) / 1000) : null,
    valorUnitario: porUnidade ? String(Math.round(unit * 10000) / 10000) : null,
  };
  const db = await getDb();
  if (id) await db.update(finSerieCustos).set(valores).where(and(eq(finSerieCustos.id, id), eq(finSerieCustos.serieId, serieId)));
  else await db.insert(finSerieCustos).values({ ...valores, serieId });
  atualizar();
  return { ok: id ? 'Custo fixo atualizado.' : 'Custo fixo adicionado. Entra como "a pagar" em cada edição nova.' };
}

export async function excluirCustoSerie(f: FormData) {
  await exigirAdmin();
  const db = await getDb();
  await db.delete(finSerieCustos).where(eq(finSerieCustos.id, Number(txt(f, 'id'))));
  atualizar();
}

// "Próxima edição": cria o evento da data escolhida com os sócios ativos e os custos fixos da série (a pagar).
export async function criarEdicao(f: FormData) {
  const admin = await exigirAdmin();
  const serieId = Number(txt(f, 'serieId'));
  const data = txt(f, 'data');
  const db = await getDb();
  const [serie] = await db.select().from(finSeries).where(eq(finSeries.id, serieId)).limit(1);
  if (!serie) redirect('/painel/financeiro/eventos');
  if (!serie.ativa) redirect(`/painel/financeiro/series/${serieId}?erro=encerrada`);
  if (!dataOk(data)) redirect(`/painel/financeiro/series/${serieId}?erro=data`);
  const anteriores = await db.select({ edicao: finEventos.edicao, data: finEventos.data }).from(finEventos).where(eq(finEventos.serieId, serieId));
  if (anteriores.some((e) => e.data === data)) redirect(`/painel/financeiro/series/${serieId}?erro=repetida`);
  const edicao = anteriores.reduce((m, e) => Math.max(m, e.edicao ?? 0), 0) + 1;
  const [socios, custos] = await Promise.all([
    db.select().from(finSerieSocios).where(and(eq(finSerieSocios.serieId, serieId), eq(finSerieSocios.ativo, true))),
    db.select().from(finSerieCustos).where(eq(finSerieCustos.serieId, serieId)),
  ]);
  const [ev] = await db.insert(finEventos).values({
    nome: nomeEdicao(serie.nome, data), data, local: serie.local, status: 'montagem', taxaTipo: serie.taxaTipo, taxaValor: serie.taxaValor,
    observacoes: serie.observacoes, serieId, edicao,
  }).returning({ id: finEventos.id });
  if (socios.length) {
    await db.insert(finSocios).values(socios.map((s) => ({
      eventoId: ev.id, nome: s.nome, contato: s.contato, aporte: s.aporte, cotaBp: s.cotaBp, eRoyals: s.eRoyals, token: novoTokenSocio(), serieSocioId: s.id,
    })));
  }
  if (custos.length) {
    await db.insert(finLancamentos).values(custos.map((c) => ({
      eventoId: ev.id, tipo: 'custo', descricao: c.descricao, categoria: c.categoria, valor: c.valor, quantidade: c.quantidade, valorUnitario: c.valorUnitario,
      quitado: false, data, vencimento: data, criadoPor: admin.id,
    })));
  }
  await registrar(admin, ev.id, 'edicao_criada', { nome: `${serie.nome} · edição ${edicao}` });
  atualizar(ev.id);
  redirect(`/painel/financeiro/eventos/${ev.id}?nova=1`);
}
