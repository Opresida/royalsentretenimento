// Aba "Ingressos · Royals Tickets" dentro do evento do Financeiro (só admin: tem nome, CPF e contato dos compradores).
// Lotação, vendas por produto (bruto, pago online, líquido do Asaas), reservas de 50% com o saldo da porta, reservas
// aguardando pagamento, pedidos (com CSV) e estornos. Os sócios veem só os lançamentos automáticos (somas, sem nomes).
import Link from 'next/link';
import { alternarSaldoPorta, ligarVendas } from '@/app/painel/_financeiro/acoes-tickets';
import { dataLonga, reais } from '@/lib/financeiro/dinheiro';
import type { PainelIngressos } from '@/lib/tickets/financeiro';
import { STATUS_PEDIDO, statusExibido } from '@/lib/tickets/validacao';
import { seloSetor } from '@/data/tickets';

const cod = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
const quando = (d: Date | null) => (d ? d.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const COR: Record<string, string> = { pago: 'verde', pendente: 'ambar', chargeback: 'vermelho', reembolsado: 'vermelho' };

export function AbaIngressos({ painel, finId, finData, fechado }: { painel: PainelIngressos; finId: number; finData: string | null; fechado: boolean }) {
  if (!painel.vendas.length) {
    return (
      <section className="fin-bloco">
        <h2 className="fin-h2" style={{ marginBottom: 8 }}>Ingressos · Royals Tickets</h2>
        <p className="fin-sub">Nenhuma venda do site está ligada a este evento. Quando estiver, as vendas pagas entram sozinhas em Receitas › Bilheteria, marcadas como “Royals Tickets (automático)”.</p>
        {painel.soltos.length ? (
          <ul className="fin-tk-soltos">
            {painel.soltos.map((s) => (
              <li key={s.id}>
                <div>
                  <b>{s.config?.nome ?? s.slug}{s.config ? ` · ${dataLonga(s.config.data)}` : ''}</b>
                  <small className="fin-sub"> · {s.ocupado} de {s.capacidade} lugares ocupados · /{s.slug}/checkout</small>
                  {s.config && finData && s.config.data !== finData ? (
                    <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 8 }}>A venda é de {dataLonga(s.config.data)} e este evento está em {dataLonga(finData)}. Se for a mesma noite, corrija a data em Editar (a ligação acontece sozinha) ou ligue mesmo assim.</p>
                  ) : null}
                </div>
                {!fechado ? (
                  <form action={ligarVendas}><input type="hidden" name="tkId" value={s.id} /><input type="hidden" name="finId" value={finId} /><button className="fin-mini fin-mini--ouro">Ligar a este evento</button></form>
                ) : null}
              </li>
            ))}
          </ul>
        ) : <p className="fin-vazio">Nenhuma venda sem evento.</p>}
      </section>
    );
  }

  return (
    <>
      {painel.vendas.map((v) => {
        const nome = v.config ? `${v.config.nome} · ${dataLonga(v.config.data)}` : v.tk.slug;
        const pctPago = Math.min(100, (v.pessoasPagas / Math.max(1, v.capacidade)) * 100);
        const pctPend = Math.min(100 - pctPago, (v.pessoasPendentes / Math.max(1, v.capacidade)) * 100);
        const bruto = v.produtos.reduce((s, p) => s + p.bruto, 0);
        const online = v.produtos.reduce((s, p) => s + p.cobrado, 0);
        const liquido = v.produtos.reduce((s, p) => s + p.liquido, 0);
        return (
          <div key={v.tk.id}>
            <section className="fin-bloco">
              <div className="fin-bloco__cab">
                <h2 className="fin-h2">Ingressos · Royals Tickets</h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a className="fin-mini" href={`/${v.tk.slug}/checkout`} target="_blank" rel="noreferrer">Abrir checkout</a>
                  <a className="fin-mini" href={`/painel/financeiro/eventos/${finId}/ingressos-csv`}>Baixar CSV</a>
                  {!fechado ? <form action={ligarVendas}><input type="hidden" name="tkId" value={v.tk.id} /><input type="hidden" name="finId" value={finId} /><button name="acao" value="desligar" className="fin-mini" title="As vendas deixam de entrar neste evento">Desligar</button></form> : null}
                </div>
              </div>
              <p className="fin-sub" style={{ marginTop: -6 }}>{nome} · venda pelo Asaas · atualiza a cada 10 s</p>
              <div className="fin-kpis" style={{ marginTop: 16, marginBottom: 18 }}>
                <div className="fin-kpi"><span className="fin-rot">Lotação</span><b>{v.ocupado} / {v.capacidade}</b><small>{v.pessoasPagas} pagas · {v.pessoasPendentes} reservadas aguardando</small></div>
                <div className="fin-kpi"><span className="fin-rot">Preço cheio vendido</span><b>{reais(bruto)}</b><small>soma dos pedidos pagos</small></div>
                <div className="fin-kpi"><span className="fin-rot">Pago online</span><b className="verde">{reais(online)}</b><small>líquido Asaas {reais(liquido)}</small></div>
                <div className="fin-kpi"><span className="fin-rot">A receber na porta</span><b className="ambar">{reais(v.saldoPorta)}</b><small>{v.reservas50.length} {v.reservas50.length === 1 ? 'reserva' : 'reservas'} de 50%{v.saldoPortaRecebido ? ` · ${reais(v.saldoPortaRecebido)} já recebido` : ''}</small></div>
                {v.cortesias.length ? <div className="fin-kpi"><span className="fin-rot">Cortesias</span><b>{v.cortesias.reduce((s, c) => s + c.pessoas, 0)} pessoas</b><small>{v.cortesias.map((c) => `${c.rotulo}: ${c.pessoas}${c.entraram ? ` (${c.entraram} já entraram)` : ''}`).join(' · ')} · fora da venda e da receita</small></div> : null}
              </div>
              <div className="fin-tk-lotacao" aria-label={`${v.ocupado} de ${v.capacidade} lugares`}><i style={{ width: `${pctPago}%` }} /><i className="fin-tk-lotacao__pend" style={{ width: `${pctPend}%` }} /></div>
              {v.conferencia !== v.ocupado ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 12 }}>Conferência da lotação: o contador marca {v.ocupado} e os pedidos somam {v.conferencia}. Avise o suporte.</p> : null}

              <div className="fin-tabela-rolo" style={{ marginTop: 20 }}>
                <table className="fin-tabela fin-tabela--cartoes">
                  <thead><tr><th>Setor · produto</th><th>Vendidos</th><th>Pessoas</th><th>Preço cheio</th><th>Pago online</th><th>Líquido Asaas</th><th>Na porta</th></tr></thead>
                  <tbody>
                    {v.produtos.map((p) => (
                      <tr key={p.id}><td><b className="fin-tk-setor" style={{ background: p.cor, color: p.corTexto }}>{p.setor}</b> {p.nome} <small className="fin-sub">({reais(p.preco)})</small></td><td data-r="Vendidos">{p.qtd}</td><td data-r="Pessoas">{p.qtd * p.pessoas}</td><td data-r="Preço cheio">{reais(p.bruto)}</td><td data-r="Pago online">{reais(p.cobrado)}</td><td data-r="Líquido Asaas">{reais(p.liquido)}</td><td data-r="Na porta">{reais(p.naPorta - p.portaRecebida)}{p.portaRecebida ? <small className="fin-sub"> (+{reais(p.portaRecebida)} recebido)</small> : null}</td></tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td>Total</td><td data-r="Vendidos">{v.produtos.reduce((s, p) => s + p.qtd, 0)}</td><td data-r="Pessoas">{v.pessoasPagas}</td><td data-r="Preço cheio">{reais(bruto)}</td><td data-r="Pago online">{reais(online)}</td><td data-r="Líquido Asaas">{reais(liquido)}</td><td data-r="Na porta">{reais(v.saldoPorta)}</td></tr></tfoot>
                </table>
              </div>
              <p className="fin-sub" style={{ fontSize: 12, marginTop: 12 }}>
                Em Receitas › Bilheteria entram sozinhos, como “Royals Tickets (automático)”: o pago online + o saldo dos 50% já recebido na porta (recebido) e o saldo que falta (a receber). As tarifas do Asaas ({reais(v.tarifas)}) entram em Custos › Taxas. Lance à mão só o que for vendido fora do site.{v.testes ? ` ${v.testes} ${v.testes === 1 ? 'pedido de teste fica' : 'pedidos de teste ficam'} de fora.` : ''}
              </p>
              {painel.bilheteriaManual.n ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 10 }}>Há {painel.bilheteriaManual.n} {painel.bilheteriaManual.n === 1 ? 'lançamento manual' : 'lançamentos manuais'} de Bilheteria ({reais(painel.bilheteriaManual.valor)}). Confira se não repete as vendas do site, que já entram sozinhas.</p> : null}
              {fechado ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 10 }}>Evento fechado: vendas e estornos novos não mudam mais os lançamentos. Reabra para atualizar.</p> : null}
            </section>

            <section className="fin-bloco">
              <div className="fin-bloco__cab"><h2 className="fin-h2" style={{ fontSize: 14 }}>Portaria · {v.entraram} de {v.pessoasPagas} entraram</h2><a className="fin-mini" href="/portaria" target="_blank" rel="noreferrer">Abrir a portaria</a></div>
              <div className="fin-tk-setores">{v.porSetor.map((s) => <div key={s.setor}><b className="fin-tk-setor" style={{ background: s.cor, color: s.corTexto }}>{s.setor}</b><span><b>{s.entraram}</b> de {s.vendidos} entraram</span></div>)}{v.entraramMistos ? <div><span className="fin-sub">+ {v.entraramMistos} de pedidos com pista e mesa juntos</span></div> : null}</div>
              <div className="fin-tk-lotacao" aria-label={`${v.entraram} de ${v.pessoasPagas} pessoas entraram`}><i style={{ width: `${Math.min(100, (v.entraram / Math.max(1, v.pessoasPagas)) * 100)}%` }} /></div>
              {v.porMeiaHora.length ? (
                <div className="fin-tk-faixas" aria-label="Entradas por meia hora">
                  {v.porMeiaHora.map((f) => {
                    const max = Math.max(1, ...v.porMeiaHora.map((x) => x.n));
                    return <div key={f.faixa}><i style={{ height: `${Math.max(4, (f.n / max) * 100)}%` }} /><b>{f.n}</b><small>{f.faixa.slice(6)}</small></div>;
                  })}
                </div>
              ) : <p className="fin-sub" style={{ marginTop: 10 }}>Ninguém entrou ainda. As entradas aparecem aqui na hora, por meia hora.</p>}
              {v.faltam.length && v.entraram > 0 ? (
                <details className="fin-detalhes" style={{ marginTop: 12 }}>
                  <summary className="fin-mini">Quem ainda não entrou ({v.faltam.reduce((s, p) => s + p.pessoas - p.entraram, 0)} {v.faltam.length === 1 ? 'pessoa' : 'pessoas'})</summary>
                  <ul className="fin-historico" style={{ marginTop: 10 }}>{v.faltam.map((p) => <li key={p.id}><b>{cod(p.codigo)}</b> {p.nome} · {p.entraram}/{p.pessoas}{p.valorNaPorta && !p.saldoRecebido ? ` · falta pagar ${reais(p.valorNaPorta)} na porta` : ''}</li>)}</ul>
                </details>
              ) : null}
            </section>

            {v.pendentes.length ? (
              <section className="fin-bloco">
                <h2 className="fin-h2" style={{ fontSize: 14, marginBottom: 10 }}>Reservas aguardando pagamento · {v.pessoasPendentes} {v.pessoasPendentes === 1 ? 'pessoa' : 'pessoas'}</h2>
                <ul className="fin-historico">{v.pendentes.map((p) => <li key={p.id}><b>{cod(p.codigo)}</b> {p.nome} · {p.itens.map((i) => `${i.qtd}× ${i.nome}`).join(', ')} · {p.metodo === 'pix' ? 'Pix' : 'cartão'} {reais(p.valorCobrado)} · vence {quando(p.expiraEm)}</li>)}</ul>
                <p className="fin-sub" style={{ fontSize: 12 }}>A reserva segura os lugares por 15 minutos. Vencida, a cobrança é excluída no Asaas e os lugares voltam para a venda.</p>
              </section>
            ) : null}

            {v.estornos.length ? (
              <section className="fin-bloco">
                <h2 className="fin-h2" style={{ fontSize: 14, marginBottom: 10 }}>Estornos, contestações e alertas</h2>
                <ul className="fin-historico">{v.estornos.map((p) => <li key={p.id}><b>{cod(p.codigo)}</b> {p.nome} · <span className={COR[p.status] ?? ''}>{STATUS_PEDIDO[p.status] ?? p.status}</span> · {reais(p.valorCobrado)}{p.alerta ? ` · ${p.alerta}` : ''}</li>)}</ul>
              </section>
            ) : null}

            <section className="fin-bloco" id="pedidos">
              <div className="fin-bloco__cab"><h2 className="fin-h2" style={{ fontSize: 14 }}>Pedidos · {v.pedidos.length}</h2><a className="fin-mini" href={`/painel/financeiro/eventos/${finId}/ingressos-csv`}>CSV</a></div>
              {v.pedidos.length ? (
                <div className="fin-tabela-rolo">
                  <table className="fin-tabela fin-tabela--cartoes fin-tk-pedidos">
                    <thead><tr><th>Pedido</th><th>Setor</th><th>Itens</th><th>Situação</th><th>Pago</th><th>Na porta</th><th>Entrada</th><th>Forma</th><th>Data</th></tr></thead>
                    <tbody>
                      {v.pedidos.map((p) => {
                        const pagou = ['pago', 'chargeback'].includes(p.status);
                        return (
                          <tr key={p.id}>
                            <td><b>{cod(p.codigo)}</b> {p.nome}</td>
                            <td data-r="Setor">{seloSetor(p.itens).map((s) => <b key={s.setor} className="fin-tk-setor" style={{ background: s.cor, color: s.corTexto, marginRight: 4 }}>{s.texto}</b>)}</td>
                            <td data-r="Itens">{p.itens.map((i) => `${i.qtd}× ${i.nome}`).join(', ')}</td>
                            <td data-r="Situação"><span className={COR[p.status] ?? ''}>{statusExibido(p)}</span></td>
                            <td data-r="Pago">{pagou ? reais(p.valorCobrado) : '—'}</td>
                            <td data-r="Na porta">
                              {p.valorNaPorta && pagou ? (
                                <form action={alternarSaldoPorta} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                                  <input type="hidden" name="pedidoId" value={p.id} /><input type="hidden" name="finId" value={finId} /><input type="hidden" name="codigo" value={p.codigo} />
                                  <span className={p.saldoRecebido ? 'verde' : 'ambar'}>{reais(p.valorNaPorta)}</span>
                                  {!fechado ? <button name="recebido" value={p.saldoRecebido ? '0' : '1'} className="fin-mini" style={{ height: 28 }}>{p.saldoRecebido ? 'recebido ✓' : 'recebeu?'}</button> : null}
                                </form>
                              ) : p.valorNaPorta ? reais(p.valorNaPorta) : '—'}
                            </td>
                            <td data-r="Entrada">{pagou ? <span className={p.entraram >= p.pessoas ? 'verde' : p.entraram ? 'ambar' : ''}>{p.entraram}/{p.pessoas}{p.ultimaEntrada ? ` · ${quando(p.ultimaEntrada).slice(-5)}` : ''}</span> : '—'}</td>
                            <td data-r="Forma">{p.metodo === 'pix' ? 'Pix' : 'Cartão'}{p.modalidade === 'reserva50' ? ' · 50%' : ''}</td>
                            <td data-r="Data">{quando(p.pagoEm ?? p.criadoEm)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p className="fin-vazio">Nenhum pedido ainda.</p>}
            </section>
          </div>
        );
      })}
      <p className="fin-sub" style={{ fontSize: 12 }}>Pedidos e dados dos compradores só aparecem aqui, para a Equipe. <Link href="/painel/financeiro/eventos">Voltar aos eventos</Link></p>
    </>
  );
}
