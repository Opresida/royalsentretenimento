'use client';
// Aba Custos do evento (pedido do Humberto em 05/12/2026): alterna Lançamentos | Por categoria, lupa que filtra ao
// digitar (sem acento e sem maiúscula: descrição, categoria, valor, data e situação) e "Exportar PDF" no papel timbrado
// com a visão e o filtro que estão na tela. A visão, a busca e a categoria ficam no endereço (?visao=&q=&cat=), então
// recarregar a página ou o "atualizado agora" do AoVivo não perdem o que foi filtrado.
import { useEffect, useMemo, useRef, useState } from 'react';
import { filtrarLancamentos, linkPdfCustos, nLanc, porCategoria, type VisaoCustos } from '@/lib/financeiro/busca-custos';
import { pct, reais } from '@/lib/financeiro/dinheiro';
import { saldoDe } from '@/lib/financeiro/pagamentos';
import { Arquivo, Lupa } from './icones';
import { ListaLancamentos, type LancLista } from './ListaLancamentos';

type Props = {
  eventoId: number; lancs: LancLista[]; socios: boolean; travado: boolean;
  inicial: { visao: VisaoCustos; q: string; cat: string | null };
};

export function AbaCustos({ eventoId, lancs, socios, travado, inicial }: Props) {
  const [visao, setVisao] = useState<VisaoCustos>(inicial.visao);
  const [q, setQ] = useState(inicial.q);
  const [cat, setCat] = useState<string | null>(inicial.cat);
  const busca = useRef<HTMLInputElement>(null);

  // a categoria escolhida só vale na lista de lançamentos; a visão por categoria mostra todas (respeitando a busca)
  const catAtiva = visao === 'lancamentos' ? cat : null;
  const filtrados = useMemo(() => filtrarLancamentos(lancs, q, catAtiva), [lancs, q, catAtiva]);
  const grupos = useMemo(() => porCategoria(visao === 'categorias' ? filtrados : []), [visao, filtrados]);
  const totalGeral = useMemo(() => lancs.reduce((s, l) => s + l.valor, 0), [lancs]);
  const totalFiltrado = useMemo(() => filtrados.reduce((s, l) => s + l.valor, 0), [filtrados]);
  // a pagar = SALDO (o sinal e as parcelas já pagos saem daqui; o total continua o compromisso)
  const aPagar = useMemo(() => filtrados.reduce((s, l) => s + saldoDe(l), 0), [filtrados]);
  const filtrando = !!q.trim() || !!catAtiva;

  // guarda visão, busca e categoria no endereço, sem recarregar a página
  useEffect(() => {
    const u = new URL(window.location.href);
    const por = (k: string, v: string | null) => (v ? u.searchParams.set(k, v) : u.searchParams.delete(k));
    por('visao', visao === 'categorias' ? 'categorias' : null);
    por('q', q.trim() || null);
    por('cat', cat);
    if (u.href !== window.location.href) window.history.replaceState(window.history.state, '', u.href);
  }, [visao, q, cat]);

  const limpar = () => { setQ(''); busca.current?.focus(); };
  const abrirCategoria = (c: string) => { setCat(c); setVisao('lancamentos'); window.scrollTo({ top: Math.max(0, (busca.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 120), behavior: 'smooth' }); };

  return (
    <>
      <div className="fin-custos-ferr">
        <div className="fin-alternar fin-alternar--baixo fin-custos-visao" role="radiogroup" aria-label="Como ver os custos">
          <label><input type="radio" name="visao-custos" value="lancamentos" checked={visao === 'lancamentos'} onChange={() => setVisao('lancamentos')} /><span>Lançamentos</span></label>
          <label><input type="radio" name="visao-custos" value="categorias" checked={visao === 'categorias'} onChange={() => setVisao('categorias')} /><span>Por categoria</span></label>
        </div>
        <div className={`fin-busca ${q ? 'fin-busca--cheia' : ''}`} role="search">
          <Lupa className="fin-busca__lupa" />
          <input ref={busca} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.preventDefault(); setQ(''); } }}
            placeholder="Descrição, categoria ou valor" aria-label="Buscar nos custos" autoComplete="off" enterKeyHint="search" />
          {q ? <button type="button" className="fin-busca__limpar" onClick={limpar} aria-label="Limpar a busca">Limpar</button> : null}
        </div>
        <a className="fin-mini fin-custos-pdf" href={linkPdfCustos(eventoId, visao, q, cat)} target="_blank" rel="noreferrer" title="Relatório de custos no papel timbrado da Royals, com a visão e a busca atuais"><Arquivo />Exportar PDF</a>
      </div>

      <div className="fin-custos-status" aria-live="polite">
        <span>
          {filtrando ? <><b>{filtrados.length}</b> de {nLanc(lancs.length)} · total filtrado <b>{reais(totalFiltrado)}</b></> : <>{nLanc(lancs.length)} · <b>{reais(totalGeral)}</b></>}
          {aPagar ? <> · pago <b>{reais((filtrando ? totalFiltrado : totalGeral) - aPagar)}</b> · a pagar <b className="ambar">{reais(aPagar)}</b></> : null}
        </span>
        {catAtiva ? <span className="fin-custos-cat">Categoria <b>{catAtiva}</b><button type="button" className="fin-mini" onClick={() => setCat(null)}>Ver todas</button></span> : null}
      </div>

      {visao === 'lancamentos' ? (
        <ListaLancamentos lancs={filtrados} vazio={filtrando ? 'Nenhum custo encontrado com essa busca.' : 'Nenhum custo lançado.'} socios={socios} travado={travado} />
      ) : grupos.linhas.length ? (
        <div className="fin-catvisao">
          <div className="fin-catvisao__cab" aria-hidden><span>Categoria</span><span>Lançamentos</span><span>% do total</span><span>Total</span></div>
          <ul className="fin-catvisao__lista">
            {grupos.linhas.map((g) => (
              <li key={g.categoria}>
                <button type="button" className="fin-catlinha" onClick={() => abrirCategoria(g.categoria)} aria-label={`${g.categoria}: ${reais(g.total)}, ${nLanc(g.n)}. Ver os lançamentos`}>
                  <span className="fin-catlinha__nome">{g.categoria}</span>
                  <span className="fin-catlinha__n">{nLanc(g.n)}</span>
                  <span className="fin-catlinha__pct">{pct(g.bp)}</span>
                  <b className="fin-catlinha__total">{reais(g.total)}</b>
                  <span className="fin-barra fin-catlinha__barra"><i style={{ width: `${g.bp / 100}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
          <div className="fin-catvisao__total">
            <span className="fin-catlinha__nome">{filtrando ? 'Total filtrado' : 'Total geral'}</span>
            <span className="fin-catlinha__n">{nLanc(grupos.n)} · {grupos.linhas.length} {grupos.linhas.length === 1 ? 'categoria' : 'categorias'}</span>
            <span className="fin-catlinha__pct">100%</span>
            <b className="fin-catlinha__total">{reais(grupos.total)}</b>
          </div>
          <p className="fin-sub" style={{ fontSize: 12, marginTop: 12 }}>Toque numa categoria para ver os lançamentos dela.</p>
        </div>
      ) : (
        <p className="fin-vazio">{filtrando ? 'Nenhum custo encontrado com essa busca.' : 'Nenhum custo lançado.'}</p>
      )}
    </>
  );
}
