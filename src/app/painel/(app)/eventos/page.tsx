import Link from 'next/link';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { dataLonga } from '@/lib/financeiro/dinheiro';
import { listarEventosVenda } from '@/lib/tickets/painel';
import { aberturaDe } from '@/lib/tickets/catalogo';

export const metadata = { title: 'Eventos' };

// /painel/eventos: os eventos à venda pela Royals Tickets, cadastrados aqui (antes ficavam no código).
export default async function EventosVenda() {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const { cadastrados, doCodigo } = await listarEventosVenda();
  return (
    <>
      <div className="fin-cab">
        <div>
          <p className="fin-rot fin-rot--ouro">Royals Tickets</p>
          <h1 className="fin-titulo">Eventos</h1>
          <p className="fin-sub">Cada evento monta a própria venda: setores, produtos, lotes e a comissão dos promoters.</p>
        </div>
        <div className="fin-cab__acoes"><Link className="botao" href="/painel/eventos/novo">+ Novo evento</Link></div>
      </div>

      {cadastrados.length ? (
        <div className="fin-bloco">
          <table className="pn-tabela">
            <thead><tr><th>Evento</th><th>Data</th><th className="num">Lotação</th><th className="num">Vendidos</th><th>Venda</th><th>Promoters</th></tr></thead>
            <tbody>
              {cadastrados.map((e) => (
                <tr key={e.id}>
                  <td><Link href={`/painel/eventos/${e.id}`}><b>{e.nome}</b></Link><br /><small className="fin-sub" style={{ fontSize: 12 }}>/{e.slug}/checkout</small></td>
                  <td data-r="Data">{e.data ? dataLonga(e.data) : '—'}{e.hora ? ` · ${aberturaDe(e.hora).replace('a partir das ', '')}` : ''}</td>
                  <td data-r="Lotação" className="num">{e.ocupado} / {e.capacidade}</td>
                  <td data-r="Vendidos (pagos)" className="num">{e.vendidos.pessoas}</td>
                  <td data-r="Venda"><span className={`pn-st ${e.vendasAbertas ? 'pn-st--ativo' : 'pn-st--desligado'}`}>{e.vendasAbertas ? 'Aberta' : 'Fechada'}</span></td>
                  <td data-r="Promoters"><span className={`pn-st ${e.programaPromoters ? 'pn-st--ligado' : 'pn-st--desligado'}`}>{e.programaPromoters ? 'Ligado' : 'Desligado'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="fin-bloco fin-vazio"><b>Nenhum evento cadastrado</b>Crie o primeiro evento para montar setores, produtos e lotes.</div>
      )}

      {doCodigo.length ? (
        <div className="fin-bloco">
          <div className="fin-bloco__cab"><h2 className="fin-h2">No catálogo antigo (código)</h2></div>
          <p className="fin-sub">Estes ainda vendem pelo catálogo escrito em src/data/tickets.ts. Criar um evento com o mesmo endereço passa a venda para o painel, mantendo os pedidos.</p>
          <ul className="fin-lista">{doCodigo.map((e) => <li key={e.slug} className="fin-item"><span className="fin-item__desc">{e.nome} · /{e.slug}</span><span className="fin-item__valor">{dataLonga(e.data)}</span></li>)}</ul>
        </div>
      ) : null}
    </>
  );
}
