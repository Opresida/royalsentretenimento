'use server';
// Ações da gestão de promoters (/painel/promoters/gestao). Toda ação do admin confere o login no banco (exigirAdmin).
// A única ação pública é definirSenhaPromoter: vale só com o token de convite (uso único, 7 dias).
// Dados pessoais (WhatsApp, e-mail, Pix) nunca vão para log nem para o histórico.
import { and, eq, ne } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getDb, schema } from '@/db';
import { exigirAdmin, hashSenha, novoTokenSocio, type Admin } from '@/lib/financeiro/auth';
import { normalizarCodigo } from '@/lib/promoters/promoters';
import { gravarSessaoPromoter } from '@/lib/promoters/auth';
import { aprovarConvidado, cancelarConvidado, recusarConvidado } from '@/lib/promoters/convidados';
import { enviarEmailAcessoPromoter, enviarEmailConvidado, type ResultadoEmailAcesso } from '@/lib/promoters/email';

const { prPromoters, prTrocasEquipe, finHistorico } = schema;
export type Estado = { erro?: string; ok?: string } | null;

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const VALIDADE = 7 * 864e5;

async function registrar(admin: Admin, acao: string, detalhe: Record<string, unknown>) {
  const db = await getDb();
  await db.insert(finHistorico).values({ eventoId: null, adminId: admin.id, acao, detalhe: detalhe as never });
}
const atualizar = () => revalidatePath('/painel/promoters', 'layout');

/** frase do resultado do e-mail de acesso, para a mensagem do admin */
const fraseAcesso = (r: ResultadoEmailAcesso, nome: string) =>
  r === 'enviado' ? ` O e-mail de boas-vindas com o acesso foi enviado para ${nome.split(' ')[0]}.`
    : r === 'salvo' ? ' (teste local: o e-mail de acesso foi salvo em .data/emails.)'
      : r === 'sem_email' ? ' Sem e-mail no cadastro: mande o link de convite pelo WhatsApp.'
        : ' O e-mail de acesso não saiu: mande o link de convite pelo WhatsApp.';

/** WhatsApp: só dígitos, com DDD (10 ou 11) ou com o 55 (12 ou 13) */
function lerWhatsapp(v: string): string | null | 'erro' {
  const d = v.replace(/\D/g, '');
  if (!d) return null;
  return d.length >= 10 && d.length <= 13 ? d : 'erro';
}
const emailOk = (v: string) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

async function lerDados(f: FormData, id: number | null): Promise<{ erro: string } | { nome: string; whatsapp: string | null; email: string | null; pix: string | null; codigo: string }> {
  const nome = txt(f, 'nome').replace(/\s+/g, ' ');
  const whatsapp = lerWhatsapp(txt(f, 'whatsapp'));
  const email = txt(f, 'email').toLowerCase();
  const pix = txt(f, 'pix');
  const codigo = normalizarCodigo(txt(f, 'codigo'));
  if (nome.length < 2 || nome.length > 60) return { erro: 'Escreva o nome (até 60 letras).' };
  if (whatsapp === 'erro') return { erro: 'WhatsApp com DDD (só números).' };
  if (!emailOk(email)) return { erro: 'E-mail inválido.' };
  if (pix.length > 140) return { erro: 'Chave Pix: até 140 caracteres.' };
  if (!codigo) return { erro: 'Código do link: 3 a 20 letras ou números, sem espaço (ex.: BIA27).' };
  const db = await getDb();
  const [igual] = await db.select({ id: prPromoters.id }).from(prPromoters).where(and(eq(prPromoters.codigo, codigo), id ? ne(prPromoters.id, id) : undefined)).limit(1);
  if (igual) return { erro: `O código ${codigo} já é de outra pessoa.` };
  return { nome, whatsapp, email: email || null, pix: pix || null, codigo };
}

/** recrutador válido para receber influencer: existe, é recrutador e não está desligado */
async function recrutadorOk(id: number) {
  const db = await getDb();
  const [r] = await db.select().from(prPromoters).where(eq(prPromoters.id, id)).limit(1);
  return r && r.tipo === 'recrutador' && r.status !== 'desligado' ? r : null;
}

