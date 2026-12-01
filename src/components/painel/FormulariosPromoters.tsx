'use client';
// Formulários da gestão de promoters: criar recrutador/influencer, editar (status), trocar de equipe e criar a senha.
import { enviarSemLimpar } from './enviar';
import { useActionState, useState } from 'react';
import { aprovarCadastro, criarPromoter, definirSenhaPromoter, editarPromoter, trocarEquipe, type Estado } from '@/app/painel/_promoters/acoes';

function Aviso({ e }: { e: Estado }) {
  if (e?.erro) return <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p>;
  if (e?.ok) return <p className="fin-aviso fin-aviso--ok" role="status">{e.ok}</p>;
  return null;
}

type Recrutador = { id: number; nome: string; codigo: string; status: string };
type Dados = { id?: number; nome?: string; whatsapp?: string | null; email?: string | null; pix?: string | null; codigo?: string; status?: string };

function Campos({ p, codigoAuto }: { p?: Dados; codigoAuto?: boolean }) {
  const [nome, setNome] = useState(p?.nome ?? '');
  const [codigo, setCodigo] = useState(p?.codigo ?? '');
  const [mexeu, setMexeu] = useState(!codigoAuto);
  const sugerido = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/)[0]?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) ?? '';
  return (
    <>
      <div className="pn-grade pn-grade--2">
        <label className="fin-campo"><span>Nome</span><input name="nome" value={nome} onChange={(x) => setNome(x.target.value)} required maxLength={60} autoComplete="off" /></label>
        <label className="fin-campo"><span>Código do link</span>
          <input name="codigo" value={mexeu ? codigo : sugerido} onChange={(x) => { setMexeu(true); setCodigo(x.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); }} required minLength={3} maxLength={20} style={{ textTransform: 'uppercase' }} autoComplete="off" />
          <small>Link: qualquer página do evento com ?p={(mexeu ? codigo : sugerido) || 'CODIGO'}</small>
        </label>
      </div>
      <div className="pn-grade pn-grade--3">
        <label className="fin-campo"><span>WhatsApp</span><input type="tel" name="whatsapp" defaultValue={p?.whatsapp ?? ''} inputMode="tel" placeholder="(92) 9…" autoComplete="off" /></label>
        <label className="fin-campo"><span>E-mail</span><input type="email" name="email" defaultValue={p?.email ?? ''} autoComplete="off" /></label>
        <label className="fin-campo"><span>Chave Pix (para receber)</span><input name="pix" defaultValue={p?.pix ?? ''} maxLength={140} placeholder="CPF, e-mail, celular ou aleatória" autoComplete="off" /></label>
      </div>
    </>
  );
}

export function FormNovoPromoter({ tipo, recrutadores }: { tipo: 'recrutador' | 'influencer'; recrutadores: Recrutador[] }) {
  const [chave, setChave] = useState(0);
  // criou: o formulário volta limpo para o próximo cadastro (com erro, o que foi digitado fica)
  const [e, acao, enviando] = useActionState<Estado, FormData>(async (antes, f) => {
    const r = await criarPromoter(antes, f);
    if (r?.ok) setChave((k) => k + 1);
    return r;
  }, null);
  const disponiveis = recrutadores.filter((r) => r.status !== 'desligado');
  if (tipo === 'influencer' && !disponiveis.length) return <p className="fin-sub">Crie primeiro um recrutador: todo influencer entra na equipe de um recrutador.</p>;
  return (
    <form key={chave} onSubmit={enviarSemLimpar(acao)} className="pn-form">
      <input type="hidden" name="tipo" value={tipo} />
      <Campos codigoAuto />
      {tipo === 'influencer' ? (
        <label className="fin-campo"><span>Recrutador (equipe)</span>
          <select name="recrutadorId" defaultValue="" required>
            <option value="" disabled>Escolha o recrutador</option>
            {disponiveis.map((r) => <option key={r.id} value={r.id}>{r.nome} · {r.codigo}{r.status === 'pausado' ? ' (pausado)' : ''}</option>)}
          </select>
        </label>
      ) : <p className="pn-dica">Recrutador não tem recrutador: são só 2 níveis (recrutador → influencer).</p>}
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Criando…' : 'Criar e gerar convite'}</button></div>
    </form>
  );
}

