// Aba "Promoters" do evento no Financeiro (tela 10 do storyboard, fase 3 dos promoters). SÓ ADMIN: tem a chave Pix.
// Resultado do evento por recrutador (ranking pelo valor vendido, top 3 influencers de cada equipe), detalhe da equipe,
// CSV, fechamento das comissões (lança UM custo no evento) e o registro do pagamento de cada promoter.
import Link from 'next/link';
import { desfazerPagamentoAcao, fecharComissoesAcao, reabrirComissoesAcao, resolverAlertaAcao } from '@/app/painel/_financeiro/acoes-promoters';
import { dataCurta, hojeManaus, reais } from '@/lib/financeiro/dinheiro';
import { ERROS_FECHAMENTO, type ErroFechamento, type LinhaPromoter, type PainelPromoters } from '@/lib/promoters/fechamento';
import { FormPagamentoComissao } from './FormPagamentoComissao';
import { Clipe } from './icones';

const OK: Record<string, string> = {
  fechado: 'Comissões fechadas. O custo “Comissões de promoters” entrou em Custos deste evento.',
  reaberto: 'Comissões reabertas. O custo saiu do evento; os números voltam a acompanhar os pedidos.',
  pago: 'Pagamento registrado.', desfeito: 'Pagamento desfeito.', alerta: 'Alerta marcado como resolvido.',
};
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const papelTxt = (m: LinhaPromoter, recrutadorId: number | null) => (m.id === recrutadorId ? 'recrutador' : m.tipo === 'recrutador' ? 'recrutador' : 'influencer');

