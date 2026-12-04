import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ImportadorBar } from '@/components/financeiro/bar/ImportadorBar';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { lerBar } from '@/lib/financeiro/bar-dados';
import { lerEvento } from '@/lib/financeiro/dados';

export const metadata = { title: 'Tabela do fornecedor' };
export const maxDuration = 180; // a leitura da IA pode levar 1–2 min num PDF grande

// Subir a tabela do fornecedor do bar (CSV, PDF ou foto): a IA lê, a pessoa confere e adiciona aos itens.
export default async function ImportarTabelaBar({ params }: { params: Promise<{ id: string }> }) {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const id = Number((await params).id);
  const ev = (await lerEvento(id))?.ev;
  if (!ev) notFound();
  const volta = `/painel/financeiro/eventos/${id}?aba=bar`;
  if (ev.status === 'fechado') redirect(`${volta}&erro=fechado`);
  const d = await lerBar(id);
  if (d?.bar.emitidoEm) redirect(volta);
  return (
    <>
      <p className="fin-trilha"><Link href="/painel/financeiro/eventos">Eventos</Link> / <Link href={volta}>{ev.nome}</Link> / Tabela do fornecedor</p>
      <div className="fin-cab" style={{ marginTop: 8 }}>
        <div>
          <p className="fin-rot fin-rot--ouro">Bar consignado · importar com IA</p>
          <h1 className="fin-titulo">Tabela do fornecedor</h1>
          <p className="fin-sub">Suba a planilha (CSV), o PDF ou a foto da tabela do fornecedor. Você confere antes de entrar no pedido. Digitar à mão continua na aba Bar.</p>
        </div>
      </div>
      <ImportadorBar eventoId={id} temItens={!!d?.itens.length} />
    </>
  );
}
