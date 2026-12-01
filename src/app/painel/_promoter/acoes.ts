'use server';
// Ações da ÁREA DO PROMOTER (fase 2). Públicas (sem sessão): entrar, esqueci a senha, redefinir e o cadastro pelo link de
// convite do recrutador. Todas as outras chamam exigirPromoter() no topo e só mexem no que é DO promoter da sessão
// (o id nunca vem do formulário para dizer "quem sou eu"). Dados pessoais nunca vão para log.
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, ne, or, sql } from 'drizzle-orm';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getDb, schema } from '@/db';
import { conferirSenha, hashSenha } from '@/lib/financeiro/auth';
import { apagarSessaoPromoter, exigirPromoter, gravarSessaoPromoter } from '@/lib/promoters/auth';
import { eventosDoPromoter } from '@/lib/promoters/area';
import { pedirConvidado, tirarConvidado } from '@/lib/promoters/convidados';
import { enviarEmailAcessoPromoter, enviarEmailRedefinir } from '@/lib/promoters/email';
import { normalizarCodigo } from '@/lib/promoters/promoters';
import { limite } from '@/lib/tickets/portaria';

const { prPromoters, prAvisos, finHistorico } = schema;
export type Estado = { erro?: string; ok?: string } | null;

const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const ip = async () => (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
const freio = () => new Promise((r) => setTimeout(r, 700));
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const digitos = (v: string) => v.replace(/\D/g, '');
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 120;
const MIN_SENHA = 10;

// tentativas ERRADAS de login por IP (por instância do servidor). Conta só as falhas: vários promoters na mesma rede
// (o Wi-Fi do evento) entrando certo não se bloqueiam; 10 erros em 10 minutos travam aquele IP por um tempo.
const FALHAS_MAX = 10, FALHAS_JANELA = 10 * 60000;
const falhas = new Map<string, number[]>();
const recentes = (k: string) => (falhas.get(k) ?? []).filter((t) => Date.now() - t < FALHAS_JANELA);
const bloqueado = (k: string) => recentes(k).length >= FALHAS_MAX;
function falhou(k: string) {
  if (falhas.size > 5000) falhas.clear();
  falhas.set(k, [...recentes(k), Date.now()]);
}

/** candidatos pelo identificador: e-mail (igual) ou celular (últimos 10 dígitos; a senha desempata) */
async function candidatos(identificador: string) {
  const db = await getDb();
  const id = identificador.trim().toLowerCase();
  if (id.includes('@')) return emailOk(id) ? db.select().from(prPromoters).where(eq(prPromoters.email, id)).limit(5) : [];
  const d = digitos(id);
  if (d.length < 10 || d.length > 13) return [];
  return db.select().from(prPromoters).where(sql`right(regexp_replace(coalesce(${prPromoters.whatsapp}, ''), '\\D', '', 'g'), 10) = ${d.slice(-10)}`).limit(5);
}

// ——— login ———
export async function entrarPromoter(_: Estado, f: FormData): Promise<Estado> {
  const quem = txt(f, 'identificador');
  const senha = String(f.get('senha') ?? '');
  const chave = `pr-login:${await ip()}`;
  if (bloqueado(chave)) { await freio(); return { erro: 'Muitas tentativas erradas. Espere alguns minutos e tente de novo.' }; }
  if (!quem || !senha) return { erro: 'Preencha o celular (ou e-mail) e a senha.' };
  let achado: Awaited<ReturnType<typeof candidatos>>[number] | null = null;
  for (const c of await candidatos(quem)) {
    if (c.senhaHash && (await conferirSenha(senha, c.senhaHash))) { achado = c; break; }
  }
  if (!achado) { falhou(chave); await freio(); return { erro: 'Celular/e-mail ou senha incorretos.' }; }
  // status só aparece para quem acertou a senha (não revela quem tem cadastro)
  if (achado.status === 'pausado') return { erro: 'Seu acesso está pausado. Fale com a Royals.' };
  if (achado.status !== 'ativo') return { erro: 'Seu acesso ao programa foi encerrado. Fale com a Royals.' };
  await gravarSessaoPromoter(achado.id, achado.senhaHash!);
  redirect('/painel/promoters');
}

export async function sairPromoter() {
  await apagarSessaoPromoter();
  redirect('/painel/promoters/entrar');
}

// ——— esqueci a senha (link de uso único por e-mail, 1 hora) ———
const RESPOSTA_ESQUECI = 'Se o cadastro existir e tiver e-mail, mandamos um link para criar a nova senha. Ele vale por 1 hora. Não chegou? Fale com a Royals.';

export async function esqueciSenha(_: Estado, f: FormData): Promise<Estado> {
  const quem = txt(f, 'identificador');
  if (!quem) return { erro: 'Escreva o celular ou o e-mail do cadastro.' };
  await freio();
  if (limite(`pr-esqueci:${await ip()}`, 5, 15 * 60000)) return { erro: 'Muitos pedidos. Espere alguns minutos.' };
  const lista = (await candidatos(quem)).filter((c) => c.status === 'ativo' && c.email);
  // com o mesmo celular em mais de um cadastro, não dá para saber qual: só vale um resultado
  if (lista.length === 1) {
    const c = lista[0];
    const token = randomBytes(24).toString('base64url');
    const db = await getDb();
    await db.update(prPromoters).set({ redefinirHash: sha(token), redefinirExpira: new Date(Date.now() + 60 * 60000), atualizadoEm: new Date() }).where(eq(prPromoters.id, c.id));
    await db.insert(finHistorico).values({ eventoId: null, adminId: null, acao: 'promoter_pediu_nova_senha', detalhe: { id: c.id } as never });
    try { await enviarEmailRedefinir(c.email!, c.nome, token); } catch (e) { console.error('[promoters] e-mail de senha', e instanceof Error ? e.message : e); }
  }
  return { ok: RESPOSTA_ESQUECI };
}

export async function redefinirSenha(_: Estado, f: FormData): Promise<Estado> {
  const token = txt(f, 'token');
  const senha = String(f.get('senha') ?? '');
  if (senha.length < MIN_SENHA) return { erro: `A senha precisa de pelo menos ${MIN_SENHA} caracteres.` };
  if (senha !== String(f.get('confirmar') ?? '')) return { erro: 'As duas senhas não são iguais.' };
  const invalido = { erro: 'Este link expirou ou já foi usado. Peça outro em "Esqueci a senha".' };
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return invalido;
  const db = await getDb();
  const novo = await hashSenha(senha);
  // uso único e atômico: só troca se o hash ainda está lá e não venceu (o 2º clique não acha nada)
  const [p] = await db.update(prPromoters).set({ senhaHash: novo, redefinirHash: null, redefinirExpira: null, convite: null, conviteExpira: null, atualizadoEm: new Date() })
    .where(and(eq(prPromoters.redefinirHash, sha(token)), gt(prPromoters.redefinirExpira, new Date()), eq(prPromoters.status, 'ativo'))).returning({ id: prPromoters.id });
  if (!p) return invalido;
  await db.insert(finHistorico).values({ eventoId: null, adminId: null, acao: 'promoter_redefiniu_senha', detalhe: { id: p.id } as never });
  // a senha mudou: as sessões antigas caem (a versão da sessão vem do hash da senha)
  await apagarSessaoPromoter();
  redirect('/painel/promoters/entrar?senha=nova');
}

// ——— cadastro pelo link de convite do RECRUTADOR ———
export async function cadastrarPelaEquipe(_: Estado, f: FormData): Promise<Estado> {
  const token = txt(f, 'token');
  if (limite(`pr-cadastro:${await ip()}`, 6, 10 * 60000)) { await freio(); return { erro: 'Muitas tentativas. Espere alguns minutos.' }; }
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return { erro: 'Este link de convite não vale mais. Peça um novo ao seu recrutador.' };
  const db = await getDb();
  const [rec] = await db.select().from(prPromoters).where(eq(prPromoters.conviteEquipe, token)).limit(1);
  if (!rec || rec.tipo !== 'recrutador' || rec.status !== 'ativo') return { erro: 'Este link de convite não vale mais. Peça um novo ao seu recrutador.' };
  const nome = txt(f, 'nome').replace(/\s+/g, ' ');
  const whatsapp = digitos(txt(f, 'whatsapp'));
  const email = txt(f, 'email').toLowerCase();
  const codigo = normalizarCodigo(txt(f, 'codigo'));
  const senha = String(f.get('senha') ?? '');
  if (nome.length < 5 || nome.length > 60 || nome.split(' ').length < 2) return { erro: 'Escreva nome e sobrenome (até 60 letras).' };
  if (whatsapp.length < 10 || whatsapp.length > 13) return { erro: 'WhatsApp com DDD (só números).' };
  if (!emailOk(email)) return { erro: 'E-mail inválido.' };
  if (!codigo) return { erro: 'Código do link: 3 a 20 letras ou números, sem espaço (ex.: BIA27).' };
  if (senha.length < MIN_SENHA) return { erro: `A senha precisa de pelo menos ${MIN_SENHA} caracteres.` };
  if (senha !== String(f.get('confirmar') ?? '')) return { erro: 'As duas senhas não são iguais.' };
  const [codigoUsado] = await db.select({ id: prPromoters.id }).from(prPromoters).where(eq(prPromoters.codigo, codigo)).limit(1);
  if (codigoUsado) return { erro: `O código ${codigo} já é de outra pessoa. Escolha outro.` };
  const [jaTem] = await db.select({ id: prPromoters.id }).from(prPromoters)
    .where(and(ne(prPromoters.status, 'desligado'), or(eq(prPromoters.email, email), sql`right(regexp_replace(coalesce(${prPromoters.whatsapp}, ''), '\\D', '', 'g'), 10) = ${whatsapp.slice(-10)}`))).limit(1);
  if (jaTem) return { erro: 'Já existe um cadastro com este e-mail ou WhatsApp. Entre pelo login ou fale com a Royals.' };
  const senhaHash = await hashSenha(senha);
  let novo: { id: number } | undefined;
  try {
    [novo] = await db.insert(prPromoters).values({
      tipo: 'influencer', nome, whatsapp, email, codigo, recrutadorId: rec.id, status: 'ativo', senhaHash, origem: 'link_recrutador', origemRecrutadorId: rec.id,
    }).returning({ id: prPromoters.id });
  } catch (e) {
    if (String((e as Error)?.message ?? '').includes('pr_promoters_codigo') || String((e as { cause?: { message?: string } })?.cause?.message ?? '').includes('pr_promoters_codigo')) return { erro: `O código ${codigo} já é de outra pessoa. Escolha outro.` };
    throw e;
  }
  const emailAcesso = await enviarEmailAcessoPromoter(novo.id);
  await db.insert(finHistorico).values({ eventoId: null, adminId: null, acao: 'promoter_cadastro_link_recrutador', detalhe: { id: novo.id, recrutador: rec.id, codigo, emailAcesso } as never });
  await gravarSessaoPromoter(novo.id, senhaHash);
  redirect('/painel/promoters?bemvindo=1');
}

// ——— ações de quem está logado ———
export async function novoLinkEquipe() {
  const p = await exigirPromoter();
  if (p.tipo !== 'recrutador') redirect('/painel/promoters');
  const db = await getDb();
  await db.update(prPromoters).set({ conviteEquipe: randomBytes(16).toString('base64url'), atualizadoEm: new Date() }).where(eq(prPromoters.id, p.id));
  revalidatePath('/painel/promoters', 'layout');
  redirect('/painel/promoters/equipe?link=novo');
}

export async function pedirConvidadoAcao(_: Estado, f: FormData): Promise<Estado> {
  const p = await exigirPromoter();
  const eventoId = Number(txt(f, 'eventoId'));
  // só eventos ATIVOS que este promoter enxerga (não dá para pedir convidado em evento de outro programa)
  const ev = (await eventosDoPromoter(p)).find((e) => e.id === eventoId && e.ativo);
  if (!ev) return { erro: 'A lista deste evento não está aberta.' };
  const r = await pedirConvidado(p.id, eventoId, txt(f, 'nome'), txt(f, 'email'));
  if (r.ok) revalidatePath('/painel/promoters/convidados');
  return r;
}

export async function tirarConvidadoAcao(f: FormData) {
  const p = await exigirPromoter();
  await tirarConvidado(p.id, Number(txt(f, 'id')));
  revalidatePath('/painel/promoters/convidados');
}

export async function marcarAvisoLido(f: FormData) {
  const p = await exigirPromoter();
  const db = await getDb();
  // só o aviso DELE (o id vem do formulário, o dono vem da sessão)
  await db.update(prAvisos).set({ lidoEm: new Date() }).where(and(eq(prAvisos.id, Number(txt(f, 'id'))), eq(prAvisos.promoterId, p.id)));
  revalidatePath('/painel/promoters', 'layout');
}

