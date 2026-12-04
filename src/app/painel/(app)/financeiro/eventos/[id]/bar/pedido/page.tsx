import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Imprimir } from '@/components/financeiro/AoVivo';
import { PedidoTimbrado } from '@/components/financeiro/bar/PedidoTimbrado';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { lerBar } from '@/lib/financeiro/bar-dados';
import '@/app/contratos/contratos.css';
import '@/app/pedido-bar/pedido-bar.css';

export const metadata = { title: 'Pedido do bar' };

// O pedido timbrado como o fornecedor vê (com o certificado das assinaturas), para conferir e salvar em PDF.
export default async function PedidoBarAdmin({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const id = Number((await params).id);
  const d = await lerBar(id);
  if (!d) notFound();
  if (!d.doc || !d.bar.emitidoEm) redirect(`/painel/financeiro/eventos/${id}?aba=bar`);
  return (
    <div className="bar-doc-pagina">
      <div className="fin-nao-imprime bar-botoes" style={{ marginBottom: 16 }}>
        <Imprimir />
        <Link className="botao botao--secundario" href={`/painel/financeiro/eventos/${id}?aba=bar#pedido`}>Voltar</Link>
      </div>
      <div className="bar-doc"><PedidoTimbrado doc={d.doc} sha256={d.bar.sha256} royals={d.royals} fornecedor={d.fornecedor} /></div>
    </div>
  );
}
