import Link from 'next/link';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { FormEventoVenda } from '@/components/painel/FormulariosEventos';
import { edicoesFinanceiro, eventosParaDuplicar } from '@/lib/tickets/painel';

export const metadata = { title: 'Novo evento' };

export default async function NovoEventoVenda() {
  await exigirAdmin(); // a página confere sozinha: o layout roda em paralelo e não protege o conteúdo
  const [edicoes, duplicaveis] = await Promise.all([edicoesFinanceiro(), eventosParaDuplicar()]);
  return (
    <>
      <p className="fin-trilha"><Link href="/painel/eventos">Eventos</Link> / Novo</p>
      <div className="fin-cab"><div><p className="fin-rot fin-rot--ouro">Novo evento</p><h1 className="fin-titulo">Evento à venda</h1>
        <p className="fin-sub">Depois de criar, você monta os setores, os produtos, os lotes e a comissão.</p></div></div>
      <div className="fin-bloco"><FormEventoVenda ev={{ reservaMinutos: 15 }} edicoes={edicoes} duplicaveis={duplicaveis} /></div>
    </>
  );
}
