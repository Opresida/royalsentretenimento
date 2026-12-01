import { exigirPromoter } from '@/lib/promoters/auth';
import { convidadosDoPromoter, escolherEvento, eventosDoPromoter } from '@/lib/promoters/area';
import { tirarConvidadoAcao } from '@/app/painel/_promoter/acoes';
import { EscolhaEvento } from '@/components/promoters/Blocos';
import { FormConvidado } from '@/components/promoters/Formularios';

export const metadata = { title: 'Convidados' };

const CHIP: Record<string, string> = { aguardando: 'w', aprovado: 'ok', recusado: 'mudo' };

// LISTA FREE +2: o promoter informa os convidados (nome + e-mail) por evento, até o limite do evento. A Royals aprova;
// aprovado, o convidado recebe o e-mail com o QR da portaria, no setor dos convidados DO EVENTO.
export default async function ConvidadosPromoter({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const p = await exigirPromoter();
  const sp = await searchParams;
  const eventos = (await eventosDoPromoter(p)).filter((e) => e.ativo);
  const ev = escolherEvento(eventos, sp.e);
  const cab = <div className="prm-cab"><p className="prm-olho">Lista de convidados free</p><h1 className="prm-h1">{ev?.nome ?? 'Convidados'}</h1></div>;
  if (!ev) return <>{cab}<div className="fin-vazio"><b>Nenhum evento com lista aberta</b>A lista abre quando a Royals liga o programa de promoters num evento.</div></>;
  const lista = await convidadosDoPromoter(p.id, ev.id);
  const usados = lista.filter((c) => c.status !== 'recusado').length;
  const restam = Math.max(0, ev.convidadosLimite - usados);
  return (
    <>
      {cab}
      <EscolhaEvento eventos={eventos} atual={ev.id} base="/painel/promoters/convidados" />
      <div className="prm-box">
        <p className="prm-k">Setor dos convidados neste evento</p>
        <p className="prm-big" style={{ fontSize: 22 }}>{ev.setorConvidados ? ev.setorConvidados.toUpperCase() : 'A definir'}</p>
        <p className="prm-nota">Vale para todos os convidados de todos os promoters deste evento. {ev.convidadosLimite > 0 ? `Até ${ev.convidadosLimite} ${ev.convidadosLimite === 1 ? 'convidado' : 'convidados'} por promoter.` : 'A lista deste evento está fechada.'}</p>
      </div>
      {lista.length ? (
        <ul className="prm-vendas">
          {lista.map((c) => (
            <li key={c.id}>
              <div><b>{c.nome}</b><span>{c.email}</span><small>pedido {c.quando}</small></div>
              <div className="prm-vendas__dir">
                <span className={`prm-chip prm-chip--${CHIP[c.status] ?? 'mudo'}`}>{c.status}</span>
                {c.status === 'aguardando' ? <form action={tirarConvidadoAcao}><input type="hidden" name="id" value={c.id} /><button className="fin-mini">Tirar</button></form> : null}
                {c.status === 'aprovado' ? <small>QR enviado por e-mail</small> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {restam > 0 ? (
        <div className="prm-box">
          <p className="prm-k">Pôr convidado na lista · {restam} {restam === 1 ? 'vaga' : 'vagas'}</p>
          <FormConvidado eventoId={ev.id} />
        </div>
      ) : ev.convidadosLimite > 0 ? <p className="prm-nota">Você já usou as {ev.convidadosLimite} vagas deste evento. Recusado ou tirado libera a vaga.</p> : null}
    </>
  );
}
