// E-mails do programa de promoters (fase 2): convite free +2 aprovado (com o QR da portaria) e "esqueci a senha".
// Mesmo SMTP da Royals Tickets (caixa da Royals na Umbler), ligado só com TICKETS_EMAIL=1.
// Desligado e FORA de produção, o e-mail é salvo em .data/emails/ (caixa de saída local, fora do git) para conferência:
// nada sai para cliente real nos testes.
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { corSetor } from '@/data/tickets';
import { carregarEvento } from '@/lib/tickets/catalogo';
import { codigoExibido } from '@/lib/tickets/codigo';
import { emailLigado, enviarEmail } from '@/lib/tickets/email';
import { payloadQr, pngQr } from '@/lib/tickets/qr';
import { itensAtuais } from '@/lib/tickets/itens-atuais';
import { SITE_URL } from '@/lib/site';

const { prConvidados, tkPedidos, tkEventos, prPromoters, tkSetores } = schema;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** endereço do site para links em e-mail: NUNCA o Host da requisição (evita link de redefinição apontando para outro domínio) */
export const baseSite = () => process.env.NEXT_PUBLIC_SITE_URL?.trim() || (process.env.NODE_ENV === 'production' ? SITE_URL : 'http://localhost:3500');

/** caixa de saída local (só fora de produção, com o envio desligado): grava o HTML para conferência */
export async function salvarLocal(nome: string, html: string) {
  if (process.env.NODE_ENV === 'production') return null;
  const path = await import('node:path');
  const fs = await import('node:fs/promises');
  const dir = path.join(process.cwd(), '.data', 'emails');
  await fs.mkdir(dir, { recursive: true });
  const arq = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}-${nome.replace(/[^a-z0-9-]/gi, '')}.html`);
  await fs.writeFile(arq, html, 'utf8');
  return arq;
}

export const moldura = (rotulo: string, corpo: string) => `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#050505;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050505"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#0E0D0B;border-top:2px solid #BB9E38">
<tr><td style="padding:28px 28px 8px;color:#BB9E38;font-size:12px;letter-spacing:4px;font-weight:bold">${rotulo}</td></tr>
${corpo}
<tr><td style="padding:26px 28px 28px;color:#7D7A72;font-size:12px;line-height:1.5">Royals Entretenimento · royalsentretenimento.com</td></tr>
</table></td></tr></table></body></html>`;

export type DadosEmailConvidado = {
  convidado: string; promoter: string; codigo: string; setor: string; setorCor: string | null;
  evento: { nome: string; data: string; diaSemana: string; abertura: string; local: string; endereco: string; cidade: string };
};

/** e-mail do convidado aprovado: dados do evento, setor e o QR (imagem anexada, cid:qr-ingresso) */
export function montarEmailConvidado(d: DadosEmailConvidado) {
  const [a, m, dia] = (d.evento.data || '--').split('-');
  const data = d.evento.data ? `${d.evento.diaSemana}, ${dia}/${m}/${a}` : '';
  const onde = [d.evento.local, d.evento.endereco, d.evento.cidade].filter(Boolean).join(' · ');
  const cor = corSetor(d.setor, d.setorCor);
  const corpo = `
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:26px;font-weight:bold">${esc(d.evento.nome)}</td></tr>
<tr><td style="padding:6px 28px 0;color:#C9C4B8;font-size:15px">${esc(data)}${d.evento.abertura ? `, ${esc(d.evento.abertura)}` : ''}<br>${esc(onde)}</td></tr>
<tr><td style="padding:22px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.5">Olá, ${esc(d.convidado.split(' ')[0])}. Você está na lista de convidados de <b style="color:#F2EEE4">${esc(d.promoter)}</b>. Sua entrada é free.</td></tr>
<tr><td style="padding:18px 28px 0"><div style="border:1px solid #3A3833;padding:14px 16px;text-align:center">
<div style="margin-bottom:14px"><span style="display:inline-block;background:${cor.cor};color:${cor.texto};font-weight:bold;letter-spacing:3px;font-size:22px;padding:8px 16px">${esc(d.setor.toUpperCase())}</span></div>
<div style="color:#A8A59D;font-size:11px;letter-spacing:3px">CONVIDADO · CÓDIGO</div>
<div style="color:#F2EEE4;font-size:30px;font-weight:bold;letter-spacing:4px;margin-top:6px">${codigoExibido(d.codigo)}</div>
<div style="margin-top:14px"><img src="cid:qr-ingresso" width="240" height="240" alt="QR da entrada" style="display:block;margin:0 auto;width:240px;height:240px;background:#fff;padding:8px"></div>
<div style="color:#A8A59D;font-size:13px;margin-top:10px">Mostre este QR (ou o código) e um documento com foto na entrada. Vale para 1 pessoa, no setor ${esc(d.setor.toUpperCase())}.</div></div></td></tr>
<tr><td style="padding:16px 28px 0;color:#7D7A72;font-size:13px;line-height:1.5">O convite é pessoal e não pode ser vendido. Ele vale só nesta data.</td></tr>`;
  const html = moldura('ROYALS CLUB · LISTA DE CONVIDADOS', corpo);
  const texto = `Royals Club · lista de convidados\n${d.evento.nome} · ${data}${d.evento.abertura ? `, ${d.evento.abertura}` : ''}\n${onde}\n\n`
    + `Olá, ${d.convidado.split(' ')[0]}. Você está na lista de convidados de ${d.promoter}. Entrada free, setor ${d.setor.toUpperCase()}.\n`
    + `Código: ${codigoExibido(d.codigo)}\nApresente o QR (ou o código) e um documento com foto na entrada. Vale para 1 pessoa.\n`;
  return { assunto: `Você está na lista · ${d.evento.nome}${dia ? ` ${dia}/${m}` : ''}`, html, texto };
}

/** manda (ou, em teste local, salva) o e-mail do convidado aprovado. Um envio por convidado. */
export async function enviarEmailConvidado(convidadoId: number): Promise<'enviado' | 'salvo' | 'desligado' | 'ja_enviado'> {
  const db = await getDb();
  const [c] = await db.select().from(prConvidados).where(eq(prConvidados.id, convidadoId)).limit(1);
  if (!c || c.status !== 'aprovado' || !c.pedidoId) return 'desligado';
  const [p] = await db.select().from(tkPedidos).where(eq(tkPedidos.id, c.pedidoId)).limit(1);
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, c.eventoId)).limit(1);
  const [pr] = await db.select({ nome: prPromoters.nome }).from(prPromoters).where(eq(prPromoters.id, c.promoterId)).limit(1);
  const e = ev ? await carregarEvento(ev.slug) : undefined;
  if (!p || !ev || !e) return 'desligado';
  const [s] = ev.setorConvidadosId ? await db.select().from(tkSetores).where(eq(tkSetores.id, ev.setorConvidadosId)).limit(1) : [];
  const item = (await itensAtuais(p.eventoId, p.itens as { setor?: string; setorId?: number | null; setorCor?: string | null }[]))[0] ?? {};
  const msg = montarEmailConvidado({
    convidado: c.nome, promoter: pr?.nome ?? 'Royals', codigo: p.codigo, setor: item.setor ?? s?.nome ?? 'CONVIDADO', setorCor: item.setorCor ?? s?.cor ?? null,
    evento: { nome: e.nome, data: e.data, diaSemana: e.diaSemana, abertura: e.abertura, local: e.local, endereco: e.endereco, cidade: e.cidade },
  });
  if (!emailLigado()) {
    // teste local: o QR entra como imagem embutida para o arquivo abrir sozinho no navegador
    const png = await pngQr(payloadQr(p.codigo), 480);
    const arq = await salvarLocal(`convidado-${c.id}`, msg.html.replace('cid:qr-ingresso', `data:image/png;base64,${png.toString('base64')}`));
    return arq ? 'salvo' : 'desligado';
  }
  // marca antes de enviar: duas aprovações ao mesmo tempo não mandam dois e-mails
  const [marcado] = await db.update(prConvidados).set({ emailEnviadoEm: new Date() })
    .where(and(eq(prConvidados.id, c.id), isNull(prConvidados.emailEnviadoEm))).returning({ id: prConvidados.id });
  if (!marcado) return 'ja_enviado';
  try {
    await enviarEmail(c.email, { ...msg, qr: payloadQr(p.codigo), de: 'Royals Club' });
    return 'enviado';
  } catch (err) {
    await db.update(prConvidados).set({ emailEnviadoEm: null }).where(eq(prConvidados.id, c.id));
    throw err;
  }
}

/** "esqueci a senha": link de uso único (o token só existe no e-mail; o banco guarda o SHA-256) */
export async function enviarEmailRedefinir(para: string, nome: string, token: string): Promise<'enviado' | 'salvo' | 'desligado'> {
  const link = `${baseSite()}/painel/promoters/redefinir/${token}`;
  const corpo = `
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:24px;font-weight:bold">Nova senha do painel</td></tr>
<tr><td style="padding:16px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.5">Olá, ${esc(nome.split(' ')[0])}. Recebemos um pedido para trocar a senha do seu painel de promoter. O link vale por 1 hora e só pode ser usado uma vez.</td></tr>
<tr><td style="padding:22px 28px 0"><a href="${esc(link)}" style="display:inline-block;background:#BB9E38;color:#050505;text-decoration:none;font-weight:bold;padding:12px 20px;font-size:14px;letter-spacing:1px">CRIAR NOVA SENHA</a></td></tr>
<tr><td style="padding:16px 28px 0;color:#7D7A72;font-size:13px;line-height:1.5">Se não foi você, ignore este e-mail: a senha atual continua valendo.</td></tr>`;
  const msg = { assunto: 'Nova senha · painel do promoter Royals', html: moldura('ROYALS CLUB · PAINEL DO PROMOTER', corpo), texto: `Crie a nova senha do painel (vale 1 hora, uso único):\n${link}\n\nSe não foi você, ignore este e-mail.\n`, de: 'Royals Club' };
  if (!emailLigado()) return (await salvarLocal('redefinir', msg.html)) ? 'salvo' : 'desligado';
  await enviarEmail(para, msg);
  return 'enviado';
}

/** links de evento do promoter: o painel monta o link de cada evento; no e-mail só o caminho de entrada */
export type ResultadoEmailAcesso = 'enviado' | 'salvo' | 'desligado' | 'sem_email';

/**
 * Boas-vindas do Royals Club (pedido do Humberto, 01/12/2026): assim que o influencer ou o recrutador é lançado
 * (criado pelo admin, aprovado da página pública ou cadastrado pelo link do recrutador), ele recebe um e-mail nominal
 * explicando como acessar a plataforma. Com convite pendente, o botão é o link de uso único para criar a senha;
 * se já tem senha (cadastro pelo link do recrutador), o botão leva direto para o login.
 * Nunca lança: falha de SMTP não pode desfazer o cadastro (quem chama só registra o resultado).
 */
export async function enviarEmailAcessoPromoter(promoterId: number): Promise<ResultadoEmailAcesso> {
  const db = await getDb();
  const [p] = await db.select().from(prPromoters).where(eq(prPromoters.id, promoterId)).limit(1);
  if (!p || p.status === 'desligado') return 'desligado';
  if (!p.email) return 'sem_email';
  const [rec] = p.recrutadorId ? await db.select({ nome: prPromoters.nome }).from(prPromoters).where(eq(prPromoters.id, p.recrutadorId)).limit(1) : [];
  const base = baseSite();
  const conviteValido = !!p.convite && !!p.conviteExpira && p.conviteExpira.getTime() > Date.now();
  const linkSenha = conviteValido ? `${base}/painel/promoters/convite/${p.convite}` : null;
  const linkEntrar = `${base}/painel/promoters/entrar`;
  const primeiro = p.nome.split(' ')[0];
  const recrutador = p.tipo === 'recrutador';
  const papel = recrutador ? 'Recrutador' : 'Influencer';
  const equipe = recrutador ? 'Você lidera a sua equipe de influencers.' : rec ? `Você faz parte da equipe de <b style="color:#F2EEE4">${esc(rec.nome)}</b>.` : '';
  const passo = (n: number, t: string) => `<tr><td style="padding:10px 28px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td valign="top" style="width:30px;color:#050505;background:#BB9E38;font-weight:bold;font-size:13px;text-align:center;height:24px;line-height:24px">${n}</td>
