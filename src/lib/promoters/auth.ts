// Login do promoter (influencer ou recrutador). Mesma senha criada no convite (scrypt), cookie próprio (royals_pr),
// restrito ao caminho /painel/promoters. Toda página e Server Action da área do promoter chama exigirPromoter():
// o layout NÃO protege (lição do Financeiro). O proxy é só a primeira barreira.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { CAMINHO_COOKIE, COOKIE_PROMOTER, DURACAO_PROMOTER_S, criarTokenPromoter, lerTokenPromoter, versaoSessao } from './sessao';

export type PromoterSessao = {
  id: number; nome: string; tipo: 'recrutador' | 'influencer'; codigo: string; recrutadorId: number | null; email: string | null;
};

export async function gravarSessaoPromoter(id: number, senhaHash: string) {
  (await cookies()).set(COOKIE_PROMOTER, criarTokenPromoter(id, versaoSessao(senhaHash)), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: CAMINHO_COOKIE, maxAge: DURACAO_PROMOTER_S,
  });
}

export async function apagarSessaoPromoter() {
  (await cookies()).set(COOKIE_PROMOTER, '', { path: CAMINHO_COOKIE, maxAge: 0 });
}

/** promoter da sessão, conferido no banco: ATIVO, com senha, e a sessão é da senha atual */
export async function promoterAtual(): Promise<PromoterSessao | null> {
  const t = lerTokenPromoter((await cookies()).get(COOKIE_PROMOTER)?.value);
  if (!t) return null;
  const db = await getDb();
  const [p] = await db.select().from(schema.prPromoters).where(eq(schema.prPromoters.id, t.id)).limit(1);
  if (!p || p.status !== 'ativo' || !p.senhaHash || versaoSessao(p.senhaHash) !== t.versao) return null;
  return { id: p.id, nome: p.nome, tipo: p.tipo === 'recrutador' ? 'recrutador' : 'influencer', codigo: p.codigo, recrutadorId: p.recrutadorId, email: p.email };
}

export async function exigirPromoter(): Promise<PromoterSessao> {
  const p = await promoterAtual();
  if (!p) redirect('/painel/promoters/entrar');
  return p;
}
