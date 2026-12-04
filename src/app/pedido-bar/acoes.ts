'use server';
// Ações PÚBLICAS do pedido do bar (link pessoal de quem assina: Royals ou fornecedor). Sem login: quem tem o link
// recebe o código no PRÓPRIO e-mail cadastrado no pedido; a prova (IP, aparelho, data/hora) sai da requisição.
import { headers } from 'next/headers';
import { assinarPedido, enviarCodigo, type Prova } from '@/lib/financeiro/bar-dados';

async function prova(): Promise<Prova> {
  const h = await headers();
  return {
    ip: h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'desconhecido',
    aparelho: h.get('user-agent') || 'desconhecido',
  };
}

export type EstadoAssinatura = { erro?: string; ok?: boolean } | null;

export async function pedirCodigoAcao(token: string): Promise<{ erro?: string; ok?: boolean; aviso?: string }> {
  const r = await enviarCodigo(String(token), await prova());
  if (r.erro) return { erro: r.erro };
  return { ok: true, aviso: r.email === 'salvo' ? 'Ambiente de teste: o e-mail foi salvo no computador, não enviado.' : undefined };
}

export async function assinarAcao(_: EstadoAssinatura, f: FormData): Promise<EstadoAssinatura> {
  const r = await assinarPedido(String(f.get('token') ?? ''), {
    codigo: String(f.get('codigo') ?? ''), nome: String(f.get('nome') ?? ''), aceite: f.get('aceite') === 'on',
  }, await prova());
  return r.erro ? { erro: r.erro } : { ok: true };
}
