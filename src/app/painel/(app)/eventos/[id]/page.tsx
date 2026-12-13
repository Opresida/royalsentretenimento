import Link from 'next/link';
import { notFound } from 'next/navigation';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { dataLonga, pct, reais } from '@/lib/financeiro/dinheiro';
import { corSetor } from '@/data/tickets';
import { excluirProduto, excluirSetor } from '@/app/painel/_eventos/acoes';
import { FormDuplicar, FormEventoVenda, FormPrograma, FormProduto, FormSetor } from '@/components/painel/FormulariosEventos';
import { edicoesFinanceiro, eventosParaDuplicar, lerEventoPainel } from '@/lib/tickets/painel';
import { linksDoEvento } from '@/lib/tickets/cortesias';
import { LinksCortesia, NovoLinkCortesia } from '@/components/painel/CortesiasEvento';

export const metadata = { title: 'Evento' };

const ABAS = [['venda', 'Setores e produtos'], ['dados', 'Dados do evento'], ['programa', 'Programa de promoters'], ['cortesias', 'Cortesias dos sócios']] as const;
const ERROS: Record<string, string> = {
  'setor-com-vendas': 'Este setor tem produto com pedidos: não pode ser apagado. Desligue a venda dos produtos dele.',
  'produto-com-vendas': 'Este produto já tem pedidos: não pode ser apagado. Desligue "À venda" no produto.',
};

const comTxt = (tipo: string | null, valor: number | null) => (tipo && valor != null ? (tipo === 'pct' ? pct(valor) : reais(valor)) : '—');
const quando = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d).replace(',', ' às');

