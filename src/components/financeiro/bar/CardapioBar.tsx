'use client';
// Cardápio do bar (Humberto, 06/12/2026): combos, drinks e doses montados com os itens do bar. Editor do produto
// (nome, tipo, preço e o que vai nele; vários itens = "qualquer um destes", como as 3 latas de Red Bull; quantidade em
// unidades ou dose em ml) e a contagem dos vendidos, que baixa o disponível para venda solta na hora.
import { useActionState, useState } from 'react';
import { excluirProdutoCardapio, salvarProdutoCardapio, salvarVendidosCardapio, type EstadoBar } from '@/app/painel/_financeiro/acoes-bar';
import { enviarSemLimpar } from '@/components/painel/enviar';
import { TIPOS_CARDAPIO } from '@/lib/financeiro/bar';
import { Passo } from './ContagemBar';

const Aviso = ({ e }: { e: EstadoBar }) => e?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p> : e?.ok ? <p className="fin-aviso fin-aviso--ok" role="status">{e.ok}</p> : null;

export type ItemOpcao = { id: number; produto: string; vol: number | null };
export type CompUI = { itemIds: number[]; modo: 'un' | 'dose'; qtd: string; doseMl: string; garrafaMl: string };
export type ProdutoUI = { id: number; nome: string; tipo: string; preco: string; precoTxt: string; qtdVendida: number | null; receitaTxt: string; compsTxt: string[]; comps: CompUI[] };

const compVazio = (): CompUI => ({ itemIds: [], modo: 'un', qtd: '1', doseMl: '50', garrafaMl: '' });

function EditorProduto({ eventoId, itens, p, aoFechar }: { eventoId: number; itens: ItemOpcao[]; p: ProdutoUI | null; aoFechar: () => void }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(salvarProdutoCardapio, null);
  const [comps, setComps] = useState<CompUI[]>(p?.comps.length ? p.comps : [compVazio()]);
  const mudar = (k: number, x: Partial<CompUI>) => setComps((cs) => cs.map((c, j) => (j === k ? { ...c, ...x } : c)));
  const alternar = (k: number, id: number) => mudar(k, { itemIds: comps[k].itemIds.includes(id) ? comps[k].itemIds.filter((x) => x !== id) : [...comps[k].itemIds, id] });

  return (
    <form onSubmit={enviarSemLimpar(acao)} className="bar-form bar-cdp-form" aria-label={p ? `Editar ${p.nome}` : 'Novo produto do cardápio'}>
      <input type="hidden" name="eventoId" value={eventoId} />
      {p ? <input type="hidden" name="id" value={p.id} /> : null}
      <input type="hidden" name="comps" value={JSON.stringify(comps)} />
      <label className="fin-campo"><span>Nome no cardápio</span><input name="nome" defaultValue={p?.nome ?? ''} required maxLength={120} placeholder="Combo Tanqueray + 4 Red Bull" /></label>
      <div className="fin-linha2">
        <label className="fin-campo"><span>Tipo</span>
          <select name="tipo" defaultValue={p?.tipo ?? 'combo'}>{Object.entries(TIPOS_CARDAPIO).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
        </label>
        <label className="fin-campo"><span>Preço de venda (R$)</span><input name="preco" defaultValue={p?.preco ?? ''} inputMode="decimal" required placeholder="380,00" /></label>
      </div>
      <span className="fin-rot">O que vai no produto</span>
      {comps.map((c, k) => {
        const unico = c.itemIds.length === 1 ? itens.find((i) => i.id === c.itemIds[0]) : null;
        const precisaGarrafa = c.modo === 'dose' && c.itemIds.length > 0 && !itens.find((i) => i.id === c.itemIds[0])?.vol;
        return (
          <div key={k} className="bar-cdp-comp">
            <div className="bar-cdp-comp__cab">
              <b>Componente {k + 1}</b>
              {comps.length > 1 ? <button type="button" className="fin-mini fin-mini--perigo" onClick={() => setComps((cs) => cs.filter((_, j) => j !== k))}>Tirar</button> : null}
            </div>
            <div className="bar-cdp-modo" role="radiogroup" aria-label={`Como conta o componente ${k + 1}`}>
              <label className="fin-check"><input type="radio" checked={c.modo === 'un'} onChange={() => mudar(k, { modo: 'un' })} /><span>Unidades</span></label>
              <label className="fin-check"><input type="radio" checked={c.modo === 'dose'} onChange={() => mudar(k, { modo: 'dose' })} /><span>Dose (ml)</span></label>
            </div>
            <div className="fin-linha2">
              {c.modo === 'un'
                ? <label className="fin-campo"><span>Quantidade</span><input value={c.qtd} onChange={(ev) => mudar(k, { qtd: ev.target.value })} inputMode="decimal" aria-label={`Quantidade do componente ${k + 1}`} /></label>
                : <label className="fin-campo"><span>Dose (ml)</span><input value={c.doseMl} onChange={(ev) => mudar(k, { doseMl: ev.target.value.replace(/[^\d]/g, '') })} inputMode="numeric" aria-label={`Dose em ml do componente ${k + 1}`} /></label>}
              {precisaGarrafa ? <label className="fin-campo"><span>ml da garrafa</span><input value={c.garrafaMl} onChange={(ev) => mudar(k, { garrafaMl: ev.target.value.replace(/[^\d]/g, '') })} inputMode="numeric" placeholder="750" aria-label={`ml da garrafa do componente ${k + 1}`} /></label>
                : c.modo === 'dose' && unico?.vol ? <p className="fin-sub" style={{ margin: 0, alignSelf: 'end', fontSize: 13 }}>Garrafa de {unico.vol} ml: {Math.round((unico.vol / (Number(c.doseMl) || 1)) * 10) / 10} doses</p> : <span />}
            </div>
            <fieldset className="bar-cdp-itens">
              <legend className="fin-sub" style={{ fontSize: 12 }}>Item do bar {c.itemIds.length > 1 ? `· qualquer um destes ${c.itemIds.length}` : '(marque mais de um se qualquer um serve, ex.: sabores)'}</legend>
              {itens.map((i) => (
                <label key={i.id} className={`fin-check ${c.itemIds.includes(i.id) ? 'marcado' : ''}`}><input type="checkbox" checked={c.itemIds.includes(i.id)} onChange={() => alternar(k, i.id)} /><span>{i.produto}</span></label>
              ))}
            </fieldset>
          </div>
        );
      })}
      <div className="bar-botoes">
        <button type="button" className="fin-mini" onClick={() => setComps((cs) => [...cs, compVazio()])}>+ Componente</button>
      </div>
      <Aviso e={e} />
      <div className="bar-botoes">
        <button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : p ? 'Salvar produto' : 'Pôr no cardápio'}</button>
        <button type="button" className="fin-mini" onClick={aoFechar}>Cancelar</button>
      </div>
    </form>
  );
}

