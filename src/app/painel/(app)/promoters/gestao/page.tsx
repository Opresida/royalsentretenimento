import Link from 'next/link';
import { headers } from 'next/headers';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { reais } from '@/lib/financeiro/dinheiro';
import { CopiarTexto } from '@/components/financeiro/Formularios';
import { FormAprovarCadastro, FormEditarPromoter, FormNovoPromoter, FormTrocarEquipe } from '@/components/painel/FormulariosPromoters';
import { aprovarConvidadoAcao, cancelarConvidadoAcao, recusarCadastro, reenviarEmailConvidadoAcao, recusarConvidadoAcao, reenviarAcessoPromoter, renovarConvitePromoter } from '@/app/painel/_promoters/acoes';
import { eventosDaLista, filaDeConvidados } from '@/lib/promoters/convidados';
import { codigoExibido } from '@/lib/tickets/codigo';
import { listarPromoters, pedidosDeCadastro, type PromoterLinha } from '@/lib/promoters/painel';

export const metadata = { title: 'Promoters' };

// /painel/promoters/gestao (tela 08 do storyboard): recrutadores e influencers, convite, status e troca de equipe.
// Só 2 níveis: recrutador → influencer. O setor dos convidados free +2 é do EVENTO (aba Programa de promoters).
const ABAS = [['equipes', 'Equipes'], ['todos', 'Todos'], ['free', 'Lista free +2'], ['cadastros', 'Pedidos de cadastro'], ['inativos', 'Inativos']] as const;
const CONVITE: Record<string, [string, string]> = { senha: ['senha criada', ''], enviado: ['convite enviado', 'pn-st--convite'], expirado: ['convite expirado', 'pn-st--pausado'] };

/** de onde a pessoa veio: cadastro pelo link de convite de um recrutador (fase 2) ou pelo admin */
const origemDe = (p: PromoterLinha, nomes: Map<number, string>) => (p.origem === 'link_recrutador' ? `veio pelo link de ${nomes.get(p.origemRecrutadorId ?? 0) ?? 'um recrutador'}` : p.origem === 'cadastro_site' ? 'veio pelo cadastro do site (/promoters)' : null);

function Linha({ p, recuo, aba, nomes }: { p: PromoterLinha; recuo?: boolean; aba: string; nomes: Map<number, string> }) {
  const [rot, cls] = CONVITE[p.situacao];
  const origem = origemDe(p, nomes);
  return (
    <tr>
      <td className={recuo ? 'pn-recuo' : undefined}><Link href={`/painel/promoters/gestao?aba=${aba}&ver=${p.id}#promoter`}><b>{p.nome}</b></Link>{origem ? <small className="pn-origem">{origem}</small> : null}</td>
      <td data-r="Tipo">{p.tipo === 'recrutador' ? 'Recrutador' : 'Influencer'}</td>
      <td data-r="Código"><b className="ouro">{p.codigo}</b></td>
      <td data-r="Acesso"><span className={`pn-st ${cls}`}>{rot}</span></td>
      <td data-r="Vendas pelo link" className="num">{p.vendas.pedidos} · {reais(p.vendas.valor)}</td>
      <td data-r="Vendas da equipe" className="num">{p.tipo === 'recrutador' ? `${p.vendasEquipe.pedidos} · ${reais(p.vendasEquipe.valor)}` : '—'}</td>
      <td data-r="Status"><span className={`pn-st pn-st--${p.status}`}>{p.status}</span></td>
    </tr>
  );
}

function Tabela({ linhas, aba, vazio, nomes }: { linhas: { p: PromoterLinha; recuo?: boolean }[]; aba: string; vazio: string; nomes: Map<number, string> }) {
  if (!linhas.length) return <div className="fin-vazio"><b>{vazio}</b></div>;
  return (
    <table className="pn-tabela">
      <thead><tr><th>Nome</th><th>Tipo</th><th>Código</th><th>Acesso</th><th className="num">Vendas pelo link</th><th className="num">Vendas da equipe</th><th>Status</th></tr></thead>
      <tbody>{linhas.map(({ p, recuo }) => <Linha key={p.id} p={p} recuo={recuo} aba={aba} nomes={nomes} />)}</tbody>
    </table>
  );
}