export default async function EventoVendaPainel({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; erro?: string; duplicado?: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const id = Number((await params).id);
  const sp = await searchParams;
  const d = Number.isInteger(id) ? await lerEventoPainel(id) : null;
  if (!d) notFound();
  const { ev } = d;
  const aba = ABAS.some(([k]) => k === sp.aba) ? sp.aba! : 'venda';
  const [edicoes, duplicaveis, linksCortesia] = await Promise.all([edicoesFinanceiro(), eventosParaDuplicar(ev.id), aba === 'cortesias' ? linksDoEvento(ev.id) : Promise.resolve([])]);
  const setoresSimples = d.setores.map((s) => ({ id: s.id, nome: s.nome }));
  const setorConvidados = d.setores.find((s) => s.id === ev.setorConvidadosId);

  return (
    <>
      <p className="fin-trilha"><Link href="/painel/eventos">Eventos</Link> / {ev.nome}</p>
      <div className="fin-cab">
        <div>
          <p className="fin-rot fin-rot--ouro">{ev.data ? dataLonga(ev.data) : 'Sem data'}{d.venda.abertura ? ` · ${d.venda.abertura}` : ''}</p>
          <div className="fin-cab__titulo"><h1 className="fin-titulo">{ev.nome}</h1>
            <span className={`pn-st ${ev.vendasAbertas ? 'pn-st--ativo' : 'pn-st--desligado'}`}>{ev.vendasAbertas ? 'Venda aberta' : 'Venda fechada'}</span>
            <span className={`pn-st ${ev.programaPromoters ? 'pn-st--ligado' : 'pn-st--desligado'}`}>Promoters {ev.programaPromoters ? 'ligado' : 'desligado'}</span>
          </div>
          <p className="fin-sub">Lotação {ev.ocupado} de {ev.capacidade} (pagos e reservas) · {d.pedidos} {d.pedidos === 1 ? 'pedido' : 'pedidos'}</p>
        </div>
        <div className="fin-cab__acoes">
          <a className="botao botao--secundario botao--sm" href={`/${ev.slug}/checkout`} target="_blank" rel="noreferrer">Ver checkout</a>
          {ev.finEventoId ? <Link className="botao botao--secundario botao--sm" href={`/painel/financeiro/eventos/${ev.finEventoId}?aba=ingressos`}>Financeiro</Link> : null}
        </div>
      </div>

      <nav className="fin-abas" aria-label="Partes do evento">
        {ABAS.map(([k, t]) => <Link key={k} href={`/painel/eventos/${ev.id}?aba=${k}`} aria-current={aba === k ? 'page' : undefined}>{t}</Link>)}
      </nav>
      {sp.duplicado ? <p className="fin-aviso fin-aviso--ambar" role="status" style={{ marginBottom: 20 }}>Copiado de outro evento: setores, produtos, lotes, comissões e o programa. As datas de virada dos lotes ficaram vazias: confira os lotes antes de abrir a venda.</p> : null}
      {sp.erro && ERROS[sp.erro] ? <p className="fin-aviso fin-aviso--erro" role="alert" style={{ marginBottom: 20 }}>{ERROS[sp.erro]}</p> : null}

      {aba === 'dados' ? (
        <div className="fin-bloco"><FormEventoVenda ev={ev} edicoes={edicoes} temPedidos={d.pedidos > 0} /></div>
      ) : null}

      {aba === 'cortesias' ? (
        <>
          <div className="fin-bloco">
            <div className="fin-bloco__cab"><h2 className="fin-h2">Links de cortesia dos sócios</h2>{setorConvidados ? <span className="pn-st pn-st--ouro">Setor das cortesias: {setorConvidados.nome}</span> : <span className="pn-st pn-st--desligado">defina o setor dos convidados</span>}</div>
            <p className="fin-sub" style={{ marginBottom: 16 }}><b>Gerador do sócio</b>: só o sócio abre o link dele, toca em &quot;Gerar cortesia&quot; e manda o QR no WhatsApp para quem quiser (não nominal, sai como &quot;Cortesia &lt;sócio&gt;&quot;). <b>Link do convidado</b>: o sócio compartilha o link; quem abre preenche nome e e-mail e recebe o convite nominal com QR (um e-mail = uma cortesia por evento). Nos dois, a cortesia é creditada ao sócio e não é venda: não ocupa a lotação e não entra na receita (aparece no quadro Cortesias do Financeiro). Teto opcional por link; tudo para de valer depois do dia do evento.</p>
            <LinksCortesia eventoId={ev.id} links={linksCortesia} />
          </div>
          <div className="fin-bloco">
            <div className="fin-bloco__cab"><h2 className="fin-h2">+ Gerador ou link de cortesia</h2></div>
            <NovoLinkCortesia eventoId={ev.id} />
          </div>
        </>
      ) : null}

      {aba === 'programa' ? (
        <div className="fin-bloco">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Programa de promoters neste evento</h2></div>
          <FormPrograma eventoId={ev.id} ligado={ev.programaPromoters} setorConvidadosId={ev.setorConvidadosId} setores={setoresSimples} convidadosLimite={ev.convidadosLimite} />
          <p className="pn-dica" style={{ marginTop: 18 }}>A comissão é por produto, na aba Setores e produtos. Os promoters veem o link, a comissão e as vendas no painel deles (/painel/promoters); a fila da lista free +2 fica em Promoters › Lista free +2. Fechamento das comissões e bônus chegam nas próximas fases.</p>
        </div>
      ) : null}

      {aba === 'venda' ? (
        <>
          {d.setores.length ? (
            <div className="fin-bloco">
              <div className="fin-bloco__cab"><h2 className="fin-h2">Resumo da venda</h2>{setorConvidados ? <span className="pn-st pn-st--ouro">Convidados free +2: {setorConvidados.nome}</span> : null}</div>
              <div className="fin-tabela-rolo">
                <table className="pn-tabela">
                  <thead><tr><th>Setor</th><th className="num">Lotação</th><th>Produto</th><th className="num">Pessoas</th><th>O que acompanha</th><th>Lote atual</th><th className="num">Preço</th><th className="num">Vendidos</th><th>Comissão (infl. · rec. · equipe)</th></tr></thead>
                  <tbody>
                    {d.setores.flatMap((s) => (s.produtos.length ? s.produtos : [null]).map((p, i) => {
                      const lote = p?.lotes.find((l) => l.id === p.loteAtualId);
                      const vendidos = p?.lotes.reduce((a, l) => a + l.vendidos, 0) ?? 0;
                      return (
                        <tr key={`${s.id}-${p?.id ?? 'vazio'}`}>
                          <td>{i === 0 ? s.nome : <span className="pn-recuo">{s.nome}</span>}</td>
                          <td data-r="Lotação" className="num">{s.capacidade != null ? `${s.ocupados} / ${s.capacidade}` : 'do evento'}</td>
                          <td data-r="Produto">{p ? <>{p.nome}{!p.ativo ? <> <span className="pn-st pn-st--desligado">fora da venda</span></> : null}</> : <span className="fin-sub">sem produto</span>}</td>
                          <td data-r="Pessoas" className="num">{p?.pessoas ?? '—'}</td>
                          <td data-r="Acompanha" className="pn-larga">{p?.acompanha.length ? p.acompanha.join(' · ') : '—'}</td>
                          <td data-r="Lote atual">{p ? (lote ? <span className="pn-st pn-st--ouro">{lote.nome}</span> : <span className="pn-st pn-st--desligado">esgotado</span>) : '—'}</td>
                          <td data-r="Preço" className="num">{lote ? reais(lote.preco) : '—'}</td>
                          <td data-r="Vendidos" className="num">{p ? vendidos : '—'}</td>
                          <td data-r="Comissão" className="pn-larga">{p ? `${comTxt(p.comInfluencerTipo, p.comInfluencerValor)} · ${comTxt(p.comRecrutadorTipo, p.comRecrutadorValor)} · ${comTxt(p.comEquipeTipo, p.comEquipeValor)}` : '—'}</td>
                        </tr>
                      );
                    }))}
                  </tbody>
                </table>
              </div>
              <p className="pn-dica" style={{ marginTop: 12 }}>Vendidos = unidades em pedidos pagos e em reservas abertas (o mesmo critério da lotação).</p>
            </div>
          ) : (
            <div className="fin-bloco">
              <div className="fin-bloco__cab"><h2 className="fin-h2">Comece pelos setores</h2></div>
              <p className="fin-sub" style={{ marginBottom: 16 }}>Cada evento tem a própria estrutura: Pista, Front, Backstage, Camarote, Mesa… Crie o primeiro setor abaixo ou copie de outro evento.</p>
              <FormDuplicar id={ev.id} opcoes={duplicaveis} />
            </div>
          )}

          {d.setores.map((s) => {
            const cor = corSetor(s.nome, s.cor);
            return (
              <section key={s.id} className="pn-setor" aria-label={`Setor ${s.nome}`}>
                <header>
                  <div className="pn-setor__nome"><i className="pn-setor__cor" style={{ background: cor.cor }} aria-hidden /><b>{s.nome}</b>
                    <span className="fin-sub" style={{ margin: 0 }}>{s.capacidade != null ? `${s.ocupados} de ${s.capacidade} lugares` : `lotação do evento · ${s.ocupados} ocupados`}</span></div>
                  {!s.produtos.length || s.produtos.every((p) => p.lotes.every((l) => !l.vendidos)) ? (
                    <form action={excluirSetor}><input type="hidden" name="eventoId" value={ev.id} /><input type="hidden" name="id" value={s.id} /><button className="fin-mini fin-mini--perigo">Apagar setor</button></form>
                  ) : null}
                </header>
                <div className="pn-setor__corpo">
                  {s.produtos.map((p) => (
                    <div key={p.id} className="pn-produto">
                      <div className="pn-produto__cab">
                        <b>{p.nome}{!p.ativo ? ' · fora da venda' : ''}</b>
                        <span className="pn-produto__meta"><span>{p.pessoas} {p.pessoas === 1 ? 'pessoa' : 'pessoas'}</span><span>até {p.maxPorPedido} por pedido</span>{p.reserva50 ? <span>reserva 50%</span> : null}<span>código {p.codigo}</span></span>
                      </div>
                      <div className="pn-lotes">
                        {p.lotes.map((l) => (
                          <div key={l.id} className="pn-lote">
                            <span>{l.nome}{l.id === p.loteAtualId ? ' · em vigor' : ''}</span><b>{reais(l.preco)}</b>
                            <small>{[l.viraEm ? `vira ${quando(l.viraEm)}` : null, l.quantidade != null ? `vira com ${l.quantidade} vendidos` : null].filter(Boolean).join(' ou ') || 'até esgotar'} · {l.vendidos} vendido{l.vendidos === 1 ? '' : 's'}</small>
                          </div>
                        ))}
                      </div>
                      <details className="pn-editar">
                        <summary>Editar produto, lotes e comissão</summary>
                        <FormProduto key={`p${p.id}-${p.lotes.map((l) => `${l.id}:${l.preco}:${l.quantidade}:${l.viraEm?.getTime() ?? ''}`).join(',')}`} eventoId={ev.id} setorId={s.id} produto={p} />
                        {p.lotes.every((l) => !l.vendidos) ? (
                          <form action={excluirProduto}><input type="hidden" name="eventoId" value={ev.id} /><input type="hidden" name="id" value={p.id} /><button className="fin-mini fin-mini--perigo">Apagar produto</button></form>
                        ) : null}
                      </details>
                    </div>
                  ))}
                  <details className="pn-editar" style={{ marginTop: 16 }}>
                    <summary>+ Produto em {s.nome}</summary>
                    <FormProduto key={`novo-${s.produtos.length}`} eventoId={ev.id} setorId={s.id} />
                  </details>
                  <details className="pn-editar" style={{ marginTop: 10 }}>
                    <summary>Editar setor</summary>
                    <FormSetor eventoId={ev.id} setor={s} />
                  </details>
                </div>
              </section>
            );
          })}

          <div className="fin-bloco">
            <div className="fin-bloco__cab"><h2 className="fin-h2">+ Setor</h2></div>
            <FormSetor key={`novo-${d.setores.length}`} eventoId={ev.id} />
          </div>
        </>
      ) : null}
    </>
  );
}
