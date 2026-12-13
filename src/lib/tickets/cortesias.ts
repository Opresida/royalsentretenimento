// Links de cortesia dos sócios (04/12/2026, pedido do Humberto, Telegram 7752).
// Cada sócio tem um link por evento (/cortesia/<token>). Quem abre preenche nome e e-mail e recebe NA HORA o convite nominal
// com QR: um pedido 'cortesia' (modalidade 'cortesia', valor 0, 1 pessoa) no setor dos convidados do evento, creditado ao
// sócio (tk_pedidos.cortesia_link_id; o rótulo do item é "Cortesia - <sócio>", que já agrupa no quadro Cortesias do
// Financeiro). Não ocupa a lotação de venda, não entra na receita e não conta como venda nem comissão.
// Proteções: 1 cortesia por e-mail por evento (índice único parcial), teto opcional por link (`usados` sobe na mesma
// instrução que confere o teto), no máximo 5 cortesias por IP em 10 minutos e o link só vale até o dia do evento (Manaus).
// 12/12/2026: o link também pode ser um GERADOR do sócio (modo 'gerador', cortesia NÃO nominal para mandar no WhatsApp):
// ver gerador-cortesia.ts. Aqui (modo 'link') o token de um gerador não abre a página nem resgata nada.
import { randomBytes } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { corSetor } from '@/data/tickets';
import { baseSite, moldura, salvarLocal } from '@/lib/promoters/email';
import { carregarEvento, type EventoVenda } from './catalogo';
import { codigoExibido, novoCodigo } from './codigo';
import { emailLigado, enviarEmail } from './email';
import { rodar, trocarStatus } from './estoque';
import { payloadQr, pngQr, tokenIngresso } from './qr';
import { itensAtuais } from './itens-atuais';
import { emailValido, nomeValido } from './validacao';

const { tkCortesiaLinks, tkEventos, tkSetores, tkPedidos } = schema;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const hojeManaus = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date());
export const unico = (e: unknown, nome: string) => {
  const t = `${(e as Error)?.message ?? ''} ${String((e as { cause?: { message?: string } })?.cause?.message ?? '')} ${String((e as { cause?: { constraint?: string } })?.cause?.constraint ?? '')}`;
  return t.includes(nome);
};

export const POR_IP = 5; // cortesias por IP em 10 minutos
/** endereço oficial nos links e no e-mail (o domínio da Royals, não o .vercel.app do SITE_URL) */
export const base = () => process.env.NEXT_PUBLIC_SITE_URL?.trim() || (process.env.NODE_ENV === 'production' ? 'https://royalsentretenimento.com' : baseSite());
export const linkCortesia = (token: string) => `${base()}/cortesia/${token}`;
/** gerador do sócio (só ele usa) */
export const linkGerador = (token: string) => `${base()}/cortesia/gerar/${token}`;
/** página pública do ingresso (o que o sócio manda no WhatsApp): mostra o QR, que vale na portaria */
export const linkIngresso = (codigo: string) => `${base()}/ingresso/${tokenIngresso(codigo)}`;
export const novoToken = () => randomBytes(9).toString('base64url');

export type Situacao = 'ok' | 'desligado' | 'encerrado' | 'esgotado' | 'sem-setor';
export type LinkPublico = { socio: string; situacao: Situacao; evento: EventoVenda };

/** o link para a página pública (sem dado pessoal): evento, sócio e se ainda aceita cortesia */
export async function lerLinkPublico(token: string): Promise<LinkPublico | null> {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) return null;
  const db = await getDb();
  const [l] = await db.select().from(tkCortesiaLinks).where(eq(tkCortesiaLinks.token, token)).limit(1);
  if (!l || l.modo !== 'link') return null;
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, l.eventoId)).limit(1);
  const e = ev ? await carregarEvento(ev.slug) : undefined;
  if (!ev || !e) return null;
  const situacao: Situacao = !l.ativo ? 'desligado'
    : (ev.data && ev.data < hojeManaus()) ? 'encerrado'
      : (l.limite != null && l.usados >= l.limite) ? 'esgotado'
        : !ev.setorConvidadosId ? 'sem-setor' : 'ok';
  return { socio: l.socio, situacao, evento: e };
}

export type Resgate = { erro?: string; ok?: { nome: string; email: string; codigo: string; envio: string } };

