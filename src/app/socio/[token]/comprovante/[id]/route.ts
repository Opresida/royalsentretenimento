// Comprovante para o sócio (?n=2… para os extras): só se o link estiver ativo, o lançamento for do evento dele e a Royals tiver liberado.
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { socioPorToken } from '@/lib/financeiro/dados';
import { servirComprovante } from '@/lib/financeiro/comprovante';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id } = await params;
  const s = await socioPorToken(token);
  const lancId = Number(id);
  if (!s || !s.linkAtivo || !Number.isInteger(lancId)) return new Response('Não encontrado', { status: 404 });
  const db = await getDb();
  const [l] = await db.select().from(schema.finLancamentos)
    .where(and(eq(schema.finLancamentos.id, lancId), eq(schema.finLancamentos.eventoId, s.eventoId))).limit(1);
  if (!l || !l.mostrarAoSocio || !l.comprovanteId) return new Response('Não encontrado', { status: 404 });
  // ?n=2, 3… = os comprovantes a mais do mesmo lançamento (só os dele: o id sai do lançamento, nunca da URL)
  const n = Number(new URL(req.url).searchParams.get('n') ?? '1');
  const alvo = [l.comprovanteId, ...(l.comprovantesExtras ?? [])][Number.isInteger(n) && n >= 1 ? n - 1 : -1];
  if (!alvo) return new Response('Não encontrado', { status: 404 });
  const [c] = await db.select().from(schema.finComprovantes).where(eq(schema.finComprovantes.id, alvo)).limit(1);
  if (!c) return new Response('Não encontrado', { status: 404 });
  return servirComprovante(c);
}
