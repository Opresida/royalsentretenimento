import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Devolucao } from '@/components/financeiro/bar/ContagemBar';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { usadosNoCardapio } from '@/lib/financeiro/bar';
import { lerBar } from '@/lib/financeiro/bar-dados';
import { lerEvento, sociosDaRoyals } from '@/lib/financeiro/dados';

export const metadata = { title: 'Devolução do bar' };

// Devolução + perdas do bar consignado (tela de celular), no fim do evento.
export default async function DevolucaoBar({ params }: { params: Promise<{ id: string }> }) {
  const admin = await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const id = Number((await params).id);
  const ev = (await lerEvento(id))?.ev;
  if (!ev) notFound();
  const volta = `/painel/financeiro/eventos/${id}?aba=bar`;
  if (ev.status === 'fechado') redirect(`${volta}&erro=fechado`);
  const d = await lerBar(id);
  if (!d?.bar.entregaEm || d.bar.fechadoEm) redirect(volta);
  const pessoas = (await sociosDaRoyals()).lista.map((p) => p.nome);
  const usados = usadosNoCardapio(d.cardapio);
  const semPreco = d.itens.filter((i) => i.precoVenda == null && !usados.has(i.id)).length;
  return (
    <div className="bar-tela">
      <p className="fin-trilha"><Link href={volta}>← {ev.nome} · Bar</Link></p>
      <h1 className="fin-titulo bar-tela__titulo">Fim do evento</h1>
      <p className="fin-sub">Conte o que volta ao fornecedor · pedido {d.bar.numero}</p>
      <Devolucao eventoId={id}
        itens={d.itens.map((i) => ({ id: i.id, produto: i.produto, pedido: i.qtdPedida, custo: i.custoUnit, preco: i.precoVenda, entregue: i.qtdEntregue ?? 0, devolvido: i.qtdDevolvida, perdas: d.perdas.filter((p) => p.itemId === i.id).map((p) => ({ tipo: p.tipo, qtd: p.qtd, motivo: p.motivo })) }))}
        cardapio={d.cardapio.map(({ id: pid, nome, tipo, preco, qtdVendida, comps }) => ({ id: pid, nome, tipo, preco, qtdVendida, comps: comps.map(({ itemIds, qtd, doseMl }) => ({ itemIds, qtd, doseMl })) }))}
        pessoas={pessoas} padrao={d.bar.devolucaoPorNome && pessoas.includes(d.bar.devolucaoPorNome) ? d.bar.devolucaoPorNome : pessoas.includes(admin.nome) ? admin.nome : ''}
        podeFechar={semPreco ? `Para fechar, falta o nosso preço de ${semPreco} ${semPreco === 1 ? 'item' : 'itens'} (aba Bar).` : null} />
    </div>
  );
}
