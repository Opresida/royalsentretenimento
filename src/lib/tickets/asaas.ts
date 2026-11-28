// Cliente do Asaas (API v3). Só servidor. Chave em ASAAS_API_KEY, base em ASAAS_BASE_URL:
// produção = https://api.asaas.com/v3 · sandbox (Preview e local) = https://api-sandbox.asaas.com/v3.
// A conta é compartilhada com outro sistema: tudo o que criamos leva externalReference "RT-…" e os clientes
// levam externalReference "RT-CLIENTE"; nunca mexemos em cobrança ou cliente que não seja nosso.

export class ErroAsaas extends Error {
  constructor(public status: number, public detalhe: string) {
    super(`Asaas ${status}: ${detalhe}`);
  }
}

function config() {
  const chave = process.env.ASAAS_API_KEY?.trim();
  const base = (process.env.ASAAS_BASE_URL?.trim() || 'https://api-sandbox.asaas.com/v3').replace(/\/$/, '');
  if (!chave) throw new ErroAsaas(0, 'ASAAS_API_KEY não definida');
  return { chave, base };
}

export const ambienteAsaas = () => ((process.env.ASAAS_BASE_URL ?? '').includes('sandbox') || !process.env.ASAAS_BASE_URL ? 'sandbox' : 'producao');

async function chamar<T>(metodo: 'GET' | 'POST' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  const { chave, base } = config();
  const r = await fetch(base + caminho, {
    method: metodo,
    headers: { access_token: chave, 'Content-Type': 'application/json', 'User-Agent': 'RoyalsTickets/1.0' },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(15000),
    cache: 'no-store',
  });
  const txt = await r.text();
  let json: unknown = null;
  try { json = txt ? JSON.parse(txt) : null; } catch { /* corpo não-JSON */ }
  if (!r.ok) {
    const erros = (json as { errors?: { description?: string }[] } | null)?.errors;
    throw new ErroAsaas(r.status, erros?.map((e) => e.description).join(' | ') || txt.slice(0, 300));
  }
  return json as T;
}

export type PagamentoAsaas = {
  id: string;
  status: string; // PENDING · RECEIVED · CONFIRMED · OVERDUE · REFUNDED · RECEIVED_IN_CASH · AWAITING_RISK_ANALYSIS …
  value: number;
  netValue?: number;
  billingType: string;
  invoiceUrl?: string;
  externalReference?: string | null;
  deleted?: boolean;
  customer?: string;
};

const REF_CLIENTE = 'RT-CLIENTE';

/** acha o cliente da Royals Tickets com este CPF; se não houver, cria (sem notificações do próprio Asaas) */
export async function clienteAsaas(d: { nome: string; cpf: string; email: string; celular: string }): Promise<string> {
  const lista = await chamar<{ data: { id: string; externalReference?: string | null; deleted?: boolean }[] }>(
    'GET', `/customers?cpfCnpj=${d.cpf}&externalReference=${REF_CLIENTE}&limit=10`,
  );
  const meu = lista.data?.find((c) => c.externalReference === REF_CLIENTE && !c.deleted);
  if (meu) return meu.id;
  const novo = await chamar<{ id: string }>('POST', '/customers', {
    name: d.nome, cpfCnpj: d.cpf, email: d.email, mobilePhone: d.celular, externalReference: REF_CLIENTE, notificationDisabled: true,
  });
  return novo.id;
}

let semCallback = false; // a conta não tem site cadastrado: o Asaas recusa successUrl, então paramos de tentar

export async function criarCobranca(d: {
  cliente: string; metodo: 'pix' | 'cartao'; valor: number; vencimento: string; descricao: string; referencia: string; retorno?: string;
}): Promise<PagamentoAsaas> {
  const corpo: Record<string, unknown> = {
    customer: d.cliente, billingType: d.metodo === 'pix' ? 'PIX' : 'CREDIT_CARD', value: d.valor / 100, dueDate: d.vencimento,
    description: d.descricao.slice(0, 500), externalReference: d.referencia,
  };
  if (d.retorno && !semCallback) {
    try {
      return await chamar<PagamentoAsaas>('POST', '/payments', { ...corpo, callback: { successUrl: d.retorno, autoRedirect: true } });
    } catch (e) {
      if (!(e instanceof ErroAsaas) || e.status !== 400) throw e;
      semCallback = true; // tenta de novo sem o retorno automático; a página do pedido acompanha sozinha
    }
  }
  return chamar<PagamentoAsaas>('POST', '/payments', corpo);
}

export const qrPix = (id: string) => chamar<{ encodedImage: string; payload: string; expirationDate?: string }>('GET', `/payments/${id}/pixQrCode`);
export const lerCobranca = (id: string) => chamar<PagamentoAsaas>('GET', `/payments/${id}`);

/** exclui a cobrança (o Pix/fatura deixa de valer). 404 = já não existe: tudo bem. */
export async function excluirCobranca(id: string): Promise<boolean> {
  try {
    await chamar('DELETE', `/payments/${id}`);
    return true;
  } catch (e) {
    if (e instanceof ErroAsaas && e.status === 404) return true;
    throw e;
  }
}

export const PAGO = new Set(['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH']);
