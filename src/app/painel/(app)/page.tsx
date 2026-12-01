import Link from 'next/link';
import { sql } from 'drizzle-orm';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { dataLonga } from '@/lib/financeiro/dinheiro';
import { rodar } from '@/lib/tickets/estoque';

export const metadata = { title: 'Visão geral' };

// /painel: porta de entrada da área interna da Royals. Mesmo login do Financeiro.
export default async function VisaoGeral() {
  const admin = await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date());
  const [eventos, promoters] = await Promise.all([
    rodar(sql`select id, nome, data, slug, capacidade, ocupado, vendas_abertas, programa_promoters from tk_eventos where cadastrado and (data is null or data >= ${hoje}) order by data nulls last, id`),
    rodar(sql`select tipo, count(*) as n from pr_promoters where status = 'ativo' group by tipo`),
  ]);
  const nProm = (t: string) => Number(promoters.find((p) => p.tipo === t)?.n ?? 0);
  return (
    <>
      <div className="fin-cab">
        <div>
          <p className="fin-rot fin-rot--ouro">Painel Royals</p>
          <h1 className="fin-titulo">Olá, {admin.nome.split(' ')[0]}</h1>
          <p className="fin-sub">Financeiro, eventos à venda, promoters e portaria num lugar só.</p>
        </div>
      </div>

      <div className="fin-kpis">
        <div className="fin-kpi"><span className="fin-rot">Eventos à frente</span><b>{eventos.length}</b><small>cadastrados para vender</small></div>
        <div className="fin-kpi"><span className="fin-rot">Recrutadores ativos</span><b>{nProm('recrutador')}</b></div>
        <div className="fin-kpi"><span className="fin-rot">Influencers ativos</span><b>{nProm('influencer')}</b></div>
        <div className="fin-kpi"><span className="fin-rot">Programa ligado</span><b>{eventos.filter((e) => e.programa_promoters === true || e.programa_promoters === 't').length}</b><small>{eventos.length === 1 ? 'evento' : 'eventos'}</small></div>
      </div>

      {eventos.length ? (
        <div className="fin-bloco">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Próximos eventos</h2><Link className="fin-mini" href="/painel/eventos">Todos</Link></div>
          <table className="pn-tabela">
            <thead><tr><th>Evento</th><th>Data</th><th className="num">Lotação</th><th>Venda</th></tr></thead>
            <tbody>{eventos.map((e) => (
              <tr key={String(e.id)}>
                <td><Link href={`/painel/eventos/${e.id}`}><b>{String(e.nome)}</b></Link></td>
                <td data-r="Data">{e.data ? dataLonga(String(e.data)) : '—'}</td>
                <td data-r="Lotação" className="num">{Number(e.ocupado)} / {Number(e.capacidade)}</td>
                <td data-r="Venda"><span className={`pn-st ${e.vendas_abertas === true || e.vendas_abertas === 't' ? 'pn-st--ativo' : 'pn-st--desligado'}`}>{e.vendas_abertas === true || e.vendas_abertas === 't' ? 'Aberta' : 'Fechada'}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}

      <div className="pn-atalhos">
        <Link className="pn-atalho" href="/painel/financeiro"><b>Financeiro</b><span>Caixa da Royals, eventos, séries, sócios e prestação de contas.</span></Link>
        <Link className="pn-atalho" href="/painel/eventos"><b>Eventos</b><span>Setores, produtos, lotes e comissão de cada evento à venda.</span></Link>
        <Link className="pn-atalho" href="/painel/promoters/gestao"><b>Promoters</b><span>Recrutadores, influencers, códigos de link e convites.</span></Link>
        <Link className="pn-atalho" href="/painel/portaria"><b>Portaria</b><span>Quem já entrou em cada evento e o leitor de QR da porta.</span></Link>
        <Link className="pn-atalho" href="/painel/bonus"><b>Bônus</b><span>Desafios entre as equipes, prêmios e o mural dos promoters.</span></Link>
      </div>
    </>
  );
}