export async function criarPromoter(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const tipo = txt(f, 'tipo') === 'recrutador' ? 'recrutador' : 'influencer';
  const d = await lerDados(f, null);
  if ('erro' in d) return d;
  let recrutadorId: number | null = null;
  if (tipo === 'influencer') {
    recrutadorId = Number(txt(f, 'recrutadorId')) || null;
    if (!recrutadorId || !(await recrutadorOk(recrutadorId))) return { erro: 'Escolha o recrutador (a equipe) deste influencer.' };
  }
  const db = await getDb();
  const [novo] = await db.insert(prPromoters).values({ ...d, tipo, recrutadorId, status: 'ativo', convite: novoTokenSocio(), conviteExpira: new Date(Date.now() + VALIDADE) }).returning({ id: prPromoters.id });
  const email = await enviarEmailAcessoPromoter(novo.id);
  await registrar(admin, 'promoter_criado', { id: novo.id, tipo, codigo: d.codigo, emailAcesso: email });
  atualizar();
  return { ok: `${tipo === 'recrutador' ? 'Recrutador' : 'Influencer'} ${d.nome} criado com o código ${d.codigo}. O link de convite para criar a senha aparece na lista e vale por 7 dias.${fraseAcesso(email, d.nome)}` };
}

export async function editarPromoter(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const [p] = await db.select().from(prPromoters).where(eq(prPromoters.id, id)).limit(1);
  if (!p) return { erro: 'Promoter não encontrado.' };
  const d = await lerDados(f, id);
  if ('erro' in d) return d;
  const status = ['ativo', 'pausado', 'desligado'].includes(txt(f, 'status')) ? txt(f, 'status') : p.status;
  await db.update(prPromoters).set({ ...d, status, atualizadoEm: new Date() }).where(eq(prPromoters.id, id));
  await registrar(admin, 'promoter_editado', { id, codigo: d.codigo, status, codigoAntes: p.codigo !== d.codigo ? p.codigo : undefined });
  atualizar();
  return { ok: status !== p.status ? `Salvo. Agora está ${status}.` : 'Salvo.' };
}

/** troca de equipe: só influencer. O histórico de vendas fica com o recrutador antigo (está gravado em cada pedido). */
export async function trocarEquipe(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const para = Number(txt(f, 'recrutadorId'));
  const db = await getDb();
  const [p] = await db.select().from(prPromoters).where(eq(prPromoters.id, id)).limit(1);
  if (!p || p.tipo !== 'influencer') return { erro: 'Só influencer troca de equipe (recrutador não tem recrutador).' };
  if (p.recrutadorId === para) return { erro: 'Já está nesta equipe.' };
  const r = await recrutadorOk(para);
  if (!r) return { erro: 'Escolha um recrutador ativo ou pausado.' };
  await db.update(prPromoters).set({ recrutadorId: para, atualizadoEm: new Date() }).where(eq(prPromoters.id, id));
  await db.insert(prTrocasEquipe).values({ promoterId: id, deRecrutadorId: p.recrutadorId, paraRecrutadorId: para, adminId: admin.id });
  await registrar(admin, 'promoter_trocou_equipe', { id, de: p.recrutadorId, para });
  atualizar();
  return { ok: `Agora na equipe de ${r.nome}. As vendas de antes continuam com a equipe antiga.` };
}

export async function renovarConvitePromoter(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  await db.update(prPromoters).set({ convite: novoTokenSocio(), conviteExpira: new Date(Date.now() + VALIDADE), atualizadoEm: new Date() }).where(eq(prPromoters.id, id));
  // o link novo também vai por e-mail (o anterior deixou de valer)
  const email = await enviarEmailAcessoPromoter(id);
  await registrar(admin, 'promoter_convite_renovado', { id, emailAcesso: email });
  atualizar();
}

/** reenviar o e-mail de boas-vindas com o acesso (com o convite atual, se ainda vale; sem trocar o link) */
export async function reenviarAcessoPromoter(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const email = await enviarEmailAcessoPromoter(id);
  await registrar(admin, 'promoter_acesso_reenviado', { id, emailAcesso: email });
  redirect(`/painel/promoters/gestao?ver=${id}&acesso=${email}#promoter`);
}

