import Link from 'next/link';
import { sql } from 'drizzle-orm';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { dataLonga } from '@/lib/financeiro/dinheiro';
import { rodar } from '@/lib/tickets/estoque';

export const metadata = { title: 'Portaria' };

// /painel/portaria: quem já entrou em cada evento. O leitor de QR continua em /portaria (senha da equipe da porta).
export default async function PortariaPainel() {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const eventos = await rodar(sql`
    select e.id, coalesce(e.nome, e.slug) as nome, e.data, e.slug, e.fin_evento_id,
      coalesce(sum(p.pessoas) filter (where p.status in ('pago', 'chargeback') and not p.teste), 0) as vendidos,
      coalesce(sum(p.entraram) filter (where p.status in ('pago', 'chargeback') and not p.teste), 0) as entraram
    from tk_eventos e left join tk_pedidos p on p.evento_id = e.id
    group by e.id order by e.data desc nulls last, e.id desc`);
  return (
    <>
      <div className="fin-cab">
        <div><p className="fin-rot fin-rot--ouro">Royals Tickets</p><h1 className="fin-titulo">Portaria</h1>
          <p className="fin-sub">O leitor de QR da porta abre no celular da equipe, com a senha da portaria.</p></div>
        <div className="fin-cab__acoes"><a className="botao" href="/portaria" target="_blank" rel="noreferrer">Abrir o leitor</a></div>
      </div>
      {eventos.length ? (
        <div className="fin-bloco">
          <table className="pn-tabela">
            <thead><tr><th>Evento</th><th>Data</th><th className="num">Entraram</th><th>Detalhe</th></tr></thead>
            <tbody>{eventos.map((e) => (
              <tr key={String(e.id)}>
                <td><b>{String(e.nome)}</b></td>
                <td data-r="Data">{e.data ? dataLonga(String(e.data)) : '—'}</td>
                <td data-r="Entraram" className="num">{Number(e.entraram)} de {Number(e.vendidos)}</td>
                <td data-r="Detalhe">{e.fin_evento_id ? <Link className="fin-mini" href={`/painel/financeiro/eventos/${e.fin_evento_id}?aba=ingressos`}>Por setor e horário</Link> : <span className="fin-sub" style={{ fontSize: 13 }}>ligue a uma edição do Financeiro</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <div className="fin-bloco fin-vazio"><b>Nenhum evento com venda ainda</b></div>}
    </>
  );
}
