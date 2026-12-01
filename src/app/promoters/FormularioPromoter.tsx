'use client';
// "Quero ser promoter" (fase 5): manda para /api/promoters/cadastro, que grava um PEDIDO para a Royals aprovar.
// Campo-isca `site` (robôs) e limite por IP no servidor. Um erro não apaga o que foi digitado (estado controlado pelo navegador).
import Link from 'next/link';
import { useState } from 'react';

type Estado = { tipo: 'form' } | { tipo: 'enviando' } | { tipo: 'erro'; msg: string; campo?: string } | { tipo: 'ok' };

export function FormularioPromoter() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'form' });

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => String(fd.get(k) ?? '').trim();
    setEstado({ tipo: 'enviando' });
    try {
      const res = await fetch('/api/promoters/cadastro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: v('nome'), whatsapp: v('whatsapp'), email: v('email'), instagram: v('instagram'), cidade: v('cidade'), tipo: v('tipo'),
          consentimento: fd.get('consentimento') === 'on', site: v('site'),
        }),
      });
      const json = (await res.json().catch(() => ({ ok: false }))) as { ok: boolean; erro?: string; campo?: string };
      if (!json.ok) { setEstado({ tipo: 'erro', msg: json.erro || 'Não deu para enviar agora. Tente de novo.', campo: json.campo }); return; }
      setEstado({ tipo: 'ok' });
    } catch {
      setEstado({ tipo: 'erro', msg: 'Sem conexão. Confira a internet e tente de novo.' });
    }
  }

  if (estado.tipo === 'ok')
    return (
      <div className="rc-form rc-form--ok" role="status">
        <span className="rotulo-texto">Pedido recebido</span>
        <p className="h3">A Royals vai analisar o seu cadastro.</p>
        <p className="lead">Se for aprovado, você recebe pelo WhatsApp o link para criar a sua senha e entrar no painel.</p>
      </div>
    );

  const invalido = (c: string) => (estado.tipo === 'erro' && estado.campo === c ? true : undefined);
  return (
    <form className="rc-form" onSubmit={enviar} noValidate>
      <div className="rc-form__campos">
        <label className="rc-campo"><span>Nome e sobrenome</span><input name="nome" required minLength={3} maxLength={80} autoComplete="name" aria-invalid={invalido('nome')} /></label>
        <label className="rc-campo"><span>WhatsApp</span><input name="whatsapp" type="tel" required inputMode="tel" placeholder="(92) 9 0000-0000" autoComplete="tel" aria-invalid={invalido('whatsapp')} /></label>
        <label className="rc-campo"><span>E-mail</span><input name="email" type="email" required autoComplete="email" aria-invalid={invalido('email')} /></label>
        <label className="rc-campo"><span>Instagram</span><input name="instagram" placeholder="@seuperfil" autoComplete="off" aria-invalid={invalido('instagram')} /></label>
        <label className="rc-campo rc-campo--largo"><span>Cidade</span><input name="cidade" required maxLength={60} autoComplete="address-level2" aria-invalid={invalido('cidade')} /></label>
      </div>
      <fieldset className="rc-papel" aria-invalid={invalido('tipo')}>
        <legend>Quero ser</legend>
        <label><input type="radio" name="tipo" value="influencer" /><span><b>Influencer</b><small>vendo pelo meu link</small></span></label>
        <label><input type="radio" name="tipo" value="recrutador" /><span><b>Recrutador</b><small>monto uma equipe</small></span></label>
      </fieldset>
      {/* campo-isca para robôs: pessoa não vê nem preenche */}
      <input name="site" tabIndex={-1} autoComplete="off" className="so-leitor" aria-hidden="true" />
      <label className="rc-termos">
        <input name="consentimento" type="checkbox" />
        <span>Li e aceito a <Link href="/privacidade#promoters">política de privacidade</Link>. A Royals usa estes dados só para analisar o meu cadastro e falar comigo sobre o programa.</span>
      </label>
      {estado.tipo === 'erro' ? <p className="rc-form__erro" role="alert">{estado.msg}</p> : null}
      <button className="botao botao--lg" type="submit" disabled={estado.tipo === 'enviando'}>
        {estado.tipo === 'enviando' ? 'Enviando' : 'Quero ser promoter'}
        <span className="seta" aria-hidden="true">→</span>
      </button>
    </form>
  );
}
