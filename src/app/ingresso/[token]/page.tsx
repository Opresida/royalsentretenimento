import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { corSetor } from '@/data/tickets';
import { ingressoPublico } from '@/lib/tickets/gerador-cortesia';
import '@/components/checkout/checkout.css';
import '@/components/checkout/tickets.css';
import '@/components/checkout/gerador.css';

// /ingresso/<token> · ingresso cortesia que o sócio mandou no WhatsApp (12/12/2026). Mostra o QR de entrada (o mesmo RT1
// da portaria). Token com HMAC (só o servidor gera). Sem dado pessoal. Fora dos buscadores.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const i = await ingressoPublico((await params).token);
  if (!i) return { title: 'Ingresso · Royals', robots: { index: false, follow: false } };
  const e = i.evento;
  const [, m, d] = e.data.split('-');
  const titulo = `Sua cortesia · ${e.nome} ${d}/${m}`;
  const descricao = `Entrada cortesia de ${i.socio}. Abra e mostre o QR na entrada.`;
  const og = e.og ? { images: [{ url: e.og, width: 1200, height: 630, alt: e.nome }] } : {};
  return {
    title: titulo, description: descricao, robots: { index: false, follow: false, nocache: true }, referrer: 'no-referrer',
    openGraph: { title: titulo, description: descricao, ...og },
    twitter: { card: 'summary_large_image', title: titulo, description: descricao, ...(e.og ? { images: [e.og] } : {}) },
  };
}

const AVISOS: Record<string, string> = {
  entrou: 'Este ingresso já foi usado: a entrada foi registrada na portaria.',
  cancelada: 'Este ingresso foi cancelado e não vale mais. Fale com quem te mandou.',
  encerrado: 'Este evento já aconteceu.',
};

export default async function PaginaIngresso({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await ingressoPublico(token);
  if (!i) notFound();
  const e = i.evento;
  const local = [e.local, e.endereco, e.cidade].filter(Boolean).join(' · ');
  const cor = corSetor(i.setor, i.setorCor);
  const estilo = { '--event-accent': e.cor, '--event-on-accent': e.sobreCor } as React.CSSProperties;
  return (
    <div className="ck tk gc" style={estilo}>
      <header className="ck-topo">
        <Link href="/" aria-label="Royals Entretenimento">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={170} height={61} />
        </Link>
        <span className="ck-seguro">Ingresso cortesia</span>
      </header>
      <p className="tk-convite" role="status">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18M4 17l-1-9 5 4 4-7 4 7 5-4-1 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="miter" /></svg>
        <span>Cortesia de <b>{i.socio}</b></span>
      </p>

      <main className="tk-cortesia gc-corpo">
        <h1 className="tk-cortesia__titulo">{e.nome}</h1>
        <p className="tk-cortesia__texto">{e.diaSemana}, {e.data.split('-').reverse().join('/')}{e.abertura ? `, ${e.abertura}` : ''}{local ? <><br />{local}</> : null}</p>

        <div className="gc-ingresso">
          <div className="gc-ingresso__selos">
            <span style={{ background: cor.cor, color: cor.texto }}>{i.setor.toUpperCase()}</span>
            <span className="gc-ingresso__cortesia">CORTESIA</span>
          </div>
          {i.situacao === 'valida' ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="gc-qr" src={`/ingresso/${i.tokenIngresso}/qr`} width={300} height={300} alt="QR de entrada" />
              <p className="gc-codigo"><small>Código</small><strong>{i.codigoExibido}</strong></p>
              <p className="ck-nota">Mostre este QR (ou o código) na entrada. Vale para 1 pessoa, uma vez, no setor {i.setor.toUpperCase()}. Deixe o brilho da tela no máximo.</p>
              <a className="gc-secundario gc-secundario--largo" href={`/ingresso/${i.tokenIngresso}/qr?baixar=1`} download>Baixar QR</a>
            </>
          ) : (
            <>
              <p className="gc-codigo"><small>Código</small><strong>{i.codigoExibido}</strong></p>
              <p className="tk-cortesia-aviso" role="alert">{AVISOS[i.situacao]}</p>
            </>
          )}
        </div>
      </main>

      <footer className="ck-rodape">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={110} height={39} />
        <span>Uma empresa do grupo Royals</span>
        <nav><Link href="/termos">Termos</Link><Link href="/privacidade">Privacidade</Link></nav>
      </footer>
    </div>
  );
}
