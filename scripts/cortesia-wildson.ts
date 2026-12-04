// Cortesia do aniversário do Dr. Wildson na Varandinha 06/12/2026 (pedido do Humberto, Telegram 7223/7227, 03/12/2026).
// Cada convidado vira um pedido `cortesia` (valor 0, 1 pessoa, setor MESA, item "Cortesia - Aniversário Wildson"):
// não é venda, não ocupa a lotação de venda e não entra na receita; a portaria lê o QR como os outros.
// O primeiro da lista (o aniversariante) recebe o e-mail de agradecimento dos sócios; os outros, o convite.
// Sem --enviar: só mostra o que faria (nomes, sem e-mail). Rodar de novo não duplica (procura o pedido pelo nome + e-mail).
// Precisa de DATABASE_URL, TICKETS_SEGREDO e TICKETS_SMTP_USER/PASS no ambiente.
// Uso: pnpm exec tsx scripts/cortesia-wildson.ts <lista.json> [--enviar]
import fs from 'node:fs';
import { sql } from 'drizzle-orm';
import { rodar } from '../src/lib/tickets/estoque';
import { enviarEmail } from '../src/lib/tickets/email';
import { novoCodigo, codigoExibido } from '../src/lib/tickets/codigo';
import { payloadQr } from '../src/lib/tickets/qr';

