import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { FormCadastroEquipe } from '@/components/promoters/Formularios';
import '@/app/painel/_financeiro/financeiro.css';
import '@/app/painel/_promoter/promoter.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Entrar na equipe · Royals Club', robots: { index: false, follow: false }, referrer: 'no-referrer', openGraph: { title: 'Entre na equipe · Royals Club', description: 'Você foi convidado para o programa de promoters da Royals. Faça seu cadastro e ganhe com cada ingresso vendido pelo seu link.', siteName: 'Royals Entretenimento', type: 'website', locale: 'pt_BR', images: [{ url: '/painel/promoters/opengraph-image', width: 1200, height: 630, alt: 'Royals Club · painel do promoter' }] }, description: 'Você foi convidado para o programa de promoters da Royals. Faça seu cadastro e ganhe com cada ingresso vendido pelo seu link.' };

// LINK DE CONVITE DO RECRUTADOR (fase 2): quem se cadastra aqui entra DIRETO na equipe dele, ativo, com a própria senha.
// Só vale com o recrutador ATIVO e o link atual dele (gerar outro link no painel derruba o anterior).
export default async function CadastroEquipe({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const { prPromoters } = schema;
  const [r] = /^[A-Za-z0-9_-]{16,64}$/.test(token)
    ? await db.select({ nome: prPromoters.nome, tipo: prPromoters.tipo, status: prPromoters.status }).from(prPromoters).where(eq(prPromoters.conviteEquipe, token)).limit(1)
    : [];
  const valido = r && r.tipo === 'recrutador' && r.status === 'ativo';
  return (
    <div className="fin prm">
      <main className="fin-entrar">
        <div className="fin-entrar__caixa">
          {/* SVG do logo: o next/image não ganha nada aqui */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          {valido ? (
            <>
              <div>
                <p className="fin-rot fin-rot--ouro">Royals Club · convite</p>
                <h1 className="fin-titulo" style={{ fontSize: 28 }}>Entrar na equipe de {r.nome.split(' ')[0]}</h1>
                <p className="fin-sub">Você vira influencer do programa de promoters da Royals, com link próprio de venda. Ganha só por ingresso pago; nada é cobrado de você.</p>
              </div>
              <FormCadastroEquipe token={token} />
            </>
          ) : (
            <>
              <h1 className="fin-titulo" style={{ fontSize: 26 }}>Convite inválido</h1>
              <p className="fin-sub">Este link de convite não vale mais. Peça um novo ao seu recrutador.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