/** lista do cardápio + editor (adicionar/editar/tirar). editavel = bar aberto e evento aberto. */
export function EditorCardapio({ eventoId, itens, produtos, editavel }: { eventoId: number; itens: ItemOpcao[]; produtos: ProdutoUI[]; editavel: boolean }) {
  const [aberto, setAberto] = useState<number | 'novo' | null>(null);
  return (
    <div className="bar-cdp">
      {produtos.length ? (
        <ul className="bar-cdp-lista">
          {produtos.map((p) => (
            <li key={p.id} className="bar-cdp-prod">
              {aberto === p.id ? <EditorProduto key={p.id} eventoId={eventoId} itens={itens} p={p} aoFechar={() => setAberto(null)} /> : (
                <>
                  <div className="bar-cdp-prod__cab">
                    <span className="bar-selo bar-selo--cdp">{TIPOS_CARDAPIO[p.tipo as keyof typeof TIPOS_CARDAPIO] ?? p.tipo}</span>
                    <b>{p.nome}</b>
                    <span className="bar-cdp-prod__preco">{p.precoTxt}</span>
                  </div>
                  <p className="bar-cdp-prod__comp">{p.compsTxt.join(' + ')}</p>
                  <div className="bar-cdp-prod__pe">
                    <span>vendidos <b>{p.qtdVendida == null ? '—' : p.qtdVendida.toLocaleString('pt-BR')}</b>{p.qtdVendida ? <> · <b className="verde">{p.receitaTxt}</b></> : null}</span>
                    {editavel ? (
                      <span className="bar-botoes">
                        <button type="button" className="fin-mini" onClick={() => setAberto(p.id)}>Editar</button>
                        <form action={excluirProdutoCardapio}><input type="hidden" name="eventoId" value={eventoId} /><input type="hidden" name="id" value={p.id} /><button className="fin-mini fin-mini--perigo" aria-label={`Tirar ${p.nome} do cardápio`}>Tirar</button></form>
                      </span>
                    ) : null}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="fin-vazio">Nenhum produto no cardápio ainda. Combos e drinks montados com os itens do bar entram aqui.</p>}
      {editavel ? (aberto === 'novo'
        ? <EditorProduto key="novo" eventoId={eventoId} itens={itens} p={null} aoFechar={() => setAberto(null)} />
        : <div><button type="button" className="botao botao--secundario botao--sm" onClick={() => setAberto('novo')}>+ Combo, drink ou dose</button></div>) : null}
    </div>
  );
}

/** contagem dos vendidos do cardápio na aba (pode ser durante o evento) */
export function ContarVendidos({ eventoId, produtos }: { eventoId: number; produtos: { id: number; nome: string; qtdVendida: number | null }[] }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(salvarVendidosCardapio, null);
  const [vals, setVals] = useState<Record<number, string>>(Object.fromEntries(produtos.map((p) => [p.id, p.qtdVendida == null ? '' : String(p.qtdVendida)])));
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="bar-cel bar-cdp-contar">
      <input type="hidden" name="eventoId" value={eventoId} />
      <input type="hidden" name="cardapio" value={JSON.stringify(produtos.map((p) => ({ id: p.id, qtd: vals[p.id] ?? '' })))} />
      {produtos.map((p) => (
        <div key={p.id} className="bar-it">
          <div className="bar-it__lin"><span className="bar-it__nome">{p.nome}</span><Passo valor={vals[p.id] ?? ''} onChange={(v) => setVals((s) => ({ ...s, [p.id]: v }))} rotulo={`Vendidos de ${p.nome}`} /></div>
        </div>
      ))}
      <Aviso e={e} />
      <div><button className="botao botao--secundario botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar vendidos do cardápio'}</button></div>
    </form>
  );
}