export default async function GestaoPromoters({ searchParams }: { searchParams: Promise<{ aba?: string; ver?: string; novo?: string; evento?: string; ok?: string; erro?: string; aprovado?: string; acesso?: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const sp = await searchParams;
  const aba = ABAS.some(([k]) => k === sp.aba) ? sp.aba! : 'equipes';
  const [{ lista, recrutadores, equipes, semEquipe }, cadastros, eventosFree] = await Promise.all([listarPromoters(), pedidosDeCadastro(), eventosDaLista()]);
  const nomes = new Map(lista.map((p) => [p.id, p.nome]));
  // lista free +2: o evento escolhido (ou o primeiro com gente aguardando, ou o mais recente)
  const evFree = eventosFree.find((e) => e.id === Number(sp.evento)) ?? eventosFree.find((e) => e.aguardando > 0) ?? eventosFree[0];
  const fila = aba === 'free' && evFree ? await filaDeConvidados(evFree.id) : [];
  const h = await headers();
  const origem = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const ver = lista.find((p) => p.id === Number(sp.ver));
  const recs = recrutadores.map((r) => ({ id: r.id, nome: r.nome, codigo: r.codigo, status: r.status }));
  const ativos = lista.filter((p) => p.status !== 'desligado' && p.status !== 'pausado');
  const contagem: Record<string, number> = {
    equipes: equipes.length, todos: lista.length, free: eventosFree.reduce((s, e) => s + e.aguardando, 0), cadastros: cadastros.filter((c) => c.status === 'novo').length,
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
          {sp.aprovado ? <p className="fin-aviso fin-aviso--ok" role="status" style={{ marginBottom: 14 }}>Pedido de cadastro aprovado: {ver.nome} já é {ver.tipo}. Mande o link de convite abaixo pelo WhatsApp para criar a senha.</p> : null}
          <div className="fin-campo" style={{ marginBottom: 18 }}><span>Acesso ao painel do promoter</span>
            {ver.situacao === 'senha' ? <p className="fin-sub" style={{ margin: 0 }}>Senha criada.</p> : null}
            {ver.situacao === 'enviado' && ver.convite ? <><p className="pn-dica">Link de uso único para criar a senha (vale 7 dias). Mande para {ver.nome.split(' ')[0]} pelo WhatsApp.</p><CopiarTexto valor={`${origem}/painel/promoters/convite/${ver.convite}`} rotulo={`Link de convite de ${ver.nome}`} /></> : null}
            {ver.situacao !== 'senha' ? <form action={renovarConvitePromoter} style={{ marginTop: 8 }}><input type="hidden" name="id" value={ver.id} /><button className="fin-mini">{ver.situacao === 'expirado' ? 'Gerar novo convite' : 'Gerar outro link'}</button></form> : null}
            {ver.email ? <form action={reenviarAcessoPromoter} style={{ marginTop: 8 }}><input type="hidden" name="id" value={ver.id} /><button className="fin-mini">Reenviar e-mail de acesso</button></form> : <p className="pn-dica">Sem e-mail no cadastro: o e-mail de acesso não sai.</p>}
            {sp.acesso ? <p className={`fin-aviso${sp.acesso === 'enviado' || sp.acesso === 'salvo' ? ' fin-aviso--ok' : ''}`} role="status" style={{ marginTop: 8 }}>{sp.acesso === 'enviado' ? `E-mail de acesso enviado para ${ver.nome.split(' ')[0]}.` : sp.acesso === 'salvo' ? 'Teste local: e-mail salvo em .data/emails.' : 'O e-mail de acesso não saiu. Mande o link pelo WhatsApp.'}</p> : null}
          </div>
          {origemDe(ver, nomes) ? <div className="fin-campo" style={{ marginBottom: 18 }}><span>Origem</span><p className="fin-sub" style={{ margin: 0 }}>Cadastrou-se sozinho: {origemDe(ver, nomes)} (entrou ativo, na equipe dele). Para pausar ou desligar, mude o status abaixo.</p></div> : null}
          <div className="fin-campo" style={{ marginBottom: 18 }}><span>Link de venda</span>
            <p className="pn-dica">Qualquer página do evento com <b>?p={ver.codigo}</b>, por exemplo <b>/&lt;evento&gt;?p={ver.codigo}</b>. Vale nos eventos com o programa de promoters ligado.</p>
          </div>
          {/* key: abrir outro promoter remonta o formulário (sem a key, nome, código e status ficavam os do anterior) */}
          <FormEditarPromoter key={`editar-${ver.id}`} p={ver} />
          {ver.tipo === 'influencer' ? <div style={{ marginTop: 22 }}><FormTrocarEquipe key={`equipe-${ver.id}`} id={ver.id} atual={ver.recrutadorId} recrutadores={recs} /></div> : null}
        </div>
      ) : null}

      <nav className="fin-abas" aria-label="Listas de promoters">
        {ABAS.map(([k, t]) => <Link key={k} href={`/painel/promoters/gestao?aba=${k}`} aria-current={aba === k ? 'page' : undefined}>{t} ({contagem[k]})</Link>)}
      </nav>

      <div className="fin-bloco">
        {aba === 'equipes' ? (
          <>
            <Tabela nomes={nomes} aba={aba} vazio="Nenhum recrutador ainda" linhas={equipes.filter((q) => q.recrutador.status !== 'desligado').flatMap((q) => [{ p: q.recrutador }, ...q.influencers.filter((i) => i.status !== 'desligado').map((i) => ({ p: i, recuo: true }))])} />
            {semEquipe.length ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 14 }}>{semEquipe.length} influencer(s) sem recrutador válido: abra e troque de equipe.</p> : null}
          </>
        ) : null}
        {aba === 'todos' ? <Tabela nomes={nomes} aba={aba} vazio="Nenhum promoter ainda" linhas={lista.map((p) => ({ p }))} /> : null}
        {aba === 'inativos' ? <Tabela nomes={nomes} aba={aba} vazio="Ninguém pausado ou desligado" linhas={lista.filter((p) => p.status !== 'ativo').map((p) => ({ p }))} /> : null}
        {aba === 'free' ? (
          <div id="fila">
            {sp.ok ? <p className="fin-aviso fin-aviso--ok" role="status" style={{ marginBottom: 14 }}>{sp.ok}</p> : null}
            {sp.erro ? <p className="fin-aviso fin-aviso--erro" role="alert" style={{ marginBottom: 14 }}>{sp.erro}</p> : null}
            {eventosFree.length && evFree ? (
              <>
                <nav className="fin-abas" aria-label="Evento da lista">
                  {eventosFree.map((e) => <Link key={e.id} href={`/painel/promoters/gestao?aba=free&evento=${e.id}#fila`} aria-current={evFree.id === e.id ? 'page' : undefined}>{e.nome}{e.data ? ` · ${e.data.split('-').reverse().slice(0, 2).join('/')}` : ''} ({e.aguardando})</Link>)}
                </nav>
                <p className="pn-dica">Setor dos convidados: <b>{evFree.setor ?? 'não definido (defina em Eventos › Programa de promoters antes de aprovar)'}</b> · até {evFree.limite} por promoter. Aprovado = e-mail com o QR; na portaria aparece &quot;Convidado de …&quot;. Não vira receita nem venda.</p>
                {fila.length ? (
                  <table className="pn-tabela">
                    <thead><tr><th>Convidado</th><th>Promoter</th><th>Pedido em</th><th>Situação</th><th>Ações</th></tr></thead>
                    <tbody>{fila.map((c) => (
                      <tr key={c.id}>
                        <td><b>{c.nome}</b><small className="pn-origem">{c.email}</small></td>
                        <td data-r="Promoter">{c.promoter} · {c.codigo}<small className="pn-origem">{c.tipo === 'recrutador' ? 'recrutador' : `equipe de ${c.recrutador ?? '—'}`}</small></td>
                        <td data-r="Pedido em">{c.criadoEm.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                        <td data-r="Situação"><span className={`pn-st ${c.status === 'aprovado' ? 'pn-st--ativo' : c.status === 'recusado' ? 'pn-st--desligado' : 'pn-st--pausado'}`}>{c.status}</span>
                          {c.pedidoCodigo && c.status === 'aprovado' ? <small className="pn-origem">QR {codigoExibido(c.pedidoCodigo)}{c.entrou ? ' · já entrou' : ''}{c.emailEnviado ? ' · e-mail enviado' : ''}</small> : null}</td>
                        <td data-r="Ações"><div className="pn-fila-acoes">
                          {c.status === 'aguardando' ? <>
                            <form action={aprovarConvidadoAcao}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="eventoId" value={evFree.id} /><button className="fin-mini fin-mini--ouro">Aprovar</button></form>
                            <form action={recusarConvidadoAcao}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="eventoId" value={evFree.id} /><button className="fin-mini fin-mini--perigo">Recusar</button></form>
                          </> : null}
                          {c.status === 'aprovado' ? <>
                            <form action={reenviarEmailConvidadoAcao}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="eventoId" value={evFree.id} /><button className="fin-mini">Reenviar e-mail</button></form>
                            {!c.entrou ? <form action={cancelarConvidadoAcao}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="eventoId" value={evFree.id} /><button className="fin-mini fin-mini--perigo">Cancelar convite</button></form> : null}
                          </> : null}
                        </div></td>
                      </tr>
                    ))}</tbody>
                  </table>
                ) : <div className="fin-vazio"><b>Ninguém na lista deste evento</b>Os influencers e recrutadores põem os convidados pelo painel deles.</div>}
              </>
            ) : <div className="fin-vazio"><b>Nenhum evento com o programa ligado</b>Ligue o programa de promoters num evento (Eventos › Programa de promoters) para abrir a lista.</div>}
          </div>
        ) : null}
        {aba === 'cadastros' ? (
          <div id="cadastros">
            {sp.ok === 'recusado' ? <p className="fin-aviso fin-aviso--ok" role="status" style={{ marginBottom: 14 }}>Pedido recusado.</p> : null}
            {sp.erro === 'decidido' ? <p className="fin-aviso fin-aviso--erro" role="alert" style={{ marginBottom: 14 }}>Este pedido já tinha sido decidido.</p> : null}
            <p className="pn-dica" style={{ marginBottom: 12 }}>Chegam do &quot;Quero ser promoter&quot; da página pública /promoters. Aprovar cria o promoter e o link de convite para ele criar a senha (mande pelo WhatsApp).</p>
            {cadastros.length ? (
              <table className="pn-tabela">
                <thead><tr><th>Nome</th><th>Contato</th><th>Instagram</th><th>Cidade</th><th>Quer ser</th><th>Recebido</th><th>Situação</th></tr></thead>
                <tbody>{cadastros.map((c) => (
                  <tr key={c.id}><td>{c.nome}</td><td data-r="Contato">{[c.whatsapp, c.email].filter(Boolean).join(' · ') || '—'}</td><td data-r="Instagram">{c.instagram ?? '—'}</td><td data-r="Cidade">{c.cidade ?? '—'}</td>
                    <td data-r="Quer ser">{c.tipoDesejado ?? '—'}</td>
                    <td data-r="Recebido">{c.criadoEm.toLocaleDateString('pt-BR', { timeZone: 'America/Manaus' })}{c.consentimentoEm ? <small className="pn-origem">aceitou a política</small> : null}</td>
                    <td data-r="Situação" className="pn-larga">
                      <span className={`pn-st ${c.status === 'aprovado' ? 'pn-st--ativo' : c.status === 'recusado' ? 'pn-st--desligado' : 'pn-st--pausado'}`}>{c.status}</span>
                      {c.status === 'aprovado' && c.promoterId ? <Link className="fin-mini" style={{ marginLeft: 8 }} href={`/painel/promoters/gestao?aba=todos&ver=${c.promoterId}#promoter`}>Abrir promoter</Link> : null}
                      {c.status === 'novo' ? (
                        <div className="pn-fila-acoes" style={{ marginTop: 8 }}>
                          <details className="pn-editar"><summary>Aprovar</summary><FormAprovarCadastro key={`cad-${c.id}`} id={c.id} nome={c.nome} tipo={c.tipoDesejado} recrutadores={recs} /></details>
                          <form action={recusarCadastro}><input type="hidden" name="id" value={c.id} /><button className="fin-mini fin-mini--perigo">Recusar</button></form>
                        </div>
                      ) : null}
                    </td></tr>
                ))}</tbody>
              </table>
            ) : <div className="fin-vazio"><b>Nenhum pedido de cadastro</b>Os pedidos do &quot;Quero ser promoter&quot; da página pública /promoters chegam aqui para aprovar.</div>}
          </div>
        ) : null}
      </div>
    </>
  );
}
