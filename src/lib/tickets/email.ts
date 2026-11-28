// E-mail de confirmação da compra (Royals Tickets). Envio pela caixa da Royals na Umbler (SMTP autenticado).
// Ligado só com TICKETS_EMAIL=1 + TICKETS_SMTP_* na Vercel. Desligado, a confirmação fica na página do pedido.
// Cada pedido recebe no máximo um e-mail (email_enviado_em marcado antes de enviar).
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { eventoTicket } from '@/data/tickets';
import { codigoExibido } from './codigo';
import { brl } from './validacao';
import type { ItemPedido } from './pedidos';

const { tkPedidos, tkEventos } = schema;

export const emailLigado = () => process.env.TICKETS_EMAIL === '1' && !!process.env.TICKETS_SMTP_USER && !!process.env.TICKETS_SMTP_PASS;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function montarEmail(d: {
  nome: string; codigo: string; itens: ItemPedido[]; valorCobrado: number; valorNaPorta: number; total: number; metodo: string; link: string; slug: string;
}) {
  const e = eventoTicket(d.slug)!;
  const [a, m, dia] = e.data.split('-');
  const data = `${e.diaSemana}, ${dia}/${m}/${a}`;
  const linhas = d.itens.map((i) => `<tr><td style="padding:6px 0;color:#F2EEE4">${i.qtd}× ${esc(i.nome)}</td><td style="padding:6px 0;text-align:right;color:#F2EEE4">${brl(i.subtotal)}</td></tr>`).join('');
  const porta = d.valorNaPorta > 0
    ? `<tr><td style="padding:6px 0;color:#E58A4C"><b>A pagar na entrada</b></td><td style="padding:6px 0;text-align:right;color:#E58A4C"><b>${brl(d.valorNaPorta)}</b></td></tr>`
    : '';
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#050505;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050505"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#0E0D0B;border-top:2px solid #BB9E38">
<tr><td style="padding:28px 28px 8px;color:#BB9E38;font-size:12px;letter-spacing:4px;font-weight:bold">ROYALS TICKETS · PEDIDO CONFIRMADO</td></tr>
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:26px;font-weight:bold">${esc(e.nome)}</td></tr>
<tr><td style="padding:6px 28px 0;color:#C9C4B8;font-size:15px">${data}, ${esc(e.abertura)}<br>${esc(e.local)} · ${esc(e.endereco)} · ${esc(e.cidade)}</td></tr>
<tr><td style="padding:22px 28px 0;color:#C9C4B8;font-size:15px">Olá, ${esc(d.nome.split(' ')[0])}. Seu pagamento foi aprovado.</td></tr>
<tr><td style="padding:18px 28px 0"><div style="border:1px solid #3A3833;padding:14px 16px;text-align:center">
<div style="color:#A8A59D;font-size:11px;letter-spacing:3px">CÓDIGO DO PEDIDO</div>
<div style="color:#F2EEE4;font-size:30px;font-weight:bold;letter-spacing:4px;margin-top:6px">${codigoExibido(d.codigo)}</div>
<div style="color:#A8A59D;font-size:13px;margin-top:6px">Apresente este código e um documento com foto na entrada.</div></div></td></tr>
<tr><td style="padding:18px 28px 0"><table role="presentation" width="100%" style="font-size:15px">${linhas}
<tr><td style="padding:10px 0 6px;border-top:1px solid #2E2C27;color:#F2EEE4">Total do pedido</td><td style="padding:10px 0 6px;border-top:1px solid #2E2C27;text-align:right;color:#F2EEE4">${brl(d.total)}</td></tr>
<tr><td style="padding:6px 0;color:#F2EEE4">Pago agora (${d.metodo === 'pix' ? 'Pix' : 'cartão'})</td><td style="padding:6px 0;text-align:right;color:#F2EEE4">${brl(d.valorCobrado)}</td></tr>${porta}</table></td></tr>
${d.valorNaPorta > 0 ? `<tr><td style="padding:8px 28px 0;color:#C9C4B8;font-size:14px">Você reservou pagando 50%. O restante, ${brl(d.valorNaPorta)}, é pago na entrada do evento, com o código do pedido.</td></tr>` : ''}
<tr><td style="padding:22px 28px 0"><a href="${d.link}" style="display:inline-block;background:#BB9E38;color:#050505;text-decoration:none;font-weight:bold;padding:12px 20px;font-size:14px;letter-spacing:1px">VER MEU PEDIDO</a></td></tr>
<tr><td style="padding:26px 28px 28px;color:#7D7A72;font-size:12px;line-height:1.5">Royals Entretenimento · royalsentretenimento.com<br>Termos de compra e arrependimento: royalsentretenimento.com/termos</td></tr>
</table></td></tr></table></body></html>`;
  const texto = `Royals Tickets · pedido confirmado\n${e.nome} · ${data}, ${e.abertura}\n${e.local} · ${e.endereco} · ${e.cidade}\n\nCódigo do pedido: ${codigoExibido(d.codigo)}\n`
    + d.itens.map((i) => `${i.qtd}x ${i.nome}: ${brl(i.subtotal)}`).join('\n')
    + `\nTotal: ${brl(d.total)}\nPago agora: ${brl(d.valorCobrado)}${d.valorNaPorta ? `\nA pagar na entrada: ${brl(d.valorNaPorta)}` : ''}\n\nApresente o código e um documento com foto na entrada.\n${d.link}\n`;
  return { assunto: `Pedido ${codigoExibido(d.codigo)} confirmado · ${e.nome} ${dia}/${m}`, html, texto };
}

export async function enviarEmail(para: string, msg: { assunto: string; html: string; texto: string }) {
  const nodemailer = await import('nodemailer');
  const t = nodemailer.createTransport({
    host: process.env.TICKETS_SMTP_HOST || 'smtp.umbler.com',
    port: Number(process.env.TICKETS_SMTP_PORT || 587),
    secure: Number(process.env.TICKETS_SMTP_PORT || 587) === 465,
    auth: { user: process.env.TICKETS_SMTP_USER, pass: process.env.TICKETS_SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  return t.sendMail({ from: `Royals Tickets <${process.env.TICKETS_SMTP_USER}>`, to: para, subject: msg.assunto, html: msg.html, text: msg.texto });
}

export async function enviarConfirmacao(pedidoId: number) {
  if (!emailLigado()) return 'desligado';
  const db = await getDb();
  // marca antes de enviar: dois avisos ao mesmo tempo não mandam dois e-mails
  const [p] = await db.update(tkPedidos).set({ emailEnviadoEm: new Date() })
    .where(and(eq(tkPedidos.id, pedidoId), eq(tkPedidos.status, 'pago'), isNull(tkPedidos.emailEnviadoEm))).returning();
  if (!p) return 'ja_enviado';
  const [ev] = await db.select({ slug: tkEventos.slug }).from(tkEventos).where(eq(tkEventos.id, p.eventoId)).limit(1);
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://royalsentretenimento.com';
  const msg = montarEmail({ nome: p.nome, codigo: p.codigo, itens: p.itens as ItemPedido[], valorCobrado: p.valorCobrado, valorNaPorta: p.valorNaPorta, total: p.total, metodo: p.metodo, link: `${base}/${ev.slug}/pedido/${p.codigo}`, slug: ev.slug });
  try {
    await enviarEmail(p.email, msg);
    return 'enviado';
  } catch (e) {
    await db.update(tkPedidos).set({ emailEnviadoEm: null }).where(eq(tkPedidos.id, pedidoId));
    throw e;
  }
}
