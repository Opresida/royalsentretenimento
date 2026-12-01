import { exigirPromoter } from '@/lib/promoters/auth';
import { reais } from '@/lib/financeiro/dinheiro';
import { encerrarVencidos, listarDesafios, muralPara, type MuralDesafio } from '@/lib/promoters/bonus';

export const metadata = { title: 'Bônus' };

// Tela 07 do storyboard: o MURAL do bônus, igual para todos os promoters. A competição é pública, o dinheiro de cada um
// não: aqui só aparece valor vendido, posição e nome abreviado (nunca comissão, contato ou nome completo).
// A equipe do promoter da SESSÃO aparece destacada (nada vem da URL).

function Desafio({ m }: { m: MuralDesafio }) {
  const chip = m.situacao === 'ativo' ? <span className="prm-chip prm-chip--ok">ao vivo</span> : m.situacao === 'agendado' ? <span className="prm-chip prm-chip--w">começa {m.inicio}</span> : <span className="prm-chip prm-chip--g">encerrado</span>;
  return (
    <section className="prm-box prm-box--ouro prm-bonus" aria-label={m.nome}>
      <div className="prm-linha">
        <p className="prm-k">{m.situacao === 'encerrado' ? `Encerrado ${m.fim}` : `Desafio · termina ${m.fim}`}</p>
        {chip}
      </div>
      <h2 className="prm-bonus__titulo">{m.nome}</h2>
      <p className="prm-mini">{m.evento ?? 'Vendas de todos os eventos no período'} · conta o valor vendido em pedidos pagos</p>

      <ul className="prm-premios">
        {m.premios.map((p) => <li key={p.rotulo}><span>{p.rotulo}{p.meta ? <small>bater {reais(p.meta, { inteiro: true })} vendidos</small> : null}</span><b>{p.premio}</b></li>)}
      </ul>

      {m.vencedores.length ? (
        <div className="prm-vencedores">
          <p className="prm-k">Vencedores</p>
          <ul>{m.vencedores.map((v, i) => <li key={i}><b>{v.nome}</b><span>{v.rotulo}{v.equipe ? ` · ${v.equipe}` : ''}</span><small>{v.premio}</small></li>)}</ul>
        </div>
      ) : m.situacao === 'encerrado' ? <p className="prm-txt">Ninguém vendeu no período: sem vencedor.</p> : null}

      {m.situacao !== 'agendado' ? (
        <>
          <p className="prm-k prm-bonus__sub">{m.situacao === 'encerrado' ? 'Placar final · equipes' : 'Placar ao vivo · equipes'}</p>
          {m.equipes.length ? (
            <ol className="prm-placar">
              {m.equipes.map((e) => (
                <li key={e.posicao} className={e.minha ? 'prm-placar--minha' : undefined} aria-current={e.minha ? 'true' : undefined}>
                  <span className="prm-placar__pos">{e.posicao}</span>
                  <span className="prm-placar__nome">{e.nome}{e.minha ? <i>sua equipe</i> : null}{e.top1 ? <small>top 1: {e.top1.nome} · {reais(e.top1.valor, { inteiro: true })}</small> : null}</span>
                  <span className="prm-placar__valor">{reais(e.valor, { inteiro: true })}{e.bateuMeta ? <small>bateu a meta</small> : null}</span>
                </li>
              ))}
            </ol>
          ) : <p className="prm-txt">Nenhuma equipe ainda.</p>}
          {m.desempate ? <p className="prm-nota">{m.desempate}</p> : null}
          {m.top1Geral ? <p className="prm-txt">Top 1 geral: <b>{m.top1Geral.nome}</b> · {reais(m.top1Geral.valor, { inteiro: true })}{m.top1Geral.eu ? ' (você)' : ''}</p> : null}
        </>
      ) : <p className="prm-txt">O placar abre quando o desafio começar. Vendas antes do início não contam.</p>}
    </section>
  );
}

export default async function MuralBonus() {
  const p = await exigirPromoter(); // a página confere sozinha (o layout não protege)
  await encerrarVencidos();
  const eu = { id: p.id, equipeId: p.tipo === 'recrutador' ? p.id : p.recrutadorId };
  const desafios = await listarDesafios(['publicado', 'encerrado']);
  const ativos = desafios.filter((d) => d.status === 'publicado').sort((a, b) => a.fim.getTime() - b.fim.getTime());
  const historico = desafios.filter((d) => d.status === 'encerrado').slice(0, 10);
  const murais = await Promise.all(ativos.map((d) => muralPara(d, eu)));
  const antigos = await Promise.all(historico.map((d) => muralPara(d, eu)));
  return (
    <>
      <div className="prm-cab"><p className="prm-olho">Royals Club</p><h1 className="prm-h1">Bônus</h1></div>
      <p className="prm-nota" style={{ marginTop: 0 }}>Todo mundo vê o mesmo mural: a competição é pública, o ganho de cada um não. Conta o valor vendido (R$) em pedidos pagos; reembolso, teste e convidado free não contam. Empate: fica na frente quem chegou primeiro ao valor.</p>
      {murais.length ? murais.map((m) => <Desafio key={m.id} m={m} />) : <div className="fin-vazio"><b>Nenhum desafio no ar</b>Quando a Royals lançar um desafio entre as equipes, o placar aparece aqui.</div>}
      {antigos.length ? (
        <>
          <p className="prm-k prm-bonus__sub">Desafios anteriores</p>
          {antigos.map((m) => <Desafio key={m.id} m={m} />)}
        </>
      ) : null}
    </>
  );
}
