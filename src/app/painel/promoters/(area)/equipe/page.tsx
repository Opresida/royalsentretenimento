import { redirect } from 'next/navigation';
import { exigirPromoter } from '@/lib/promoters/auth';
import { reais } from '@/lib/financeiro/dinheiro';
import { escolherEvento, eventosDoPromoter, linkDaEquipe, posicaoDaEquipe, rankingDaEquipe } from '@/lib/promoters/area';
import { baseSite } from '@/lib/promoters/email';
import { novoLinkEquipe } from '@/app/painel/_promoter/acoes';
import { EscolhaEvento } from '@/components/promoters/Blocos';
import { BotoesLink } from '@/components/promoters/Formularios';

export const metadata = { title: 'Equipe' };

// Só RECRUTADOR (tela 06): ranking dos influencers da equipe pelo valor vendido, posição da equipe (sem os números das
// outras) e o LINK DE CONVITE da equipe (quem se cadastra por ele entra direto na equipe, ativo).
export default async function EquipePromoter({ searchParams }: { searchParams: Promise<{ e?: string; link?: string }> }) {
  const p = await exigirPromoter();
  if (p.tipo !== 'recrutador') redirect('/painel/promoters');
  const sp = await searchParams;
  const eventos = await eventosDoPromoter(p);
  const ev = escolherEvento(eventos, sp.e);
  const token = await linkDaEquipe(p);
  const convite = token ? `${baseSite()}/painel/promoters/cadastro/${token}` : null;
  const ranking = ev ? await rankingDaEquipe(p.id, ev.id, p.id) : [];
  const geral = ev ? await posicaoDaEquipe(p.id, ev.id) : null;
  return (
    <>
      <div className="prm-cab"><p className="prm-olho">Minha equipe{ev ? ` · ${ev.nome}` : ''}</p><h1 className="prm-h1">Equipe de {p.nome.split(' ')[0]}</h1></div>
      {ev ? <EscolhaEvento eventos={eventos} atual={ev.id} base="/painel/promoters/equipe" /> : null}
      {ev ? (
        <div className="prm-box">
          <p className="prm-k">Ranking da equipe · pelo valor vendido</p>
          {ranking.length ? (
            <table className="prm-tabela"><thead><tr><th></th><th>Influencer</th><th className="r">Pedidos</th><th className="r">Vendido</th></tr></thead>
              <tbody>{ranking.map((l, i) => <tr key={l.id}><td className="prm-pos">{i + 1}</td><td>{l.nome}</td><td className="r">{l.pedidos}</td><td className="r">{reais(l.valor)}</td></tr>)}</tbody></table>
          ) : <p className="prm-txt">Ninguém na equipe ainda.</p>}
          <p className="prm-nota">Só pedidos pagos. Suas vendas próprias não entram aqui (estão em Vendas › Minhas).</p>
        </div>
      ) : null}
      {geral ? <div className="prm-box"><p className="prm-k">Equipe no geral</p><p className="prm-big" style={{ fontSize: 24 }}>{geral.posicao}ª de {geral.total} {geral.total === 1 ? 'equipe' : 'equipes'}</p><p className="prm-nota">Você vê só a posição: os números das outras equipes ficam com a Royals.</p></div> : null}
      <div className="prm-box prm-box--ouro">
        <p className="prm-k">Link de convite da equipe</p>
        <p className="prm-txt">Quem se cadastrar por este link entra direto na sua equipe, já ativo, e cria a própria senha. A Royals vê de onde a pessoa veio e pode pausar ou desligar.</p>
        {sp.link === 'novo' ? <p className="fin-aviso fin-aviso--ok" role="status">Link novo gerado. O anterior não vale mais.</p> : null}
        {convite ? <BotoesLink link={convite} mensagem="Entra na minha equipe do Royals Club:" rotulo="Link de convite da equipe" /> : null}
        <form action={novoLinkEquipe} style={{ marginTop: 10 }}><button className="fin-mini">Gerar outro link (o atual para de valer)</button></form>
      </div>
    </>
  );
}
