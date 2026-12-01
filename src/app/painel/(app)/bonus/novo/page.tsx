import Link from 'next/link';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { eventosParaDesafio, paraCampo } from '@/lib/promoters/bonus';
import { FormularioBonus } from '@/components/painel/FormularioBonus';

export const metadata = { title: 'Novo desafio' };

export default async function NovoDesafio({ searchParams }: { searchParams: Promise<{ evento?: string }> }) {
  await exigirAdmin(); // a página confere sozinha (o layout não protege)
  const sp = await searchParams;
  const eventos = await eventosParaDesafio();
  const ev = eventos.find((e) => e.id === Number(sp.evento));
  // sugestão: começa agora e termina no dia do evento às 23:59 (Manaus), se o evento tiver data
  const v = ev ? { eventoId: ev.id, inicio: paraCampo(new Date()), fim: ev.data ? `${ev.data}T23:59` : '', categorias: [] } : undefined;
  return (
    <>
      <div className="fin-cab">
        <div><p className="fin-rot fin-rot--ouro">Bônus · programa de promoters</p><h1 className="fin-titulo">Novo desafio</h1></div>
        <div className="fin-cab__acoes"><Link className="botao botao--secundario botao--sm" href="/painel/bonus">Voltar</Link></div>
      </div>
      <div className="fin-bloco"><FormularioBonus eventos={eventos} v={v && { ...v, categorias: [{ tipo: 'recrutador_campea', premio: '', dinheiro: '', meta: '' }, { tipo: 'influencer_campea', premio: '', dinheiro: '', meta: '' }] }} /></div>
    </>
  );
}
