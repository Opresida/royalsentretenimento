'use client';
// Assinar / confirmar o pedido do bar: 1) pede o código (vai para o e-mail de quem assina); 2) código + nome completo
// + aceite. Envio por onSubmit (sem o reset do React 19): um código errado não apaga o nome digitado.
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { enviarSemLimpar } from '@/components/painel/enviar';
import { assinarAcao, pedirCodigoAcao, type EstadoAssinatura } from './acoes';

export function PainelAssinatura({ token, papel, email, nome }: { token: string; papel: 'royals' | 'fornecedor'; email: string; nome: string }) {
  const router = useRouter();
  const [estado, assinar, assinando] = useActionState<EstadoAssinatura, FormData>(assinarAcao, null);
  const [pedindo, iniciar] = useTransition();
  const [codigo, setCodigo] = useState<{ ok?: boolean; erro?: string; aviso?: string } | null>(null);
  useEffect(() => { if (estado?.ok) router.refresh(); }, [estado, router]);
  const verbo = papel === 'royals' ? 'Assinar' : 'Confirmar';

  return (
    <section className="pb-painel" aria-label={`${verbo} o pedido`}>
      <span className="fin-rot fin-rot--ouro">{papel === 'royals' ? 'Assinatura pela Royals' : 'Confirmação do fornecedor'}</span>
      <h2 className="fin-h2">{verbo} o pedido</h2>
      <p className="fin-sub">Leia o documento. Para {verbo.toLowerCase()}, mandamos um código de 6 dígitos para <b>{email}</b>{papel === 'royals' ? ` (${nome})` : ''}. Ele vale 10 minutos.</p>
      <button type="button" className="botao botao--secundario" disabled={pedindo} onClick={() => iniciar(async () => setCodigo(await pedirCodigoAcao(token).catch(() => ({ erro: 'A conexão caiu. Tente de novo.' }))))}>
        {pedindo ? 'Enviando…' : codigo?.ok ? 'Mandar outro código' : 'Enviar código por e-mail'}
      </button>
      {codigo?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{codigo.erro}</p> : null}
      {codigo?.ok ? <p className="fin-aviso fin-aviso--ok" role="status">Código enviado para {email}. Confira também o spam.{codigo.aviso ? ` ${codigo.aviso}` : ''}</p> : null}
      <form onSubmit={enviarSemLimpar(assinar)} className="pb-form">
        <input type="hidden" name="token" value={token} />
        <label className="fin-campo"><span>Código do e-mail</span><input name="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" placeholder="000000" required className="pb-codigo" /></label>
        <label className="fin-campo"><span>Seu nome completo</span><input name="nome" autoComplete="name" required minLength={5} /></label>
        <label className="fin-check"><input type="checkbox" name="aceite" required /><span>Li o pedido e {papel === 'royals' ? 'assino pela Royals Entretenimento' : 'confirmo os itens, as quantidades e os custos'}, com assinatura eletrônica.</span></label>
        {estado?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{estado.erro}</p> : null}
        <button className="botao" disabled={assinando}>{assinando ? 'Conferindo…' : `${verbo} o pedido`}</button>
      </form>
    </section>
  );
}
