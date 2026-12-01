import Link from 'next/link';
import { headers } from 'next/headers';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { reais } from '@/lib/financeiro/dinheiro';
import { CopiarTexto } from '@/components/financeiro/Formularios';
import { FormEditarPromoter, FormNovoPromoter, FormTrocarEquipe } from '@/components/painel/FormulariosPromoters';
import { renovarConvitePromoter } from '@/app/painel/_promoters/acoes';
import { listarPromoters, pedidosDeCadastro, type PromoterLinha } from '@/lib/promoters/painel';

export const metadata = { title: 'Promoters' };

// /painel/promoters/gestao (tela 08 do storyboard): recrutadores e influencers, convite, status e troca de equipe.
// Só 2 níveis: recrutador → influencer. O setor dos convidados free +2 é do EVENTO (aba Programa de promoters).
const ABAS = [['equipes', 'Equipes'], ['todos', 'Todos'], ['cadastros', 'Pedidos de cadastro'], ['inativos', 'Inativos']] as const;
const CONVITE: Record<string, [string, string]> = { senha: ['senha criada', ''], enviado: ['convite enviado', 'pn-st--convite'], expirado: ['convite expirado', 'pn-st--pausado'] };

function Linha({ p, recuo, aba }: { p: PromoterLinha; recuo?: boolean; aba: string }) {
  const [rot, cls] = CONVITE[p.situacao];
  return (
    <tr>
      <td className={recuo ? 'pn-recuo' : undefined}><Link href={`/painel/promoters/gestao?aba=${aba}&ver=${p.id}#promoter`}><b>{p.nome}</b></Link></td>
      <td data-r="Tipo">{p.tipo === 'recrutador' ? 'Recrutador' : 'Influencer'}</td>
      <td data-r="Código"><b className="ouro">{p.codigo}</b></td>
      <td data-r="Acesso"><span className={`pn-st ${cls}`}>{rot}</span></td>
      <td data-r="Vendas pelo link" className="num">{p.vendas.pedidos} · {reais(p.vendas.valor)}</td>
      <td data-r="Vendas da equipe" className="num">{p.tipo === 'recrutador' ? `${p.vendasEquipe.pedidos} · ${reais(p.vendasEquipe.valor)}` : '—'}</td>
      <td data-r="Status"><span className={`pn-st pn-st--${p.status}`}>{p.status}</span></td>
    </tr>
  );
}

function Tabela({ linhas, aba, vazio }: { linhas: { p: PromoterLinha; recuo?: boolean }[]; aba: string; vazio: string }) {
  if (!linhas.length) return <div className="fin-vazio"><b>{vazio}</b></div>;
  return (
    <table className="pn-tabela">
      <thead><tr><th>Nome</th><th>Tipo</th><th>Código</th><th>Acesso</th><th className="num">Vendas pelo link</th><th className="num">Vendas da equipe</th><th>Status</th></tr></thead>
      <tbody>{linhas.map(({ p, recuo }) => <Linha key={p.id} p={p} recuo={recuo} aba={aba} />)}</tbody>
    </table>
  );
}

