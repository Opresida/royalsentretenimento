'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { corSetor, seloSetor, setorDe, type EventoTicket } from '@/data/tickets';
import type { PedidoPublico } from '@/lib/tickets/pedidos';
import { brl } from '@/lib/tickets/validacao';
import './checkout.css';
import './tickets.css';

// Página do pedido (/<evento>/pedido/<codigo>): enquanto aguarda, mostra o Pix (QR + copia e cola) ou o botão do
// cartão no Asaas, com o tempo da reserva, e consulta a situação a cada 4 s. Pago: a confirmação com o código.

const codigoExibido = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
const dois = (n: number) => String(n).padStart(2, '0');

export function StatusPedido({ inicial, evento, dataCurta, emailLigado }: { inicial: PedidoPublico; evento: EventoTicket; dataCurta: string; emailLigado: boolean }) {
  const [p, setP] = useState(inicial);
  const [agora, setAgora] = useState(() => Date.now());
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (p.status !== 'pendente') return;
    const t = setInterval(async () => {
      setAgora(Date.now());
      if (document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/tickets/pedidos/${p.codigo}`, { cache: 'no-store' });
        if (r.ok) setP(await r.json());
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 4000);
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    return () => { clearInterval(t); clearInterval(relogio); };
  }, [p.status, p.codigo]);

  const resta = Math.max(0, new Date(p.expiraEm).getTime() - agora);
  const estilo = { '--event-accent': evento.cor, '--event-on-accent': evento.sobreCor } as React.CSSProperties;
  const copiar = async () => {
    if (!p.pix) return;
    try { await navigator.clipboard.writeText(p.pix.payload); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* seleciona à mão */ }
  };

  return (
    <div className="ck tk" style={estilo}>
      <header className="ck-topo">
        <Link href={`/${evento.slug}/checkout`} aria-label="Voltar ao checkout">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={170} height={61} />
        </Link>
        <span className="ck-seguro">Pedido {codigoExibido(p.codigo)}</span>
      </header>

      <main className="tk-pedido">
        {p.status === 'pendente' ? (
          <section className="tk-cartao">
            <span className="ck-rotulo">Aguardando pagamento</span>
            <h1 className="tk-pedido__titulo">{p.metodo === 'pix' ? `Pague ${brl(p.valorCobrado)} com Pix` : `Pague ${brl(p.valorCobrado)} no cartão`}</h1>
            {/* o relógio do servidor e o do celular diferem em segundos: sem aviso de hidratação aqui */}
            <p className="tk-relogio" aria-live="off" suppressHydrationWarning>{p.emAnalise ? 'Pagamento em análise. Seus lugares continuam reservados.' : resta > 0 ? <>Seus lugares ficam reservados por mais <b suppressHydrationWarning>{dois(Math.floor(resta / 60000))}:{dois(Math.floor((resta % 60000) / 1000))}</b></> : 'A reserva venceu. Conferindo o pagamento…'}</p>
            {p.metodo === 'pix' && p.pix ? (
              <div className="tk-pix">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.pix.imagem ? <img src={`data:image/png;base64,${p.pix.imagem}`} alt="QR Code do Pix" width={260} height={260} /> : null}
                <div className="tk-pix__copia">
                  <span className="ck-rotulo">Pix copia e cola</span>
                  <textarea readOnly value={p.pix.payload} rows={4} onFocus={(e) => e.currentTarget.select()} aria-label="Código Pix copia e cola" />
                  <button type="button" className="ck-pagar" onClick={copiar}>{copiado ? 'Código copiado' : 'Copiar código Pix'}</button>
                  <small>Abra o app do seu banco, escolha Pix e leia o QR ou cole o código. Esta página atualiza sozinha quando o pagamento cair.</small>
                </div>
              </div>
            ) : null}
            {p.metodo === 'cartao' && p.invoiceUrl ? (
              <div className="tk-cartao-pg">
                <a className="ck-pagar" href={p.invoiceUrl} target="_blank" rel="noopener noreferrer">Pagar com cartão no Asaas ↗</a>
                <small>A página segura do Asaas abre em outra aba. Depois de pagar, volte aqui: esta página atualiza sozinha.</small>
              </div>
            ) : null}
            <Resumo p={p} />
          </section>
        ) : p.status === 'pago' || p.status === 'chargeback' ? (
          <section className="tk-cartao tk-cartao--ok">
            <span className="ck-rotulo">Pagamento aprovado</span>
            <h1 className="tk-pedido__titulo">Tudo certo, {p.primeiroNome}.</h1>
            <Selos itens={p.itens} />
            {p.qr ? (
              <div className="tk-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/tickets/qr/${p.qr}`} alt={`QR do ingresso, pedido ${codigoExibido(p.codigo)}`} width={280} height={280} />
                <span>Mostre este QR na entrada{p.pessoas > 1 ? ` (vale para ${p.pessoas} pessoas)` : ''}, com um documento com foto. Dá para usar o print desta tela.</span>
                {p.valorNaPorta > 0 ? <b className="tk-qr__porta">{p.saldoRecebido ? `Saldo de ${brl(p.valorNaPorta)} pago na entrada` : `Na entrada: pague ${brl(p.valorNaPorta)}`}</b> : null}
                {p.entraram > 0 ? <small>{p.entraram} de {p.pessoas} já {p.entraram === 1 ? 'entrou' : 'entraram'}</small> : null}
              </div>
            ) : null}
            <div className="tk-codigo"><small>Código do pedido</small><b>{codigoExibido(p.codigo)}</b><span>Se o QR não ler, a portaria digita este código.</span></div>
            <dl className="tk-info__dados tk-info__dados--pedido">
              <div><dt>Evento</dt><dd>{evento.nome}</dd></div>
              <div><dt>Data</dt><dd>{evento.diaSemana}, {dataCurta} · {evento.abertura}</dd></div>
              <div><dt>Local</dt><dd>{[evento.local, evento.endereco, evento.cidade].filter(Boolean).join(' · ')}</dd></div>
            </dl>
            <Resumo p={p} pago />
            <p className="ck-nota">{emailLigado ? 'Enviamos a confirmação para o seu e-mail. ' : ''}Guarde esta página (ou um print dela): o link e o código valem como comprovante do pedido.</p>
          </section>
        ) : (
          <section className="tk-cartao">
            <span className="ck-rotulo">{p.status === 'reembolsado' ? 'Reembolsado' : 'Pedido encerrado'}</span>
            <h1 className="tk-pedido__titulo">{p.status === 'reembolsado' ? 'O valor deste pedido foi devolvido.' : 'Este pedido não foi pago.'}</h1>
            <p className="ck-nota">{p.status === 'reembolsado' ? 'O estorno volta pelo mesmo meio de pagamento.' : 'A reserva venceu ou o pagamento foi cancelado. Nenhum valor foi cobrado e os lugares voltaram para a venda.'}</p>
            {p.status !== 'reembolsado' ? <Link className="ck-pagar" href={`/${evento.slug}/checkout`}>Fazer um novo pedido</Link> : null}
          </section>
        )}
      </main>

      <footer className="ck-rodape">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={110} height={39} />
        <span>Uma empresa do grupo Royals</span>
        <nav><Link href="/termos#compra">Termos</Link><Link href="/privacidade">Privacidade</Link><Link href="/termos#arrependimento">Arrependimento</Link></nav>
      </footer>
    </div>
  );
}

