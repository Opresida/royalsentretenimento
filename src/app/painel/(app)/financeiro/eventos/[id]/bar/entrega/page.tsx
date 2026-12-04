import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ConferirEntrega } from '@/components/financeiro/bar/ContagemBar';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { lerBar } from '@/lib/financeiro/bar-dados';
import { lerEvento, sociosDaRoyals } from '@/lib/financeiro/dados';

export const metadata = { title: 'Conferir entrega do bar' };

// Conferência da entrega do bar consignado (tela de celular): quanto chegou de fato de cada item.
export default async function ConferirEntregaBar({ params }: { params: Promise<{ id: string }> }) {
  const admin = await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const id = Number((await params).id);
  const ev = (await lerEvento(id))?.ev;
  if (!ev) notFound();
  const volta = `/painel/financeiro/eventos/${id}?aba=bar`;
  if (ev.status === 'fechado') redirect(`${volta}&erro=fechado`);
  const d = await lerBar(id);
  if (!d?.bar.emitidoEm || d.bar.fechadoEm) redirect(volta);
  const socR = await sociosDaRoyals();
  const pessoas = socR.lista.map((p) => p.nome);
  const agoraTxt = new Date().toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="bar-tela">
      <p className="fin-trilha"><Link href={volta}>← {ev.nome} · Bar</Link></p>
      <h1 className="fin-titulo bar-tela__titulo">Conferir entrega</h1>
      <p className="fin-sub">{ev.nome} · pedido {d.bar.numero}{d.bar.entregaEm ? ' · já conferida: salvar de novo substitui' : ''}</p>
      {!d.fornecedor?.assinadoEm ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 12 }}>O pedido ainda não foi assinado pelas duas partes. Dá para conferir assim mesmo.</p> : null}
      <ConferirEntrega eventoId={id} itens={d.itens.map((i) => ({ id: i.id, produto: i.produto, pedido: i.qtdPedida, entregue: i.qtdEntregue }))}
        pessoas={pessoas} padrao={d.bar.entregaPorNome && pessoas.includes(d.bar.entregaPorNome) ? d.bar.entregaPorNome : pessoas.includes(admin.nome) ? admin.nome : ''} agoraTxt={agoraTxt} fotoAtual={!!d.bar.entregaComprovanteId} />
    </div>
  );
}
