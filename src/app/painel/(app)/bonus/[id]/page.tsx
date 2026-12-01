import Link from 'next/link';
import { notFound } from 'next/navigation';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { agora, reais } from '@/lib/financeiro/dinheiro';
import {
  CURTO_CATEGORIA, ERROS_BONUS, ROTULO_CATEGORIA, dataHora, empatadosNoTopo, encerrarVencidos, eventosParaDesafio, lerDesafio, paraCampo, placarDe,
  textoDesempate, vencedoresDe, type ErroBonus,
} from '@/lib/promoters/bonus';
import { FormularioBonus } from '@/components/painel/FormularioBonus';
import { cancelarDesafio, desfazerPremio, encerrarDesafioAcao, entregarPremio, lancarPremio, publicarDesafio } from '@/app/painel/_bonus/acoes';

export const metadata = { title: 'Desafio' };

const OK: Record<string, string> = {
  salvo: 'Rascunho salvo. Ainda não aparece no mural: publique quando estiver pronto.',
  publicado: 'Publicado: o desafio já aparece no mural de todos os promoters.',
  encerrado: 'Desafio encerrado: o placar e os vencedores foram congelados.',
  cancelado: 'Desafio cancelado: saiu do mural.',
  entregue: 'Prêmio marcado como entregue.',
  entregue_lancado: 'Prêmio entregue e lançado como custo no Financeiro (automático).',
  lancado: 'Prêmio lançado como custo no Financeiro (automático).',
  desfeito: 'Entrega desfeita (e o custo saiu do Financeiro, se tinha sido lançado).',
};

const dinheiroCampo = (c: number | null) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');

