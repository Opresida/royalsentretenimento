import { agora } from '@/lib/financeiro/dinheiro';
import { adminAtual, exigirAdmin } from '@/lib/financeiro/auth';
import Link from 'next/link';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { excluirSocio, fecharEvento, gerenciarLink, reabrirEvento } from '@/app/painel/_financeiro/acoes';
import { AoVivo } from '@/components/financeiro/AoVivo';
import { CopiarLink, FormSocio } from '@/components/financeiro/Formularios';
import { ListaLancamentos } from '@/components/financeiro/ListaLancamentos';
import { QuadroFontes } from '@/components/financeiro/QuadroFontes';
import { ContaFechamento, linhasPagar, QuantoPagar } from '@/components/financeiro/Fechamento';
import { fontesDoEvento, STATUS_EVENTO } from '@/lib/financeiro/calculo';
import { lerEvento, lerSerieCurta, pessoasConhecidas, sociosDaRoyals } from '@/lib/financeiro/dados';
import { dataLonga, pct, reais } from '@/lib/financeiro/dinheiro';
import { AbaIngressos } from '@/components/financeiro/AbaIngressos';
import { painelIngressos, sincronizarFinanceiro } from '@/lib/tickets/financeiro';
import { expirarVencidos } from '@/lib/tickets/pedidos';
import { AbaPromoters } from '@/components/financeiro/AbaPromoters';
import { painelPromoters } from '@/lib/promoters/fechamento';
import { AbaBar } from '@/components/financeiro/bar/AbaBar';
import { signatarioRoyals } from '@/lib/financeiro/bar';
import { barManual, lerBar } from '@/lib/financeiro/bar-dados';
import { AbaCustos } from '@/components/financeiro/AbaCustos';
import { lerVisao } from '@/lib/financeiro/busca-custos';
import { saldoDe } from '@/lib/financeiro/pagamentos';

type Aba = 'resumo' | 'custos' | 'receitas' | 'bar' | 'ingressos' | 'promoters' | 'socios' | 'fechamento';
const ABAS: [Aba, string][] = [['resumo', 'Resumo'], ['custos', 'Custos'], ['receitas', 'Receitas'], ['bar', 'Bar'], ['ingressos', 'Ingressos'], ['promoters', 'Promoters'], ['socios', 'Sócios'], ['fechamento', 'Fechamento']];

const ACOES: Record<string, string> = {
  evento_criado: 'criou o evento', evento_editado: 'editou o evento', lancamento_criado: 'lançou', lancamento_editado: 'alterou',
  lancamento_excluido: 'excluiu', socio_criado: 'adicionou o sócio', socio_editado: 'alterou o sócio', socio_excluido: 'removeu o sócio',
  link_revogar: 'revogou o link de', link_novo: 'gerou link novo para', link_reativar: 'reativou o link de', evento_fechado: 'fechou o evento',
  evento_reaberto: 'reabriu o evento', tickets_ligado: 'ligou as vendas da', tickets_desligado: 'desligou as vendas da', saldo_porta_recebido: 'marcou o saldo da porta recebido do pedido', saldo_porta_desfeito: 'desfez o saldo da porta do pedido', edicao_criada: 'criou a edição', comissoes_fechadas: 'fechou as comissões:', comissoes_reabertas: 'reabriu as comissões:', comissao_paga: 'marcou paga a', comissao_paga_desfeita: 'desfez o pagamento da', alerta_comissao_resolvido: 'resolveu o alerta:', lancamentos_importados: 'importou com IA', comprovante_mostrado: 'mostrou aos sócios o comprovante de', comprovante_ocultado: 'escondeu dos sócios o comprovante de', pagamento_registrado: 'registrou o pagamento', pagamento_removido: 'removeu o pagamento',
  bar_fornecedor: 'salvou o fornecedor do bar:', bar_itens: 'salvou', bar_precos: 'salvou os', bar_importado: 'importou', bar_pedido_emitido: 'gerou o', bar_pedido_cancelado: 'cancelou o', bar_entrega: 'registrou a', bar_devolucao: 'registrou a', bar_fechado: 'fechou o bar:', bar_reaberto: 'reabriu o', bar_pago: 'marcou o', bar_pago_desfeito: 'desfez o',
};

