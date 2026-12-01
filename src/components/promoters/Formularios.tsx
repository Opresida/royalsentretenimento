'use client';
// Formulários e botões da área do promoter (fase 2): entrar, esqueci/redefinir a senha, cadastro pelo link do recrutador,
// link de venda (copiar / WhatsApp) e o pedido de convidado free. Envio por onSubmit (um erro não apaga o que foi digitado).
import { useActionState, useState } from 'react';
import { enviarSemLimpar } from '@/components/painel/enviar';
import { cadastrarPelaEquipe, entrarPromoter, esqueciSenha, pedirConvidadoAcao, redefinirSenha, type Estado } from '@/app/painel/_promoter/acoes';

function Aviso({ e }: { e: Estado }) {
  if (e?.erro) return <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p>;
  if (e?.ok) return <p className="fin-aviso fin-aviso--ok" role="status">{e.ok}</p>;
  return null;
}

export function FormEntrarPromoter() {
  const [e, acao, enviando] = useActionState<Estado, FormData>(entrarPromoter, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="fin-form">
      <label className="fin-campo"><span>Celular ou e-mail</span><input name="identificador" autoComplete="username" inputMode="email" placeholder="(92) 9 9999-0000" required /></label>
      <label className="fin-campo"><span>Senha</span><input type="password" name="senha" autoComplete="current-password" required /></label>
      <Aviso e={e} />
      <button className="botao botao--lg" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
    </form>
  );
}

export function FormEsqueci() {
  const [e, acao, enviando] = useActionState<Estado, FormData>(esqueciSenha, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="fin-form">
      <label className="fin-campo"><span>Celular ou e-mail do cadastro</span><input name="identificador" autoComplete="username" required /></label>
      <Aviso e={e} />
      <button className="botao botao--lg" disabled={enviando}>{enviando ? 'Enviando…' : 'Mandar o link'}</button>
    </form>
  );
}

export function FormRedefinir({ token }: { token: string }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(redefinirSenha, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="fin-form">
      <input type="hidden" name="token" value={token} />
      <label className="fin-campo"><span>Nova senha</span><input type="password" name="senha" autoComplete="new-password" minLength={10} required /><small>Pelo menos 10 caracteres.</small></label>
      <label className="fin-campo"><span>Repita a senha</span><input type="password" name="confirmar" autoComplete="new-password" minLength={10} required /></label>
      <Aviso e={e} />
      <button className="botao botao--lg" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar a nova senha'}</button>
    </form>
  );
}

export function FormCadastroEquipe({ token }: { token: string }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(cadastrarPelaEquipe, null);
  const [codigo, setCodigo] = useState('');
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="fin-form">
      <input type="hidden" name="token" value={token} />
      <label className="fin-campo"><span>Nome e sobrenome</span><input name="nome" autoComplete="name" maxLength={60} required /></label>
      <label className="fin-campo"><span>WhatsApp com DDD</span><input type="tel" name="whatsapp" inputMode="tel" autoComplete="tel" placeholder="(92) 9 9999-0000" required /></label>
      <label className="fin-campo"><span>E-mail</span><input type="email" name="email" autoComplete="email" required /></label>
      <label className="fin-campo"><span>Código do seu link</span>
        <input name="codigo" value={codigo} onChange={(x) => setCodigo(x.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20))} minLength={3} maxLength={20} required autoComplete="off" style={{ textTransform: 'uppercase' }} />
        <small>Seu link vai ser /evento?p={codigo || 'CODIGO'} (3 a 20 letras ou números).</small>
      </label>
      <label className="fin-campo"><span>Senha</span><input type="password" name="senha" autoComplete="new-password" minLength={10} required /><small>Pelo menos 10 caracteres.</small></label>
      <label className="fin-campo"><span>Repita a senha</span><input type="password" name="confirmar" autoComplete="new-password" minLength={10} required /></label>
      <Aviso e={e} />
      <button className="botao botao--lg" disabled={enviando}>{enviando ? 'Criando…' : 'Entrar na equipe'}</button>
    </form>
  );
}

/** link pronto: mostra, copia e abre o WhatsApp com a mensagem */
export function BotoesLink({ link, mensagem, rotulo = 'Meu link' }: { link: string; mensagem: string; rotulo?: string }) {
  const [ok, setOk] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); } catch {
      const t = document.createElement('textarea'); t.value = link; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
    }
    setOk(true); setTimeout(() => setOk(false), 1800);
  };
  return (
    <>
      <p className="prm-link" aria-label={rotulo}>{link}</p>
      <div className="prm-botoes">
        <button type="button" className="botao botao--sm" onClick={copiar}>{ok ? 'Copiado' : 'Copiar'}</button>
        <a className="botao botao--secundario botao--sm" href={`https://wa.me/?text=${encodeURIComponent(`${mensagem} ${link}`)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </div>
    </>
  );
}

export function FormConvidado({ eventoId }: { eventoId: number }) {
  const [chave, setChave] = useState(0);
  const [e, acao, enviando] = useActionState<Estado, FormData>(async (antes, f) => {
    const r = await pedirConvidadoAcao(antes, f);
    if (r?.ok) setChave((k) => k + 1);
    return r;
  }, null);
  return (
    <>
      <form key={chave} onSubmit={enviarSemLimpar(acao)} className="fin-form">
        <input type="hidden" name="eventoId" value={eventoId} />
        <label className="fin-campo"><span>Nome e sobrenome do convidado</span><input name="nome" maxLength={100} autoComplete="off" required /></label>
        <label className="fin-campo"><span>E-mail do convidado</span><input type="email" name="email" maxLength={120} autoComplete="off" required /><small>O QR da entrada chega neste e-mail quando a Royals aprovar.</small></label>
        <button className="botao botao--sm" disabled={enviando}>{enviando ? 'Enviando…' : 'Pôr na lista'}</button>
      </form>
      <Aviso e={e} />
    </>
  );
}
