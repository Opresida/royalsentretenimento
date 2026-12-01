import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { agora } from '@/lib/financeiro/dinheiro';
import { FormSenhaPromoter } from '@/components/painel/FormulariosPromoters';
import '@/app/painel/_financeiro/financeiro.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Primeiro acesso · Royals Club', robots: { index: false, follow: false }, referrer: 'no-referrer', openGraph: { title: 'Seu convite · Royals Club', description: 'Crie sua senha e acesse o painel do promoter da Royals: seu link exclusivo, vendas, ranking e bônus.', siteName: 'Royals Entretenimento', type: 'website', locale: 'pt_BR', images: [{ url: '/painel/promoters/opengraph-image', width: 1200, height: 630, alt: 'Royals Club · painel do promoter' }] }, description: 'Crie sua senha e acesse o painel do promoter da Royals: seu link exclusivo, vendas, ranking e bônus.' };

// Convite do promoter (fora do login do admin, liberado no src/proxy.ts): ele cria a própria senha pelo link de uso único.
// Mesmo padrão do convite do admin do Financeiro: token aleatório, 7 dias, senha com scrypt. Nenhuma senha passa por mensagem.
export default async function ConvitePromoter({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [p] = /^[A-Za-z0-9_-]{16,64}$/.test(token) ? await db.select().from(schema.prPromoters).where(eq(schema.prPromoters.convite, token)).limit(1) : [];
  const valido = p && p.status !== 'desligado' && p.conviteExpira && p.conviteExpira.getTime() > agora();
  return (
    <div className="fin">
      <main className="fin-entrar">
        <div className="fin-entrar__caixa">
          {/* SVG do logo: o next/image não ganha nada aqui */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          {valido ? (
            <>
              <div>
                <p className="fin-rot fin-rot--ouro">Royals Club · {p.tipo === 'recrutador' ? 'Recrutador' : 'Influencer'}</p>
                <h1 className="fin-titulo" style={{ fontSize: 28 }}>Olá, {p.nome.split(' ')[0]}</h1>
                <p className="fin-sub">Seu código é <b className="ouro">{p.codigo}</b>. Crie sua senha para entrar no painel do promoter.</p>
              </div>
              <FormSenhaPromoter convite={token} />
            </>
          ) : (
            <>
              <h1 className="fin-titulo" style={{ fontSize: 26 }}>Link expirado</h1>
              <p className="fin-sub">Este link de primeiro acesso já foi usado ou passou de 7 dias. Peça um novo à Royals.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