/** pública: o promoter cria a própria senha pelo link de convite (uso único, 7 dias, scrypt) */
export async function definirSenhaPromoter(_: Estado, f: FormData): Promise<Estado> {
  const convite = txt(f, 'convite');
  const senha = String(f.get('senha') ?? '');
  const conf = String(f.get('confirmar') ?? '');
  if (senha.length < 10) return { erro: 'A senha precisa de pelo menos 10 caracteres.' };
  if (senha !== conf) return { erro: 'As duas senhas não são iguais.' };
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(convite)) return { erro: 'Este link expirou ou já foi usado. Peça um novo à Royals.' };
  const db = await getDb();
  const [p] = await db.select().from(prPromoters).where(eq(prPromoters.convite, convite)).limit(1);
  if (!p || p.status === 'desligado' || !p.conviteExpira || p.conviteExpira.getTime() < Date.now()) return { erro: 'Este link expirou ou já foi usado. Peça um novo à Royals.' };
  const senhaHash = await hashSenha(senha);
  const [ok] = await db.update(prPromoters).set({ senhaHash, convite: null, conviteExpira: null, atualizadoEm: new Date() })
    .where(and(eq(prPromoters.id, p.id), eq(prPromoters.convite, convite))).returning({ id: prPromoters.id });
  if (!ok) return { erro: 'Este link expirou ou já foi usado. Peça um novo à Royals.' };
  await db.insert(finHistorico).values({ eventoId: null, adminId: null, acao: 'promoter_senha_definida', detalhe: { id: p.id } as never });
  // fase 2: o link deixou de valer e o promoter ativo já entra no painel dele (pausado vai para a confirmação)
  if (p.status === 'ativo') {
    await gravarSessaoPromoter(p.id, senhaHash);
    redirect('/painel/promoters?bemvindo=1');
  }
  redirect('/painel/promoters/senha-criada');
}

// ——— lista FREE +2 (fase 2): fila por evento, só admin ———
const voltarFila = (eventoId: number, msg: string, tipo: 'ok' | 'erro') =>
  redirect(`/painel/promoters/gestao?aba=free&evento=${eventoId}&${tipo}=${encodeURIComponent(msg)}#fila`);

async function mandarEmail(id: number): Promise<string> {
  try {
    const r = await enviarEmailConvidado(id);
    return r === 'enviado' ? 'E-mail com o QR enviado.' : r === 'salvo' ? 'E-mail com o QR montado (teste local: salvo em .data/emails, nada foi enviado).' : r === 'ja_enviado' ? 'O e-mail já tinha sido enviado.' : 'O envio de e-mail está desligado (TICKETS_EMAIL): mande o QR por outro meio.';
  } catch (e) {
    console.error('[promoters] e-mail do convidado', e instanceof Error ? e.message : e);
    return 'O e-mail falhou: use "Reenviar e-mail".';
  }
}

export async function aprovarConvidadoAcao(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const eventoId = Number(txt(f, 'eventoId'));
  const r = await aprovarConvidado(id, admin.id);
  if (r.erro) voltarFila(eventoId, r.erro, 'erro');
  await registrar(admin, 'convidado_aprovado', { id, eventoId });
  const email = await mandarEmail(id);
  atualizar();
  voltarFila(eventoId, `${r.ok} ${email}`, 'ok');
}

export async function recusarConvidadoAcao(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const eventoId = Number(txt(f, 'eventoId'));
  const r = await recusarConvidado(id, admin.id);
  if (r.ok) await registrar(admin, 'convidado_recusado', { id, eventoId });
  atualizar();
  voltarFila(eventoId, r.ok ?? r.erro ?? '', r.ok ? 'ok' : 'erro');
}

export async function cancelarConvidadoAcao(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const eventoId = Number(txt(f, 'eventoId'));
  const r = await cancelarConvidado(id, admin.id);
  if (r.ok) await registrar(admin, 'convidado_cancelado', { id, eventoId });
  atualizar();
  voltarFila(eventoId, r.ok ?? r.erro ?? '', r.ok ? 'ok' : 'erro');
}

export async function reenviarEmailConvidadoAcao(f: FormData) {
  await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const eventoId = Number(txt(f, 'eventoId'));
  voltarFila(eventoId, await mandarEmail(id), 'ok');
}

