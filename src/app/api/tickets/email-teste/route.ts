// POST /api/tickets/email-teste · manda um e-mail de confirmação de EXEMPLO para suporte@brandsquad.com.br
// (destino fixo), para conferir o envio a partir da Vercel. Protegido pelo mesmo token do webhook.
import { timingSafeEqual } from 'node:crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { emailLigado, enviarEmail, montarEmail } from '@/lib/tickets/email';
import { payloadQr } from '@/lib/tickets/qr';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim() ?? '';
  const recebido = req.headers.get('asaas-access-token') ?? '';
  if (!esperado || recebido.length !== esperado.length || !timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado))) return NextResponse.json({ erro: 'não autorizado' }, { status: 401 });
  if (!emailLigado()) return NextResponse.json({ ligado: false, erro: 'TICKETS_EMAIL desligado ou SMTP sem credenciais' }, { status: 409 });
  const msg = await montarEmail({
    nome: 'TESTE BrandSquad', codigo: 'TESTE234', slug: 'varandinha', metodo: 'pix', total: 5000, valorCobrado: 2500, valorNaPorta: 2500,
    itens: [{ produto: 'ingresso', nome: 'Ingresso individual', qtd: 1, preco: 5000, pessoas: 1, subtotal: 5000, cobrado: 2500, naPorta: 2500 }],
    link: 'https://royalsentretenimento.com/varandinha/checkout',
  });
  try {
    const r = await enviarEmail('suporte@brandsquad.com.br', { ...msg, assunto: `[TESTE] ${msg.assunto}`, qr: payloadQr('TESTE234') });
    return NextResponse.json({ ligado: true, enviado: true, id: r.messageId });
  } catch (e) {
    return NextResponse.json({ ligado: true, enviado: false, erro: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}
