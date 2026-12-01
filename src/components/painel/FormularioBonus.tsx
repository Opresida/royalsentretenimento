'use client';
// Formulário do desafio (tela 11 do storyboard): nome, evento ou período, início/fim e "quem ganha" com o prêmio de cada um.
// Envia por onSubmit (sem o reset do React 19: um erro não apaga o que foi digitado) e leva o botão clicado
// (Salvar rascunho · Publicar no mural).
import { startTransition, useActionState, useState, type FormEvent } from 'react';
import { salvarDesafio, type EstadoBonus } from '@/app/painel/_bonus/acoes';

type Tipo = 'recrutador_campea' | 'influencer_campea' | 'top1_geral' | 'meta_equipe';
const OPCOES: { tipo: Tipo; rotulo: string; dica: string }[] = [
  { tipo: 'recrutador_campea', rotulo: 'Recrutador da equipe que mais vender', dica: 'A equipe com o maior valor vendido no período.' },
  { tipo: 'influencer_campea', rotulo: 'Influencer top 1 da equipe campeã', dica: 'Quem mais vendeu pelo próprio link dentro da equipe campeã.' },
  { tipo: 'top1_geral', rotulo: 'Top 1 geral (qualquer equipe)', dica: 'Quem mais vendeu pelo próprio link, de qualquer equipe.' },
  { tipo: 'meta_equipe', rotulo: 'Meta da equipe', dica: 'Toda equipe que bater o valor ganha (o prêmio vai para o recrutador).' },
];

export type ValoresDesafio = {
  id?: number; nome?: string; eventoId?: number | null; inicio?: string; fim?: string;
  categorias?: { tipo: Tipo; premio: string; dinheiro: string; meta: string }[];
};

export function FormularioBonus({ eventos, v }: { eventos: { id: number; nome: string; data: string | null }[]; v?: ValoresDesafio }) {
  const [e, acao, enviando] = useActionState<EstadoBonus, FormData>(salvarDesafio, null);
  const marcadas = new Set((v?.categorias ?? []).map((c) => c.tipo));
  const [ligadas, setLigadas] = useState<Set<Tipo>>(v ? marcadas : new Set<Tipo>(['recrutador_campea', 'influencer_campea']));
  const cat = (t: Tipo) => v?.categorias?.find((c) => c.tipo === t);
  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const quem = (ev.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const f = new FormData(ev.currentTarget);
    f.set('acao', quem?.value === 'publicar' ? 'publicar' : 'salvar');
    startTransition(() => acao(f));
  };
  return (
    <form onSubmit={enviar} className="pn-form" noValidate>
      {v?.id ? <input type="hidden" name="id" value={v.id} /> : null}
      <label className="fin-campo"><span>Nome do desafio</span><input name="nome" defaultValue={v?.nome ?? ''} maxLength={80} placeholder="Ex.: Equipe campeã do evento" autoComplete="off" /></label>
      <div className="pn-grade pn-grade--3">
        <label className="fin-campo"><span>Evento</span>
          <select name="eventoId" defaultValue={v?.eventoId ?? ''}>
            <option value="">Só o período (todos os eventos)</option>
            {eventos.map((x) => <option key={x.id} value={x.id}>{x.nome}{x.data ? ` · ${x.data.split('-').reverse().slice(0, 2).join('/')}` : ''}</option>)}
          </select>
          <small>Só eventos com o programa de promoters ligado.</small>
        </label>
        <label className="fin-campo"><span>Início (Manaus)</span><input type="datetime-local" name="inicio" defaultValue={v?.inicio ?? ''} /></label>
        <label className="fin-campo"><span>Fim (Manaus)</span><input type="datetime-local" name="fim" defaultValue={v?.fim ?? ''} /><small>Ao chegar o fim, o resultado congela sozinho.</small></label>
      </div>

      <div className="fin-campo"><span>Quem ganha (pode combinar)</span>
        <div className="bn-cats">
          {OPCOES.map((o) => {
            const on = ligadas.has(o.tipo);
            const c = cat(o.tipo);
            return (
              <div key={o.tipo} className={`bn-cat${on ? ' bn-cat--on' : ''}`}>
                <label className="fin-check">
                  <input type="checkbox" name={`cat_${o.tipo}`} checked={on} onChange={(x) => setLigadas((s) => { const n = new Set(s); if (x.target.checked) n.add(o.tipo); else n.delete(o.tipo); return n; })} />
                  <span>{o.rotulo}<small>{o.dica}</small></span>
                </label>
                <div className="bn-cat__campos" hidden={!on}>
                  {o.tipo === 'meta_equipe' ? <label className="fin-campo"><span>Meta (valor vendido, R$)</span><input name="meta" inputMode="decimal" defaultValue={c?.meta ?? ''} placeholder="Ex.: 5.000,00" autoComplete="off" /></label> : null}
                  <label className="fin-campo"><span>Prêmio</span><input name={`premio_${o.tipo}`} defaultValue={c?.premio ?? ''} maxLength={120} placeholder="Ex.: camarote, garrafa, R$ em dinheiro" autoComplete="off" /></label>
                  <label className="fin-campo"><span>Valor em dinheiro (opcional)</span><input name={`dinheiro_${o.tipo}`} inputMode="decimal" defaultValue={c?.dinheiro ?? ''} placeholder="Só se o prêmio for dinheiro" autoComplete="off" /><small>Preenchido = dá para lançar como custo no Financeiro ao entregar.</small></label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="pn-dica">Conta como venda: <b>valor vendido (R$)</b> em pedidos <b>pagos</b> dentro do período (e do evento, se escolhido). Reembolsado, teste e convidado free não contam. Empate: fica na frente quem chegou primeiro ao valor. Publicado, aparece no mural de todos os promoters.</p>
      {e?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p> : null}
      <div className="bn-botoes">
        <button className="botao botao--sm" name="acao" value="publicar" disabled={enviando}>{enviando ? 'Salvando…' : 'Publicar no mural'}</button>
        <button className="botao botao--secundario botao--sm" name="acao" value="salvar" disabled={enviando}>Salvar rascunho</button>
      </div>
    </form>
  );
}
