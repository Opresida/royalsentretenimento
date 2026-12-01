import type { Metadata } from 'next';
import Link from 'next/link';
import { createHash } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { FormRedefinir } from '@/components/promoters/Formularios';
import '@/app/painel/_financeiro/financeiro.css';
import '@/app/painel/_promoter/promoter.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Nova senha · Royals Club', robots: { index: false, follow: false }, referrer: 'no-referrer' };

// Link do e-mail "esqueci a senha": o banco guarda só o SHA-256 do token; vence em 1 hora e vale uma vez (a ação confere de novo).
export default async function Redefinir({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const { prPromoters } = schema;
  const [p] = /^[A-Za-z0-9_-]{20,64}$/.test(token)
    ? await db.select({ id: prPromoters.id, nome: prPromoters.nome, status: prPromoters.status }).from(prPromoters)
      .where(and(eq(prPromoters.redefinirHash, createHash('sha256').update(token).digest('hex')), gt(prPromoters.redefinirExpira, new Date()))).limit(1)
    : [];
  const valido = p && p.status === 'ativo';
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
                <p className="fin-rot fin-rot--ouro">Royals Club</p>
                <h1 className="fin-titulo" style={{ fontSize: 28 }}>Nova senha</h1>
                <p className="fin-sub">{p.nome.split(' ')[0]}, crie a sua nova senha.</p>
              </div>
              <FormRedefinir token={token} />
            </>
          ) : (
            <>
              <h1 className="fin-titulo" style={{ fontSize: 26 }}>Link expirado</h1>
              <p className="fin-sub">Este link já foi usado ou passou de 1 hora.</p>
              <Link className="botao" href="/painel/promoters/esqueci">Pedir outro link</Link>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