/** a pessoa preencheu o link: cria a cortesia nominal e manda o convite com o QR por e-mail */
export async function resgatarCortesia(token: string, nomeBruto: string, emailBruto: string, ip: string | null): Promise<Resgate> {
  const nome = String(nomeBruto ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const email = String(emailBruto ?? '').trim().toLowerCase();
  if (!nomeValido(nome)) return { erro: 'Escreva seu nome e sobrenome.' };
  if (!emailValido(email)) return { erro: 'Confira o seu e-mail.' };
  const db = await getDb();
  const [l] = await db.select().from(tkCortesiaLinks).where(eq(tkCortesiaLinks.token, token)).limit(1);
  if (!l || l.modo !== 'link') return { erro: 'Link de cortesia inválido.' };
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, l.eventoId)).limit(1);
  if (!ev) return { erro: 'Evento não encontrado.' };
  if (!l.ativo) return { erro: 'Este link de cortesia foi desligado.' };
  if (ev.data && ev.data < hojeManaus()) return { erro: 'Este evento já aconteceu. O link não vale mais.' };
  if (!ev.setorConvidadosId) return { erro: 'As cortesias deste evento ainda não foram abertas.' };
  const [setor] = await db.select().from(tkSetores).where(and(eq(tkSetores.id, ev.setorConvidadosId), eq(tkSetores.eventoId, ev.id))).limit(1);
  if (!setor) return { erro: 'As cortesias deste evento ainda não foram abertas.' };

  // o mesmo e-mail não pega duas cortesias no evento (o índice único confere de novo na gravação)
  const [ja] = await rodar(sql`select id from tk_pedidos where evento_id = ${ev.id} and email = ${email} and cortesia_link_id is not null and status = 'cortesia' limit 1`);
  if (ja) return { erro: 'Este e-mail já recebeu um convite para este evento. Procure na caixa de entrada (e no spam).' };
  if (ip) {
    const [n] = await rodar(sql`select count(*)::int as n from tk_pedidos where cortesia_link_id is not null and email <> '' and ip = ${ip} and criado_em > now() - interval '10 minutes'`);
    if (Number(n?.n ?? 0) >= POR_IP) return { erro: 'Muitos convites seguidos deste aparelho. Espere alguns minutos e tente de novo.' };
  }

  // reserva a vaga do link (teto opcional) na mesma instrução que confere o teto
  const [vaga] = await rodar(sql`update tk_cortesia_links set usados = usados + 1, atualizado_em = now()
    where id = ${l.id} and modo = 'link' and ativo and (limite is null or usados < limite) returning id`);
  if (!vaga) return { erro: 'As cortesias deste link acabaram.' };
  const devolver = () => rodar(sql`update tk_cortesia_links set usados = greatest(usados - 1, 0), atualizado_em = now() where id = ${l.id}`);

  const item = { produto: 'cortesia-socio', nome: `Cortesia - ${l.socio}`, qtd: 1, preco: 0, pessoas: 1, subtotal: 0, cobrado: 0, naPorta: 0, setor: setor.nome.toUpperCase(), setorId: setor.id, setorCor: setor.cor ?? null };
  let pedido: { id: number; codigo: string } | null = null;
  try {
    for (let t = 0; t < 4 && !pedido; t++) {
      const codigo = novoCodigo();
      try {
        const [r] = await rodar(sql`
          insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
                                  nome, cpf, email, telefone, expira_em, aceite_em, pago_em, teste, ip, cortesia_link_id)
          values (${codigo}, ${ev.id}, 'cortesia', ${JSON.stringify([item])}::jsonb, 1, 'cortesia', 'cortesia', 0, 0, 0,
                  ${nome}, '', ${email}, '', now(), now(), now(), false, ${ip}, ${l.id}::int)
          returning id`);
        pedido = { id: Number(r.id), codigo };
      } catch (e) {
        if (unico(e, 'tk_pedidos_cortesia_email')) { await devolver(); return { erro: 'Este e-mail já recebeu um convite para este evento. Procure na caixa de entrada (e no spam).' }; }
        if (!unico(e, 'tk_pedidos_codigo')) throw e; // código repetido (raríssimo): sorteia outro
      }
    }
    if (!pedido) throw new Error('não gerou o código do convite');
  } catch (e) {
    await devolver();
    throw e;
  }
  let envio = 'erro';
  try { envio = await enviarEmailCortesia(pedido.id); } catch (e) { console.error('[cortesia] e-mail', pedido.id, e instanceof Error ? e.message : e); }
  return { ok: { nome, email, codigo: pedido.codigo, envio } };
}

type DadosEmail = { nome: string; socio: string; codigo: string; setor: string; setorCor: string | null; evento: EventoVenda };

