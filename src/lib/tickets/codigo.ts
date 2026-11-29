// Código do pedido: 6 caracteres aleatórios + 2 de conferência (HMAC com TICKETS_SEGREDO).
// Único (índice no banco) e verificável: um código digitado errado ou inventado não passa na conferência,
// nem chega a consultar o banco. Alfabeto sem 0/O, 1/I/L para ler na porta sem confusão.
import { createHmac, randomInt } from 'node:crypto';

const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function segredo(): string {
  const s = process.env.TICKETS_SEGREDO?.trim();
  if (s) return s;
  if (process.env.NODE_ENV === 'production') throw new Error('TICKETS_SEGREDO não definido');
  return 'segredo-local-de-desenvolvimento';
}

function conferencia(corpo: string): string {
  const h = createHmac('sha256', segredo()).update(corpo).digest();
  return ALFABETO[h[0] % ALFABETO.length] + ALFABETO[h[1] % ALFABETO.length];
}

export function novoCodigo(): string {
  let corpo = '';
  for (let i = 0; i < 6; i++) corpo += ALFABETO[randomInt(ALFABETO.length)];
  return corpo + conferencia(corpo);
}

/** aceita "abcd-efgh", "ABCDEFGH" ou com espaços; devolve o código normalizado ou null se não confere */
export function codigoValido(v: string): string | null {
  const c = String(v ?? '').toUpperCase().replace(/[\s-]/g, '');
  if (!/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/.test(c)) return null;
  return conferencia(c.slice(0, 6)) === c.slice(6) ? c : null;
}

export const codigoExibido = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
export const referenciaAsaas = (c: string) => `RT-${c}`;
