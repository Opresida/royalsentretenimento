import type { Metadata } from 'next';
import { exigirPromoter } from '@/lib/promoters/auth';
import { sairPromoter } from '@/app/painel/_promoter/acoes';
import { NavPromoter } from '@/components/promoters/NavPromoter';
import '@/app/painel/_financeiro/financeiro.css';
import '@/app/painel/_promoter/promoter.css';

// Área do promoter (fase 2, telas 04–06 do storyboard). Sessão PRÓPRIA (royals_pr), separada do admin.
// ATENÇÃO: o layout roda em paralelo com a página e NÃO protege o conteúdo: cada página e ação chama exigirPromoter().
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Painel do promoter', template: '%s · Royals Club' },
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default async function LayoutPromoter({ children }: { children: React.ReactNode }) {
  const p = await exigirPromoter();
  return (
    <div className="fin prm">
      <header className="prm-topo">
        {/* SVG do logo: o next/image não ganha nada aqui */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
        <div className="prm-quem">
          <span>{p.nome} · {p.tipo === 'recrutador' ? 'recrutador' : 'influencer'}</span>
          <form action={sairPromoter}><button>Sair</button></form>
        </div>
      </header>
      <NavPromoter recrutador={p.tipo === 'recrutador'} />
      <main className="prm-miolo">{children}</main>
    </div>
  );
}
