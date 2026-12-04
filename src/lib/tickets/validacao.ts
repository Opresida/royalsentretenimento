// Validação dos dados do comprador (a mesma no navegador e no servidor; o servidor sempre confere de novo).

export const digitos = (v: string, n = 99) => String(v ?? '').replace(/\D/g, '').slice(0, n);

export function cpfValido(v: string): boolean {
  const s = digitos(v, 11);
  if (s.length !== 11 || /^(\d)\1+$/.test(s)) return false;
  const dv = (n: number) => {
    let t = 0;
    for (let i = 0; i < n; i++) t += +s[i] * (n + 1 - i);
    const r = (t * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === +s[9] && dv(10) === +s[10];
}

export const emailValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v ?? '').trim()) && String(v).length <= 120;

/** celular brasileiro: DDD + 9 dígitos começando por 9 (o Asaas pede celular) */
export const celularValido = (v: string) => /^[1-9]{2}9\d{8}$/.test(digitos(v, 11));

export const nomeValido = (v: string) => {
  const t = String(v ?? '').trim().replace(/\s+/g, ' ');
  return t.length >= 5 && t.length <= 100 && t.split(' ').length >= 2 && /^[\p{L}' .-]+$/u.test(t);
};

export function mascaraCpf(v: string) {
  return digitos(v, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

export function mascaraCelular(v: string) {
  const s = digitos(v, 11);
  if (s.length <= 2) return s.length ? `(${s}` : '';
  if (s.length <= 7) return `(${s.slice(0, 2)}) ${s.slice(2)}`;
  return `(${s.slice(0, 2)}) ${s.slice(2, s.length - 4)}-${s.slice(-4)}`;
}

export const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/ /g, ' ');

/** "123.456.789-09" → "***.456.789-**" (para telas e e-mails) */
export const cpfMascarado = (cpf: string) => { const s = digitos(cpf, 11); return s.length === 11 ? `***.${s.slice(3, 6)}.${s.slice(6, 9)}-**` : '***'; };

export const STATUS_PEDIDO: Record<string, string> = {
  pendente: 'Aguardando pagamento',
  pago: 'Pago',
  cortesia: 'Convidado free',
  expirado: 'Expirado',
  cancelado: 'Cancelado',
  reembolsado: 'Reembolsado',
  chargeback: 'Contestado (chargeback)',
  falhou: 'Não concluído',
};

/** situação na tela: cortesia lançada pela Royals (modalidade 'cortesia', ex.: aniversário Wildson 03/12/2026) aparece como
 * "Cortesia"; 'cortesia' com modalidade 'convidado' continua sendo o convidado free dos promoters. */
export const statusExibido = (p: { status: string; modalidade?: string }) =>
  p.status === 'cortesia' && p.modalidade === 'cortesia' ? 'Cortesia' : STATUS_PEDIDO[p.status] ?? p.status;