<td style="padding-left:12px;color:#C9C4B8;font-size:15px;line-height:1.5">${t}</td></tr></table></td></tr>`;
  const item = (t: string) => `<tr><td style="padding:6px 28px 0;color:#C9C4B8;font-size:14px;line-height:1.5">• ${t}</td></tr>`;
  const botao = (href: string, rotulo: string) => `<tr><td style="padding:22px 28px 0"><a href="${esc(href)}" style="display:inline-block;background:#BB9E38;color:#050505;text-decoration:none;font-weight:bold;padding:13px 22px;font-size:14px;letter-spacing:1px">${rotulo}</a></td></tr>`;
  const corpo = `
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:26px;font-weight:bold;line-height:1.2">Boas-vindas ao Royals Club, ${esc(primeiro)}</td></tr>
<tr><td style="padding:14px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.55">Seu cadastro no programa de promoters da Royals Entretenimento está ativo. Você entrou como <b style="color:#F2EEE4">${papel}</b>. ${equipe}</td></tr>
<tr><td style="padding:18px 28px 0"><div style="border:1px solid #3A3833;padding:14px 16px">
<div style="color:#A8A59D;font-size:11px;letter-spacing:3px">SEU CÓDIGO DE PROMOTER</div>
<div style="color:#BB9E38;font-size:30px;font-weight:bold;letter-spacing:4px;margin-top:6px">${esc(p.codigo)}</div>
<div style="color:#A8A59D;font-size:13px;margin-top:8px;line-height:1.5">É ele que marca as suas vendas. O link pronto de cada evento, já com o seu código, fica no seu painel.</div></div></td></tr>
<tr><td style="padding:24px 28px 0;color:#BB9E38;font-size:12px;letter-spacing:3px;font-weight:bold">COMO ACESSAR</td></tr>
${linkSenha
    ? passo(1, 'Clique em <b style="color:#F2EEE4">CRIAR MINHA SENHA</b> aqui embaixo. O link é só seu, vale por 7 dias e funciona uma vez.')
      + passo(2, `Depois, entre sempre por <a href="${esc(linkEntrar)}" style="color:#BB9E38">royalsentretenimento.com/painel/promoters/entrar</a> com o seu celular (ou e-mail) e a senha.`)
      + botao(linkSenha, 'CRIAR MINHA SENHA')
    : passo(1, `Entre por <a href="${esc(linkEntrar)}" style="color:#BB9E38">royalsentretenimento.com/painel/promoters/entrar</a> com o seu celular (ou e-mail) e a senha que você criou no cadastro.`)
      + botao(linkEntrar, 'ENTRAR NO PAINEL')}