const ROTULO = 'Cortesia - Aniversário Wildson';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function html(d: { nome: string; codigo: string; aniversariante: boolean }) {
  const primeiro = esc(d.nome.split(' ')[0]);
  const topo = d.aniversariante ? 'ROYALS ENTRETENIMENTO · SEJA BEM-VINDO' : 'CONVITE ESPECIAL · ANIVERSÁRIO DO DR. WILDSON';
  const titulo = d.aniversariante ? 'Dr. Wildson, seja bem-vindo à Royals Entretenimento' : `${primeiro}, você é convidado especial do Dr. Wildson`;
  const corpo = d.aniversariante
    ? 'A Royals Entretenimento agradece a confiança em nosso trabalho e ficamos felizes em celebrar essa data especial em um dos nossos eventos. Dr. Wildson, seja bem-vindo à Royals Entretenimento e, especialmente, à <b style="color:#F2EEE4">Varandinha</b>.'
    : 'O Dr. Wildson vai comemorar o aniversário na <b style="color:#F2EEE4">Varandinha</b>, o sunset de domingo no terraço da Nexus House, e separou um lugar pra você na mesa dele. A entrada é cortesia: é só apresentar o QR abaixo na chegada.';
  const chegada = d.aniversariante
    ? 'Suas 3 mesas já estão reservadas, com narguilé. Cada convidado seu recebe por e-mail o próprio QR de entrada, em nome dele.'
    : 'Na chegada, é só dizer que você está na <b style="color:#F2EEE4">mesa do aniversário do Dr. Wildson</b> que a equipe te leva até lá. A mesa já está reservada, com narguilé.';
  const assinatura = d.aniversariante
    ? '<tr><td style="padding:22px 28px 0;color:#F2EEE4;font-size:15px;line-height:1.5">Com carinho,<br><b>Sócios da Royals Entretenimento</b></td></tr>'
    : '';
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#050505;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050505"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#0E0D0B;border-top:2px solid #BB9E38">
<tr><td><img src="https://royalsentretenimento.com/eventos/varandinha/checkout/og.jpg" width="560" alt="Varandinha · Nexus House" style="display:block;width:100%;height:auto;border:0"></td></tr>
<tr><td style="padding:26px 28px 8px;color:#BB9E38;font-size:12px;letter-spacing:4px;font-weight:bold">${topo}</td></tr>
<tr><td style="padding:0 28px;color:#F2EEE4;font-size:26px;font-weight:bold;line-height:1.2">${titulo}</td></tr>
<tr><td style="padding:14px 28px 0;color:#C9C4B8;font-size:15px;line-height:1.6">${corpo}</td></tr>
<tr><td style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #3A3833"><tr><td style="padding:14px 16px;color:#F2EEE4;font-size:15px;line-height:1.7">
<b>Domingo, 06/12/2026</b>, a partir das 17h<br>
Nexus House · R. Monsenhor Coutinho, 246 – Centro · Manaus<br>
<span style="color:#A8A59D">Sunset sertanejo:</span> Jyou Guerra e Ricardo Mendes<br>
<span style="color:#A8A59D">After:</span> DJ Deshawn e DJ Meireles
</td></tr></table></td></tr>
<tr><td style="padding:18px 28px 0"><div style="border:1px solid #3A3833;padding:16px;text-align:center">
<div style="margin-bottom:12px"><span style="display:inline-block;background:#2D5BA8;color:#FFFFFF;font-weight:bold;letter-spacing:3px;font-size:20px;padding:8px 16px">MESA</span> <span style="display:inline-block;background:#BB9E38;color:#050505;font-weight:bold;letter-spacing:2px;font-size:12px;padding:4px 8px;vertical-align:middle">CORTESIA · ANIVERSÁRIO WILDSON</span></div>
<div style="color:#A8A59D;font-size:11px;letter-spacing:3px">${d.aniversariante ? 'ANIVERSARIANTE' : 'CONVIDADO'}</div>
<div style="color:#F2EEE4;font-size:18px;font-weight:bold;margin-top:4px">${esc(d.nome)}</div>
<div style="color:#A8A59D;font-size:11px;letter-spacing:3px;margin-top:12px">CÓDIGO</div>
<div style="color:#F2EEE4;font-size:28px;font-weight:bold;letter-spacing:4px;margin-top:4px">${codigoExibido(d.codigo)}</div>
<div style="margin-top:14px"><img src="cid:qr-ingresso" width="240" height="240" alt="QR de entrada" style="display:block;margin:0 auto;width:240px;height:240px;background:#fff;padding:8px"></div>
<div style="color:#A8A59D;font-size:13px;margin-top:10px;line-height:1.5">Mostre este QR (ou o código) e um documento com foto na entrada. Ele é pessoal e vale para 1 pessoa, na mesa do aniversário do Dr. Wildson.</div></div></td></tr>
<tr><td style="padding:20px 28px 0;color:#C9C4B8;font-size:14px;line-height:1.6">${chegada}</td></tr>
${assinatura}
<tr><td style="padding:22px 28px 0"><a href="https://maps.google.com/?q=Nexus+House,+R.+Monsenhor+Coutinho,+246,+Centro,+Manaus" style="display:inline-block;background:#BB9E38;color:#050505;text-decoration:none;font-weight:bold;padding:12px 20px;font-size:14px;letter-spacing:1px">COMO CHEGAR</a></td></tr>
<tr><td style="padding:26px 28px 28px;color:#7D7A72;font-size:12px;line-height:1.5">Royals Entretenimento · royalsentretenimento.com<br>Convite pessoal e intransferível.</td></tr>
</table></td></tr></table></body></html>`;
}

const texto = (d: { nome: string; codigo: string; aniversariante: boolean }) =>
  (d.aniversariante
    ? 'A Royals Entretenimento agradece a confiança em nosso trabalho e ficamos felizes em celebrar essa data especial em um dos nossos eventos. Dr. Wildson, seja bem-vindo à Royals Entretenimento e, especialmente, à Varandinha.\n\nSócios da Royals Entretenimento\n\n'
    : `${d.nome.split(' ')[0]}, você é convidado especial do Dr. Wildson no aniversário dele na Varandinha.\n\n`)
  + `Varandinha · Domingo, 06/12/2026, a partir das 17h\nNexus House · R. Monsenhor Coutinho, 246 – Centro · Manaus\n\nMESA · ${ROTULO}\n${d.nome}\nCódigo: ${codigoExibido(d.codigo)}\nMostre o QR (ou o código) e um documento com foto na entrada. Vale para 1 pessoa.\n`;

async function main() {
  const arquivo = process.argv[2];
  const enviar = process.argv.includes('--enviar');
  const lista = JSON.parse(fs.readFileSync(arquivo, 'utf8')) as { nome: string; email: string }[];
  const [ev] = await rodar(sql`select id, slug, data from tk_eventos where slug = 'varandinha'`);
  if (!ev) throw new Error('evento varandinha não encontrado');
  console.log(`evento ${ev.slug} id=${ev.id} data=${ev.data} · ${lista.length} convidados · ${enviar ? 'ENVIANDO' : 'ensaio'}`);
  if (String(ev.data) !== '2026-12-06') throw new Error(`a edição cadastrada é ${ev.data}, não 06/12`);
  const item = { produto: 'cortesia-wildson', nome: ROTULO, qtd: 1, preco: 0, pessoas: 1, subtotal: 0, cobrado: 0, naPorta: 0, setor: 'MESA' };
  let n = 0;
  for (const [i, c] of lista.entries()) {
    const nome = c.nome.trim().replace(/\s+/g, ' ');
    const email = c.email.trim().toLowerCase();
    const aniversariante = i === 0;
    const [ja] = await rodar(sql`select id, codigo, email_enviado_em from tk_pedidos where evento_id = ${ev.id} and status = 'cortesia'
      and nome = ${nome} and email = ${email} and itens->0->>'produto' = 'cortesia-wildson'`);
    console.log(`${String(i + 1).padStart(2)}. ${nome}${aniversariante ? ' (aniversariante)' : ''}${ja ? ` · já existe ${ja.codigo}${ja.email_enviado_em ? ' · e-mail já enviado' : ''}` : ''}`);
    if (!enviar) continue;
    let codigo = ja ? String(ja.codigo) : '';
    let id = ja ? Number(ja.id) : 0;
    if (!ja) {
      codigo = novoCodigo();
      const [l] = await rodar(sql`
        insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
                                nome, cpf, email, telefone, expira_em, aceite_em, pago_em, teste)
        values (${codigo}, ${ev.id}, 'cortesia', ${JSON.stringify([item])}::jsonb, 1, 'cortesia', 'cortesia', 0, 0, 0,
                ${nome}, '', ${email}, '', now(), now(), now(), false)
        returning id`);
      id = Number(l.id);
    }
    if (ja?.email_enviado_em) continue;
    const d = { nome, codigo, aniversariante };
    const assunto = aniversariante
      ? 'Dr. Wildson, seja bem-vindo à Royals · Seu aniversário na Varandinha 06/12'
      : `${nome.split(' ')[0]}, convite do Dr. Wildson · Aniversário na Varandinha 06/12`;
    await enviarEmail(email, { assunto, html: html(d), texto: texto(d), qr: payloadQr(codigo), de: 'Royals Entretenimento' });
    await rodar(sql`update tk_pedidos set email_enviado_em = now() where id = ${id}`);
    n++;
    console.log(`    enviado ${codigoExibido(codigo)}`);
    await new Promise((r) => setTimeout(r, 1500));
  }
  console.log(`fim · ${n} e-mail(s) enviado(s)`);
}

if (process.argv[2]) main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