// ——— pedidos de cadastro da página pública /promoters (fase 5) ———
// Aprovar = cria o promoter (mesmo fluxo de "criarPromoter": código único, convite de uso único de 7 dias) a partir dos
// dados do pedido e liga o pedido a ele. Uma decisão só: o pedido sai de 'novo' numa instrução condicional.
export async function aprovarCadastro(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const [c] = await db.select().from(schema.prPedidosCadastro).where(eq(schema.prPedidosCadastro.id, id)).limit(1);
  if (!c || c.status !== 'novo') return { erro: 'Este pedido já foi decidido.' };
  const tipo = txt(f, 'tipo') === 'recrutador' ? 'recrutador' : 'influencer';
  const codigo = normalizarCodigo(txt(f, 'codigo'));
  if (!codigo) return { erro: 'Código do link: 3 a 20 letras ou números, sem espaço (ex.: BIA27).' };
  const [igual] = await db.select({ id: prPromoters.id }).from(prPromoters).where(eq(prPromoters.codigo, codigo)).limit(1);
  if (igual) return { erro: `O código ${codigo} já é de outra pessoa.` };
  let recrutadorId: number | null = null;
  if (tipo === 'influencer') {
    recrutadorId = Number(txt(f, 'recrutadorId')) || null;
    if (!recrutadorId || !(await recrutadorOk(recrutadorId))) return { erro: 'Escolha o recrutador (a equipe) deste influencer.' };
  }
  // mesmo e-mail ou WhatsApp de um promoter que não foi desligado: não cria outro cadastro (recuse ou reative o antigo)
  const todos = await db.select({ id: prPromoters.id, email: prPromoters.email, whatsapp: prPromoters.whatsapp, status: prPromoters.status }).from(prPromoters);
  const fim10 = (w: string | null) => (w ?? '').replace(/\D/g, '').slice(-10);
  const repetido = todos.find((p) => p.status !== 'desligado' && ((c.email && p.email?.toLowerCase() === c.email.toLowerCase()) || (c.whatsapp && fim10(p.whatsapp) === fim10(c.whatsapp))));
  if (repetido) return { erro: 'Já existe um promoter com este e-mail ou WhatsApp. Recuse o pedido ou abra o cadastro antigo.' };
  // 1) a decisão: só um "Aprovar" passa (dois cliques ou dois admins = um promoter)
  const [ok] = await db.update(schema.prPedidosCadastro).set({ status: 'aprovado', decididoEm: new Date(), decididoPor: admin.id })
    .where(and(eq(schema.prPedidosCadastro.id, id), eq(schema.prPedidosCadastro.status, 'novo'))).returning({ id: schema.prPedidosCadastro.id });
  if (!ok) return { erro: 'Este pedido já foi decidido.' };
  let novoId: number;
  try {
    const [novo] = await db.insert(prPromoters).values({
      tipo, nome: c.nome.slice(0, 60), whatsapp: c.whatsapp, email: c.email, codigo, recrutadorId, status: 'ativo', origem: 'cadastro_site',
      convite: novoTokenSocio(), conviteExpira: new Date(Date.now() + VALIDADE),
    }).returning({ id: prPromoters.id });
    novoId = novo.id;
  } catch (e) {
    // não criou (código pego ao mesmo tempo, por exemplo): o pedido volta para a fila
    await db.update(schema.prPedidosCadastro).set({ status: 'novo', decididoEm: null, decididoPor: null }).where(eq(schema.prPedidosCadastro.id, id));
    console.error('[promoters] aprovar cadastro', e instanceof Error ? e.message : 'erro');
    return { erro: 'Não deu para criar o promoter agora. Confira o código e tente de novo.' };
  }
  await db.update(schema.prPedidosCadastro).set({ promoterId: novoId }).where(eq(schema.prPedidosCadastro.id, id));
  const email = await enviarEmailAcessoPromoter(novoId);
  await registrar(admin, 'cadastro_aprovado', { pedido: id, promoter: novoId, tipo, codigo, emailAcesso: email });
  atualizar();
  redirect(`/painel/promoters/gestao?aba=todos&ver=${novoId}&aprovado=1#promoter`);
}

export async function recusarCadastro(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const db = await getDb();
  const [ok] = await db.update(schema.prPedidosCadastro).set({ status: 'recusado', decididoEm: new Date(), decididoPor: admin.id })
    .where(and(eq(schema.prPedidosCadastro.id, id), eq(schema.prPedidosCadastro.status, 'novo'))).returning({ id: schema.prPedidosCadastro.id });
  if (ok) await registrar(admin, 'cadastro_recusado', { pedido: id });
  atualizar();
  redirect(`/painel/promoters/gestao?aba=cadastros&${ok ? 'ok=recusado' : 'erro=decidido'}#cadastros`);
}