function Selos({ itens }: { itens: PedidoPublico['itens'] }) {
  return (
    <div className="tk-selos">
      {seloSetor(itens).map((s) => <span key={s.setor} className="tk-setor tk-setor--enorme" style={{ background: s.cor, color: s.corTexto }}>{s.texto}</span>)}
    </div>
  );
}

function Resumo({ p, pago }: { p: PedidoPublico; pago?: boolean }) {
  return (
    <div className="tk-resumo">
      <ul>{p.itens.map((i) => <li key={i.produto}><span><b className="tk-setor" style={{ background: corSetor(setorDe(i), i.setorCor).cor, color: corSetor(setorDe(i), i.setorCor).texto }}>{setorDe(i)}</b> {i.qtd}× {i.nome}</span><span>{brl(i.subtotal)}</span></li>)}</ul>
      <dl>
        <div><dt>Total do pedido</dt><dd>{brl(p.total)}</dd></div>
        <div><dt>{pago ? 'Pago' : 'A pagar agora'} ({p.metodo === 'pix' ? 'Pix' : 'cartão'})</dt><dd>{brl(p.valorCobrado)}</dd></div>
        {p.valorNaPorta > 0 ? <div className="tk-porta"><dt>Na entrada do evento</dt><dd>{brl(p.valorNaPorta)}</dd></div> : null}
      </dl>
      {p.valorNaPorta > 0 ? <p className="ck-nota">Reserva de 50%: o restante ({brl(p.valorNaPorta)}) é pago na entrada, com o código do pedido.</p> : null}
    </div>
  );
}
