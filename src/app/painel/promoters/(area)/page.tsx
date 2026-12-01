import Link from 'next/link';
import { exigirPromoter } from '@/lib/promoters/auth';
import { reais } from '@/lib/financeiro/dinheiro';
import {
  avisosDoPromoter, convidadosDoPromoter, escolherEvento, eventosDoPromoter, posicaoDaEquipe, posicaoNaEquipe, rankingDaEquipe,
  regrasDoEvento, resumir, vendasDoPromoter,
} from '@/lib/promoters/area';
import { getDb, schema } from '@/db';
import { eq } from 'drizzle-orm';
import { Avisos, ComissaoFechada, EscolhaEvento, QuantoGanho, SemEvento } from '@/components/promoters/Blocos';
import { fechamentoDoPromoter } from '@/lib/promoters/fechamento';
import { BotoesLink } from '@/components/promoters/Formularios';
import { encerrarVencidos, listarDesafios, muralPara } from '@/lib/promoters/bonus';

export const metadata = { title: 'Início' };

// Tela 04 (influencer) e 06 (recrutador) do storyboard: o que importa no topo é quanto vendeu e quanto vai receber.
export default async function InicioPromoter({ searchParams }: { searchParams: Promise<{ e?: string; bemvindo?: string }> }) {
  const p = await exigirPromoter(); // a página confere sozinha (o layout não protege)
  const sp = await searchParams;
  const eventos = await eventosDoPromoter(p);
  const ev = escolherEvento(eventos, sp.e);
  const avisos = await avisosDoPromoter(p.id);
  const recrutador = p.tipo === 'recrutador';
  const primeiro = p.nome.split(' ')[0];
  const db = await getDb();
  const [rec] = !recrutador && p.recrutadorId ? await db.select({ nome: schema.prPromoters.nome }).from(schema.prPromoters).where(eq(schema.prPromoters.id, p.recrutadorId)).limit(1) : [];

  const cab = (
    <div className="prm-cab">
      <p className="prm-olho">{recrutador ? `Minha equipe${ev ? ` · ${ev.nome}` : ''}` : rec ? `Equipe de ${rec.nome.split(' ')[0]}` : 'Royals Club'}</p>
      <h1 className="prm-h1">{recrutador ? `Equipe de ${primeiro}` : `Oi, ${primeiro}`}</h1>
    </div>
  );
  if (!ev) return <>{sp.bemvindo ? <p className="fin-aviso fin-aviso--ok">Bem-vindo ao Royals Club.</p> : null}{cab}<Avisos avisos={avisos} /><SemEvento /></>;

  const regras = await regrasDoEvento(ev.id);
  const vendas = await vendasDoPromoter(p, ev.id, regras);
  const r = resumir(vendas);
  const pos = recrutador ? null : await posicaoNaEquipe(p, ev.id);
  const equipe = recrutador ? await rankingDaEquipe(p.id, ev.id, p.id) : [];
  const geral = recrutador ? await posicaoDaEquipe(p.id, ev.id) : null;
  const convidados = ev.ativo ? await convidadosDoPromoter(p.id, ev.id) : [];
  const usados = convidados.filter((c) => c.status !== 'recusado').length;
  const msg = `Garanta seu ingresso para ${ev.nome} pelo meu link:`;
  // fase 3: evento com as comissões fechadas mostra o valor congelado e o pagamento (só o DELE)
  const fechado = await fechamentoDoPromoter(p.id, ev.id);
  // fase 4: o desafio no ar que termina primeiro (só a posição da equipe dele; o placar inteiro fica na aba Bônus)
  await encerrarVencidos();
  const [desafio] = (await listarDesafios(['publicado'])).sort((a, b) => a.fim.getTime() - b.fim.getTime());
  const bonus = desafio ? await muralPara(desafio, { id: p.id, equipeId: recrutador ? p.id : p.recrutadorId }) : null;

  return (
    <>
      {sp.bemvindo ? <p className="fin-aviso fin-aviso--ok" role="status">Bem-vindo ao Royals Club. Seu link de cada evento está aqui embaixo.</p> : null}
      {cab}
      <Avisos avisos={avisos} />
      <EscolhaEvento eventos={eventos} atual={ev.id} base="/painel/promoters" />

      {recrutador ? (
        <>
          <div className="prm-duas">
            <div className="prm-box"><p className="prm-k">Minhas vendas</p><p className="prm-big">{reais(r.proprias.valor, { inteiro: true })}</p><p className="prm-mini">{r.proprias.pedidos} {r.proprias.pedidos === 1 ? 'pedido' : 'pedidos'} · {r.proprias.itens} {r.proprias.itens === 1 ? 'item' : 'itens'}</p></div>
            <div className="prm-box"><p className="prm-k">Da equipe</p><p className="prm-big">{reais(r.equipe.valor, { inteiro: true })}</p><p className="prm-mini">{r.equipe.pedidos} {r.equipe.pedidos === 1 ? 'pedido' : 'pedidos'} · {r.equipe.itens} {r.equipe.itens === 1 ? 'item' : 'itens'}</p></div>
          </div>
          {fechado ? <ComissaoFechada f={fechado} recrutador /> : (
          <div className="prm-box prm-box--ouro">
            <div className="prm-linha"><p className="prm-k">A receber</p><p className="prm-big prm-ouro">{reais(r.aReceber)}</p></div>
            <p className="prm-mini">{reais(r.proprias.comissao)} das minhas vendas + {reais(r.equipe.comissao)} de extra sobre a equipe{r.aguardando ? ` · ${reais(r.aguardando)} aguardando pagamento` : ''}</p>
          </div>
          )}
          <div className="prm-box">
            <div className="prm-linha"><p className="prm-k">Ranking da equipe</p><Link className="fin-mini" href={`/painel/promoters/equipe?e=${ev.id}`}>Ver equipe</Link></div>
            {equipe.length ? (
              <table className="prm-tabela"><thead><tr><th></th><th>Influencer</th><th className="r">Pedidos</th><th className="r">Vendido</th></tr></thead>
                <tbody>{equipe.slice(0, 6).map((l, i) => <tr key={l.id}><td className="prm-pos">{i + 1}</td><td>{l.nome}</td><td className="r">{l.pedidos}</td><td className="r">{reais(l.valor, { inteiro: true })}</td></tr>)}</tbody></table>
            ) : <p className="prm-txt">Sua equipe ainda não tem influencers. Convide pelo link da aba Equipe.</p>}
          </div>
          {geral ? <div className="prm-box"><p className="prm-k">Equipe no geral</p><div className="prm-linha"><p className="prm-big" style={{ fontSize: 24 }}>{geral.posicao}ª de {geral.total} {geral.total === 1 ? 'equipe' : 'equipes'}</p><span className="prm-chip prm-chip--g">pelo valor vendido</span></div></div> : null}
        </>
      ) : (
        <>
          <div className={fechado ? undefined : 'prm-duas'}>
            <div className="prm-box"><p className="prm-k">Vendido no evento</p><p className="prm-big">{reais(r.proprias.valor, { inteiro: true })}</p><p className="prm-mini">{r.proprias.pedidos} {r.proprias.pedidos === 1 ? 'pedido' : 'pedidos'} · {r.proprias.itens} {r.proprias.itens === 1 ? 'item' : 'itens'}</p></div>
            {fechado ? null : <div className="prm-box prm-box--ouro"><p className="prm-k">A receber</p><p className="prm-big prm-ouro">{reais(r.aReceber)}</p>{r.aguardando ? <p className="prm-mini">+ {reais(r.aguardando)} aguardando</p> : <p className="prm-mini">só pedidos pagos</p>}</div>}
          </div>
          {fechado ? <ComissaoFechada f={fechado} recrutador={false} /> : null}
        </>
      )}

      {bonus ? (
        <div className="prm-box prm-box--ouro">
          <div className="prm-linha"><p className="prm-k">Bônus · {bonus.situacao === 'agendado' ? `começa ${bonus.inicio}` : `termina ${bonus.fim}`}</p><Link className="fin-mini" href="/painel/promoters/bonus">Ver mural</Link></div>
          <p className="prm-txt"><b>{bonus.nome}</b>{bonus.premios[0] ? ` · ${bonus.premios[0].rotulo}: ${bonus.premios[0].premio}` : ''}</p>
          {bonus.situacao === 'ativo' && bonus.minhaPosicao ? <p className="prm-mini">Sua equipe está em {bonus.minhaPosicao}º de {bonus.equipes.length}.</p> : null}
        </div>
      ) : null}

      <div className="prm-box">
        <p className="prm-k">Meu link · {ev.nome}</p>
        {ev.ativo ? <BotoesLink link={ev.link} mensagem={msg} /> : <p className="prm-txt">Evento encerrado: o link não vende mais.</p>}
      </div>

      {/* evento com as comissões fechadas: a regra de hoje não é a das vendas dele (cada venda guardou a sua) */}
      {fechado ? null : <QuantoGanho regras={regras} recrutador={recrutador} />}

      {pos ? (
        <div className="prm-box">
          <p className="prm-k">Minha posição na equipe</p>
          <div className="prm-linha">
            <p className="prm-big" style={{ fontSize: 24 }}>{pos.posicao}º de {pos.total}</p>
            {pos.falta > 0 ? <span className="prm-chip prm-chip--g">{reais(pos.falta, { inteiro: true })} atrás do {pos.posicao - 1}º</span> : r.proprias.valor > 0 ? <span className="prm-chip prm-chip--g">na frente</span> : null}
          </div>
          <p className="prm-nota">O ranking conta o valor vendido (R$) pelo seu link, só pedidos pagos.</p>
        </div>
      ) : null}

      {ev.ativo ? (
        <div className="prm-box">
          <div className="prm-linha"><p className="prm-k">Convidados free</p><Link className="fin-mini" href={`/painel/promoters/convidados?e=${ev.id}`}>Abrir lista</Link></div>
          <p className="prm-txt">Setor dos convidados: <b>{ev.setorConvidados ?? 'a Royals ainda vai definir'}</b> · {usados} de {ev.convidadosLimite} pedidos</p>
        </div>
      ) : null}
    </>
  );
}