export function FormEditarPromoter({ p }: { p: Dados & { id: number } }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(editarPromoter, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form">
      <input type="hidden" name="id" value={p.id} />
      <Campos p={p} />
      <div className="fin-campo"><span>Status</span>
        <div className="fin-alternar fin-alternar--3" role="radiogroup" aria-label="Status">
          {(['ativo', 'pausado', 'desligado'] as const).map((s) => (
            <label key={s}><input type="radio" name="status" value={s} defaultChecked={p.status === s} /><span>{s}</span></label>
          ))}
        </div>
        <small>Pausado ou desligado: o link dele para de valer (a compra segue normal, sem o convite).</small>
      </div>
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar'}</button></div>
    </form>
  );
}

export function FormTrocarEquipe({ id, atual, recrutadores }: { id: number; atual: number | null; recrutadores: Recrutador[] }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(trocarEquipe, null);
  const opcoes = recrutadores.filter((r) => r.status !== 'desligado' && r.id !== atual);
  if (!opcoes.length) return null;
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form">
      <input type="hidden" name="id" value={id} />
      <label className="fin-campo"><span>Trocar de equipe</span>
        <select name="recrutadorId" defaultValue="" required>
          <option value="" disabled>Novo recrutador</option>
          {opcoes.map((r) => <option key={r.id} value={r.id}>{r.nome} · {r.codigo}</option>)}
        </select>
        <small>As vendas já feitas continuam contando para a equipe antiga.</small>
      </label>
      <Aviso e={e} />
      <div><button className="botao botao--secundario botao--sm" disabled={enviando}>{enviando ? 'Trocando…' : 'Trocar'}</button></div>
    </form>
  );
}

export function FormSenhaPromoter({ convite }: { convite: string }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(definirSenhaPromoter, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="fin-form">
      <input type="hidden" name="convite" value={convite} />
      <label className="fin-campo"><span>Nova senha</span><input type="password" name="senha" autoComplete="new-password" minLength={10} required /><small>Pelo menos 10 caracteres.</small></label>
      <label className="fin-campo"><span>Repita a senha</span><input type="password" name="confirmar" autoComplete="new-password" minLength={10} required /></label>
      <Aviso e={e} />
      <button className="botao botao--lg" disabled={enviando}>{enviando ? 'Salvando…' : 'Criar senha'}</button>
    </form>
  );
}

/** aprovar um pedido de cadastro da página pública: escolhe o papel, o código do link e (influencer) a equipe */
export function FormAprovarCadastro({ id, nome, tipo, recrutadores }: { id: number; nome: string; tipo: string | null; recrutadores: Recrutador[] }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(aprovarCadastro, null);
  const [papel, setPapel] = useState(tipo === 'recrutador' ? 'recrutador' : 'influencer');
  const sugerido = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/)[0]?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) ?? '';
  const disponiveis = recrutadores.filter((r) => r.status !== 'desligado');
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form pn-aprovar">
      <input type="hidden" name="id" value={id} />
      <div className="fin-alternar" role="radiogroup" aria-label="Papel">
        {(['influencer', 'recrutador'] as const).map((t) => (
          <label key={t}><input type="radio" name="tipo" value={t} checked={papel === t} onChange={() => setPapel(t)} /><span>{t}</span></label>
        ))}
      </div>
      <label className="fin-campo"><span>Código do link</span><input name="codigo" defaultValue={sugerido} required minLength={3} maxLength={20} style={{ textTransform: 'uppercase' }} autoComplete="off" /></label>
      {papel === 'influencer' ? (
        disponiveis.length ? (
          <label className="fin-campo"><span>Recrutador (equipe)</span>
            <select name="recrutadorId" defaultValue="" required>
              <option value="" disabled>Escolha o recrutador</option>
              {disponiveis.map((r) => <option key={r.id} value={r.id}>{r.nome} · {r.codigo}{r.status === 'pausado' ? ' (pausado)' : ''}</option>)}
            </select>
          </label>
        ) : <p className="pn-dica">Crie primeiro um recrutador: todo influencer entra na equipe de um recrutador.</p>
      ) : null}
      <Aviso e={e} />
      <div><button className="fin-mini fin-mini--ouro" disabled={enviando}>{enviando ? 'Criando…' : 'Aprovar e gerar convite'}</button></div>
    </form>
  );
}
