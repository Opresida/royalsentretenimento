'use server';
// Ações da aba "Ingressos · Royals Tickets" (só admin): ligar a venda a esta edição e marcar o saldo dos 50%
// recebido na porta. Os lançamentos automáticos se recalculam em seguida.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { ligarEvento, marcarSaldoPorta } from '@/lib/tickets/financeiro';
import { fechamentoAtivo } from '@/lib/promoters/fechamento';

const num = (f: FormData, k: string) => Number(String(f.get(k) ?? '')) || 0;

async function registrar(adminId: number, eventoId: number, acao: string, detalhe: unknown) {
  const db = await getDb();
  await db.insert(schema.finHistorico).values({ eventoId, adminId, acao, detalhe: detalhe as never });
}

export async function ligarVendas(f: FormData) {
  const admin = await exigirAdmin();
  const tkId = num(f, 'tkId'), finId = num(f, 'finId');
  const desligar = f.get('acao') === 'desligar';
  const db = await getDb();
  const [ev] = await db.select({ id: schema.finEventos.id, status: schema.finEventos.status }).from(schema.finEventos).where(eq(schema.finEventos.id, finId)).limit(1);
  if (!tkId || !ev) redirect('/painel/financeiro/eventos');
  if (ev.status === 'fechado') redirect(`/painel/financeiro/eventos/${finId}?aba=ingressos&erro=fechado`);
  // fase 3: com as comissões fechadas, o custo delas está nesta edição; trocar a ligação deixaria o custo no lugar errado
  if (desligar && (await fechamentoAtivo(tkId))) redirect(`/painel/financeiro/eventos/${finId}?aba=ingressos&erro=comissoes`);
  await ligarEvento(tkId, desligar ? null : finId);
  await registrar(admin.id, finId, desligar ? 'tickets_desligado' : 'tickets_ligado', { nome: 'Royals Tickets' });
  revalidatePath('/painel/financeiro', 'layout');
  redirect(`/painel/financeiro/eventos/${finId}?aba=ingressos`);
}

export async function alternarSaldoPorta(f: FormData) {
  const admin = await exigirAdmin();
  const pedidoId = num(f, 'pedidoId'), finId = num(f, 'finId');
  const recebido = f.get('recebido') === '1';
  await marcarSaldoPorta(pedidoId, recebido);
  await registrar(admin.id, finId, recebido ? 'saldo_porta_recebido' : 'saldo_porta_desfeito', { descricao: String(f.get('codigo') ?? '') });
  revalidatePath(`/painel/financeiro/eventos/${finId}`);
  redirect(`/painel/financeiro/eventos/${finId}?aba=ingressos#pedidos`);
}
