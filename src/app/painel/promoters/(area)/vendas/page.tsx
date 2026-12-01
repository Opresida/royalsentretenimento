import Link from 'next/link';
import { exigirPromoter } from '@/lib/promoters/auth';
import { reais } from '@/lib/financeiro/dinheiro';
import { escolherEvento, eventosDoPromoter, regrasDoEvento, resumir, vendasDoPromoter } from '@/lib/promoters/area';
import { ChipVenda, ComissaoFechada, EscolhaEvento, SemEvento } from '@/components/promoters/Blocos';
import { fechamentoDoPromoter } from '@/lib/promoters/fechamento';

export const metadata = { title: 'Vendas' };

// Tela 05 do storyboard: cada indicação com quando, comprador ABREVIADO, item e status. Recrutador: minhas | da equipe.
export default async function VendasPromoter({ searchParams }: { searchParams: Promise<{ e?: string; v?: string }> }) {
  const p = await exigirPromoter();
  const sp = await searchParams;
  const eventos = await eventosDoPromoter(p);
  const ev = escolherEvento(eventos, sp.e);
  const recrutador = p.tipo === 'recrutador';
  const cab = <div className="prm-cab"><p className="prm-olho">{recrutador ? 'Vendas' : 'Minhas indicações'}</p><h1 className="prm-h1">{ev?.nome ?? 'Vendas'}</h1></div>;
  if (!ev) return <>{cab}<SemEvento /></>;
  const vendas = await vendasDoPromoter(p, ev.id, await regrasDoEvento(ev.id));
  const r = resumir(vendas);
  const ver = recrutador && sp.v === 'equipe' ? 'equipe' : 'minhas';
  const lista = recrutador ? vendas.filter((v) => (ver === 'equipe' ? v.papel === 'equipe' : v.papel !== 'equipe')) : vendas;
  const conta = recrutador ? (ver === 'equipe' ? r.equipe.comissao : r.proprias.comissao) : r.aReceber;
  const aguardando = lista.filter((v) => v.situacao === 'aguardando').reduce((s, v) => s + v.comissao, 0);
  const fechado = await fechamentoDoPromoter(p.id, ev.id); // só o DELE

  return (
    <>
      {cab}
      <EscolhaEvento eventos={eventos} atual={ev.id} base="/painel/promoters/vendas" />
      {recrutador ? (
        <nav className="prm-abas" aria-label="Quais vendas">
          <Link href={`/painel/promoters/vendas?e=${ev.id}`} aria-current={ver === 'minhas' ? 'page' : undefined}>Minhas ({vendas.filter((v) => v.papel !== 'equipe').length})</Link>
          <Link href={`/painel/promoters/vendas?e=${ev.id}&v=equipe`} aria-current={ver === 'equipe' ? 'page' : undefined}>Da equipe ({vendas.filter((v) => v.papel === 'equipe').length})</Link>
        </nav>
      ) : null}

      {lista.length ? (
        <ul className="prm-vendas">
          {lista.map((v) => (
            <li key={v.id}>
              <div>
                <b>{v.comprador}</b>
                <span>{v.itens}</span>
                <small>{v.quando}{v.de ? ` · por ${v.de}` : ''}</small>
              </div>
              <div className="prm-vendas__dir">
                <ChipVenda s={v.situacao} />
                {v.situacao === 'pago' || v.situacao === 'aguardando' ? <small>{v.comissao ? `+ ${reais(v.comissao)}` : 'sem comissão'}</small> : <small>fora da conta</small>}
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="fin-vazio"><b>Nenhuma venda ainda</b>{ver === 'equipe' ? 'Quando os influencers da sua equipe venderem, aparece aqui.' : 'Mande o seu link: cada compra por ele aparece aqui.'}</div>}

      {fechado ? <ComissaoFechada f={fechado} recrutador={recrutador} /> : (
      <div className="prm-box">
        <div className="prm-linha"><span className="prm-k">Confirmado (a receber)</span><b className="prm-verde">{reais(conta)}</b></div>
        <div className="prm-linha"><span className="prm-k">Aguardando pagamento</span><b className="prm-ambar">{reais(aguardando)}</b></div>
      </div>
      )}
      <p className="prm-nota">Nome do comprador abreviado (LGPD): você vê que vendeu, não os dados da pessoa. Só conta pedido pago; reembolsado ou cancelado sai sozinho.</p>
    </>
  );
}
