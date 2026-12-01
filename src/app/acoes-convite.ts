'use server';
// Programa de promoters: grava o convite (?p=CODIGO) num cookie de 7 dias. Vale o ÚLTIMO link VÁLIDO clicado:
// código inválido, desconhecido, pausado ou desligado é ignorado e não apaga o convite anterior.
import { cookies } from 'next/headers';
import { COOKIE_CONVITE, DIAS_CONVITE, promoterDoCodigo } from '@/lib/promoters/promoters';

export async function gravarConvite(bruto: string): Promise<boolean> {
  const c = await promoterDoCodigo(bruto).catch(() => null);
  if (!c) return false;
  (await cookies()).set(COOKIE_CONVITE, c.codigo, {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: DIAS_CONVITE * 86400,
  });
  return true;
}
