import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Timbrado } from '@/components/contratos/Contrato';
import { Imprimir } from '@/components/financeiro/AoVivo';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { filtrarLancamentos, lerVisao, nLanc, porCategoria, situacao } from '@/lib/financeiro/busca-custos';
import { STATUS_EVENTO } from '@/lib/financeiro/calculo';
import { lerEvento } from '@/lib/financeiro/dados';
import { dataCurta, dataLonga, detalheUnidade, pct, reais } from '@/lib/financeiro/dinheiro';
import { ehParcial, pagoDe, saldoDe } from '@/lib/financeiro/pagamentos';
import { BOOKING_CONTATOS, EMPRESA, SITE_URL } from '@/lib/site';
import '@/app/contratos/contratos.css';
import '@/app/pedido-bar/pedido-bar.css';

export const metadata = { title: 'Relatório de custos' };

// Relatório de custos do evento no papel timbrado da Royals (mesmo molde do /contratos e do pedido do bar: A4 por
// window.print, cabeçalho e rodapé em thead/tfoot e número de página pelo @page). Mostra a visão e o filtro que estavam
// na aba Custos (?visao=categorias, ?q= busca, ?cat= categoria), com as mesmas funções de busca da tela.
// Pagamentos parciais (17/12/2026): cada lançamento mostra total, pago e saldo; o sinal e as parcelas saem em linhas
// logo abaixo (data, descrição, valor). O resumo traz Total de custos, Pago e A pagar (o saldo).
export default async function RelatorioCustos({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ visao?: string; q?: string; cat?: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const id = Number((await params).id);
  const sp = await searchParams;
  const d = await lerEvento(id);
  if (!d) notFound();
  const { ev, lancs } = d;
  const visao = lerVisao(sp.visao);
  const q = (sp.q ?? '').trim();
  const todos = lancs.filter((l) => l.tipo === 'custo');
  const cat = visao === 'lancamentos' && sp.cat && todos.some((l) => l.categoria === sp.cat) ? sp.cat : null;
  // na ordem da data (do mais antigo ao mais novo), como a prestação de contas
  const lista = filtrarLancamentos(todos, q, cat).sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
  const g = porCategoria(lista);
  const totalGeral = todos.reduce((s, l) => s + l.valor, 0);
  const pago = lista.reduce((s, l) => s + pagoDe(l), 0);
  const nParcial = lista.filter(ehParcial).length;
  const filtrando = !!q || !!cat;
  const emitido = new Date().toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const voltar = `/painel/financeiro/eventos/${id}?aba=custos${visao === 'categorias' ? '&visao=categorias' : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}${cat ? `&cat=${encodeURIComponent(cat)}` : ''}`;
  const filtroTxt = [q && `busca "${q}"`, cat && `categoria ${cat}`].filter(Boolean).join(' · ');

  return (
    <div className="bar-doc-pagina">
      <div className="fin-nao-imprime bar-botoes" style={{ marginBottom: 16 }}>
        <Imprimir />
        <Link className="botao botao--secundario" href={voltar}>Voltar</Link>
      </div>
      <div className="bar-doc">
        <Timbrado artista={null} empresa={EMPRESA} booking={BOOKING_CONTATOS[0].exibido} site={SITE_URL} rotulo="Relatório de custos" contato="contato@royalsentretenimento.com">
          <div className="cdoc-titulo">
            <span className="cdoc-sobre">Financeiro Royals · emitido em {emitido}</span>
            <h2>Custos do evento</h2>
            <p className="cdoc-sub">{[ev.nome, ev.data && dataLonga(ev.data), ev.local].filter(Boolean).join(' · ')}</p>
          </div>

          <table className="cdoc-ficha">
            <tbody>
              <tr><th>Evento</th><td><b>{ev.nome}</b>{ev.edicao ? ` · edição ${ev.edicao}` : ''} · {STATUS_EVENTO[ev.status] ?? ev.status}</td></tr>
              <tr><th>Data do evento</th><td>{[ev.data ? dataLonga(ev.data) : 'sem data', ev.local].filter(Boolean).join(' · ')}</td></tr>
              <tr><th>Visão</th><td>{visao === 'categorias' ? 'Por categoria' : 'Lançamentos'}</td></tr>
              <tr><th>Filtro</th><td>{filtroTxt || 'nenhum: todos os custos do evento'}</td></tr>
              <tr><th>Lançamentos</th><td>{filtrando ? `${lista.length} de ${nLanc(todos.length)}` : nLanc(todos.length)}</td></tr>
              <tr><th>{filtrando ? 'Total filtrado' : 'Total de custos'}</th><td><b>{reais(g.total)}</b>{filtrando ? ` · total do evento ${reais(totalGeral)}` : ''}</td></tr>
              <tr><th>Pago</th><td>{reais(pago)}{nParcial ? ` · inclui sinal/parcelas de ${nLanc(nParcial)} pago${nParcial === 1 ? '' : 's'} em parte` : ''}</td></tr>
              <tr><th>A pagar</th><td><b>{reais(g.total - pago)}</b></td></tr>
            </tbody>
          </table>

          {!lista.length ? <p className="cdoc-nota">Nenhum custo encontrado{filtrando ? ' com esse filtro' : ''}.</p> : visao === 'categorias' ? (
            <>
              <h3 className="cdoc-clausula">Custos por categoria</h3>
              <table className="pb-itens cr-tabela">
                <thead><tr><th>Categoria</th><th>Lançamentos</th><th>% do total</th><th>Pago</th><th>A pagar</th><th>Total</th></tr></thead>
                <tbody>{g.linhas.map((x) => <tr key={x.categoria}><td>{x.categoria}</td><td>{x.n}</td><td>{pct(x.bp)}</td><td>{reais(x.pago)}</td><td>{reais(x.aPagar)}</td><td>{reais(x.total)}</td></tr>)}</tbody>
                <tfoot><tr><td>{filtrando ? 'Total filtrado' : 'Total geral'}</td><td>{g.n}</td><td>100%</td><td>{reais(pago)}</td><td>{reais(g.total - pago)}</td><td>{reais(g.total)}</td></tr></tfoot>
              </table>
            </>
          ) : (
            <>
              <h3 className="cdoc-clausula">Lançamentos{cat ? ` · ${cat}` : ''}</h3>
              <table className="pb-itens cr-tabela cr-tabela--lanc">
                <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Situação</th><th>Total</th><th>Pago</th><th>Saldo</th></tr></thead>
                {lista.map((l) => (
                  // um tbody por lançamento: o lançamento e os pagamentos dele não se separam na troca de página
                  <tbody key={l.id} className={l.pagamentos.length ? 'cr-grupo' : undefined}>
                    <tr><td>{dataCurta(l.data)}</td><td>{l.descricao}{detalheUnidade(l) ? <small> · {detalheUnidade(l)}</small> : null}</td><td>{l.categoria}</td><td>{situacao(l)}{!l.quitado && l.vencimento ? <small> · vence {dataCurta(l.vencimento)}</small> : null}</td><td>{reais(l.valor)}</td><td>{pagoDe(l) ? reais(pagoDe(l)) : '—'}</td><td>{saldoDe(l) ? reais(saldoDe(l)) : '—'}</td></tr>
                    {l.pagamentos.map((p) => (
                      <tr key={p.id} className="cr-pag"><td>{dataCurta(p.data)}</td><td>– {p.descricao}{p.comprovanteId ? <small> · comprovante anexado</small> : null}</td><td /><td>pagamento</td><td /><td>{reais(p.valor)}</td><td /></tr>
                    ))}
                  </tbody>
                ))}
                <tfoot><tr><td colSpan={4}>{filtrando ? 'Total filtrado' : 'Total geral'} · {nLanc(lista.length)}</td><td>{reais(g.total)}</td><td>{reais(pago)}</td><td>{reais(g.total - pago)}</td></tr></tfoot>
              </table>
              {g.linhas.length > 1 ? (
                <>
                  <h3 className="cdoc-clausula">Resumo por categoria</h3>
                  <table className="pb-itens cr-tabela">
                    <thead><tr><th>Categoria</th><th>Lançamentos</th><th>% do total</th><th>Pago</th><th>A pagar</th><th>Total</th></tr></thead>
                    <tbody>{g.linhas.map((x) => <tr key={x.categoria}><td>{x.categoria}</td><td>{x.n}</td><td>{pct(x.bp)}</td><td>{reais(x.pago)}</td><td>{reais(x.aPagar)}</td><td>{reais(x.total)}</td></tr>)}</tbody>
                    <tfoot><tr><td>Total</td><td>{g.n}</td><td>100%</td><td>{reais(pago)}</td><td>{reais(g.total - pago)}</td><td>{reais(g.total)}</td></tr></tfoot>
                  </table>
                </>
              ) : null}
            </>
          )}

          <p className="cdoc-nota" style={{ marginTop: '6mm' }}>Valores em reais. Documento gerado pelo Financeiro Royals em {emitido} (horário de Manaus).</p>
        </Timbrado>
      </div>
    </div>
  );
}