export default async function GestaoPromoters({ searchParams }: { searchParams: Promise<{ aba?: string; ver?: string; novo?: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const sp = await searchParams;
  const aba = ABAS.some(([k]) => k === sp.aba) ? sp.aba! : 'equipes';
  const [{ lista, recrutadores, equipes, semEquipe }, cadastros] = await Promise.all([listarPromoters(), pedidosDeCadastro()]);
  const h = await headers();
  const origem = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const ver = lista.find((p) => p.id === Number(sp.ver));
  const recs = recrutadores.map((r) => ({ id: r.id, nome: r.nome, codigo: r.codigo, status: r.status }));
  const ativos = lista.filter((p) => p.status !== 'desligado' && p.status !== 'pausado');
  const contagem: Record<string, number> = {
    equipes: equipes.length, todos: lista.length, cadastros: cadastros.filter((c) => c.status === 'novo').length,
    inativos: lista.filter((p) => p.status !== 'ativo').length,
  };

  return (
    <>
      <div className="fin-cab">
        <div>
          <p className="fin-rot fin-rot--ouro">Promoters · Royals Club</p>
          <h1 className="fin-titulo">Recrutadores e influencers</h1>
          <p className="fin-sub">{ativos.length} {ativos.length === 1 ? 'ativo' : 'ativos'} · só 2 níveis: recrutador → influencer.</p>
        </div>
        <div className="fin-cab__acoes">
          <Link className="botao botao--sm" href="/painel/promoters/gestao?novo=recrutador#novo">+ Recrutador</Link>
          <Link className="botao botao--secundario botao--sm" href="/painel/promoters/gestao?novo=influencer#novo">+ Influencer</Link>
        </div>
      </div>

      {sp.novo === 'recrutador' || sp.novo === 'influencer' ? (
        <div className="fin-bloco" id="novo">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Novo {sp.novo}</h2><Link className="fin-mini" href="/painel/promoters/gestao">Fechar</Link></div>
          <FormNovoPromoter tipo={sp.novo} recrutadores={recs} />
        </div>
      ) : null}

      {ver ? (
        <div className="fin-bloco" id="promoter">
          <div className="fin-bloco__cab">
            <h2 className="fin-h2">{ver.nome} · {ver.tipo === 'recrutador' ? 'recrutador' : `influencer da equipe de ${recrutadores.find((r) => r.id === ver.recrutadorId)?.nome ?? '—'}`}</h2>
            <Link className="fin-mini" href={`/painel/promoters/gestao?aba=${aba}`}>Fechar</Link>
          </div>
          <div className="fin-campo" style={{ marginBottom: 18 }}><span>Acesso ao painel do promoter</span>
            {ver.situacao === 'senha' ? <p className="fin-sub" style={{ margin: 0 }}>Senha criada.</p> : null}
            {ver.situacao === 'enviado' && ver.convite ? <><p className="pn-dica">Link de uso único para criar a senha (vale 7 dias). Mande para {ver.nome.split(' ')[0]} pelo WhatsApp.</p><CopiarTexto valor={`${origem}/painel/promoters/convite/${ver.convite}`} rotulo={`Link de convite de ${ver.nome}`} /></> : null}
            {ver.situacao !== 'senha' ? <form action={renovarConvitePromoter} style={{ marginTop: 8 }}><input type="hidden" name="id" value={ver.id} /><button className="fin-mini">{ver.situacao === 'expirado' ? 'Gerar novo convite' : 'Gerar outro link'}</button></form> : null}
          </div>
          <div className="fin-campo" style={{ marginBottom: 18 }}><span>Link de venda</span>
            <p className="pn-dica">Qualquer página do evento com <b>?p={ver.codigo}</b>, por exemplo <b>/&lt;evento&gt;?p={ver.codigo}</b>. Vale nos eventos com o programa de promoters ligado.</p>
          </div>
          <FormEditarPromoter p={ver} />
          {ver.tipo === 'influencer' ? <div style={{ marginTop: 22 }}><FormTrocarEquipe id={ver.id} atual={ver.recrutadorId} recrutadores={recs} /></div> : null}
        </div>
      ) : null}

      <nav className="fin-abas" aria-label="Listas de promoters">
        {ABAS.map(([k, t]) => <Link key={k} href={`/painel/promoters/gestao?aba=${k}`} aria-current={aba === k ? 'page' : undefined}>{t} ({contagem[k]})</Link>)}
      </nav>

      <div className="fin-bloco">
        {aba === 'equipes' ? (
          <>
            <Tabela aba={aba} vazio="Nenhum recrutador ainda" linhas={equipes.filter((q) => q.recrutador.status !== 'desligado').flatMap((q) => [{ p: q.recrutador }, ...q.influencers.filter((i) => i.status !== 'desligado').map((i) => ({ p: i, recuo: true }))])} />
            {semEquipe.length ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 14 }}>{semEquipe.length} influencer(s) sem recrutador válido: abra e troque de equipe.</p> : null}
          </>
        ) : null}
        {aba === 'todos' ? <Tabela aba={aba} vazio="Nenhum promoter ainda" linhas={lista.map((p) => ({ p }))} /> : null}
        {aba === 'inativos' ? <Tabela aba={aba} vazio="Ninguém pausado ou desligado" linhas={lista.filter((p) => p.status !== 'ativo').map((p) => ({ p }))} /> : null}
        {aba === 'cadastros' ? (
          cadastros.length ? (
            <table className="pn-tabela">
              <thead><tr><th>Nome</th><th>Contato</th><th>Instagram</th><th>Cidade</th><th>Recebido</th><th>Situação</th></tr></thead>
              <tbody>{cadastros.map((c) => (
                <tr key={c.id}><td>{c.nome}</td><td data-r="Contato">{[c.whatsapp, c.email].filter(Boolean).join(' · ') || '—'}</td><td data-r="Instagram">{c.instagram ?? '—'}</td><td data-r="Cidade">{c.cidade ?? '—'}</td>
                  <td data-r="Recebido">{c.criadoEm.toLocaleDateString('pt-BR', { timeZone: 'America/Manaus' })}</td><td data-r="Situação"><span className="pn-st">{c.status}</span></td></tr>
              ))}</tbody>
            </table>
          ) : <div className="fin-vazio"><b>Nenhum pedido de cadastro</b>Quando a página pública /promoters abrir o &quot;Quero ser promoter&quot;, os pedidos chegam aqui para aprovar.</div>
        ) : null}
      </div>
    </>
  );
}
