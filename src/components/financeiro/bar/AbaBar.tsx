// Aba "Bar" do evento (bar consignado, storyboard aprovado em 03/12/2026): 1 pedido + potencial · 2 pedido timbrado
// assinado · 3 conferência da entrega · 4 devolução + perdas · 5 fechamento do bar (entra no fechamento do evento).
// Evento fechado = tudo somente leitura.
import Link from 'next/link';
import { cancelarPedidoAcao, alternarPagoFornecedor, reabrirBar } from '@/app/painel/_financeiro/acoes-bar';
import { etapaBar, fechamentoBar, nomeComp, potencial, TIPOS_PERDA, volumeMl, type TipoPerda } from '@/lib/financeiro/bar';
import { linkAssinatura, type DadosBar } from '@/lib/financeiro/bar-dados';
import { pct, qtdTxt, reais, totalUnidade, unitTxt } from '@/lib/financeiro/dinheiro';
import { ContarVendidos, EditorCardapio, type ProdutoUI } from './CardapioBar';
import { CopiarLinkBar, EditorItens, FormEmitir, FormFecharBar, FormFornecedor, ReenviarLink } from './FormsBar';

const PASSOS = ['Pedido', 'Documento', 'Conferência', 'Devolução', 'Fechamento'];
const hora = (d: Date) => d.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const virgula = (v: string | null) => (v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false }));
const REG: Record<string, string> = {
  pedido_emitido: 'emitiu o pedido', pedido_cancelado: 'cancelou o pedido', convite_enviado: 'link enviado por e-mail', convite_nao_enviado: 'e-mail desligado: link não enviado',
  link_aberto: 'abriu o link', codigo_enviado: 'pediu o código', codigo_errado: 'errou o código', assinado: 'assinou', entrega_conferida: 'conferiu a entrega',
  devolucao_conferida: 'conferiu a devolução', bar_fechado: 'fechou o bar', bar_reaberto: 'reabriu o bar', fornecedor_pago: 'marcou pago ao fornecedor', fornecedor_pago_desfeito: 'desfez o pagamento ao fornecedor',
};

type Props = {
  eventoId: number; eventoFechado: boolean; d: DadosBar | null; manual: { n: number; valor: number };
  signatario: { nome: string; email: string }; sp: Record<string, string | undefined>;
};

