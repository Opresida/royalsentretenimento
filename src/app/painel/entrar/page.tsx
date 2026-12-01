import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { FormEntrar } from '@/components/financeiro/Formularios';
import { adminAtual } from '@/lib/financeiro/auth';
import '@/app/painel/_financeiro/financeiro.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Entrar · Painel Royals',
  description: 'Acesso da equipe Royals ao painel: financeiro, eventos, promoters e portaria.',
  robots: { index: false, follow: false },
};

export default async function Entrar() {
  if (await adminAtual()) redirect('/painel');
  return (
    <div className="fin">
      <main className="fin-entrar">
        <div className="fin-entrar__caixa">
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          <div>
            <p className="fin-rot fin-rot--ouro">Uso interno</p>
            <h1 className="fin-titulo" style={{ fontSize: 30 }}>Painel</h1>
          </div>
          <FormEntrar />
        </div>
      </main>
    </div>
  );
}