<tr><td style="padding:26px 28px 0;color:#BB9E38;font-size:12px;letter-spacing:3px;font-weight:bold">O QUE VOCÊ ENCONTRA NO PAINEL</td></tr>
${item('O seu link exclusivo de cada evento, pronto para copiar ou mandar no WhatsApp.')}
${item('As suas vendas e quanto você vai receber em cada evento.')}
${recrutador ? item('As vendas da sua equipe, o ranking dos seus influencers e o link de convite para trazer gente nova para o seu time.') : item('A sua posição no ranking da equipe.')}
${item('A lista free + 2: você indica os seus convidados, a Royals aprova e eles recebem o QR da entrada por e-mail.')}
${item('O mural de bônus, com os desafios entre as equipes e o placar ao vivo.')}
<tr><td style="padding:24px 28px 0;color:#BB9E38;font-size:12px;letter-spacing:3px;font-weight:bold">REGRAS RÁPIDAS</td></tr>
${item('Conta só pedido pago. Se houver reembolso, a venda sai e você é avisado no painel.')}
${item('Vale o último link clicado pelo comprador, por 7 dias.')}
${item('A comissão de cada evento é paga depois do evento.')}
<tr><td style="padding:22px 28px 0;color:#7D7A72;font-size:13px;line-height:1.5">Esqueceu a senha? Use "Esqueci a senha" na tela de entrar. Qualquer dúvida, é só responder este e-mail.</td></tr>`;
  const texto = `Royals Club · boas-vindas, ${primeiro}\n\nSeu cadastro no programa de promoters da Royals está ativo (${papel}). Seu código: ${p.codigo}.\n\n`
    + (linkSenha ? `1) Crie sua senha (link pessoal, vale 7 dias, uso único):\n${linkSenha}\n2) Depois, entre sempre por ${linkEntrar} com o seu celular (ou e-mail) e a senha.\n` : `Entre por ${linkEntrar} com o seu celular (ou e-mail) e a senha que você criou.\n`)
    + `\nNo painel: o seu link de cada evento, vendas, quanto vai receber, ranking, lista free + 2 e o mural de bônus.\nConta só pedido pago; a comissão é paga depois do evento.\n`;
  const msg = { assunto: `${primeiro}, seu acesso ao Royals Club`, html: moldura(`ROYALS CLUB · ${papel.toUpperCase()}`, corpo), texto, de: 'Royals Club' };
  try {
    if (!emailLigado()) return (await salvarLocal(`acesso-${p.id}`, msg.html)) ? 'salvo' : 'desligado';
    await enviarEmail(p.email, msg);
    return 'enviado';
  } catch (err) {
    console.error('[promoters] e-mail de acesso', err instanceof Error ? err.message : 'erro');
    return 'desligado';
  }
}
