import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { promoterAtual } from '@/lib/promoters/auth';
import { FormEntrarPromoter } from '@/components/promoters/Formularios';
import '@/app/painel/_financeiro/financeiro.css';
import '@/app/painel/_promoter/promoter.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Entrar · Royals Club', robots: { index: false, follow: false }, openGraph: { title: 'Entrar · Royals Club', description: 'Painel do promoter da Royals Entretenimento: seu link exclusivo, vendas, ranking e bônus.', siteName: 'Royals Entretenimento', type: 'website', locale: 'pt_BR', images: [{ url: '/painel/promoters/opengraph-image', width: 1200, height: 630, alt: 'Royals Club · painel do promoter' }] }, description: 'Painel do promoter da Royals Entretenimento: seu link exclusivo, vendas, ranking e bônus.' };

// Tela 02 do storyboard: login do promoter (celular ou e-mail + a senha criada no convite). Sessão própria, separada do admin.
export default async function EntrarPromoter({ searchParams }: { searchParams: Promise<{ senha?: string }> }) {
  if (await promoterAtual()) redirect('/painel/promoters');
  const sp = await searchParams;
  return (
    <div className="fin prm">
      <main className="fin-entrar">
        <div className="fin-entrar__caixa">
          {/* SVG do logo: o next/image não ganha nada aqui */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          <div>
            <p className="fin-rot fin-rot--ouro">Royals Club · área do promoter</p>
            <h1 className="fin-titulo" style={{ fontSize: 28 }}>Entrar no meu painel</h1>
          </div>
          {sp.senha === 'nova' ? <p className="fin-aviso fin-aviso--ok" role="status">Senha nova salva. Entre com ela.</p> : null}
          <FormEntrarPromoter />
          <p className="prm-centro"><Link href="/painel/promoters/esqueci">Esqueci a senha</Link></p>
          <p className="prm-nota">1º acesso: a Royals (ou o seu recrutador) manda um link de convite para você criar a senha.</p>
        </div>
      </main>
    </div>
  );
}
