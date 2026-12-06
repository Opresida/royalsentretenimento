import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Imprimir } from '@/components/financeiro/AoVivo';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { fechamentoBar, nomeComp, TIPOS_CARDAPIO, TIPOS_PERDA, type TipoPerda } from '@/lib/financeiro/bar';
import { lerBar } from '@/lib/financeiro/bar-dados';
import { lerEvento } from '@/lib/financeiro/dados';
import { dataLonga, qtdTxt, reais, totalUnidade, unitTxt } from '@/lib/financeiro/dinheiro';

export const metadata = { title: 'Relatório do bar' };

// Relatório pedido × entregue × vendido do bar consignado, para imprimir ou salvar em PDF (papel branco).
export default async function RelatorioBar({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const id = Number((await params).id);
  const ev = (await lerEvento(id))?.ev;
  const d = await lerBar(id);
  if (!ev || !d) notFound();
  const c = fechamentoBar(d.itens, d.perdas, d.cardapio);
  const cdp = c.cardapio.length > 0;
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Manaus' });
  const hora = (x: Date | null) => (x ? x.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
  return (
    <div className="fin-prestacao" style={{ position: 'fixed', inset: 0, overflow: 'auto', zIndex: 100 }}>
      <div className="fin-nao-imprime"><Imprimir /><Link className="botao botao--secundario" href={`/painel/financeiro/eventos/${id}?aba=bar#fechamento-bar`}>Voltar</Link></div>
      <div className="fin-prestacao__topo">
        <div>
          <p style={{ fontSize: 11, letterSpacing: '.3em', textTransform: 'uppercase' }} className="ouro">Bar consignado · pedido × entregue × vendido</p>
          <h1>{ev.nome}</h1>
          <p style={{ fontSize: 13 }}>{[ev.data && dataLonga(ev.data), ev.local, d.bar.fornecedorNome && `fornecedor ${d.bar.fornecedorNome}`, d.bar.numero && `pedido ${d.bar.numero}`].filter(Boolean).join(' · ')} · {d.bar.fechadoEm ? 'bar fechado' : 'bar aberto (prévia)'} · emitido em {hoje}</p>
        </div>
        <img src="/marca/royals-gold-on-light.svg" alt="Royals Entretenimento" />
      </div>

      <h2>Conta do bar</h2>
      <table><tbody>
        {cdp ? <>
          <tr><td>Venda solta (avulso × nosso preço)</td><td className="n">{reais(c.receitaAvulsa)}</td></tr>
          <tr><td>+ Cardápio (combos, drinks e doses)</td><td className="n">{reais(c.receitaCardapio)}</td></tr>
          <tr><td>= Receita do bar</td><td className="n">{reais(c.receita)}</td></tr>
        </> : <tr><td>Receita do bar (vendido × nosso preço)</td><td className="n">{reais(c.receita)}</td></tr>}
        <tr><td>− Custo do vendido</td><td className="n">− {reais(c.custoVendido)}</td></tr>
        <tr><td>− Custo das perdas, quebras e cortesias</td><td className="n">− {reais(c.custoPerdas)}</td></tr>
        <tr><td><b>= Lucro do bar</b></td><td className="n"><b>{reais(c.lucro)}</b></td></tr>
        <tr><td>A pagar ao fornecedor (vendido + perdas){d.bar.pagoFornecedorEm ? ` · pago em ${hora(d.bar.pagoFornecedorEm)}` : ''}</td><td className="n">{reais(c.aPagar)}</td></tr>
        <tr><td>Pedido × entregue, a custo (negativo = faltou)</td><td className="n">{reais(c.difReais, { sinal: true })}</td></tr>
        <tr><td>Devolvido ao fornecedor ({qtdTxt(c.qtdDevolvida)} un.)</td><td className="n">não entra na conta</td></tr>
        {cdp ? <tr><td>Furo: saiu do estoque e o cardápio não explica ({qtdTxt(c.furo)} un., a custo)</td><td className="n">{reais(c.furoReais)}</td></tr> : null}
      </tbody></table>

      {cdp ? (
        <>
          <h2>Cardápio · combos, drinks e doses</h2>
          <table>
            <thead><tr><th>Produto</th><th>Tipo</th><th>Leva</th><th className="n">Vendidos</th><th className="n">Preço</th><th className="n">Receita</th></tr></thead>
            <tbody>{c.cardapio.map((p) => <tr key={p.id}><td>{p.nome}</td><td>{TIPOS_CARDAPIO[p.tipo as keyof typeof TIPOS_CARDAPIO] ?? p.tipo}</td><td>{p.comps.map((x) => nomeComp(x, d.itens)).join(' + ')}</td><td className="n">{p.qtdVendida == null ? 'a contar' : qtdTxt(p.qtdVendida)}</td><td className="n">{unitTxt(p.preco)}</td><td className="n">{reais(p.receita)}</td></tr>)}</tbody>
            <tfoot><tr><td><b>Total</b></td><td /><td /><td className="n"><b>{qtdTxt(c.qtdCardapio)}</b></td><td /><td className="n"><b>{reais(c.receitaCardapio)}</b></td></tr></tfoot>
          </table>
        </>
      ) : null}

      <h2>Item a item</h2>
      <table>
        <thead><tr><th>Bebida</th><th className="n">Custo un.</th><th className="n">Preço</th><th className="n">Pedido</th><th className="n">Entregue</th><th className="n">Dif. (R$)</th><th className="n">Voltou</th><th className="n">Perda</th><th className="n">Vendido</th>{cdp ? <><th className="n">No cardápio</th><th className="n">Avulso</th><th className="n">Furo</th></> : null}<th className="n">A pagar</th><th className="n">Receita</th><th className="n">Lucro</th></tr></thead>
        <tbody>{c.linhas.map((l) => <tr key={l.id}><td>{l.produto}</td><td className="n">{unitTxt(l.custo)}</td><td className="n">{unitTxt(l.preco)}</td><td className="n">{qtdTxt(l.pedido)}</td><td className="n">{l.entregue == null ? '—' : qtdTxt(l.entregue)}</td><td className="n">{reais(l.difReais, { sinal: true })}</td><td className="n">{l.devolvido == null ? '—' : qtdTxt(l.devolvido)}</td><td className="n">{qtdTxt(l.perdas)}</td><td className="n">{qtdTxt(l.vendido)}</td>{cdp ? <><td className="n">{l.usado ? qtdTxt(l.noCardapio) : '—'}</td><td className="n">{qtdTxt(l.avulso)}</td><td className="n">{l.furo > 0 ? `${qtdTxt(l.furo)} · ${reais(l.furoReais)}` : '—'}</td></> : null}<td className="n">{reais(l.aPagar)}</td><td className="n">{reais(l.receita)}</td><td className="n">{reais(l.lucro)}</td></tr>)}</tbody>
        <tfoot><tr><td><b>Total</b></td><td /><td /><td className="n"><b>{qtdTxt(c.qtdPedida)}</b></td><td className="n"><b>{qtdTxt(c.qtdEntregue)}</b></td><td className="n"><b>{reais(c.difReais, { sinal: true })}</b></td><td className="n"><b>{qtdTxt(c.qtdDevolvida)}</b></td><td className="n"><b>{qtdTxt(c.qtdPerdas)}</b></td><td className="n"><b>{qtdTxt(c.qtdVendida)}</b></td>{cdp ? <><td /><td /><td className="n"><b>{reais(c.furoReais)}</b></td></> : null}<td className="n"><b>{reais(c.aPagar)}</b></td><td className="n"><b>{reais(c.receitaAvulsa)}</b></td><td className="n"><b>{reais(c.receitaAvulsa - c.aPagar)}</b></td></tr></tfoot>
      </table>

      {d.perdas.length ? (
        <>
          <h2>Perdas, quebras e cortesias</h2>
          <table>
            <thead><tr><th>Bebida</th><th>Tipo</th><th className="n">Qtd</th><th>Motivo</th><th>Registrado por</th><th className="n">Custo</th></tr></thead>
            <tbody>{d.perdas.map((p) => { const it = d.itens.find((i) => i.id === p.itemId); return <tr key={p.id}><td>{it?.produto}</td><td>{TIPOS_PERDA[p.tipo as TipoPerda] ?? p.tipo}</td><td className="n">{qtdTxt(p.qtd)}</td><td>{p.motivo}</td><td>{p.porNome ?? '—'}</td><td className="n">{reais(totalUnidade(p.qtd, Number(it?.custoUnit ?? 0)))}</td></tr>; })}</tbody>
          </table>
        </>
      ) : null}

      <h2>Conferências</h2>
      <table><tbody>
        <tr><td>Entrega conferida por</td><td>{d.bar.entregaPorNome ?? '—'} · {hora(d.bar.entregaEm)}</td></tr>
        <tr><td>Devolução conferida por</td><td>{d.bar.devolucaoPorNome ?? '—'} · {hora(d.bar.devolucaoEm)}</td></tr>
        <tr><td>Pedido assinado pela Royals</td><td>{d.royals?.assinadoEm ? `${d.royals.assinadoNome} · ${hora(d.royals.assinadoEm)}` : '—'}</td></tr>
        <tr><td>Pedido confirmado pelo fornecedor</td><td>{d.fornecedor?.assinadoEm ? `${d.fornecedor.assinadoNome} · ${hora(d.fornecedor.assinadoEm)}` : '—'}</td></tr>
        <tr><td>SHA-256 do pedido</td><td style={{ wordBreak: 'break-all', fontSize: 10 }}>{d.bar.sha256 ?? '—'}</td></tr>
      </tbody></table>
    </div>
  );
}