function detalheTxt(d: unknown): string {
  if (!d || typeof d !== 'object') return '';
  const o = d as Record<string, unknown>;
  if (o.descricao) return `${o.descricao}${o.valor ? ` (${o.valor})` : o.para ? ` (${o.de} → ${o.para})` : ''}`;
  if (o.nome) return String(o.nome);
  if (o.lucro) return `lucro ${o.lucro}`;
  return '';
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  if (!(await adminAtual())) return { title: 'Evento' };
  const d = await lerEvento(Number((await params).id));
  return { title: d?.ev.nome ?? 'Evento' };
}

export default async function PaginaEvento({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; salvo?: string; erro?: string; importados?: string; nova?: string; r?: string; ok?: string; itensImportados?: string; salvos?: string; emitido?: string; cancelado?: string; entrega?: string; devolucao?: string; fechado?: string; reaberto?: string; visao?: string; q?: string; cat?: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const { id } = await params;
  const sp = await searchParams;
  // aba Ingressos: solta reservas vencidas e recalcula os lançamentos automáticos ANTES de ler o evento
  const painel = sp.aba === 'ingressos' ? await (async () => {
    const p0 = await painelIngressos(Number(id));
    for (const v of p0.vendas) { await expirarVencidos(v.tk.id, 20).catch(() => {}); await sincronizarFinanceiro(v.tk.id).catch(() => {}); }
    return p0.vendas.length ? painelIngressos(Number(id)) : p0;
  })() : null;
  // aba Promoters (fase 3): resultado por recrutador, fechamento e pagamento das comissões (antes de ler o evento: o
  // custo das comissões pode ter acabado de entrar)
  const promo = sp.aba === 'promoters' ? await painelPromoters(Number(id)) : null;
  // aba Bar (bar consignado, 03/12/2026) e o aviso do Fechamento quando o bar ainda não fechou
  const dBar = sp.aba === 'bar' || sp.aba === 'fechamento' ? await lerBar(Number(id)) : null;
  const manualBar = sp.aba === 'bar' ? await barManual(Number(id)) : { n: 0, valor: 0 };
  const d = await lerEvento(Number(id));
  if (!d) notFound();
  const { ev, lancs, socios, historico, conta: c } = d;
  const serie = ev.serieId ? await lerSerieCurta(ev.serieId) : null;
  const aba: Aba = (ABAS.map((a) => a[0]) as string[]).includes(sp.aba ?? '') ? (sp.aba as Aba) : 'resumo';
  const fechado = ev.status === 'fechado';
  const h = await headers();
  const origem = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const custos = lancs.filter((l) => l.tipo === 'custo');
  const receitas = lancs.filter((l) => l.tipo === 'receita');
  const porCat = Object.entries(custos.reduce<Record<string, number>>((a, l) => ({ ...a, [l.categoria]: (a[l.categoria] ?? 0) + l.valor }), {})).sort((a, b) => b[1] - a[1]);
  const porCatRec = Object.entries(receitas.reduce<Record<string, number>>((a, l) => ({ ...a, [l.categoria]: (a[l.categoria] ?? 0) + l.valor }), {})).sort((a, b) => b[1] - a[1]);
  const maiorCat = Math.max(1, ...porCat.map((x) => x[1]));
  const temSocios = socios.length > 0;
  // o que ainda falta pagar/receber: o SALDO de cada um (o sinal e as parcelas pagas já saíram)
  const pendentes = lancs.filter((l) => saldoDe(l) > 0);
  const fontes = fontesDoEvento(lancs);
  const pessoas = aba === 'socios' && !fechado ? await pessoasConhecidas(ev.id) : [];
  // a Royals não usa link de sócio: os sócios da Royals (Equipe) acompanham tudo pelo login
  const socR = (aba === 'socios' && socios.some((s) => s.eRoyals)) || aba === 'fechamento' ? await sociosDaRoyals() : null;

  return (
    <>
      <p className="fin-trilha"><Link href="/painel/financeiro/eventos">Eventos</Link> / {serie ? <><Link href={`/painel/financeiro/series/${serie.id}`}>{serie.nome}</Link> / Edição {ev.edicao}</> : ev.nome}</p>
      <div className="fin-cab" style={{ marginTop: 8 }}>
        <div>
          <div className="fin-cab__titulo">
            <h1 className="fin-titulo">{ev.nome}</h1>
            <span className={`fin-selo fin-selo--${ev.status}`}>{STATUS_EVENTO[ev.status]}</span>
          </div>
          <p className="fin-sub">{[ev.data && dataLonga(ev.data), ev.local].filter(Boolean).join(' · ')}{ev.data || ev.local ? ' · ' : ''}<AoVivo em={agora()} intervalo={aba === 'ingressos' ? 10000 : 30000} /></p>
        </div>
        <div className="fin-cab__acoes">
          <Link className="botao botao--secundario botao--sm" href={`/painel/financeiro/eventos/${ev.id}/editar`}>Editar</Link>
          {!fechado ? <Link className="botao botao--secundario botao--sm" href={`/painel/financeiro/eventos/${ev.id}?aba=socios`}>Convidar sócio</Link> : null}
          {!fechado ? <Link className="botao botao--secundario botao--sm" href={`/painel/financeiro/eventos/${ev.id}/importar`}>Importar planilha ou PDF</Link> : null}
          {!fechado ? <Link className="botao botao--sm" href={`/painel/financeiro/lancar?evento=${ev.id}`}>+ Lançamento</Link> : null}
        </div>
      </div>

      {sp.nova ? <p className="fin-aviso fin-aviso--ok" role="status" style={{ marginBottom: 16 }}>Edição criada{socios.length ? ` com ${socios.length} ${socios.length === 1 ? 'sócio' : 'sócios'}` : ''}{lancs.length ? ` e ${lancs.length} ${lancs.length === 1 ? 'custo fixo' : 'custos fixos'} a pagar` : ''}. Ajuste o que mudou nesta data.</p> : null}
      {sp.salvo ? <p className="fin-aviso fin-aviso--ok" role="status" style={{ marginBottom: 16 }}>Lançamento salvo.</p> : null}
      {sp.importados ? <p className="fin-aviso fin-aviso--ok" role="status" style={{ marginBottom: 16 }}>{sp.importados} {sp.importados === '1' ? 'lançamento importado' : 'lançamentos importados'}. O arquivo original ficou anexado como comprovante.</p> : null}
      {sp.erro === 'fechado' ? <p className="fin-aviso fin-aviso--erro" style={{ marginBottom: 16 }}>O evento está fechado. Reabra na aba Fechamento para mexer.</p> : null}

      <nav className="fin-abas" aria-label="Seções do evento">
        {ABAS.map(([k, t]) => <Link key={k} href={`/painel/financeiro/eventos/${ev.id}?aba=${k}`} aria-current={aba === k ? 'page' : undefined}>{t}{k === 'socios' ? ` (${socios.length})` : ''}</Link>)}
      </nav>

      <div className="fin-kpis">
        <div className="fin-kpi"><span className="fin-rot">Aporte dos sócios</span><b>{reais(c.aportes, { inteiro: true })}</b></div>
        <div className="fin-kpi"><span className="fin-rot">Custos</span><b className="vermelho">{reais(c.custos, { inteiro: true })}</b>{c.custosPendentes ? <small className="ambar">{reais(c.custosPendentes, { inteiro: true })} a pagar</small> : null}</div>
        <div className="fin-kpi"><span className="fin-rot">Receitas</span><b className="verde">{reais(c.receitas, { inteiro: true })}</b>{c.receitasPendentes ? <small className="ambar">{reais(c.receitasPendentes, { inteiro: true })} a receber</small> : null}</div>
        <div className="fin-kpi"><span className="fin-rot">{fechado ? 'Lucro líquido' : 'Resultado'}</span><b className={c.lucro > 0 ? 'verde' : c.lucro < 0 ? 'vermelho' : ''}>{reais(c.lucro, { sinal: true, inteiro: true })}</b>{c.taxa ? <small>depois da taxa de {reais(c.taxa, { inteiro: true })}</small> : null}</div>
      </div>

      {aba === 'resumo' ? (
        <div className="fin-duas">
          <section className="fin-bloco">
            <div className="fin-bloco__cab"><h2 className="fin-h2">Últimos lançamentos</h2><Link className="fin-mini" href={`/painel/financeiro/eventos/${ev.id}?aba=custos`}>Ver todos</Link></div>
            <ListaLancamentos lancs={lancs.slice(0, 8)} vazio="Nada lançado ainda. Use o + para lançar o primeiro custo ou receita." socios={temSocios} travado={fechado} />
          </section>
          <div>
            <QuadroFontes f={fontes} />
            <section className="fin-bloco">
              <h2 className="fin-h2" style={{ fontSize: 14, marginBottom: 14 }}>Custos por categoria</h2>
              {porCat.length ? <div className="fin-cats">{porCat.map(([k, v]) => <div key={k}><span>{k}</span><b>{reais(v, { inteiro: true })}</b><div className="fin-barra"><i style={{ width: `${(v / maiorCat) * 100}%` }} /></div></div>)}</div> : <p className="fin-vazio">Sem custos ainda.</p>}
            </section>
            <section className="fin-bloco">
              <h2 className="fin-h2" style={{ fontSize: 14, marginBottom: 14 }}>Histórico</h2>
              <ul className="fin-historico">
                {historico.slice(0, 10).map((x) => <li key={x.id}><b>{x.admin ?? 'Royals'}</b> {ACOES[x.acao] ?? x.acao} {detalheTxt(x.detalhe)} · {new Date(x.em).toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</li>)}
                {!historico.length ? <li>Sem registros.</li> : null}
              </ul>
            </section>
          </div>
        </div>
      ) : null}

      {aba === 'custos' || aba === 'receitas' ? (
        <section className="fin-bloco">
          <div className="fin-bloco__cab">
            <h2 className="fin-h2">{aba === 'custos' ? `Custos · ${reais(c.custos)}` : `Receitas · ${reais(c.receitas)}`}</h2>
            {!fechado ? (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link className="fin-mini" href={`/painel/financeiro/eventos/${ev.id}/importar`}>Importar com IA</Link>
                <Link className="fin-mini fin-mini--ouro" href={`/painel/financeiro/lancar?evento=${ev.id}&tipo=${aba === 'custos' ? 'custo' : 'receita'}`}>+ {aba === 'custos' ? 'Custo' : 'Receita'}</Link>
              </div>
            ) : null}
          </div>
          {aba === 'receitas' && porCatRec.length ? <p className="fin-sub" style={{ marginTop: -4, marginBottom: 10 }}>{porCatRec.map(([k, v]) => `${k} ${reais(v, { inteiro: true })}`).join(' · ')}</p> : null}
          {aba === 'custos' ? (
            <AbaCustos eventoId={ev.id} lancs={custos} socios={temSocios} travado={fechado} inicial={{ visao: lerVisao(sp.visao), q: sp.q ?? '', cat: sp.cat && custos.some((l) => l.categoria === sp.cat) ? sp.cat : null }} />
          ) : (
            <ListaLancamentos lancs={receitas} vazio="Nenhuma receita lançada." socios={temSocios} travado={fechado} />
          )}
          {temSocios ? <p className="fin-sub" style={{ fontSize: 12, marginTop: 14 }}>O olho mostra se os sócios veem o comprovante. Toque para mostrar ou esconder.</p> : null}
        </section>
      ) : null}

      {aba === 'bar' ? <AbaBar eventoId={ev.id} eventoFechado={fechado} d={dBar} manual={manualBar} signatario={signatarioRoyals()} sp={sp} /> : null}

      {aba === 'ingressos' && painel ? <AbaIngressos painel={painel} finId={ev.id} finData={ev.data} fechado={fechado} /> : null}
      {sp.erro === 'comissoes' ? <p className="fin-aviso fin-aviso--erro" style={{ marginBottom: 16 }}>As comissões de promoters deste evento estão fechadas (o custo está nesta edição). Reabra na aba Promoters antes de desligar as vendas.</p> : null}

      {aba === 'promoters' && promo ? <AbaPromoters painel={promo} finId={ev.id} finFechado={fechado} verEquipe={sp.r} ok={sp.ok} erro={sp.erro} /> : null}

      {aba === 'socios' ? (
        <div className="fin-duas fin-duas--meio">
          <section className="fin-bloco">
            <div className="fin-bloco__cab"><h2 className="fin-h2">Sócios do evento</h2><span className="fin-rot">Aporte total {reais(c.aportes, { inteiro: true })}</span></div>
            {socios.length ? <div className="fin-segmentos">{socios.map((s) => <i key={s.id} style={{ flex: Math.max(1, s.cotaBp) }} title={`${s.nome} ${pct(s.cotaBp)}`} />)}</div> : null}
            {!c.cotasOk ? <p className="fin-aviso fin-aviso--ambar" style={{ marginBottom: 14 }}>As cotas somam {pct(c.somaCotasBp)}. Para fechar o evento, a soma precisa dar 100%.</p> : null}
            <div className="fin-socios">
              {socios.map((s) => (
                <div key={s.id} className="fin-socio">
                  <div className={`fin-socio__av ${s.eRoyals ? 'fin-socio__av--royals' : ''}`}>{s.eRoyals ? <img src="/marca/royals-symbol-gold.svg" alt="" /> : s.nome.trim()[0]?.toUpperCase()}</div>
                  <div className="fin-socio__nome">{s.nome}</div>
                  <div className="fin-socio__cota">{pct(s.cotaBp)}</div>
                  <div className="fin-socio__info">aporte {reais(s.aporte)} · {s.eRoyals ? <span className="ouro">Royals</span> : !s.linkAtivo ? <span className="vermelho">link revogado</span> : s.ultimoAcesso ? <span className="verde">viu {new Date(s.ultimoAcesso).toLocaleDateString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit' })}</span> : <span className="ambar">ainda não abriu</span>}</div>
                  {s.eRoyals ? (
                    <div className="fin-login-royals">
                      <span className="fin-rot">Acompanham pelo login</span>
                      <ul>
                        {(socR?.lista ?? []).map((p) => (
                          <li key={p.id}><span>{p.nome}{socR?.configurada && p.cotaBp ? <small className="fin-sub"> · {pct(p.cotaBp, 2)} da Royals</small> : null}</span>{p.pendente ? <Link className="ambar" href="/painel/financeiro/equipe">ainda não criou a senha</Link> : <span className="verde">ativo</span>}</li>
                        ))}
                      </ul>
                      <small className="fin-sub" style={{ fontSize: 12 }}>A parte da Royals entra no Caixa Royals no fechamento. Sem link de sócio: quem é da Equipe já vê tudo.</small>
                      {!fechado ? (
                        <details className="fin-detalhes" style={{ width: '100%' }}>
                          <summary className="fin-mini">Editar sócio</summary>
                          <div style={{ marginTop: 14 }}>
                            <FormSocio eventoId={ev.id} s={{ id: s.id, nome: s.nome, contato: s.contato, aporteTxt: (s.aporte / 100).toFixed(2).replace('.', ','), cotaTxt: String(s.cotaBp / 100).replace('.', ','), eRoyals: s.eRoyals }} />
                            <form action={excluirSocio} style={{ marginTop: 10 }}><input type="hidden" name="id" value={s.id} /><button className="fin-mini fin-mini--perigo">Remover sócio</button></form>
                          </div>
                        </details>
                      ) : null}
                    </div>
                  ) : (
                  <div className="fin-socio__link">
                    {s.linkAtivo ? <CopiarLink url={`${origem}/socio/${s.token}`} nome={s.nome} evento={ev.nome} contato={s.contato} /> : null}
                    <div className="fin-socio__botoes">
                      <form action={gerenciarLink}><input type="hidden" name="id" value={s.id} />
                        {s.linkAtivo ? <button name="acao" value="revogar" className="fin-mini fin-mini--perigo">Revogar link</button> : <button name="acao" value="reativar" className="fin-mini">Reativar link</button>}
                      </form>
                      <form action={gerenciarLink}><input type="hidden" name="id" value={s.id} /><button name="acao" value="novo" className="fin-mini" title="O link antigo para de funcionar">Gerar link novo</button></form>
                      {!fechado ? (
                        <details className="fin-detalhes" style={{ width: '100%' }}>
                          <summary className="fin-mini">Editar sócio</summary>
                          <div style={{ marginTop: 14 }}>
                            <FormSocio eventoId={ev.id} s={{ id: s.id, nome: s.nome, contato: s.contato, aporteTxt: (s.aporte / 100).toFixed(2).replace('.', ','), cotaTxt: String(s.cotaBp / 100).replace('.', ','), eRoyals: s.eRoyals }} />
                            <form action={excluirSocio} style={{ marginTop: 10 }}><input type="hidden" name="id" value={s.id} /><button className="fin-mini fin-mini--perigo">Remover sócio</button></form>
                          </div>
                        </details>
                      ) : null}
                    </div>
                  </div>
                  )}
                </div>
              ))}
              {!socios.length ? <p className="fin-vazio">Nenhum sócio ainda. Adicione quem investiu no evento, com o aporte e a cota combinada.</p> : null}
            </div>
          </section>
          {!fechado ? (
            <section className="fin-bloco">
              <h2 className="fin-h2" style={{ marginBottom: 6 }}>Adicionar sócio</h2>
              <p className="fin-sub" style={{ marginBottom: 18 }}>Cada investidor ganha um link pessoal: abre sem senha, só para ver, e você pode revogar quando quiser. No WhatsApp o link chega com a imagem do evento. A Royals entra como um sócio só, sem link: a Equipe acompanha pelo login.</p>
              <FormSocio eventoId={ev.id} pessoas={pessoas} />
            </section>
          ) : null}
        </div>
      ) : null}

      {aba === 'fechamento' ? (
        <>
          {dBar?.bar.emitidoEm && !dBar.bar.fechadoEm && !fechado ? <p className="fin-aviso fin-aviso--ambar" style={{ marginBottom: 16 }}>O bar consignado ainda não foi fechado: a receita e o custo do bar não entraram nesta conta. <Link className="ouro" href={`/painel/financeiro/eventos/${ev.id}?aba=bar#fechamento-bar`}>Ir para o Bar</Link></p> : null}
          {sp.erro === 'cotas' ? <p className="fin-aviso fin-aviso--erro" style={{ marginBottom: 16 }}>As cotas dos sócios somam {pct(c.somaCotasBp)}. Ajuste para 100% antes de fechar.</p> : null}
          <div className="fin-duas fin-duas--meio">
            <div>
            <section className="fin-bloco">
              <h2 className="fin-h2" style={{ marginBottom: 8 }}>Receitas → custos → lucro</h2>
              <Cascata receitas={c.receitas} custos={c.custos} taxa={c.taxa} lucro={c.lucro} />
              <div style={{ marginTop: 18 }}><ContaFechamento c={c} ev={ev} /></div>
            </section>
            <QuadroFontes f={fontes} titulo="Bilheteria × Bar no fechamento" />
            </div>
            <section className="fin-bloco">
              <div className="fin-bloco__cab"><h2 className="fin-h2">Quanto pagar a cada um</h2>{c.retornoBp !== null ? <span className={`fin-selo ${c.retornoBp >= 0 ? '' : 'fin-selo--ao_vivo'}`} style={{ color: c.retornoBp >= 0 ? 'var(--verde)' : undefined, borderColor: c.retornoBp >= 0 ? 'rgba(95,179,122,.5)' : undefined }}>Retorno {c.retornoBp >= 0 ? '+' : ''}{pct(c.retornoBp)}</span> : null}</div>
              {socios.length || c.taxa ? <QuantoPagar c={c} linhas={linhasPagar(c, socR)} socR={socR} /> : <p className="fin-vazio">Cadastre os sócios na aba Sócios para ver quanto pagar a cada um.</p>}
              {c.royalsRecebe ? <p className="fin-sub" style={{ marginTop: 14 }}>A parte da Royals ({reais(c.royalsRecebe)}) entra no Caixa Royals ao fechar o evento.</p> : null}
              {pendentes.length ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 14 }}>{pendentes.length} {pendentes.length === 1 ? 'lançamento ainda está' : 'lançamentos ainda estão'} a pagar ou a receber · {reais(pendentes.reduce((s, l) => s + saldoDe(l), 0))}</p> : null}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>
                <Link className="botao botao--secundario" href={`/painel/financeiro/eventos/${ev.id}/prestacao`} target="_blank">Gerar PDF</Link>
                {!fechado ? (
                  <form action={fecharEvento}><input type="hidden" name="id" value={ev.id} /><button className="botao" disabled={!c.cotasOk || !socios.length}>Fechar evento</button></form>
                ) : (
                  <form action={reabrirEvento}><input type="hidden" name="id" value={ev.id} /><button className="botao botao--secundario">Reabrir evento</button></form>
                )}
              </div>
              <p className="fin-sub" style={{ fontSize: 12 }}>{fechado ? `Fechado em ${ev.fechadoEm ? new Date(ev.fechadoEm).toLocaleDateString('pt-BR', { timeZone: 'America/Manaus' }) : ''}. Lançamentos travados. Reabrir tira do caixa o que o fechamento lançou.` : 'Depois de fechado, os lançamentos ficam travados (dá para reabrir).'}</p>
            </section>
          </div>
        </>
      ) : null}
    </>
  );
}

function Cascata({ receitas, custos, taxa, lucro }: { receitas: number; custos: number; taxa: number; lucro: number }) {
  const topo = Math.max(1, receitas, custos);
  const h = (v: number) => `${(Math.abs(v) / topo) * 100}%`;
  return (
    <>
      <div className="fin-cascata" aria-hidden>
        <div><i style={{ bottom: 0, height: h(receitas), background: 'var(--verde)' }} /><em style={{ bottom: h(receitas) }}>{reais(receitas, { inteiro: true })}</em></div>
        <div><i style={{ bottom: lucro >= 0 ? h(lucro + taxa) : 0, height: h(custos), background: 'var(--vermelho)', opacity: 0.9 }} /><em style={{ bottom: h(Math.max(receitas, custos)) }}>{reais(custos, { inteiro: true })}</em></div>
        <div><i style={{ bottom: 0, height: h(lucro), background: lucro >= 0 ? 'var(--royal-gold)' : 'var(--vermelho)' }} /><em style={{ bottom: h(lucro) }}>{reais(lucro, { inteiro: true })}</em></div>
      </div>
      <div className="fin-cascata-rot"><span>Receitas</span><span>Custos</span><span>Lucro líquido</span></div>
    </>
  );
}
