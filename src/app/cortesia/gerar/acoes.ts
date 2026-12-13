'use server';
// /cortesia/gerar/<token>: o sócio gera a cortesia não nominal com QR e cancela as dele (lib/tickets/gerador-cortesia.ts).
// Tudo por POST (Server Action), só pelo token do gerador e com limite por IP.
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { cancelarDoGerador, gerarCortesia, type Geracao } from '@/lib/tickets/gerador-cortesia';
import { limite } from '@/lib/tickets/portaria';

const ipDe = async () => (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || null;
const TOKEN = /^[A-Za-z0-9_-]{32}$/;

export async function gerarCortesiaAcao(_: Geracao | null, f: FormData): Promise<Geracao> {
  const token = String(f.get('token') ?? '');
  const ip = await ipDe();
  if (limite(`gerador:${ip ?? '?'}`, 60, 10 * 60_000)) return { erro: 'Muitas tentativas seguidas deste aparelho. Espere alguns minutos.' };
  if (!TOKEN.test(token)) return { erro: 'Gerador de cortesias inválido.' };
  try {
    const r = await gerarCortesia(token, String(f.get('para') ?? ''), ip);
    if (r.ok) revalidatePath(`/cortesia/gerar/${token}`);
    return r;
  } catch (e) {
    console.error('[gerador-cortesia]', e instanceof Error ? e.message : e);
    return { erro: 'Não foi possível gerar a cortesia agora. Tente de novo em instantes.' };
  }
}

export type Cancelamento = { erro?: string; ok?: string } | null;

export async function cancelarCortesiaGeradorAcao(_: Cancelamento, f: FormData): Promise<Cancelamento> {
  const token = String(f.get('token') ?? '');
  const ip = await ipDe();
  if (limite(`gerador:${ip ?? '?'}`, 60, 10 * 60_000)) return { erro: 'Muitas tentativas seguidas deste aparelho. Espere alguns minutos.' };
  if (!TOKEN.test(token)) return { erro: 'Gerador de cortesias inválido.' };
  const ok = await cancelarDoGerador(token, Number(f.get('pedidoId')));
  revalidatePath(`/cortesia/gerar/${token}`);
  return ok ? { ok: 'Cortesia cancelada: o QR não vale mais.' } : { erro: 'Não deu para cancelar (já entrou ou já estava cancelada).' };
}
