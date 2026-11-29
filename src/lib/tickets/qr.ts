// QR do ingresso (Royals Tickets). Um QR por pedido, assinado no servidor: "RT1.<código>.<assinatura>".
// - Assinatura = HMAC-SHA256 com uma chave derivada de TICKETS_SEGREDO (só o servidor tem), 120 bits em base32.
// - Tudo em maiúsculas, números, "." : cabe no modo alfanumérico do QR (QR pequeno, lê fácil na tela do celular).
// - Não carrega dado pessoal: só o código do pedido. Quem confere é o servidor, na hora da leitura na portaria.
import { createHmac, timingSafeEqual } from 'node:crypto';
import QRCode from 'qrcode';
import { codigoValido, segredo } from './codigo';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const chave = () => createHmac('sha256', segredo()).update('royals-tickets-qr-v1').digest();

function base32(buf: Buffer): string {
  let bits = 0, valor = 0, saida = '';
  for (const b of buf) {
    valor = (valor << 8) | b; bits += 8;
    while (bits >= 5) { saida += B32[(valor >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) saida += B32[(valor << (5 - bits)) & 31];
  return saida;
}

const assinatura = (codigo: string) => base32(createHmac('sha256', chave()).update(`RT1.${codigo}`).digest().subarray(0, 15));

/** conteúdo do QR de um pedido */
export const payloadQr = (codigo: string) => `RT1.${codigo}.${assinatura(codigo)}`;

/** lê o que veio do leitor: QR assinado ("RT1.…") ou código digitado ("ABCD-EFGH"). null = inválido/forjado. */
export function lerEntrada(texto: string): { codigo: string; viaQr: boolean } | null {
  const t = String(texto ?? '').trim().toUpperCase();
  const m = t.match(/^RT1\.([23456789A-Z]{8})\.([A-Z2-7]{24})$/);
  if (m) {
    const codigo = codigoValido(m[1]);
    if (!codigo) return null;
    const a = Buffer.from(assinatura(codigo)), b = Buffer.from(m[2]);
    return a.length === b.length && timingSafeEqual(a, b) ? { codigo, viaQr: true } : null;
  }
  const codigo = codigoValido(t);
  return codigo ? { codigo, viaQr: false } : null;
}

/** PNG do QR (e-mail e página do pedido) */
export function pngQr(payload: string, largura = 480): Promise<Buffer> {
  return QRCode.toBuffer(payload, { errorCorrectionLevel: 'M', margin: 2, width: largura, color: { dark: '#000000', light: '#FFFFFF' } });
}