export function AbaPromoters({ painel, finId, finFechado, verEquipe, ok, erro }: {
  painel: PainelPromoters; finId: number; finFechado: boolean; verEquipe?: string; ok?: string; erro?: string;
}) {
  const msgErro = erro && erro in ERROS_FECHAMENTO ? ERROS_FECHAMENTO[erro as ErroFechamento] : null;
  if (!painel.length) {
    return (
      <section className="fin-bloco">
        <h2 className="fin-h2" style={{ marginBottom: 8 }}>Promoters</h2>
        <p className="fin-sub">Nenhuma venda do site está ligada a este evento. Ligue na aba <Link href={`/painel/financeiro/eventos/${finId}?aba=ingressos`}>Ingressos</Link>: as vendas dos promoters aparecem aqui sozinhas.</p>
      </section>
    );
  }
  const hoje = hojeManaus();
  return (
    <>
      {ok && OK[ok] ? <p className="fin-aviso fin-aviso--ok" role="status" style={{ marginBottom: 16 }}>{OK[ok]}</p> : null}
      {msgErro ? <p className="fin-aviso fin-aviso--erro" role="alert" style={{ marginBottom: 16 }}>{msgErro}</p> : null}
      {painel.map(({ ev, fechamento: f, apuracao: a, alertas, quando }) => {
        const custoVenda = a.itens ? Math.round(a.comissao / a.itens) : 0;
        const pctVendido = a.vendido ? ((a.comissao / a.vendido) * 100).toFixed(1).replace('.', ',') : '0';
        const eq = verEquipe != null ? a.equipes.find((e) => String(e.recrutadorId ?? 0) === verEquipe) : undefined;
        const fora = [
          a.fora.reembolsado && plural(a.fora.reembolsado, 'reembolsado', 'reembolsados'),
          a.fora.contestado && plural(a.fora.contestado, 'contestado', 'contestados'),
          a.fora.cancelado && plural(a.fora.cancelado, 'cancelado ou não pago', 'cancelados ou não pagos'),
          a.fora.aguardando && plural(a.fora.aguardando, 'aguardando pagamento', 'aguardando pagamento'),
          a.fora.teste && plural(a.fora.teste, 'pedido de teste', 'pedidos de teste'),
          a.fora.convidados && plural(a.fora.convidados, 'convidado free', 'convidados free'),
        ].filter(Boolean);
        const motivoBloqueio = finFechado ? ERROS_FECHAMENTO.fin_fechado : !quando.ok ? quando.motivo : null;
        return (
          <div key={ev.id} className="pc">
            {alertas.length ? (
              <section className="fin-bloco pc-alertas" aria-label="Alertas depois do fechamento">
                <h2 className="fin-h2" style={{ fontSize: 14, marginBottom: 10 }}>Mudou depois do fechamento · {alertas.length}</h2>
                <ul>
                  {alertas.map((x) => (
                    <li key={x.id}>
                      <p className="fin-aviso fin-aviso--erro" style={{ margin: 0 }}>{x.texto}</p>
                      <form action={resolverAlertaAcao}><input type="hidden" name="id" value={x.id} /><input type="hidden" name="finId" value={finId} /><button className="fin-mini">Ajustei · resolver</button></form>
                    </li>
                  ))}
                </ul>
                <p className="fin-sub" style={{ fontSize: 12 }}>O fechamento não muda sozinho. Ajuste o valor com o promoter (ou reabra e feche de novo, se ninguém foi pago) e marque como resolvido.</p>
              </section>
            ) : null}

            <section className="fin-bloco">
              <div className="fin-bloco__cab">
                <h2 className="fin-h2">Resultado dos promoters</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a className="fin-mini" href={`/painel/financeiro/eventos/${finId}/promoters-csv?tk=${ev.id}`}>Exportar CSV</a>
                  <a className="fin-mini" href="#fechamento">{f ? 'Fechamento' : 'Fechar comissões'}</a>
                </div>
              </div>
              <p className="fin-sub" style={{ marginTop: -6 }}>
                {ev.nome}{ev.data ? ` · ${ev.data.split('-').reverse().join('/')}` : ''}{!ev.programa ? ' · programa de promoters desligado neste evento' : ''}
                {f ? ` · valores congelados no fechamento de ${f.fechadoEm.toLocaleDateString('pt-BR', { timeZone: 'America/Manaus' })}` : ' · conta só pedido pago, com a comissão gravada em cada venda'}
              </p>
              <div className="fin-kpis" style={{ marginTop: 16, marginBottom: 18 }}>
                <div className="fin-kpi"><span className="fin-rot">Vendido por promoters</span><b>{reais(a.vendido)}</b><small>{plural(a.pessoas, 'pessoa', 'pessoas')} · {plural(a.itens, 'item', 'itens')} · {plural(a.pedidos, 'pedido', 'pedidos')}</small></div>
                <div className="fin-kpi"><span className="fin-rot">Receita via promoters</span><b className="verde">{reais(a.recebido)}</b><small>recebido (online + saldo da porta){a.naPorta ? ` · ${reais(a.naPorta)} a receber na porta` : ''}</small></div>
                <div className="fin-kpi"><span className="fin-rot">{f ? 'Comissões fechadas' : 'Comissões a pagar'}</span><b className="vermelho">{reais(f ? f.total : a.comissao)}</b><small>{f ? `pago ${reais(f.pago)} · falta ${reais(f.aPagar)}` : `influencers ${reais(a.comissaoInfluencers)} · recrutadores ${reais(a.comissaoRecrutadores)} · extra ${reais(a.comissaoExtra)}`}</small></div>
                <div className="fin-kpi"><span className="fin-rot">Custo por venda</span><b>{reais(custoVenda)}</b><small>por item vendido · {pctVendido}% do vendido</small></div>
              </div>

              {a.equipes.length ? (
                <div className="fin-tabela-rolo">
                  <table className="fin-tabela fin-tabela--cartoes pc-ranking">
                    <thead><tr><th>Recrutador</th><th>Vendas da equipe</th><th>Receita</th><th>Top 3 influencers</th><th>Comissão</th></tr></thead>
                    <tbody>
                      {a.equipes.map((e, i) => (
                        <tr key={e.recrutadorId ?? 0} className={eq === e ? 'pc-ativo' : undefined}>
                          <td><span className="pc-pos">{e.vendido > 0 ? i + 1 : '–'}</span><Link href={`/painel/financeiro/eventos/${finId}?aba=promoters&r=${e.recrutadorId ?? 0}#equipe`}>{e.nome}</Link>{e.status && e.status !== 'ativo' ? <small className="fin-sub"> · {e.status}</small> : null}</td>
                          <td data-r="Vendas da equipe">{reais(e.vendido)}<small className="pc-sub">{plural(e.pedidos, 'pedido', 'pedidos')} · {plural(e.itens, 'item', 'itens')}</small></td>
                          <td data-r="Receita">{reais(e.recebido)}</td>
                          <td data-r="Top 3 influencers" className="pc-top">{e.top3.length ? e.top3.map((t) => `${t.nome} ${reais(t.valor, { inteiro: true })}`).join(' · ') : '—'}</td>
                          <td data-r="Comissão"><b className="vermelho">{reais(e.comissao)}</b></td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot><tr><td>Total</td><td data-r="Vendas">{reais(a.vendido)}</td><td data-r="Receita">{reais(a.recebido)}</td><td data-r="Top 3" /><td data-r="Comissão">{reais(a.comissao)}</td></tr></tfoot>
                  </table>
                </div>
              ) : <p className="fin-vazio">Nenhum recrutador cadastrado e nenhuma venda por link ainda.</p>}
              <p className="fin-sub" style={{ fontSize: 12, marginTop: 12 }}>
                Ranking e top 3 pelo valor vendido (R$). A comissão da equipe soma influencers + venda própria do recrutador + o extra dele sobre a equipe (pago por cima pela Royals). Toque no recrutador para ver cada influencer e a chave Pix.
                {fora.length ? ` Fora da conta: ${fora.join(' · ')}.` : ''}
              </p>
            </section>

            {eq ? (
              <section className="fin-bloco" id="equipe">
                <div className="fin-bloco__cab">
                  <h2 className="fin-h2" style={{ fontSize: 15 }}>{eq.recrutadorId ? `Equipe de ${eq.nome}` : 'Influencers sem equipe'}</h2>
                  <Link className="fin-mini" href={`/painel/financeiro/eventos/${finId}?aba=promoters`}>Fechar</Link>
                </div>
                <div className="fin-tabela-rolo">
                  <table className="fin-tabela fin-tabela--cartoes">
                    <thead><tr><th>Promoter</th><th>Pedidos</th><th>Vendido</th><th>Comissão</th><th>Chave Pix</th></tr></thead>
                    <tbody>
                      {eq.membros.map((m) => (
                        <tr key={m.id}>
                          <td>{m.nome}<small className="pc-sub">{papelTxt(m, eq.recrutadorId)} · {m.codigo}{m.status !== 'ativo' ? ` · ${m.status}` : ''}</small></td>
                          <td data-r="Pedidos">{m.pedidos} <small className="fin-sub">({plural(m.itens, 'item', 'itens')})</small></td>
                          <td data-r="Vendido">{reais(m.vendido)}</td>
                          <td data-r="Comissão"><b>{reais(m.total)}</b>{m.comissaoEquipe ? <small className="pc-sub">{reais(m.comissaoPropria)} próprias + {reais(m.comissaoEquipe)} extra</small> : null}</td>
                          <td data-r="Chave Pix" className="pc-pix">{m.pix ?? <span className="ambar">sem Pix no cadastro</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="fin-sub" style={{ fontSize: 12 }}>Venda do influencer conta para a equipe gravada no pedido (troca de equipe não muda o histórico). A chave Pix só aparece aqui, para a Equipe da Royals.</p>
              </section>
            ) : null}

            <section className="fin-bloco" id="fechamento">
              <div className="fin-bloco__cab">
                <h2 className="fin-h2" style={{ fontSize: 15 }}>Fechamento das comissões</h2>
                {f ? <span className="fin-selo fin-selo--fechado">Fechado</span> : <span className="fin-selo fin-selo--montagem">Aberto</span>}
              </div>
              {!f ? (
                <>
                  <p className="fin-sub" style={{ marginTop: -4 }}>Fechar congela o valor de cada promoter: só pedidos pagos (a reserva de 50% conta cheia), sem reembolsados, contestados ou cancelados. Entra UM custo “Comissões de promoters” de {reais(a.comissao)} em Custos deste evento, e o fechamento com os sócios já considera. Dá para reabrir enquanto ninguém foi pago.</p>
                  {motivoBloqueio ? <p className="fin-aviso fin-aviso--ambar" id="fechar-bloqueado" style={{ marginTop: 12 }}>{motivoBloqueio}</p> : null}
                  <form action={fecharComissoesAcao} style={{ marginTop: 14 }}>
                    <input type="hidden" name="tkId" value={ev.id} /><input type="hidden" name="finId" value={finId} />
                    <button className="botao" disabled={!!motivoBloqueio} aria-describedby={motivoBloqueio ? 'fechar-bloqueado' : undefined}>Fechar comissões · lançar custo no evento</button>
                  </form>
                </>
              ) : (
                <>
                  <p className="fin-sub" style={{ marginTop: -4 }}>
                    Fechado em {f.fechadoEm.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}{f.fechadoPor ? ` por ${f.fechadoPor}` : ''} · total {reais(f.total)} · pago {reais(f.pago)} · falta {reais(f.aPagar)}.
                    {f.lancamentoChave ? <> O custo está em <Link href={`/painel/financeiro/eventos/${finId}?aba=custos`}>Custos</Link>{f.aPagar ? ' (a pagar até todos receberem)' : ' (pago)'}.</> : ' Nada a pagar: nenhum custo lançado.'}
                  </p>
                  {f.itens.length ? (
                    <ul className="pc-lista">
                      {f.itens.map((i) => (
                        <li key={i.id} className={i.pagoEm ? 'pc-pago' : undefined}>
                          <div className="pc-lista__quem">
                            <b>{i.nome}</b>
                            <small className="pc-sub">{i.tipo}{i.tipo === 'influencer' && i.equipeNome ? ` · equipe de ${i.equipeNome}` : ''} · {plural(i.pedidos, 'pedido', 'pedidos')} · vendeu {reais(i.vendido)}{i.comissaoEquipe ? ` · ${reais(i.comissaoPropria)} próprias + ${reais(i.comissaoEquipe)} extra` : ''}</small>
                            <small className="pc-sub pc-pix">Pix: {i.pix ?? <span className="ambar">sem chave no cadastro</span>}</small>
                          </div>
                          <div className="pc-lista__valor"><span className="fin-rot">{i.pagoEm ? 'Pago' : 'A pagar'}</span><b>{reais(i.total)}</b></div>
                          <div className="pc-lista__acao">
                            {i.total <= 0 ? <span className="fin-sub" style={{ margin: 0 }}>nada a pagar</span> : i.pagoEm ? (
                              <>
                                <span className="verde">pago em {dataCurta(i.pagoEm)}</span>
                                {i.comprovanteId ? <a className="fin-clip" href={`/painel/financeiro/comprovante/${i.comprovanteId}`} target="_blank" rel="noreferrer"><Clipe />comprovante</a> : null}
                                <details className="fin-detalhes">
                                  <summary className="fin-mini">Desfazer</summary>
                                  <form action={desfazerPagamentoAcao} className="pc-confirma">
                                    <input type="hidden" name="itemId" value={i.id} /><input type="hidden" name="finId" value={finId} />
                                    <span className="fin-sub" style={{ margin: 0 }}>Volta para “aguardando pagamento”{i.comprovanteId ? ' e apaga o comprovante' : ''}.</span>
                                    <button className="fin-mini fin-mini--perigo">Sim, desfazer</button>
                                  </form>
                                </details>
                              </>
                            ) : <FormPagamentoComissao itemId={i.id} finId={finId} hoje={hoje} nome={i.nome} />}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="fin-vazio">Nenhuma venda paga por promoter neste evento.</p>}
                  <details className="fin-detalhes" style={{ marginTop: 18 }}>
                    <summary className="fin-mini">Reabrir comissões</summary>
                    <form action={reabrirComissoesAcao} className="pc-confirma" style={{ marginTop: 12 }}>
                      <input type="hidden" name="tkId" value={ev.id} /><input type="hidden" name="finId" value={finId} />
                      <p className="fin-aviso fin-aviso--ambar" style={{ margin: 0 }}>Reabrir apaga o custo “Comissões de promoters” ({reais(f.total)}) deste evento e os valores voltam a acompanhar os pedidos. Só dá sem pagamento marcado{finFechado ? ' e com a edição aberta no Financeiro' : ''}.</p>
                      <label className="fin-check"><input type="checkbox" name="confirmar" value="sim" required />Confirmo: reabrir as comissões deste evento</label>
                      <button className="fin-mini fin-mini--perigo">Reabrir comissões</button>
                    </form>
                  </details>
                </>
              )}
            </section>
          </div>
        );
      })}
      <p className="fin-sub" style={{ fontSize: 12 }}>Chave Pix e nomes completos só aparecem aqui, para a Equipe da Royals. O pagamento é feito por fora (Pix): aqui fica só o registro.</p>
    </>
  );
}
