'use server';
// Login da portaria (padrão da /lista do O.C.U.L.T.O): uma senha só (PORTARIA_SENHA) + o nome do aparelho/portão.
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_PORTARIA, DURACAO_PORTARIA_S, limite, novaSessaoPortaria, senhaPortariaConfere } from '@/lib/tickets/portaria';

export async function entrarPortaria(f: FormData) {
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? '-';
  await new Promise((r) => setTimeout(r, 700)); // freia tentativa em série
  if (limite(`login:${ip}`, 8, 10 * 60000)) redirect('/portaria?erro=limite');
  if (!senhaPortariaConfere(String(f.get('senha') ?? ''))) redirect('/portaria?erro=senha');
  const nome = String(f.get('dispositivo') ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || 'Portaria';
  (await cookies()).set(COOKIE_PORTARIA, novaSessaoPortaria(nome), {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: DURACAO_PORTARIA_S,
  });
  redirect('/portaria');
}

export async function sairPortaria() {
  (await cookies()).set(COOKIE_PORTARIA, '', { path: '/', maxAge: 0 });
  redirect('/portaria');
}