export function AbaBar({ eventoId, eventoFechado, d, manual, signatario, sp }: Props) {
  const bar = d?.bar ?? null;
  const itens = d?.itens ?? [];
  const etapa = bar ? etapaBar(bar) : 1;
  const emitido = !!bar?.emitidoEm;
  const travado = eventoFechado || !!bar?.fechadoEm;
  const cardapio = d?.cardapio ?? [];
  const pot = potencial(itens, cardapio);
  const conta = fechamentoBar(itens, d?.perdas ?? [], cardapio);
  const usadas = conta.linhas.filter((l) => l.usado);
  const produtosUI: ProdutoUI[] = conta.cardapio.map((c) => ({
    id: c.id, nome: c.nome, tipo: c.tipo, preco: virgula(String(c.preco)), precoTxt: unitTxt(c.preco), qtdVendida: c.qtdVendida, receitaTxt: reais(c.receita),
    compsTxt: c.comps.map((x) => nomeComp(x, itens)),
    comps: c.comps.map((x) => ({ itemIds: x.itemIds, modo: x.doseMl ? 'dose' as const : 'un' as const, qtd: virgula(String(x.qtd)), doseMl: x.doseMl ? String(x.doseMl) : '50', garrafaMl: x.doseMl && Number(x.qtd) > 0 ? String(Math.round(x.doseMl / Number(x.qtd))) : '' })),
  }));
  const base = `/painel/financeiro/eventos/${eventoId}/bar`;
  const prontoEmitir = !bar?.fornecedorNome ? 'Salve o fornecedor (nome e e-mail) antes.' : !bar.fornecedorEmail ? 'Falta o e-mail do fornecedor: é para onde vai o código da confirmação.' : !itens.some((i) => i.qtdPedida > 0) ? 'Salve pelo menos um item com quantidade.' : null;
  const bloqueioFechar = !bar?.entregaEm ? 'Confira a entrega primeiro.' : !bar.devolucaoEm ? 'Conte a devolução primeiro.' : pot.semPreco ? 'Falta o nosso preço de algum item (o que não é vendido leva 0).' : conta.cardapioSemContagem ? 'Falta contar os vendidos do cardápio.' : conta.excessos ? 'O cardápio vendido passa do que saiu do estoque: confira.' : null;
  const linhasEditor = itens.map((i) => ({ id: i.id, produto: i.produto, qtd: String(i.qtdPedida), custo: virgula(i.custoUnit), preco: virgula(i.precoVenda) }));

  return (
    <div className="bar">
      <ol className="bar-passos" aria-label="Etapas do bar consignado">
        {PASSOS.map((p, i) => <li key={p} className={i + 1 < etapa ? 'feito' : i + 1 === etapa ? 'agora' : ''} aria-current={i + 1 === etapa ? 'step' : undefined}><b>{String(i + 1).padStart(2, '0')}</b><span>{p}</span></li>)}
      </ol>

      {sp.salvos ? <p className="fin-aviso fin-aviso--ok" role="status">{sp.salvos === 'precos' ? 'Preços salvos.' : `${sp.salvos} ${sp.salvos === '1' ? 'item salvo' : 'itens salvos'}.`}</p> : null}
      {sp.itensImportados ? <p className="fin-aviso fin-aviso--ok" role="status">{sp.itensImportados} {sp.itensImportados === '1' ? 'item adicionado' : 'itens adicionados'} da tabela do fornecedor. Confira e ponha o nosso preço.</p> : null}
      {sp.emitido ? <p className="fin-aviso fin-aviso--ok" role="status">Pedido timbrado gerado. {sp.emitido === 'enviado' ? `O link foi para ${d?.royals?.email} assinar.` : sp.emitido === 'salvo' ? 'Ambiente de teste: o e-mail com o link foi salvo em .data/emails (nada enviado).' : 'O envio de e-mail está desligado: copie o link abaixo e mande pelo WhatsApp.'}</p> : null}
      {sp.cancelado ? <p className="fin-aviso fin-aviso--ambar" role="status">Pedido cancelado. Os links antigos não valem mais; os itens voltaram a ser editáveis.</p> : null}
      {sp.entrega ? <p className="fin-aviso fin-aviso--ok" role="status">Entrega conferida.</p> : null}
      {sp.devolucao ? <p className="fin-aviso fin-aviso--ok" role="status">Devolução e perdas salvas.</p> : null}
      {sp.fechado ? <p className="fin-aviso fin-aviso--ok" role="status">Bar fechado. A receita e o custo do bar entraram no evento (Receitas e Custos, categoria Bar) e no fechamento dos sócios.</p> : null}
      {sp.cardapio ? <p className="fin-aviso fin-aviso--ok" role="status">{sp.cardapio === 'novo' ? 'Produto posto no cardápio.' : sp.cardapio === 'editado' ? 'Produto do cardápio salvo.' : 'Produto tirado do cardápio.'}</p> : null}
      {sp.reaberto ? <p className="fin-aviso fin-aviso--ambar" role="status">Bar reaberto. As linhas do bar saíram do evento até fechar de novo.</p> : null}
      {sp.erro === 'confirmar' ? <p className="fin-aviso fin-aviso--erro" role="alert">Marque a confirmação para continuar.</p> : null}
      {sp.erro === 'cancelar' ? <p className="fin-aviso fin-aviso--erro" role="alert">Não deu para cancelar: a entrega já foi conferida.</p> : null}
      {eventoFechado ? <p className="fin-aviso fin-aviso--ambar">Evento fechado: o bar está somente para leitura. Reabra o evento na aba Fechamento para mexer.</p> : null}
      {manual.n ? <p className="fin-aviso fin-aviso--ambar">Este evento tem {manual.n} {manual.n === 1 ? 'lançamento feito à mão' : 'lançamentos feitos à mão'} na categoria Bar ({reais(manual.valor, { sinal: true })}). Se for o mesmo bar, apague para não contar duas vezes.</p> : null}

      {/* 1 · pedido + potencial */}
      <section className="fin-bloco">
        <div className="fin-bloco__cab">
          <h2 className="fin-h2">Pedido e potencial</h2>
          {!emitido && !eventoFechado ? <Link className="fin-mini" href={`${base}/importar`}>Subir tabela (planilha · PDF · foto)</Link> : null}
        </div>
        <div className="fin-kpis bar-kpis">
          <div className="fin-kpi"><span className="fin-rot">Faturamento possível</span><b>{reais(pot.faturamento, { inteiro: true })}</b>{pot.semPreco ? <small className="ambar">{pot.semPreco} sem o nosso preço</small> : pot.combos ? <small>{pot.combos} garrafas contadas como combo{pot.soCardapio ? ` · ${pot.soCardapio} só pelo cardápio` : ''}</small> : pot.soCardapio ? <small>{pot.soCardapio} só pelo cardápio</small> : null}</div>
          <div className="fin-kpi"><span className="fin-rot">Custo do pedido</span><b>{reais(pot.custo, { inteiro: true })}</b><small>{qtdTxt(pot.qtd)} un.</small></div>
          <div className="fin-kpi"><span className="fin-rot">Lucro possível</span><b className="ouro">{reais(pot.lucro, { inteiro: true })}</b></div>
          <div className="fin-kpi"><span className="fin-rot">Margem</span><b className="verde">{pot.margemBp == null ? '—' : pct(pot.margemBp, 0)}</b></div>
        </div>
        {travado ? (
          <div className="fin-tabela-rolo">
            <table className="fin-tabela fin-tabela--cartoes">
              <thead><tr><th>Bebida</th><th>Qtd pedida</th><th>Custo un.</th><th>Nosso preço</th><th>Faturamento</th><th>Lucro possível</th></tr></thead>
              <tbody>{pot.linhas.map((l) => <tr key={l.id}><td>{l.produto}{l.combo ? <small className="bar-pot-nota"> → {qtdTxt(l.combo.n)} × {l.combo.nome} ({unitTxt(l.combo.preco)})</small> : l.noCombo ? <small className="bar-pot-nota"> · {qtdTxt(l.noCombo)} vão nos combos</small> : null}</td><td data-r="Qtd pedida">{qtdTxt(l.qtd)}</td><td data-r="Custo un.">{unitTxt(l.custo)}</td><td data-r="Nosso preço">{l.combo ? 'combo' : l.preco == null ? '—' : unitTxt(l.preco)}</td><td data-r="Faturamento">{reais(l.faturamento)}</td><td data-r="Lucro possível" className="ouro">{reais(l.lucro)}</td></tr>)}</tbody>
              <tfoot><tr><td>Total</td><td data-r="Qtd">{qtdTxt(pot.qtd)}</td><td /><td /><td data-r="Faturamento">{reais(pot.faturamento)}</td><td data-r="Lucro">{reais(pot.lucro)}</td></tr></tfoot>
            </table>
          </div>
        ) : (
          <EditorItens key={itens.map((i) => `${i.id}:${i.precoVenda}`).join(',')} eventoId={eventoId} inicial={linhasEditor} so={emitido ? 'precos' : undefined} />
        )}
        {emitido && !travado ? <p className="fin-sub" style={{ fontSize: 12 }}>Pedido emitido: bebida, quantidade e custo estão no documento assinado. Só o nosso preço muda aqui. Para mudar o pedido, cancele e gere de novo.</p> : null}
      </section>

      {/* cardápio: combos, drinks e doses (Humberto, 06/12/2026) */}
      {itens.length ? (
        <section className="fin-bloco" id="cardapio">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Cardápio · combos, drinks e doses</h2>{conta.cardapio.length ? <span className="fin-rot">{conta.cardapio.length} {conta.cardapio.length === 1 ? 'produto' : 'produtos'}</span> : null}</div>
          <p className="fin-sub" style={{ marginTop: 0 }}>Cada produto diz o que leva dos itens do bar. O que o cardápio vende sai do disponível para venda solta (as 4 latas de cada combo, por exemplo) e entra na receita pelo preço do produto. Garrafa que só sai em combo, drink ou dose não precisa do nosso preço: entra por aqui.</p>
          <EditorCardapio eventoId={eventoId} itens={itens.map((i) => ({ id: i.id, produto: i.produto, vol: volumeMl(i.produto) }))} produtos={produtosUI} editavel={!travado} />
          {usadas.length ? (
            <>
              <h3 className="fin-rot" style={{ margin: '22px 0 8px' }}>Estoque disponível para venda solta</h3>
              <div className="fin-tabela-rolo">
                <table className="fin-tabela fin-tabela--cartoes bar-tab-estoque">
                  <thead><tr><th>Item</th><th>{bar?.entregaEm ? 'Entregue' : 'Pedido'}</th><th>No cardápio</th><th>Perdas</th>{bar?.devolucaoEm ? <th>Voltou</th> : null}<th>Disponível</th></tr></thead>
                  <tbody>{usadas.map((l) => (
                    <tr key={l.id}>
                      <td>{l.produto}</td>
                      <td data-r={bar?.entregaEm ? 'Entregue' : 'Pedido'}>{qtdTxt(l.entregue ?? l.pedido)}</td>
                      <td data-r="No cardápio">{qtdTxt(l.noCardapio)}</td>
                      <td data-r="Perdas">{qtdTxt(l.perdas)}</td>
                      {bar?.devolucaoEm ? <td data-r="Voltou">{qtdTxt(l.devolvido ?? 0)}</td> : null}
                      <td data-r="Disponível" className={l.disponivel < 0 ? 'vermelho' : 'ouro'}><b>{qtdTxt(l.disponivel)}</b></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          ) : null}
          {conta.cardapio.length && !travado ? (
            <details className="fin-detalhes" style={{ marginTop: 16 }} open={conta.cardapio.some((c) => c.qtdVendida != null) || undefined}>
              <summary className="fin-mini fin-mini--ouro">Contar vendidos do cardápio</summary>
              <ContarVendidos eventoId={eventoId} produtos={conta.cardapio.map((c) => ({ id: c.id, nome: c.nome, qtdVendida: c.qtdVendida }))} />
            </details>
          ) : null}
        </section>
      ) : null}

      {/* fornecedor */}
      <section className="fin-bloco">
        <div className="fin-bloco__cab"><h2 className="fin-h2">Fornecedor</h2>{bar?.fornecedorNome ? <span className="fin-rot">{bar.fornecedorNome}</span> : null}</div>
        {!emitido && !eventoFechado ? (
          <FormFornecedor eventoId={eventoId} f={{ nome: bar?.fornecedorNome ?? '', doc: bar?.fornecedorDoc ?? '', contato: bar?.fornecedorContato ?? '', email: bar?.fornecedorEmail ?? '', entrega: bar?.entregaPrevista ?? '', observacoes: bar?.observacoes ?? '' }} />
        ) : (
          <dl className="bar-ficha">
            <div><dt>Fornecedor</dt><dd>{bar?.fornecedorNome ?? '—'}{bar?.fornecedorDoc ? ` · ${bar.fornecedorDoc}` : ''}</dd></div>
            <div><dt>Contato</dt><dd>{bar?.fornecedorContato ?? '—'}</dd></div>
            <div><dt>E-mail</dt><dd>{bar?.fornecedorEmail ?? '—'}</dd></div>
            <div><dt>Entrega</dt><dd>{bar?.entregaPrevista ?? '—'}</dd></div>
          </dl>
        )}
      </section>

      {/* 2 · pedido timbrado assinado */}
      <section className="fin-bloco" id="pedido">
        <div className="fin-bloco__cab"><h2 className="fin-h2">Pedido timbrado</h2>{emitido ? <span className="fin-selo fin-selo--montagem">{bar!.numero}</span> : null}</div>
        {!emitido ? (
          eventoFechado ? <p className="fin-vazio">Nenhum pedido emitido.</p> : <FormEmitir eventoId={eventoId} nome={signatario.nome} email={signatario.email} pronto={prontoEmitir} />
        ) : (
          <div className="bar-assin">
            {([['royals', d!.royals, 'Royals (emitente)'], ['fornecedor', d!.fornecedor, 'Fornecedor']] as const).map(([papel, a, rot]) => a ? (
              <div key={papel} className={`bar-assin__parte ${a.assinadoEm ? 'ok' : ''}`}>
                <span className="fin-rot">{rot}</span>
                <b>{a.nome}</b>
                <small>{a.email}</small>
                <span className={a.assinadoEm ? 'verde' : 'ambar'}>{a.assinadoEm ? `Assinou em ${hora(a.assinadoEm)} como ${a.assinadoNome}` : papel === 'fornecedor' && !d!.royals?.assinadoEm ? 'Recebe o link quando a Royals assinar' : a.visualizadoEm ? `Abriu em ${hora(a.visualizadoEm)} · falta assinar` : a.conviteEnviadoEm ? 'Link enviado · ainda não abriu' : 'Aguardando'}</span>
                {!a.assinadoEm && !eventoFechado && (papel === 'royals' || d!.royals?.assinadoEm) ? (
                  <>
                    <CopiarLinkBar url={linkAssinatura(a.token)} nome={a.nome} contato={papel === 'fornecedor' ? bar!.fornecedorContato : null} papel={papel} numero={bar!.numero ?? ''} />
                    <ReenviarLink eventoId={eventoId} papel={papel} />
                  </>
                ) : null}
              </div>
            ) : null)}
            <div className="bar-botoes">
              <Link className="botao botao--secundario botao--sm" href={`${base}/pedido`}>Ver e imprimir o pedido (PDF)</Link>
              {!bar!.entregaEm && !eventoFechado ? (
                <details className="fin-detalhes">
                  <summary className="fin-mini fin-mini--perigo">Cancelar pedido</summary>
                  <form action={cancelarPedidoAcao} className="bar-confirmar">
                    <input type="hidden" name="eventoId" value={eventoId} />
                    <label className="fin-check"><input type="checkbox" name="confirmar" /><span>Cancelar o pedido {bar!.numero}. Os links param de valer e as assinaturas feitas caem. Para valer, gere e assine de novo.</span></label>
                    <button className="fin-mini fin-mini--perigo">Confirmar cancelamento</button>
                  </form>
                </details>
              ) : null}
            </div>
            <p className="fin-sub" style={{ fontSize: 12 }}>SHA-256 do documento: <code className="bar-hash">{bar!.sha256}</code></p>
          </div>
        )}
      </section>

      {/* 3 · entrega e 4 · devolução */}
      <div className="fin-duas fin-duas--meio">
        <section className="fin-bloco">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Conferência da entrega</h2></div>
          {bar?.entregaEm ? (
            <>
              <p className="fin-sub" style={{ marginTop: 0 }}>Conferido por <b>{bar.entregaPorNome}</b> em {hora(bar.entregaEm)}{bar.entregaComprovanteId ? <> · <a className="ouro" href={`/painel/financeiro/comprovante/${bar.entregaComprovanteId}`} target="_blank" rel="noreferrer">foto da nota</a></> : null}</p>
              <div className="bar-dif">
                <div><span className="fin-rot">Pedido</span><b>{qtdTxt(conta.qtdPedida)}</b></div>
                <div><span className="fin-rot">Entregue</span><b className={conta.qtdEntregue < conta.qtdPedida ? 'vermelho' : ''}>{qtdTxt(conta.qtdEntregue)}</b></div>
                <div><span className="fin-rot">Faltou (custo)</span><b className={conta.faltou ? 'vermelho' : ''}>{reais(conta.faltou)}</b></div>
                {conta.sobrou ? <div><span className="fin-rot">Sobrou (custo)</span><b className="ambar">{reais(conta.sobrou)}</b></div> : null}
              </div>
            </>
          ) : <p className="fin-sub" style={{ marginTop: 0 }}>Na hora da entrega, conte quanto chegou de cada item. Falta ou sobra aparece na hora.</p>}
          {emitido && !travado ? <Link className={`botao ${bar?.entregaEm ? 'botao--secundario' : ''} botao--sm`} href={`${base}/entrega`}>{bar?.entregaEm ? 'Refazer a conferência' : 'Conferir entrega (celular)'}</Link> : null}
          {!emitido ? <small className="fin-sub">Libera depois de gerar o pedido timbrado.</small> : null}
        </section>
        <section className="fin-bloco">
          <div className="fin-bloco__cab"><h2 className="fin-h2">Devolução e perdas</h2></div>
          {bar?.devolucaoEm ? <p className="fin-sub" style={{ marginTop: 0 }}>Conferido por <b>{bar.devolucaoPorNome}</b> em {hora(bar.devolucaoEm)} · voltou {qtdTxt(conta.qtdDevolvida)} · perdas {qtdTxt(conta.qtdPerdas)} · vendido {qtdTxt(conta.qtdVendida)}</p>
            : <p className="fin-sub" style={{ marginTop: 0 }}>No fim do evento: o que volta ao fornecedor e, em linha separada, perda, quebra e cortesia com o motivo.</p>}
          {bar?.entregaEm && !travado ? <Link className={`botao ${bar.devolucaoEm ? 'botao--secundario' : ''} botao--sm`} href={`${base}/devolucao`}>{bar.devolucaoEm ? 'Refazer a devolução' : 'Devolução e perdas (celular)'}</Link> : null}
          {!bar?.entregaEm ? <small className="fin-sub">Libera depois da conferência da entrega.</small> : null}
        </section>
      </div>

      {/* 5 · fechamento do bar */}
      {bar?.entregaEm ? (
        <section className="fin-bloco" id="fechamento-bar">
          <div className="fin-bloco__cab">
            <h2 className="fin-h2">{bar.fechadoEm ? 'Bar fechado' : 'Fechamento do bar (prévia)'}</h2>
            {bar.fechadoEm ? <span className="fin-selo bar-selo-entra">Entra no fechamento</span> : null}
          </div>
          <div className="fin-kpis bar-kpis">
            <div className="fin-kpi"><span className="fin-rot">Vendido (receita)</span><b className="verde">{reais(conta.receita, { inteiro: true })}</b><small>{qtdTxt(conta.qtdVendida)} un.{conta.cardapio.length ? ` · ${qtdTxt(conta.qtdCardapio)} do cardápio` : ''}</small></div>
            <div className="fin-kpi"><span className="fin-rot">A pagar ao fornecedor</span><b className="vermelho">{reais(conta.aPagar, { inteiro: true })}</b><small>{bar.pagoFornecedorEm ? <span className="verde">pago em {hora(bar.pagoFornecedorEm)}</span> : 'a pagar'}</small></div>
            <div className="fin-kpi"><span className="fin-rot">Lucro do bar</span><b className={conta.lucro >= 0 ? 'ouro' : 'vermelho'}>{reais(conta.lucro, { inteiro: true })}</b></div>
            <div className="fin-kpi"><span className="fin-rot">Faltou na entrega</span><b className={conta.faltou ? 'vermelho' : ''}>{reais(conta.faltou, { inteiro: true })}</b></div>
            {conta.cardapio.length && bar.devolucaoEm ? <div className="fin-kpi"><span className="fin-rot">Furo (saiu e não vendeu)</span><b className={conta.furoReais ? 'vermelho' : 'verde'}>{reais(conta.furoReais, { inteiro: true })}</b><small>{qtdTxt(conta.furo)} un. a custo</small></div> : null}
          </div>
          {conta.excessos ? <p className="fin-aviso fin-aviso--erro" role="alert">O cardápio vendido consome mais do que saiu do estoque em {conta.linhas.filter((l) => l.excesso > 0).map((l) => `${l.produto} (${qtdTxt(l.excesso)} a mais)`).join(', ')}. Confira os vendidos do cardápio e a devolução.</p> : null}
          {conta.cardapio.length ? (
            <div className="fin-tabela-rolo" style={{ marginBottom: 16 }}>
              <table className="fin-tabela fin-tabela--cartoes">
                <thead><tr><th>Cardápio</th><th>Vendidos</th><th>Preço</th><th>Receita</th></tr></thead>
                <tbody>{conta.cardapio.map((c) => <tr key={c.id}><td>{c.nome}</td><td data-r="Vendidos">{c.qtdVendida == null ? <span className="ambar">a contar</span> : qtdTxt(c.qtdVendida)}</td><td data-r="Preço">{unitTxt(c.preco)}</td><td data-r="Receita" className="verde">{reais(c.receita)}</td></tr>)}</tbody>
                <tfoot><tr><td>Total do cardápio</td><td data-r="Vendidos">{qtdTxt(conta.qtdCardapio)}</td><td /><td data-r="Receita">{reais(conta.receitaCardapio)}</td></tr></tfoot>
              </table>
            </div>
          ) : null}
          <div className="fin-tabela-rolo">
            <table className="fin-tabela fin-tabela--cartoes bar-tab-fech">
              <thead><tr><th>Bebida</th><th>Pedido</th><th>Entregue</th><th>Voltou</th><th>Perda</th><th>Vendido</th>{conta.cardapio.length ? <><th>No cardápio</th><th>Avulso</th><th>Furo</th></> : null}<th>Custo a pagar</th><th>Receita</th><th>Lucro</th></tr></thead>
              <tbody>
                {conta.linhas.map((l) => (
                  <tr key={l.id}>
                    <td>{l.produto}</td>
                    <td data-r="Pedido">{qtdTxt(l.pedido)}</td>
                    <td data-r="Entregue" className={l.difQtd < 0 ? 'vermelho' : l.difQtd > 0 ? 'ambar' : 'verde'}>{l.entregue == null ? '—' : qtdTxt(l.entregue)}</td>
                    <td data-r="Voltou">{l.devolvido == null ? '—' : qtdTxt(l.devolvido)}</td>
                    <td data-r="Perda">{qtdTxt(l.perdas)}</td>
                    <td data-r="Vendido" className={l.invalido ? 'vermelho' : ''}>{qtdTxt(l.vendido)}</td>
                    {conta.cardapio.length ? <>
                      <td data-r="No cardápio" className={l.excesso > 0 ? 'vermelho' : ''}>{l.usado ? qtdTxt(l.noCardapio) : '—'}</td>
                      <td data-r="Avulso">{qtdTxt(l.avulso)}</td>
                      <td data-r="Furo" className={l.furo > 0 ? 'vermelho' : ''}>{l.furo > 0 ? `${qtdTxt(l.furo)} · ${reais(l.furoReais)}` : '—'}</td>
                    </> : null}
                    <td data-r="Custo a pagar">{reais(l.aPagar)}</td>
                    <td data-r="Receita">{reais(l.receita)}</td>
                    <td data-r="Lucro" className="ouro">{reais(l.lucro)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td>Total</td><td data-r="Pedido">{qtdTxt(conta.qtdPedida)}</td><td data-r="Entregue">{qtdTxt(conta.qtdEntregue)}</td><td data-r="Voltou">{qtdTxt(conta.qtdDevolvida)}</td><td data-r="Perda">{qtdTxt(conta.qtdPerdas)}</td><td data-r="Vendido">{qtdTxt(conta.qtdVendida)}</td>{conta.cardapio.length ? <><td /><td /><td data-r="Furo">{reais(conta.furoReais)}</td></> : null}<td data-r="Custo a pagar">{reais(conta.aPagar)}</td><td data-r="Receita">{reais(conta.receitaAvulsa)}</td><td data-r="Lucro">{reais(conta.receitaAvulsa - conta.aPagar)}</td></tr></tfoot>
            </table>
          </div>
          <div className="fin-conta bar-conta">
            {conta.cardapio.length ? <>
              <div><span>Venda solta (avulso × nosso preço)</span><b className="verde">{reais(conta.receitaAvulsa)}</b></div>
              <div><span>+ Cardápio (combos, drinks e doses)</span><b className="verde">{reais(conta.receitaCardapio)}</b></div>
              <div><span>= Receita do bar</span><b className="verde">{reais(conta.receita)}</b></div>
            </> : <div><span>Receita do bar (vendido × nosso preço)</span><b className="verde">{reais(conta.receita)}</b></div>}
            <div><span>− Custo do vendido</span><b className="vermelho">{reais(conta.custoVendido)}</b></div>
            <div><span>− Custo das perdas, quebras e cortesias</span><b className="vermelho">{reais(conta.custoPerdas)}</b></div>
            <div className="fin-conta__total"><span>= Lucro do bar</span><b className="ouro">{reais(conta.lucro)}</b></div>
            <div><span>A pagar ao fornecedor (vendido + perdas)</span><b>{reais(conta.aPagar)}</b></div>
            <div><span>Pedido × entregue (a custo)</span><b className={conta.difReais < 0 ? 'vermelho' : ''}>{reais(conta.difReais, { sinal: true })}</b></div>
            <div><span>Devolvido ao fornecedor ({qtdTxt(conta.qtdDevolvida)} un.)</span><span>não entra na conta</span></div>
            {conta.cardapio.length ? <div><span>Furo: saiu do estoque e o cardápio não explica ({qtdTxt(conta.furo)} un., a custo)</span><b className={conta.furoReais ? 'vermelho' : ''}>{reais(conta.furoReais)}</b></div> : null}
          </div>
          {d!.perdas.length ? (
            <>
              <h3 className="fin-rot" style={{ margin: '18px 0 8px' }}>Perdas, quebras e cortesias (linhas separadas)</h3>
              <ul className="bar-perdas-lista">
                {d!.perdas.map((p) => {
                  const it = itens.find((i) => i.id === p.itemId);
                  return <li key={p.id}><span className="bar-selo bar-selo--perda">{TIPOS_PERDA[p.tipo as TipoPerda] ?? p.tipo} {p.qtd}</span> {it?.produto} · {p.motivo}<b>{reais(totalUnidade(p.qtd, Number(it?.custoUnit ?? 0)))}</b></li>;
                })}
              </ul>
            </>
          ) : null}
          <div className="bar-botoes" style={{ marginTop: 18 }}>
            <Link className="botao botao--secundario botao--sm" href={`${base}/relatorio`} target="_blank">Relatório pedido × entregue × vendido (PDF)</Link>
            {!bar.fechadoEm && !eventoFechado ? <FormFecharBar eventoId={eventoId} bloqueio={bloqueioFechar} /> : null}
            {bar.fechadoEm && !eventoFechado ? (
              <>
                <form action={alternarPagoFornecedor}><input type="hidden" name="eventoId" value={eventoId} /><button className="fin-mini fin-mini--ouro">{bar.pagoFornecedorEm ? 'Desfazer: pago ao fornecedor' : 'Marcar pago ao fornecedor'}</button></form>
                <details className="fin-detalhes">
                  <summary className="fin-mini">Reabrir o bar</summary>
                  <form action={reabrirBar} className="bar-confirmar">
                    <input type="hidden" name="eventoId" value={eventoId} />
                    <label className="fin-check"><input type="checkbox" name="confirmar" /><span>Reabrir o bar: a receita e o custo do bar saem do evento até fechar de novo.</span></label>
                    <button className="fin-mini">Confirmar</button>
                  </form>
                </details>
              </>
            ) : null}
          </div>
          {bar.fechadoEm ? <p className="fin-sub" style={{ fontSize: 12 }}>No evento: receita &quot;Bar&quot; {reais(conta.receita)} e custo &quot;Bar&quot; {reais(conta.aPagar)} ({reais(conta.custoVendido)} do vendido + {reais(conta.custoPerdas)} de perdas), automáticos. O lucro do bar entra na divisão dos sócios do fechamento.</p> : null}
        </section>
      ) : null}

      {d?.registros.length ? (
        <section className="fin-bloco">
          <h2 className="fin-h2" style={{ fontSize: 14, marginBottom: 14 }}>Trilha do bar</h2>
          <ul className="fin-historico">
            {d.registros.slice(0, 15).map((r) => <li key={r.id}><b>{r.quem ?? 'Royals'}</b> {REG[r.tipo] ?? r.tipo}{r.ip ? ` · IP ${r.ip}` : ''} · {hora(r.em)}</li>)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
