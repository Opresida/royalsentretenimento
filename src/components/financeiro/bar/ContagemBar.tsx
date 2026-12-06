'use client';
// Telas de celular do bar consignado: CONFERÊNCIA DA ENTREGA (quanto chegou de fato, falta/sobra na hora, quem conferiu,
// foto opcional da nota) e DEVOLUÇÃO + PERDAS (o que volta ao fornecedor e, em linha separada, perda/quebra/cortesia
// com motivo; vendido = chegou − voltou − perdas). Quem confere: um dos sócios da Royals (decisão do Humberto, 03/12/2026).
import { startTransition, useActionState, useRef, useState } from 'react';
import { conferirEntrega, salvarDevolucao, type EstadoBar } from '@/app/painel/_financeiro/acoes-bar';
import { enviarSemLimpar } from '@/components/painel/enviar';
import { reduzirFoto } from '@/components/financeiro/FormLancamento';
import { Arquivo, Camera } from '@/components/financeiro/icones';
import { fechamentoBar, type ProdutoCalc } from '@/lib/financeiro/bar';

const fmt = (x: number) => x.toLocaleString('pt-BR');
const inteiro = (t: string) => { const v = Number(String(t).replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0; };

export function Passo({ valor, onChange, rotulo }: { valor: string; onChange: (v: string) => void; rotulo: string }) {
  const n = inteiro(valor);
  return (
    <span className="bar-passo">
      <button type="button" onClick={() => onChange(String(Math.max(0, n - 1)))} aria-label={`Menos 1 em ${rotulo}`}>−</button>
      <input value={valor} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" aria-label={rotulo} />
      <button type="button" onClick={() => onChange(String(n + 1))} aria-label={`Mais 1 em ${rotulo}`}>+</button>
    </span>
  );
}

function Conferente({ pessoas, padrao, nome = 'conferente' }: { pessoas: string[]; padrao: string; nome?: string }) {
  return (
    <label className="fin-campo"><span>Quem conferiu</span>
      <select name={nome} defaultValue={padrao} required>
        {!padrao ? <option value="">Escolha…</option> : null}
        {pessoas.map((p) => <option key={p}>{p}</option>)}
      </select>
    </label>
  );
}

export type ItemEntrega = { id: number; produto: string; pedido: number; entregue: number | null };

export function ConferirEntrega({ eventoId, itens, pessoas, padrao, agoraTxt, fotoAtual }: { eventoId: number; itens: ItemEntrega[]; pessoas: string[]; padrao: string; agoraTxt: string; fotoAtual: boolean }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(conferirEntrega, null);
  const [vals, setVals] = useState<Record<number, string>>(Object.fromEntries(itens.map((i) => [i.id, String(i.entregue ?? i.pedido)])));
  const [foto, setFoto] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  async function escolher(ev: React.ChangeEvent<HTMLInputElement>) {
    const f = ev.target.files?.[0];
    if (!f) return;
    const menor = f.type.startsWith('image/') ? await reduzirFoto(f) : f;
    const dt = new DataTransfer(); dt.items.add(menor);
    if (campo.current) campo.current.files = dt.files;
    setFoto(`${menor.name} · ${(menor.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
  }

  const totalPedido = itens.reduce((s, i) => s + i.pedido, 0);
  const totalChegou = itens.reduce((s, i) => s + inteiro(vals[i.id] ?? '0'), 0);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="bar-cel">
      <input type="hidden" name="eventoId" value={eventoId} />
      <input type="hidden" name="itens" value={JSON.stringify(itens.map((i) => ({ id: i.id, entregue: vals[i.id] ?? '' })))} />
      {itens.map((i) => {
        const chegou = inteiro(vals[i.id] ?? '0');
        const dif = chegou - i.pedido;
        return (
          <div key={i.id} className={`bar-it ${dif < 0 ? 'bar-it--falta' : dif > 0 ? 'bar-it--sobra' : ''}`}>
            <div className="bar-it__nome">{i.produto}</div>
            <div className="bar-it__lin"><span>pedido {fmt(i.pedido)}</span><Passo valor={vals[i.id] ?? ''} onChange={(v) => setVals((s) => ({ ...s, [i.id]: v }))} rotulo={`Chegou de ${i.produto}`} /></div>
            <div className="bar-it__lin"><span /><span className={`bar-selo ${dif < 0 ? 'bar-selo--falta' : dif > 0 ? 'bar-selo--sobra' : 'bar-selo--ok'}`}>{dif < 0 ? `Faltou ${fmt(-dif)}` : dif > 0 ? `Sobrou ${fmt(dif)}` : 'Completo'}</span></div>
          </div>
        );
      })}
      <p className="fin-sub bar-cel__soma">Pedido {fmt(totalPedido)} · chegou <b>{fmt(totalChegou)}</b>{totalChegou !== totalPedido ? <span className={totalChegou < totalPedido ? 'vermelho' : 'ambar'}> · {totalChegou < totalPedido ? `faltou ${fmt(totalPedido - totalChegou)}` : `sobrou ${fmt(totalChegou - totalPedido)}`}</span> : null}</p>
      <div className="bar-foto">
        <span className="fin-rot">Foto da nota / canhoto (opcional)</span>
        {foto ? <small className="verde">{foto}</small> : fotoAtual ? <small className="fin-sub" style={{ margin: 0 }}>Já tem uma foto guardada. Mandar outra troca a anterior.</small> : null}
        <input ref={campo} type="file" name="foto" accept="image/*,application/pdf" hidden onChange={escolher} id="bar-foto-arq" />
        <input type="file" accept="image/*" capture="environment" hidden onChange={escolher} id="bar-foto-cam" />
        <div className="bar-foto__botoes">
          <label htmlFor="bar-foto-cam" className="fin-mini"><Camera />Câmera</label>
          <label htmlFor="bar-foto-arq" className="fin-mini"><Arquivo />Arquivo</label>
        </div>
      </div>
      <Conferente pessoas={pessoas} padrao={padrao} />
      <p className="fin-sub" style={{ margin: 0, fontSize: 12 }}>Fica registrado: quem conferiu, data e hora ({agoraTxt}).</p>
      {e?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p> : null}
      <div className="bar-cel__salvar"><button className="botao" disabled={enviando}>{enviando ? 'Salvando…' : 'Confirmar entrega'}</button></div>
    </form>
  );
}

export type ItemDevolucao = { id: number; produto: string; pedido: number; custo: string; preco: string | null; entregue: number; devolvido: number | null; perdas: { tipo: string; qtd: number; motivo: string }[] };
type LinhaPerda = { tipo: string; qtd: string; motivo: string };

export function Devolucao({ eventoId, itens, cardapio, pessoas, padrao, podeFechar }: { eventoId: number; itens: ItemDevolucao[]; cardapio: ProdutoCalc[]; pessoas: string[]; padrao: string; podeFechar: string | null }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(salvarDevolucao, null);
  const [dev, setDev] = useState<Record<number, string>>(Object.fromEntries(itens.map((i) => [i.id, String(i.devolvido ?? 0)])));
  const [perdas, setPerdas] = useState<Record<number, LinhaPerda[]>>(Object.fromEntries(itens.map((i) => [i.id, i.perdas.map((p) => ({ tipo: p.tipo, qtd: String(p.qtd), motivo: p.motivo }))])));
  const mudarPerda = (id: number, k: number, p: Partial<LinhaPerda>) => setPerdas((s) => ({ ...s, [id]: s[id].map((x, j) => (j === k ? { ...x, ...p } : x)) }));
  const payload = itens.map((i) => ({ id: i.id, devolvido: dev[i.id] ?? '', perdas: perdas[i.id] ?? [] }));
  const vendidoTotal = itens.reduce((s, i) => s + (i.entregue - inteiro(dev[i.id] ?? '0') - (perdas[i.id] ?? []).reduce((a, p) => a + inteiro(p.qtd), 0)), 0);
  // cardápio (combos, drinks, doses): vendidos contados aqui; a conta ao vivo mostra o avulso e o furo de cada item
  const [vend, setVend] = useState<Record<number, string>>(Object.fromEntries(cardapio.map((p) => [p.id, p.qtdVendida == null ? '' : String(p.qtdVendida)])));
  const vivo = fechamentoBar(
    itens.map((i) => ({ id: i.id, produto: i.produto, qtdPedida: i.pedido, custoUnit: i.custo, precoVenda: i.preco, qtdEntregue: i.entregue, qtdDevolvida: inteiro(dev[i.id] ?? '0') })),
    itens.flatMap((i) => (perdas[i.id] ?? []).map((p) => ({ itemId: i.id, tipo: p.tipo, qtd: inteiro(p.qtd) }))),
    cardapio.map((p) => ({ ...p, qtdVendida: vend[p.id]?.trim() ? inteiro(vend[p.id]) : null })),
  );
  const linhaViva = (id: number) => vivo.linhas.find((l) => l.id === id);

  return (
    // o botão apertado (Salvar ou Fechar) vai junto: FormData(form, submitter)
    <form onSubmit={(ev) => { ev.preventDefault(); const f = new FormData(ev.currentTarget, (ev.nativeEvent as SubmitEvent).submitter as HTMLElement | null); startTransition(() => acao(f)); }} className="bar-cel">
      <input type="hidden" name="eventoId" value={eventoId} />
      <input type="hidden" name="itens" value={JSON.stringify(payload)} />
      <input type="hidden" name="cardapio" value={JSON.stringify(cardapio.map((p) => ({ id: p.id, qtd: vend[p.id] ?? '' })))} />
      {cardapio.length ? (
        <>
          <h2 className="fin-rot bar-cel__secao">Vendidos do cardápio</h2>
          {cardapio.map((p) => (
            <div key={p.id} className="bar-it bar-it--cdp">
              <div className="bar-it__lin"><span className="bar-it__nome">{p.nome}</span><Passo valor={vend[p.id] ?? ''} onChange={(v) => setVend((s) => ({ ...s, [p.id]: v }))} rotulo={`Vendidos de ${p.nome}`} /></div>
            </div>
          ))}
          <p className="fin-sub bar-cel__soma">Pelo caixa ou pelas fichas. Cada combo e drink baixa as garrafas e latas que leva.</p>
          <h2 className="fin-rot bar-cel__secao">O que volta ao fornecedor</h2>
        </>
      ) : null}
      {itens.map((i) => {
        const ps = perdas[i.id] ?? [];
        const lv = linhaViva(i.id);
        const qPerdas = ps.reduce((a, p) => a + inteiro(p.qtd), 0);
        const vendido = i.entregue - inteiro(dev[i.id] ?? '0') - qPerdas;
        return (
          <div key={i.id} className={`bar-it ${vendido < 0 ? 'bar-it--falta' : ''}`}>
            <div className="bar-it__nome">{i.produto}</div>
            <div className="bar-it__lin"><span>chegou {fmt(i.entregue)}</span><span className="bar-it__rot">voltou</span></div>
            <div className="bar-it__lin"><span /><Passo valor={dev[i.id] ?? ''} onChange={(v) => setDev((s) => ({ ...s, [i.id]: v }))} rotulo={`Voltou de ${i.produto}`} /></div>
            {ps.map((p, k) => (
              <div key={k} className="bar-perda">
                <select value={p.tipo} onChange={(ev) => mudarPerda(i.id, k, { tipo: ev.target.value })} aria-label={`Tipo da linha ${k + 1} de ${i.produto}`}>
                  <option value="perda">Perda</option><option value="quebra">Quebra</option><option value="cortesia">Cortesia</option>
                </select>
                <input value={p.qtd} onChange={(ev) => mudarPerda(i.id, k, { qtd: ev.target.value.replace(/[^\d]/g, '') })} inputMode="numeric" placeholder="qtd" aria-label={`Quantidade da linha ${k + 1} de ${i.produto}`} />
                <input value={p.motivo} onChange={(ev) => mudarPerda(i.id, k, { motivo: ev.target.value })} placeholder="motivo" maxLength={200} aria-label={`Motivo da linha ${k + 1} de ${i.produto}`} className="bar-perda__motivo" />
                <button type="button" className="fin-mini fin-mini--perigo" onClick={() => setPerdas((s) => ({ ...s, [i.id]: s[i.id].filter((_, j) => j !== k) }))} aria-label={`Tirar a linha ${k + 1} de ${i.produto}`}>×</button>
              </div>
            ))}
            <div className="bar-it__lin">
              <button type="button" className="fin-mini" onClick={() => setPerdas((s) => ({ ...s, [i.id]: [...(s[i.id] ?? []), { tipo: 'perda', qtd: '', motivo: '' }] }))}>+ Perda, quebra ou cortesia</button>
              <span>vendido <b className={vendido < 0 ? 'vermelho' : 'ouro'}>{fmt(vendido)}</b></span>
            </div>
            {lv?.usado ? (
              <div className="bar-it__lin bar-it__cdp">
                <span>no cardápio {fmt(lv.noCardapio)}</span>
                {lv.excesso > 0 ? <span className="bar-selo bar-selo--falta">Cardápio passa {fmt(lv.excesso)}</span>
                  : lv.furo > 0 ? <span className="bar-selo bar-selo--sobra">Furo {fmt(lv.furo)}</span>
                  : lv.semPreco ? <span className="bar-selo bar-selo--ok">Bateu</span> : <span>avulso <b>{fmt(lv.avulso)}</b></span>}
              </div>
            ) : null}
          </div>
        );
      })}
      <p className="fin-sub bar-cel__soma">Vendido no total: <b className="ouro">{fmt(vendidoTotal)}</b>. Perda, quebra e cortesia ficam em linha separada: não voltam e não viram venda (o custo é pago ao fornecedor).</p>
      <Conferente pessoas={pessoas} padrao={padrao} />
      {e?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p> : null}
      <div className="bar-cel__salvar bar-cel__salvar--dois">
        <button className="botao botao--secundario" name="acao" value="salvar" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar contagem'}</button>
        <button className="botao" name="acao" value="fechar" disabled={enviando || !!podeFechar} title={podeFechar ?? undefined}>Fechar o bar</button>
      </div>
      {podeFechar ? <p className="fin-sub" style={{ margin: 0, fontSize: 12 }}>{podeFechar}</p> : null}
    </form>
  );
}
