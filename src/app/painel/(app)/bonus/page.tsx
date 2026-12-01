import Link from 'next/link';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { agora, reais } from '@/lib/financeiro/dinheiro';
import { dataHora, encerrarVencidos, listarDesafios, placarDe, type Desafio } from '@/lib/promoters/bonus';

export const metadata = { title: 'Bônus' };

// /painel/bonus (tela 11 do storyboard): desafios no ar, rascunhos e o histórico (encerrados com os vencedores).
const ROTULO: Record<string, [string, string]> = {
  rascunho: ['rascunho', 'pn-st--pausado'], publicado: ['no ar', 'pn-st--ativo'], encerrado: ['encerrado', 'pn-st--ouro'], cancelado: ['cancelado', 'pn-st--desligado'],
};

async function Linha({ d }: { d: Desafio }) {
  const [rot, cls] = d.status === 'publicado' && d.inicio.getTime() > agora() ? ['agendado', 'pn-st--convite'] : ROTULO[d.status];
  const lider = d.status === 'publicado' || d.status === 'encerrado' ? (await placarDe(d)).equipes[0] : null;
  return (
    <tr>
      <td><Link href={`/painel/bonus/${d.id}`}><b>{d.nome}</b></Link><small className="pn-origem">{d.eventoNome ?? 'Só o período (todos os eventos)'}</small></td>
      <td data-r="Período">{dataHora(d.inicio)} → {dataHora(d.fimEfetivo ?? d.fim)}</td>
      <td data-r={d.status === 'encerrado' ? 'Campeã' : 'Líder'}>{lider && lider.valor > 0 ? `Equipe de ${lider.nome} · ${reais(lider.valor, { inteiro: true })}` : '—'}</td>
      <td data-r="Situação"><span className={`pn-st ${cls}`}>{rot}</span></td>
    </tr>
  );
}

export default async function Bonus({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  await encerrarVencidos();
  const sp = await searchParams;
  const todos = await listarDesafios();
  const abas = [['ativos', 'No ar e rascunhos'], ['historico', 'Histórico'], ['cancelados', 'Cancelados']] as const;
  const aba = abas.some(([k]) => k === sp.aba) ? sp.aba! : 'ativos';
  const lista = todos.filter((d) => (aba === 'ativos' ? d.status === 'publicado' || d.status === 'rascunho' : aba === 'historico' ? d.status === 'encerrado' : d.status === 'cancelado'));
  const n = (k: string) => todos.filter((d) => (k === 'ativos' ? d.status === 'publicado' || d.status === 'rascunho' : k === 'historico' ? d.status === 'encerrado' : d.status === 'cancelado')).length;
  return (
    <>
      <div className="fin-cab">
        <div><p className="fin-rot fin-rot--ouro">Programa de promoters</p><h1 className="fin-titulo">Bônus</h1>
          <p className="fin-sub">Desafios entre as equipes, com placar ao vivo no mural de todos os promoters. Conta o valor vendido em pedidos pagos.</p></div>
        <div className="fin-cab__acoes"><Link className="botao botao--sm" href="/painel/bonus/novo">+ Novo desafio</Link></div>
      </div>
      <nav className="fin-abas" aria-label="Desafios">
        {abas.map(([k, t]) => <Link key={k} href={`/painel/bonus?aba=${k}`} aria-current={aba === k ? 'page' : undefined}>{t} ({n(k)})</Link>)}
      </nav>
      <div className="fin-bloco">
        {lista.length ? (
          <table className="pn-tabela">
            <thead><tr><th>Desafio</th><th>Período</th><th>{aba === 'historico' ? 'Campeã' : 'Líder'}</th><th>Situação</th></tr></thead>
            <tbody>{lista.map((d) => <Linha key={d.id} d={d} />)}</tbody>
          </table>
        ) : <div className="fin-vazio"><b>{aba === 'historico' ? 'Nenhum desafio encerrado ainda' : aba === 'cancelados' ? 'Nenhum desafio cancelado' : 'Nenhum desafio no ar'}</b>{aba === 'ativos' ? 'Crie um desafio: quem ganha, o prêmio e até quando. Publicado, aparece no mural dos promoters.' : null}</div>}
      </div>
    </>
  );
}