/** convite nominal: arte do evento, quem convidou, data, local, line-up, setor, código e o QR (cid:qr-ingresso) */
export function montarEmailCortesia(d: DadosEmail) {
  const e = d.evento;
  const [a, m, dia] = (e.data || '--').split('-');
  const data = e.data ? `${e.diaSemana}, ${dia}/${m}/${a}` : '';
  const onde = [e.local, e.endereco, e.cidade].filter(Boolean).join(' · ');
  const cor = corSetor(d.setor, d.setorCor);
  const og = e.og ? (e.og.startsWith('http') ? e.og : `${base()}${e.og}`) : null;
  const line = e.lineup.map((g) => `<span style="color:#A8A59D">${esc(g.grupo)}:</span> ${esc(g.nomes.join(' · '))}`).join('<br>');
  const primeiro = esc(d.nome.split(' ')[0]);
  const corpo = `
${og ? `<tr><td style="padding:12px 0 0"><img src="${esc(og)}" width="560" alt="${esc(e.nome)}" style="display:block;width:100%;height:auto;border:0"></td></tr>` : ''}
<tr><td style="padding:22px 28px 0;color:#F2EEE4;font-size:26px;font-weight:bold;line-height:1.2">${primeiro}, você é convidado especial de ${esc(d.socio)}</td></tr>
<tr><td style="padding:14px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.6">Sua entrada na <b style="color:#F2EEE4">${esc(e.nome)}</b> é cortesia. É só apresentar o QR abaixo na chegada.</td></tr>
<tr><td style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #3A3833"><tr><td style="padding:14px 16px;color:#F2EEE4;font-size:15px;line-height:1.7">
<b>${esc(data)}</b>${e.abertura ? `, ${esc(e.abertura)}` : ''}<br>${esc(onde)}${line ? `<br>${line}` : ''}
</td></tr></table></td></tr>
<tr><td style="padding:18px 28px 0"><div style="border:1px solid #3A3833;padding:16px;text-align:center">
<div style="margin-bottom:12px"><span style="display:inline-block;background:${cor.cor};color:${cor.texto};font-weight:bold;letter-spacing:3px;font-size:20px;padding:8px 16px">${esc(d.setor.toUpperCase())}</span> <span style="display:inline-block;background:#BB9E38;color:#050505;font-weight:bold;letter-spacing:2px;font-size:12px;padding:4px 8px;vertical-align:middle">CORTESIA</span></div>
<div style="color:#A8A59D;font-size:11px;letter-spacing:3px">CONVIDADO</div>
<div style="color:#F2EEE4;font-size:18px;font-weight:bold;margin-top:4px">${esc(d.nome)}</div>
<div style="color:#A8A59D;font-size:11px;letter-spacing:3px;margin-top:12px">CÓDIGO</div>
<div style="color:#F2EEE4;font-size:28px;font-weight:bold;letter-spacing:4px;margin-top:4px">${codigoExibido(d.codigo)}</div>
<div style="margin-top:14px"><img src="cid:qr-ingresso" width="240" height="240" alt="QR de entrada" style="display:block;margin:0 auto;width:240px;height:240px;background:#fff;padding:8px"></div>
<div style="color:#A8A59D;font-size:13px;margin-top:10px;line-height:1.5">Mostre este QR (ou o código) e um documento com foto na entrada. Ele é pessoal e vale para 1 pessoa, no setor ${esc(d.setor.toUpperCase())}.</div></div></td></tr>
<tr><td style="padding:16px 28px 0;color:#7D7A72;font-size:13px;line-height:1.5">Convite pessoal e intransferível. Vale só nesta data.</td></tr>`;
  const html = moldura('ROYALS ENTRETENIMENTO · CONVITE ESPECIAL', corpo);
  const texto = `${d.nome.split(' ')[0]}, você é convidado especial de ${d.socio}.\n\n${e.nome} · ${data}${e.abertura ? `, ${e.abertura}` : ''}\n${onde}\n\n`
    + `${d.setor.toUpperCase()} · CORTESIA\n${d.nome}\nCódigo: ${codigoExibido(d.codigo)}\nMostre o QR (ou o código) e um documento com foto na entrada. Vale para 1 pessoa.\n`;
  return { assunto: `${d.nome.split(' ')[0]}, seu convite · ${e.nome}${dia ? ` ${dia}/${m}` : ''}`, html, texto };
}

