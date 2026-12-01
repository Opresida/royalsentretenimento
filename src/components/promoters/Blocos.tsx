// Blocos de servidor do painel do promoter: escolha do evento, avisos, "quanto ganho", status das vendas.
import Link from 'next/link';
import { marcarAvisoLido } from '@/app/painel/_promoter/acoes';
import { reais } from '@/lib/financeiro/dinheiro';
import { dataCurta, ROTULO_VENDA, textoRegra, type EventoPromoter, type RegrasProduto, type SituacaoVenda } from '@/lib/promoters/area';

export function EscolhaEvento({ eventos, atual, base, so }: { eventos: EventoPromoter[]; atual: number; base: string; so?: 'ativos' }) {
  const lista = so === 'ativos' ? eventos.filter((e) => e.ativo) : eventos;
  if (lista.length < 2) return null;
  return (
    <nav className="prm-eventos" aria-label="Escolher evento">
      {lista.map((e) => (
        <Link key={e.id} href={`${base}?e=${e.id}`} aria-current={e.id === atual ? 'page' : undefined}>
          {e.nome}<small>{dataCurta(e.data)}{e.ativo ? '' : ' · encerrado'}</small>
        </Link>
      ))}
    </nav>
  );
}

export function Avisos({ avisos }: { avisos: { id: number; texto: string; quando: string; lido: boolean }[] }) {
  const novos = avisos.filter((a) => !a.lido);
  if (!novos.length) return null;
  return (
    <div className="prm-avisos" role="status">
      {novos.map((a) => (
        <div key={a.id} className="prm-aviso">
          <p><b>Aviso · {a.quando}</b>{a.texto}</p>
          <form action={marcarAvisoLido}><input type="hidden" name="id" value={a.id} /><button className="fin-mini">Ok, entendi</button></form>
        </div>
      ))}
    </div>
  );
}

const CLASSE: Record<SituacaoVenda, string> = { pago: 'ok', aguardando: 'w', nao_pago: '', cancelado: '', reembolsado: 'x', contestado: 'x' };
export const ChipVenda = ({ s }: { s: SituacaoVenda }) => <span className={`prm-chip prm-chip--${CLASSE[s] || 'mudo'}`}>{ROTULO_VENDA[s]}</span>;

/** "quanto ganho neste evento", por produto, como o admin cadastrou (R$ por unidade ou %) */
export function QuantoGanho({ regras, recrutador }: { regras: RegrasProduto[]; recrutador: boolean }) {
  const linhas = regras.map((r) => ({
    r, propria: textoRegra(recrutador ? r.recrutador : r.influencer), equipe: recrutador ? textoRegra(r.equipe) : null,
  }));
  const algum = linhas.some((l) => l.propria || l.equipe);
  return (
    <div className="prm-box">
      <p className="prm-k">Quanto ganho neste evento</p>
      {!algum ? <p className="prm-txt">A Royals ainda não definiu a comissão deste evento.</p> : (
        <ul className="prm-ganhos">
          {linhas.map(({ r, propria, equipe }) => (
            <li key={r.codigo}>
              <span>{r.nome}<small>{r.setor}</small></span>
              <span>
                {propria ? <b>{propria}</b> : <i>sem comissão</i>}
                {recrutador ? <small>{equipe ? `+ ${equipe} em cada venda da equipe` : 'sem extra da equipe'}</small> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="prm-nota">Conta só pedido pago. Reserva de 50% conta o valor cheio quando é paga. Reembolso ou cancelamento sai da conta.</p>
    </div>
  );
}

export function SemEvento() {
  return <div className="fin-vazio"><b>Nenhum evento no programa agora</b>Quando a Royals ligar o programa de promoters num evento, o seu link e os valores aparecem aqui.</div>;
}

/** evento com as comissões FECHADAS (fase 3): o valor congelado e o pagamento (só o dele: a consulta é pelo promoter da sessão) */
export function ComissaoFechada({ f, recrutador }: { f: { total: number; pagoEm: string | null }; recrutador: boolean }) {
  const pago = f.pagoEm ? f.pagoEm.split('-').reverse().slice(0, 2).join('/') : null;
  return (
    <div className="prm-box prm-box--ouro">
      <div className="prm-linha">
        <p className="prm-k">{recrutador ? 'Comissão do evento (você + extra da equipe)' : 'Comissão do evento'}</p>
        {f.total <= 0 ? <span className="prm-chip">fechado</span> : pago ? <span className="prm-chip prm-chip--ok">pago em {pago}</span> : <span className="prm-chip prm-chip--w">aguardando pagamento</span>}
      </div>
      <p className="prm-big prm-ouro">Fechado: {reais(f.total)}</p>
      <p className="prm-mini">{f.total <= 0 ? 'Nenhuma venda paga pelo seu link neste evento.' : pago ? `A Royals registrou o pagamento em ${pago}.` : 'As comissões do evento foram fechadas. A Royals paga pelo Pix do seu cadastro.'}</p>
    </div>
  );
}

