'use client';
// Formulário do link de cortesia do sócio (/cortesia/<token>): nome + e-mail → convite nominal com QR no e-mail.
import { useActionState } from 'react';
import Link from 'next/link';
import { pedirCortesia } from '@/app/cortesia/acoes';
import type { Resgate } from '@/lib/tickets/cortesias';

const codigoExibido = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

export function CortesiaForm({ token, socio }: { token: string; socio: string }) {
  const [estado, enviar, enviando] = useActionState<Resgate | null, FormData>(pedirCortesia, null);
  if (estado?.ok) {
    return (
      <div className="ck-caixa tk-cortesia-ok" role="status">
        <p className="tk-cortesia-ok__selo">Convite enviado</p>
        <h2>{estado.ok.nome.split(' ')[0]}, seu convite está no e-mail</h2>
        <p>Mandamos o convite com o QR de entrada para <b>{estado.ok.email}</b>. Se não aparecer em alguns minutos, olhe o spam ou as promoções.</p>
        <p className="tk-cortesia-ok__codigo"><small>Código do convite</small><strong>{codigoExibido(estado.ok.codigo)}</strong></p>
        <p className="ck-nota">Na entrada, mostre o QR do e-mail (ou este código) e um documento com foto. O convite é pessoal e vale para 1 pessoa.</p>
      </div>
    );
  }
  return (
    <form action={enviar} className="tk-cortesia-form" noValidate>
      <input type="hidden" name="token" value={token} />
      <div className="ck-campos">
        <label className="ck-campo ck-campo--largo"><span>Nome completo</span><input name="nome" required autoComplete="name" placeholder="Como no documento" maxLength={80} /></label>
        <label className="ck-campo ck-campo--largo"><span>E-mail</span><input name="email" type="email" required autoComplete="email" placeholder="voce@email.com" maxLength={120} /></label>
        <label className="tk-isca" aria-hidden="true">Site<input name="site" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <p className="ck-nota">O convite é nominal: chega no seu e-mail com o QR de entrada, em seu nome. Convite de <b>{socio}</b>.</p>
      <label className="ck-termos">
        <input type="checkbox" name="aceite" required />
        <span>Concordo com a <Link href="/privacidade" target="_blank">Política de Privacidade</Link> (usamos nome e e-mail só para o convite e a entrada).</span>
      </label>
      <button type="submit" className="ck-pagar" disabled={enviando}>{enviando ? 'Gerando seu convite…' : 'Quero meu convite'}</button>
      {estado?.erro ? <p className="ck-erro-geral" role="alert">{estado.erro}</p> : null}
    </form>
  );
}