/** manda (ou, em teste local com o envio desligado, salva em .data/emails) o convite. Um envio por pedido. */
export async function enviarEmailCortesia(pedidoId: number): Promise<'enviado' | 'salvo' | 'desligado' | 'ja_enviado'> {
  const db = await getDb();
  const [p] = await db.select().from(tkPedidos).where(eq(tkPedidos.id, pedidoId)).limit(1);
  if (!p || p.status !== 'cortesia' || !p.cortesiaLinkId || !p.email) return 'desligado'; // as do gerador não têm e-mail
  const [l] = await db.select().from(tkCortesiaLinks).where(eq(tkCortesiaLinks.id, p.cortesiaLinkId)).limit(1);
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, p.eventoId)).limit(1);
  const e = ev ? await carregarEvento(ev.slug) : undefined;
  if (!l || !e) return 'desligado';
  const item = (await itensAtuais(p.eventoId, p.itens as { setor?: string; setorId?: number | null; setorCor?: string | null }[]))[0] ?? {};
  const msg = montarEmailCortesia({ nome: p.nome, socio: l.socio, codigo: p.codigo, setor: item.setor ?? 'CORTESIA', setorCor: item.setorCor ?? null, evento: e });
  if (!emailLigado()) {
    const png = await pngQr(payloadQr(p.codigo), 480);
    const arq = await salvarLocal(`cortesia-${p.id}`, msg.html.replace('cid:qr-ingresso', `data:image/png;base64,${png.toString('base64')}`));
    return arq ? 'salvo' : 'desligado';
  }
  // marca antes de enviar: dois envios ao mesmo tempo não mandam dois e-mails
  const [marcado] = await rodar(sql`update tk_pedidos set email_enviado_em = now() where id = ${p.id} and email_enviado_em is null returning id`);
  if (!marcado) return 'ja_enviado';
  try {
    await enviarEmail(p.email, { ...msg, qr: payloadQr(p.codigo), de: 'Royals Entretenimento' });
    return 'enviado';
  } catch (err) {
    await rodar(sql`update tk_pedidos set email_enviado_em = null where id = ${p.id}`);
    throw err;
  }
}

// ——— painel (admin) ———

export type LinhaCortesia = { id: number; codigo: string; nome: string; email: string; para: string | null; ingresso: string; criadoEm: Date; entrou: boolean; status: string; emailEnviado: boolean };
export type LinkPainel = { id: number; socio: string; modo: 'link' | 'gerador'; token: string; url: string; ativo: boolean; limite: number | null; usados: number; cortesias: LinhaCortesia[] };

/** links do evento com as cortesias de cada um (dados pessoais só aqui, no admin) */
export async function linksDoEvento(eventoId: number): Promise<LinkPainel[]> {
  const db = await getDb();
  const links = await db.select().from(tkCortesiaLinks).where(eq(tkCortesiaLinks.eventoId, eventoId)).orderBy(asc(tkCortesiaLinks.id));
  const pedidos = await rodar(sql`select id, codigo, nome, email, cortesia_para, criado_em, entraram, status, email_enviado_em, cortesia_link_id
    from tk_pedidos where evento_id = ${eventoId} and cortesia_link_id is not null order by id desc`);
  return links.map((l) => ({
    id: l.id, socio: l.socio, modo: l.modo === 'gerador' ? 'gerador' : 'link', token: l.token, url: l.modo === 'gerador' ? linkGerador(l.token) : linkCortesia(l.token),
    ativo: l.ativo, limite: l.limite, usados: l.usados,
    cortesias: pedidos.filter((p) => Number(p.cortesia_link_id) === l.id).map((p) => ({
      id: Number(p.id), codigo: String(p.codigo), nome: String(p.nome), email: String(p.email), para: p.cortesia_para ? String(p.cortesia_para) : null,
      ingresso: linkIngresso(String(p.codigo)), criadoEm: new Date(String(p.criado_em)),
      entrou: Number(p.entraram) > 0, status: String(p.status), emailEnviado: p.email_enviado_em != null,
    })),
  }));
}

export async function criarLink(eventoId: number, socio: string, limite: number | null, modo: 'link' | 'gerador' = 'link') {
  const db = await getDb();
  // o gerador abre a emissão direta de QR: token de 192 bits (32 caracteres); o link do convidado segue com 72 bits
  const token = modo === 'gerador' ? randomBytes(24).toString('base64url') : novoToken();
  const [l] = await db.insert(tkCortesiaLinks).values({ eventoId, socio, limite, token, modo }).returning();
  return l;
}

export async function salvarLink(id: number, d: { socio: string; limite: number | null; ativo: boolean }) {
  const db = await getDb();
  await db.update(tkCortesiaLinks).set({ ...d, atualizadoEm: new Date() }).where(eq(tkCortesiaLinks.id, id));
}

/** admin: desfaz uma cortesia (o QR deixa de valer na portaria e a vaga volta para o link) */
export async function cancelarCortesia(pedidoId: number): Promise<boolean> {
  const [p] = await rodar(sql`select cortesia_link_id from tk_pedidos where id = ${pedidoId} and status = 'cortesia' and cortesia_link_id is not null`);
  if (!p) return false;
  const ok = await trocarStatus(pedidoId, ['cortesia'], 'cancelado', 'Cortesia cancelada pela Royals');
  if (ok) await rodar(sql`update tk_cortesia_links set usados = greatest(usados - 1, 0), atualizado_em = now() where id = ${Number(p.cortesia_link_id)}`);
  return ok;
}