export default async function DetalheDesafio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; erro?: string }> }) {
  await exigirAdmin(); // a página confere sozinha (o layout não protege)
  await encerrarVencidos();
  const { id } = await params;
  const sp = await searchParams;
  const d = await lerDesafio(Number(id));
  if (!d) notFound();
  const r = await placarDe(d);
  const vencedores = d.status === 'encerrado' ? await vencedoresDe(d.id) : [];
  const agendado = d.status === 'publicado' && d.inicio.getTime() > agora();
  const situacao = d.status === 'publicado' ? (agendado ? 'agendado' : 'no ar') : d.status;
  const clsSituacao = d.status === 'publicado' ? (agendado ? 'pn-st--convite' : 'pn-st--ativo') : d.status === 'encerrado' ? 'pn-st--ouro' : d.status === 'rascunho' ? 'pn-st--pausado' : 'pn-st--desligado';
  const meta = d.categorias.find((c) => c.tipo === 'meta_equipe')?.meta ?? null;
  const desEq = textoDesempate(empatadosNoTopo(r.equipes).map((e) => ({ nome: `Equipe de ${e.nome}`, valor: e.valor, alcancouEm: e.alcancouEm })));
  const temTop1 = d.categorias.some((c) => c.tipo === 'top1_geral');
  const desInd = temTop1 ? textoDesempate(empatadosNoTopo(r.individuais)) : null;
  const erro = sp.erro && sp.erro in ERROS_BONUS ? ERROS_BONUS[sp.erro as ErroBonus] : null;
  const ok = sp.ok ? OK[sp.ok] : null;
  const eventos = d.status === 'rascunho' ? await eventosParaDesafio() : [];
  const encerrado = d.status === 'encerrado'
    ? ` · encerrado ${d.automatico ? 'sozinho no fim do prazo' : `por ${d.encerradoPor ?? 'admin'} em ${dataHora(d.encerradoEm)}`} (vendas até ${dataHora(d.fimEfetivo)})`
    : '';

  return (
    <>
      <div className="fin-cab">
        <div>
          <p className="fin-rot fin-rot--ouro">Bônus · {d.eventoNome ?? 'só o período (todos os eventos)'}</p>
          <h1 className="fin-titulo">{d.nome}</h1>
          <p className="fin-sub"><span className={`pn-st ${clsSituacao}`}>{situacao}</span> {dataHora(d.inicio)} → {dataHora(d.fim)}{encerrado}</p>
        </div>
        <div className="fin-cab__acoes"><Link className="botao botao--secundario botao--sm" href="/painel/bonus">Todos os desafios</Link></div>
      </div>
      {ok ? <p className="fin-aviso fin-aviso--ok" role="status">{ok}</p> : null}
      {erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{erro}</p> : null}

      {d.status === 'rascunho' || d.status === 'publicado' ? (
        <div className="fin-bloco bn-acoes">
          {d.status === 'rascunho' ? <form action={publicarDesafio}><input type="hidden" name="id" value={d.id} /><button className="botao botao--sm">Publicar no mural</button></form> : null}
          {d.status === 'publicado' && !agendado ? (
            <form action={encerrarDesafioAcao} className="bn-confirma"><input type="hidden" name="id" value={d.id} />
              <label className="fin-check"><input type="checkbox" name="confirmar" /><span>Encerrar agora<small>Congela o placar de agora e aponta os vencedores. Não dá para desfazer.</small></span></label>
              <button className="botao botao--sm">Encerrar e apontar vencedores</button>
            </form>
          ) : null}
          <form action={cancelarDesafio} className="bn-confirma"><input type="hidden" name="id" value={d.id} />
            <label className="fin-check"><input type="checkbox" name="confirmar" /><span>Cancelar o desafio<small>Sai do mural e não aponta vencedor.</small></span></label>
            <button className="fin-mini fin-mini--perigo">Cancelar desafio</button>
          </form>
        </div>
      ) : null}

      <div className="fin-bloco">
        <div className="fin-bloco__cab"><h2 className="fin-h2">Prêmios</h2></div>
        <ul className="bn-premios">
          {d.categorias.map((c) => (
            <li key={c.tipo}>
              <span>{ROTULO_CATEGORIA[c.tipo]}{c.meta ? <small>meta: {reais(c.meta)} vendidos</small> : null}</span>
              <b>{c.premio}{c.dinheiro ? <small>{reais(c.dinheiro)} em dinheiro</small> : null}</b>
            </li>
          ))}
        </ul>
      </div>

      {d.status === 'encerrado' ? (
        <div className="fin-bloco" id="vencedores">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Vencedores</h2></div>
          {vencedores.length ? (
            <table className="pn-tabela">
              <thead><tr><th>Vencedor</th><th>Categoria</th><th className="num">Vendido</th><th>Prêmio</th><th>Entrega</th></tr></thead>
              <tbody>{vencedores.map((v) => (
                <tr key={v.id}>
                  <td><b>{v.nome}</b><small className="pn-origem">{v.equipeNome ? `Equipe de ${v.equipeNome}` : 'sem equipe'}</small>{v.desempate ? <small className="pn-origem bn-desempate">{v.desempate}</small> : null}</td>
                  <td data-r="Categoria">{CURTO_CATEGORIA[v.categoria]}</td>
                  <td data-r="Vendido" className="num">{reais(v.valor)}</td>
                  <td data-r="Prêmio">{v.premio}{v.dinheiro ? <small className="pn-origem">{reais(v.dinheiro)} em dinheiro</small> : null}</td>
                  <td data-r="Entrega" className="pn-larga">
                    {v.entregueEm ? (
                      <div className="bn-entrega">
                        <span className="pn-st pn-st--ativo">entregue {dataHora(v.entregueEm)}</span>
                        {v.lancamentoChave ? <span className="pn-st pn-st--ouro">no Financeiro{v.finEventoId ? '' : ' · caixa da Royals'}</span> : null}
                        {v.lancamentoChave ? <Link className="fin-mini" href={v.finEventoId ? `/painel/financeiro/eventos/${v.finEventoId}?aba=custos` : '/painel/financeiro'}>Ver custo</Link> : null}
                        {v.dinheiro && !v.lancamentoChave ? <form action={lancarPremio}><input type="hidden" name="vencedorId" value={v.id} /><button className="fin-mini fin-mini--ouro">Lançar no Financeiro</button></form> : null}
                        <details className="bn-desfazer"><summary>Desfazer</summary>
                          <form action={desfazerPremio}><input type="hidden" name="vencedorId" value={v.id} />
                            <label className="fin-check"><input type="checkbox" name="confirmar" /><span>Confirmo<small>{v.lancamentoChave ? 'Tira o custo do Financeiro.' : 'Volta para "a entregar".'}</small></span></label>
                            <button className="fin-mini fin-mini--perigo">Desfazer entrega</button>
                          </form>
                        </details>
                      </div>
                    ) : (
                      <form action={entregarPremio} className="bn-entrega"><input type="hidden" name="vencedorId" value={v.id} />
                        {v.dinheiro ? <label className="fin-check"><input type="checkbox" name="lancar" defaultChecked /><span>Lançar no Financeiro<small>{d.eventoId ? `Custo de ${reais(v.dinheiro)} na edição do evento` : `Custo de ${reais(v.dinheiro)} no caixa da Royals`} (automático, não editável)</small></span></label> : null}
                        <button className="fin-mini fin-mini--ouro">Prêmio entregue</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          ) : <div className="fin-vazio"><b>Nenhum vencedor</b>Ninguém vendeu no período{meta ? ' ou nenhuma equipe bateu a meta' : ''}.</div>}
        </div>
      ) : null}

      <div className="fin-bloco">
        <div className="fin-bloco__cab"><h2 className="fin-h2">{d.status === 'encerrado' ? 'Placar final' : 'Placar ao vivo'}</h2><span className="pn-dica">valor vendido · pedidos pagos{d.status === 'encerrado' ? '' : ` · até ${dataHora(r.ate)}`}</span></div>
        {desEq ? <p className="fin-aviso fin-aviso--ambar bn-desempate">{desEq}</p> : null}
        {r.equipes.length ? (
          <table className="pn-tabela">
            <thead><tr><th>Equipe</th><th className="num">Pedidos</th><th className="num">Vendido</th><th>Chegou ao valor</th><th>Top 1 da equipe</th>{meta ? <th>Meta</th> : null}</tr></thead>
            <tbody>{r.equipes.map((e, i) => (
              <tr key={e.recrutadorId}>
                <td><b>{i + 1}. Equipe de {e.nome}</b></td>
                <td data-r="Pedidos" className="num">{e.pedidos}</td>
                <td data-r="Vendido" className="num">{reais(e.valor)}</td>
                <td data-r="Chegou ao valor">{e.alcancouEm ? dataHora(e.alcancouEm) : '—'}</td>
                <td data-r="Top 1 da equipe">{e.top1 ? `${e.top1.nome} · ${reais(e.top1.valor)}` : '—'}</td>
                {meta ? <td data-r="Meta">{e.valor >= meta ? <span className="pn-st pn-st--ativo">bateu {e.metaEm ? dataHora(e.metaEm) : ''}</span> : `faltam ${reais(meta - e.valor)}`}</td> : null}
              </tr>
            ))}</tbody>
          </table>
        ) : <div className="fin-vazio"><b>Nenhuma equipe</b>Crie recrutadores na gestão de promoters.</div>}
        {temTop1 ? (
          <>
            <h3 className="fin-h2 bn-h3">Top geral (pelo próprio link)</h3>
            {desInd ? <p className="fin-aviso fin-aviso--ambar bn-desempate">{desInd}</p> : null}
            {r.individuais.length ? (
              <table className="pn-tabela">
                <thead><tr><th>Promoter</th><th className="num">Pedidos</th><th className="num">Vendido</th><th>Chegou ao valor</th></tr></thead>
                <tbody>{r.individuais.slice(0, 10).map((x, i) => (
                  <tr key={x.id}><td><b>{i + 1}. {x.nome}</b></td><td data-r="Pedidos" className="num">{x.pedidos}</td><td data-r="Vendido" className="num">{reais(x.valor)}</td><td data-r="Chegou ao valor">{dataHora(x.alcancouEm)}</td></tr>
                ))}</tbody>
              </table>
            ) : <p className="pn-dica">Nenhuma venda no período.</p>}
          </>
        ) : null}
      </div>

      {d.status === 'rascunho' ? (
        <div className="fin-bloco" id="editar">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Editar rascunho</h2></div>
          <FormularioBonus key={`d-${d.id}`} eventos={eventos} v={{
            id: d.id, nome: d.nome, eventoId: d.eventoId, inicio: paraCampo(d.inicio), fim: paraCampo(d.fim),
            categorias: d.categorias.map((c) => ({ tipo: c.tipo, premio: c.premio, dinheiro: dinheiroCampo(c.dinheiro), meta: dinheiroCampo(c.meta) })),
          }} />
        </div>
      ) : null}
    </>
  );
}
