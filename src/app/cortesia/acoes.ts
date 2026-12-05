'use server';
// /cortesia/<token>: a pessoa preenche nome e e-mail e recebe na hora o convite nominal com QR (lib/tickets/cortesias.ts).
import { headers } from 'next/headers';
import { resgatarCortesia, type Resgate } from '@/lib/tickets/cortesias';

export async function pedirCortesia(_: Resgate | null, f: FormData): Promise<Resgate> {
  if (String(f.get('site') ?? '').trim()) return { erro: 'Não foi possível enviar agora.' }; // campo-isca contra robôs
  if (f.get('aceite') !== 'on') return { erro: 'Para receber o convite, aceite a Política de Privacidade.' };
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  try {
    return await resgatarCortesia(String(f.get('token') ?? ''), String(f.get('nome') ?? ''), String(f.get('email') ?? ''), ip);
  } catch (e) {
    console.error('[cortesia]', e instanceof Error ? e.message : e);
    return { erro: 'Não foi possível gerar o convite agora. Tente de novo em instantes.' };
  }
}
