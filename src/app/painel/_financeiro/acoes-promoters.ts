'use server';
// Ações da aba "Promoters" do evento no Financeiro (fase 3 dos promoters). SÓ ADMIN: toda ação chama exigirAdmin() no
// topo (o layout não protege). Fechar/reabrir as comissões, marcar o pagamento de cada promoter (com comprovante
// opcional, o mesmo mecanismo do Financeiro: fin_comprovantes) e marcar um alerta como resolvido. Nada de Pix automático.
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { hojeManaus, reais } from '@/lib/financeiro/dinheiro';
import { rodar } from '@/lib/tickets/estoque';
import { desfazerPagamento, fecharComissoes, marcarComissaoPaga, reabrirComissoes, resolverAlerta, ERROS_FECHAMENTO } from '@/lib/promoters/fechamento';

export type EstadoPagamento = { erro?: string; ok?: string } | null;

const num = (f: FormData, k: string) => { const n = Number(String(f.get(k) ?? '')); return Number.isInteger(n) && n > 0 ? n : 0; };
const MAX_ARQUIVO = 4 * 1024 * 1024;
const aba = (finId: number, extra = '') => `/painel/financeiro/eventos/${finId}?aba=promoters${extra}`;

function atualizar(finId: number) {
  revalidatePath('/painel/financeiro', 'layout');
  revalidatePath(`/painel/financeiro/eventos/${finId}`);
}

async function historico(adminId: number, finId: number, acao: string, detalhe: unknown) {
  const db = await getDb();
  await db.insert(schema.finHistorico).values({ eventoId: finId, adminId, acao, detalhe: detalhe as never });
}

export async function fecharComissoesAcao(f: FormData) {
  const admin = await exigirAdmin();
  const tkId = num(f, 'tkId'), finId = num(f, 'finId');
  if (!tkId || !finId) redirect('/painel/financeiro/eventos');
  const r = await fecharComissoes(tkId, finId, admin.id);
  atualizar(finId);
  redirect(aba(finId, r.ok ? '&ok=fechado#fechamento' : `&erro=${r.erro}#fechamento`));
}

export async function reabrirComissoesAcao(f: FormData) {
  const admin = await exigirAdmin();
  const tkId = num(f, 'tkId'), finId = num(f, 'finId');
  if (!tkId || !finId) redirect('/painel/financeiro/eventos');
  if (f.get('confirmar') !== 'sim') redirect(aba(finId, '&erro=confirmar#fechamento'));
  const r = await reabrirComissoes(tkId, admin.id);
  atualizar(finId);
  redirect(aba(finId, r.ok ? '&ok=reaberto#fechamento' : `&erro=${r.erro}#fechamento`));
}

/** "Marcar como pago": data do pagamento + comprovante opcional (foto ou PDF até 4 MB, como no lançamento) */
export async function marcarPagoAcao(_: EstadoPagamento, f: FormData): Promise<EstadoPagamento> {
  const admin = await exigirAdmin();
  const itemId = num(f, 'itemId'), finId = num(f, 'finId');
  if (!itemId || !finId) return { erro: 'Pagamento inválido.' };
  const data = String(f.get('data') ?? '').trim() || hojeManaus();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || Number.isNaN(Date.parse(`${data}T12:00:00Z`))) return { erro: 'Data do pagamento inválida.' };
  if (data > hojeManaus()) return { erro: 'A data do pagamento não pode ser no futuro.' };
  const db = await getDb();
  let comprovanteId: number | null = null;
  const arq = f.get('comprovante');
  if (arq instanceof File && arq.size > 0) {
    if (arq.size > MAX_ARQUIVO) return { erro: 'O comprovante passa de 4 MB. Mande uma foto ou um PDF menor.' };
    if (!/^image\/(jpeg|png|webp|heic|heif|gif)$|^application\/pdf$/.test(arq.type)) return { erro: 'O comprovante precisa ser foto (JPG, PNG, WEBP, HEIC) ou PDF.' };
    const dados = Buffer.from(await arq.arrayBuffer()).toString('base64');
    const [c] = await db.insert(schema.finComprovantes).values({ nome: arq.name || 'comprovante', mime: arq.type, tamanho: arq.size, dados }).returning({ id: schema.finComprovantes.id });
    comprovanteId = c.id;
  }
  const r = await marcarComissaoPaga(itemId, data, comprovanteId, admin.id);
  if (!r.ok) {
    if (comprovanteId) await rodar(sql`delete from fin_comprovantes where id = ${comprovanteId}`);
    return { erro: ERROS_FECHAMENTO[r.erro] };
  }
  await historico(admin.id, finId, 'comissao_paga', { descricao: `Comissão de ${r.nome}`, valor: reais(r.total) });
  atualizar(finId);
  redirect(aba(finId, '&ok=pago#fechamento'));
}

export async function desfazerPagamentoAcao(f: FormData) {
  const admin = await exigirAdmin();
  const itemId = num(f, 'itemId'), finId = num(f, 'finId');
  if (!itemId || !finId) redirect('/painel/financeiro/eventos');
  const r = await desfazerPagamento(itemId);
  if (r.ok) {
    // o comprovante era só deste pagamento
    if (r.comprovanteId) await rodar(sql`delete from fin_comprovantes where id = ${r.comprovanteId}
      and not exists (select 1 from fin_lancamentos where comprovante_id = ${r.comprovanteId})
      and not exists (select 1 from pr_fechamento_itens where comprovante_id = ${r.comprovanteId})`);
    await historico(admin.id, finId, 'comissao_paga_desfeita', { descricao: `Comissão de ${r.nome}` });
  }
  atualizar(finId);
  redirect(aba(finId, r.ok ? '&ok=desfeito#fechamento' : `&erro=${r.erro}#fechamento`));
}

export async function resolverAlertaAcao(f: FormData) {
  const admin = await exigirAdmin();
  const id = num(f, 'id'), finId = num(f, 'finId');
  if (!id || !finId) redirect('/painel/financeiro/eventos');
  const texto = await resolverAlerta(id, admin.id);
  if (texto) await historico(admin.id, finId, 'alerta_comissao_resolvido', { descricao: texto.slice(0, 160) });
  atualizar(finId);
  redirect(aba(finId, '&ok=alerta'));
}
