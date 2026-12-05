import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CortesiaForm } from '@/components/checkout/CortesiaForm';
import { lerLinkPublico } from '@/lib/tickets/cortesias';
import '@/components/checkout/checkout.css';
import '@/components/checkout/tickets.css';

// /cortesia/<token> · link de cortesia de um sócio (04/12/2026). Quem abre preenche nome e e-mail e recebe na hora o
// convite nominal com QR. Fora do menu, do sitemap e dos buscadores.
export const dynamic = 'force-dynamic';

const dataCurta = (iso: string) => iso.split('-').reverse().join('.');

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const l = await lerLinkPublico((await params).token);
  if (!l) return { title: 'Convite · Royals', robots: { index: false, follow: false } };
  const e = l.evento;
  const [, m, d] = e.data.split('-');
  const titulo = `Convite de ${l.socio} · ${e.nome} ${d}/${m}`;
  const descricao = `Cortesia para a ${e.nome}${e.local ? ` na ${e.local}` : ''}. Preencha seu nome e e-mail e receba o convite com QR de entrada.`;
  const og = e.og ? { images: [{ url: e.og, width: 1200, height: 630, alt: e.nome }] } : {};
  return {
    title: titulo, description: descricao, robots: { index: false, follow: false },
    openGraph: { title: titulo, description: descricao, ...og },
    twitter: { card: 'summary_large_image', title: titulo, description: descricao, ...(e.og ? { images: [e.og] } : {}) },
  };
}

const AVISOS: Record<string, string> = {
  desligado: 'Este link de cortesia foi desligado. Fale com quem te mandou o convite.',
  encerrado: 'Este evento já aconteceu. O link de cortesia não vale mais.',
  esgotado: 'As cortesias deste link acabaram. Fale com quem te mandou o convite.',
  'sem-setor': 'As cortesias deste evento ainda não foram abertas. Tente de novo mais tarde.',
};

export default async function PaginaCortesia({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = await lerLinkPublico(token);
  if (!l) notFound();
  const e = l.evento;
  const local = [e.local, e.endereco, e.cidade].filter(Boolean).join(' · ');
  const estilo = { '--event-accent': e.cor, '--event-on-accent': e.sobreCor } as React.CSSProperties;
  return (
    <div className="ck tk" style={estilo}>
      <header className="ck-topo">
        <Link href="/" aria-label="Royals Entretenimento">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={170} height={61} />
        </Link>
        <span className="ck-seguro">Convite especial</span>
      </header>

      <p className="tk-convite" role="status">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18M4 17l-1-9 5 4 4-7 4 7 5-4-1 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="miter" /></svg>
        <span>Você foi convidado por <b>{l.socio}</b></span>
      </p>

      {e.hero ? (
        <section className="tk-hero" aria-labelledby="tk-titulo">
          <picture>
            <source media="(min-width: 900px)" srcSet={`${e.hero.desktopPequeno} 1440w, ${e.hero.desktop} 2400w`} sizes="100vw" />
            { }
            <img src={e.hero.celular} srcSet={`${e.hero.celularPequeno} 720w, ${e.hero.celular} 1080w`} sizes="100vw" alt={e.hero.alt} fetchPriority="high" />
          </picture>
        </section>
      ) : null}

      <section className="tk-info">
        <div>
          <h1 id="tk-titulo" className="tk-info__titulo">{e.nome}</h1>
          {e.recorrencia ? <p className="tk-info__rec">{e.recorrencia}</p> : null}
        </div>
        <dl className="tk-info__dados">
          <div><dt>Data</dt><dd>{e.diaSemana}, {dataCurta(e.data)}</dd></div>
          {e.abertura ? <div><dt>Horário</dt><dd>{e.abertura}</dd></div> : null}
          {local ? <div><dt>Local</dt><dd>{local}</dd></div> : null}
          {e.lineup.map((g) => <div key={g.grupo}><dt>{g.grupo}</dt><dd>{g.nomes.join(' · ')}</dd></div>)}
        </dl>
      </section>

      <main className="tk-cortesia">
        <p className="tk-cortesia__olho">Cortesia</p>
        <h2 className="tk-cortesia__titulo">Sua entrada é por conta de {l.socio}</h2>
        {l.situacao === 'ok' ? (
          <>
            <p className="tk-cortesia__texto">Preencha seu nome e e-mail. O convite chega na hora, em seu nome, com o QR para a entrada.</p>
            <CortesiaForm token={token} socio={l.socio} />
          </>
        ) : <p className="tk-cortesia-aviso" role="alert">{AVISOS[l.situacao]}</p>}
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
