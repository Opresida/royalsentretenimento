import Link from 'next/link';
import { alternarMostrar } from '@/app/painel/_financeiro/acoes';
import type { FinLancamento } from '@/db/schema';
import { dataCurta, detalheUnidade, reais } from '@/lib/financeiro/dinheiro';
import { ehParcial, pagamentoTxt, pagoDe, saldoDe, type PagamentoParcial } from '@/lib/financeiro/pagamentos';
import { Clipe, Olho, OlhoFechado } from './icones';

export type LancLista = FinLancamento & { pagamentos?: PagamentoParcial[] };

// sinal e parcelas (17/12/2026): "Sinal 10.12 · R$ 5.000,00", um por linha, logo abaixo da descrição
export function pags(l: { pagamentos?: PagamentoParcial[] }) {
  if (!l.pagamentos?.length) return null;
  return l.pagamentos.map((p) => <small key={p.id} className="fin-item__un fin-item__pag">{pagamentoTxt(p)}</small>);
}

// situação do pago em parte: selo "Parcial", quanto já foi e quanto falta, com a barrinha do quanto já foi pago
export function Parcial({ l }: { l: { valor: number; quitado: boolean; pagamentos?: { valor: number }[] | null; vencimento?: string | null } }) {
  const pago = pagoDe(l);
  return (
    <span className="fin-sit-parcial" title={`Pago ${reais(pago)} de ${reais(l.valor)}; falta ${reais(saldoDe(l))}`}>
      <b className="fin-parcial">Parcial</b>
      <span>pago {reais(pago)}</span>
      <span>falta {reais(saldoDe(l))}{l.vencimento ? ` · vence ${dataCurta(l.vencimento)}` : ''}</span>
      <i className="fin-parcial__barra" aria-hidden><i style={{ width: `${Math.min(100, (pago / Math.max(1, l.valor)) * 100)}%` }} /></i>
    </span>
  );
}

// "300 × R$ 0,70" logo abaixo da descrição, nos lançamentos por unidade
export function un(l: { quantidade?: string | null; valorUnitario?: string | null }) {
  const d = detalheUnidade(l);
  return d ? <small className="fin-item__un">{d}</small> : null;
}

// Lista de lançamentos: cartão no celular, tabela no computador (mesmo HTML, CSS muda).
export function ListaLancamentos({ lancs, vazio, socios, travado }: { lancs: LancLista[]; vazio: string; socios: boolean; travado?: boolean }) {
  if (!lancs.length) return <p className="fin-vazio">{vazio}</p>;
  return (
    <>
      <div className="fin-lista__cab" aria-hidden><span>Data</span><span>Descrição</span><span>Categoria</span><span>Situação</span><span>Comprovante</span><span>Valor</span></div>
      <ul className="fin-lista">
        {lancs.map((l) => {
          const pend = !l.quitado;
          const parcial = ehParcial(l);
          const sit = l.tipo === 'custo' ? (pend ? 'A pagar' : 'Pago') : pend ? 'A receber' : 'Recebido';
          const automatico = l.origem === 'royals_tickets' || l.origem === 'promoters' || l.origem === 'bonus' || l.origem === 'bar_consignado';
          const editavel = l.origem !== 'fechamento' && !automatico && !travado;
          return (
            <li key={l.id} className="fin-item">
              {editavel ? <Link className="fin-item__desc" href={`/painel/financeiro/lancar?id=${l.id}`}>{l.descricao}{un(l)}{pags(l)}</Link> : <span className="fin-item__desc">{l.descricao}{un(l)}{pags(l)}</span>}
              <span className={`fin-item__valor ${l.tipo === 'receita' ? 'verde' : 'vermelho'}`}>{l.tipo === 'receita' ? '+ ' : '− '}{reais(l.valor)}</span>
              <span className="fin-item__meta">
                <span className="fin-item__data">{dataCurta(l.data)}</span>
                <span className="fin-cat">{l.categoria}</span>{automatico ? <span className="fin-cat fin-cat--auto" title={l.origem === 'promoters' ? 'Fechamento das comissões de promoters (aba Promoters)' : l.origem === 'bar_consignado' ? 'Fechamento do bar consignado (aba Bar)' : l.origem === 'bonus' ? 'Prêmio do bônus dos promoters (Bônus)' : 'Vendas pagas pelo site, atualizado sozinho'}>automático</span> : null}
                {parcial ? <Parcial l={l} /> : <span className={pend ? 'ambar' : l.tipo === 'receita' ? 'verde' : ''}>{sit}{pend && l.vencimento ? ` · vence ${dataCurta(l.vencimento)}` : ''}</span>}
                <span>
                  {l.comprovanteId ? (
                    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="fin-clips">
                        <a className="fin-clip" href={`/painel/financeiro/comprovante/${l.comprovanteId}`} target="_blank" rel="noreferrer" title={l.comprovantesExtras?.length ? `Comprovante 1 de ${l.comprovantesExtras.length + 1}` : undefined}><Clipe />ver</a>
                        {(l.comprovantesExtras ?? []).map((c, i) => (
                          <a key={c} className="fin-clip fin-clip--n" href={`/painel/financeiro/comprovante/${c}`} target="_blank" rel="noreferrer" title={`Comprovante ${i + 2} de ${l.comprovantesExtras.length + 1}`}>{i + 2}</a>
                        ))}
                      </span>
                      {socios ? (
                        <form action={alternarMostrar} style={{ display: 'inline' }}>
                          <input type="hidden" name="id" value={l.id} />
                          <button className={`fin-olho ${l.mostrarAoSocio ? 'fin-olho--on' : ''}`} title={l.mostrarAoSocio ? `Os sócios veem ${l.comprovantesExtras?.length ? 'estes comprovantes' : 'este comprovante'}. Toque para esconder.` : 'Escondido dos sócios. Toque para mostrar.'}>
                            {l.mostrarAoSocio ? <Olho /> : <OlhoFechado />}{l.mostrarAoSocio ? 'sócios veem' : 'oculto'}
                          </button>
                        </form>
                      ) : null}
                    </span>
                  ) : <span>—</span>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
