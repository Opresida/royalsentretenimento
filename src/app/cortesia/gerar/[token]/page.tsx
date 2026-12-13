import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GeradorCortesia } from '@/components/checkout/GeradorCortesia';
import { lerGerador } from '@/lib/tickets/gerador-cortesia';
import '@/components/checkout/checkout.css';
import '@/components/checkout/tickets.css';
import '@/components/checkout/gerador.css';

// /cortesia/gerar/<token> · gerador de cortesias do sócio (12/12/2026). Só o sócio tem o link: gera a cortesia não nominal
// com QR e manda no WhatsApp. Fora do menu, do sitemap e dos buscadores; sem referrer para o wa.me.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Gerador de cortesias', robots: { index: false, follow: false, nocache: true }, referrer: 'no-referrer' };

const AVISOS: Record<string, string> = {
  desligado: 'Este gerador foi desligado pela Royals.',
  encerrado: 'Este evento já aconteceu. O gerador não vale mais.',
  esgotado: 'Você chegou no teto de cortesias deste evento. Fale com a Royals se precisar de mais.',
  'sem-setor': 'As cortesias deste evento ainda não foram abertas (falta o setor dos convidados no painel).',
};

export default async function PaginaGerador({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const g = await lerGerador(token);
  if (!g) notFound();
  const e = g.evento;
  const [, m, d] = e.data.split('-');
  const quando = `${e.diaSemana.split('-')[0].toLowerCase()}, ${d}/${m}${e.abertura ? `, ${e.abertura}` : ''}`;
  const local = [e.local, e.cidade].filter(Boolean).join(' · ');
  const estilo = { '--event-accent': e.cor, '--event-on-accent': e.sobreCor } as React.CSSProperties;
  return (
    <div className="ck tk gc" style={estilo}>
      <header className="ck-topo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={170} height={61} />
        <span className="ck-seguro">Só para você</span>
      </header>
      <p className="tk-convite" role="status">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18M4 17l-1-9 5 4 4-7 4 7 5-4-1 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="miter" /></svg>
        <span>Cortesias de <b>{g.socio}</b></span>
      </p>
      <main className="tk-cortesia gc-corpo">
        <p className="tk-cortesia__olho">Gerador de cortesias</p>
        <h1 className="tk-cortesia__titulo">{e.nome}</h1>
        <p className="tk-cortesia__texto">{quando}{local ? ` · ${local}` : ''}</p>
        <GeradorCortesia token={token} socio={g.socio} ok={g.situacao === 'ok'} aviso={g.situacao === 'ok' ? null : AVISOS[g.situacao]}
          evento={{ nome: e.nome, quando }} limite={g.limite} restam={g.restam} cortesias={g.cortesias} />
        <p className="ck-nota gc-rodape">Este link é seu: não repasse. Quem tiver ele consegue gerar cortesias no seu nome.</p>
      </main>
    </div>
  );
}
