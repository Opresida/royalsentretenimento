import type { Metadata } from 'next';
import { Navegacao } from '@/components/financeiro/Navegacao';
import { exigirAdmin } from '@/lib/financeiro/auth';
import '@/app/painel/_financeiro/financeiro.css';
import '@/app/painel/_financeiro/painel.css';

// /painel: área interna da Royals (Financeiro, Eventos, Promoters, Portaria), com o login do admin do Financeiro.
// ATENÇÃO (lição do Financeiro): o layout roda em paralelo com a página e NÃO protege o conteúdo.
// Cada página e cada Server Action chama exigirAdmin() de novo; o src/proxy.ts é a primeira barreira.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'Painel', template: '%s · Painel Royals' },
  robots: { index: false, follow: false },
};

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const admin = await exigirAdmin();
  return (
    <div className="fin pn">
      <div className="fin-casca">
        <Navegacao nome={admin.nome} />
        <main className="fin-miolo">{children}</main>
      </div>
    </div>
  );
}
