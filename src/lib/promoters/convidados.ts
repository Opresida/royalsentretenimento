// Lista FREE +2 (fase 2): o promoter pede os convidados dele por evento; o admin aprova ou recusa.
// Aprovado = um pedido com status 'cortesia' (valor 0, 1 pessoa, no setor dos convidados DO EVENTO) e o QR da portaria.
// 'cortesia' não está em OCUPA nem em PAGOS: não ocupa a lotação de venda, não entra no Financeiro (receita), não conta
// como venda, ranking ou comissão. Na portaria aparece como "Convidado de <promoter>".
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { rodar, trocarStatus } from '@/lib/tickets/estoque';
import { novoCodigo } from '@/lib/tickets/codigo';
import { emailValido, nomeValido } from '@/lib/tickets/validacao';
import { hojeManaus } from './area';

const { prConvidados, tkEventos, tkSetores } = schema;

export const STATUS_CONVIDADO: Record<string, string> = { aguardando: 'aguardando', aprovado: 'aprovado', recusado: 'recusado' };

const unico = (e: unknown, nome: string) => {
  const t = `${(e as Error)?.message ?? ''} ${String((e as { cause?: { message?: string } })?.cause?.message ?? '')} ${String((e as { cause?: { constraint?: string } })?.cause?.constraint ?? '')}`;
  return t.includes(nome);
};

/** evento aberto para a lista: cadastrado, programa ligado e ainda não passou */
async function eventoAberto(eventoId: number) {
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, eventoId)).limit(1);
  if (!ev?.cadastrado || !ev.programaPromoters) return null;
  if (ev.data && ev.data < hojeManaus(0)) return null;
  return ev;
}

export async function pedirConvidado(promoterId: number, eventoId: number, nomeBruto: string, emailBruto: string): Promise<{ erro?: string; ok?: string }> {
  const nome = String(nomeBruto ?? '').trim().replace(/\s+/g, ' ');
  const email = String(emailBruto ?? '').trim().toLowerCase();
  if (!nomeValido(nome)) return { erro: 'Escreva nome e sobrenome do convidado.' };
  if (!emailValido(email)) return { erro: 'E-mail do convidado inválido.' };
  const ev = await eventoAberto(eventoId);
  if (!ev) return { erro: 'A lista deste evento não está aberta.' };
  const limite = ev.convidadosLimite;
  if (limite <= 0) return { erro: 'A lista de convidados deste evento está fechada.' };
  const db = await getDb();
  const atuais = await db.select({ vaga: prConvidados.vaga, email: prConvidados.email, status: prConvidados.status }).from(prConvidados)
    .where(and(eq(prConvidados.eventoId, eventoId), eq(prConvidados.promoterId, promoterId)));
  const ocupadas = new Set(atuais.filter((c) => c.status === 'aguardando' || c.status === 'aprovado').map((c) => c.vaga));
  let vaga = 0;
  for (let v = 1; v <= limite; v++) if (!ocupadas.has(v)) { vaga = v; break; }
  if (!vaga) return { erro: `Você já tem ${limite} ${limite === 1 ? 'convidado' : 'convidados'} neste evento (o limite).` };
  try {
    // a vaga (1..limite) tem índice único parcial: dois envios ao mesmo tempo não passam do limite
    await db.insert(prConvidados).values({ eventoId, promoterId, nome, email, vaga, status: 'aguardando' });
  } catch (e) {
    if (unico(e, 'pr_convidados_email')) return { erro: 'Este e-mail já está na lista deste evento.' };
    if (unico(e, 'pr_convidados_vaga')) return { erro: 'Tente de novo: a lista mudou agora.' };
    throw e;
  }
  return { ok: `${nome.split(' ')[0]} entrou na lista, aguardando a aprovação da Royals.` };
}

/** o promoter tira um convidado que ainda está aguardando (só o dele) */
export async function tirarConvidado(promoterId: number, id: number): Promise<boolean> {
  const db = await getDb();
  const r = await db.delete(prConvidados)
    .where(and(eq(prConvidados.id, id), eq(prConvidados.promoterId, promoterId), eq(prConvidados.status, 'aguardando'))).returning({ id: prConvidados.id });
  return r.length > 0;
}

/** admin: aprova e cria a entrada (pedido cortesia) no setor dos convidados do evento */
export async function aprovarConvidado(id: number, adminId: number): Promise<{ erro?: string; ok?: string; convidadoId?: number }> {
  const db = await getDb();
  const [c0] = await db.select().from(prConvidados).where(eq(prConvidados.id, id)).limit(1);
  if (!c0) return { erro: 'Convidado não encontrado.' };
  if (c0.status !== 'aguardando') return { erro: `Este convidado já foi ${c0.status}.` };
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, c0.eventoId)).limit(1);
  if (!ev?.setorConvidadosId) return { erro: 'Defina antes o setor dos convidados do evento (Eventos › Programa de promoters).' };
  const [setor] = await db.select().from(tkSetores).where(and(eq(tkSetores.id, ev.setorConvidadosId), eq(tkSetores.eventoId, ev.id))).limit(1);
  if (!setor) return { erro: 'O setor dos convidados não existe mais neste evento.' };
  // reserva a decisão (uma aprovação só, mesmo com dois cliques)
  const [c] = await db.update(prConvidados).set({ status: 'aprovado', decididoEm: new Date(), decididoPor: adminId })
    .where(and(eq(prConvidados.id, id), eq(prConvidados.status, 'aguardando'))).returning();
  if (!c) return { erro: 'Este convidado já foi decidido.' };
  const item = { produto: 'convidado', nome: 'Convidado free', qtd: 1, preco: 0, pessoas: 1, subtotal: 0, cobrado: 0, naPorta: 0, setor: setor.nome.toUpperCase(), setorId: setor.id, setorCor: setor.cor ?? null };
  let pedidoId: number | null = null;
  try {
    for (let t = 0; t < 4 && !pedidoId; t++) {
      try {
        const [l] = await rodar(sql`
          insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
                                  nome, cpf, email, telefone, expira_em, aceite_em, pago_em, teste, convidado_de)
          values (${novoCodigo()}, ${ev.id}, 'cortesia', ${JSON.stringify([item])}::jsonb, 1, 'convidado', 'cortesia', 0, 0, 0,
                  ${c.nome}, '', ${c.email}, '', now(), now(), now(), false, ${c.promoterId}::int)
          returning id`);
        pedidoId = Number(l.id);
      } catch (e) {
        if (!unico(e, 'tk_pedidos_codigo')) throw e; // código repetido (raríssimo): sorteia outro
      }
    }
    if (!pedidoId) throw new Error('não gerou o código da entrada');
    await db.update(prConvidados).set({ pedidoId }).where(eq(prConvidados.id, c.id));
  } catch (e) {
    await db.update(prConvidados).set({ status: 'aguardando', decididoEm: null, decididoPor: null }).where(eq(prConvidados.id, c.id));
    throw e;
  }
  return { ok: `${c.nome} aprovado.`, convidadoId: c.id };
}

/** admin: recusa um pedido que está aguardando */
export async function recusarConvidado(id: number, adminId: number): Promise<{ erro?: string; ok?: string }> {
  const db = await getDb();
  const [c] = await db.update(prConvidados).set({ status: 'recusado', decididoEm: new Date(), decididoPor: adminId })
    .where(and(eq(prConvidados.id, id), eq(prConvidados.status, 'aguardando'))).returning();
  return c ? { ok: `${c.nome} recusado.` } : { erro: 'Este convidado já foi decidido.' };
}

/** admin: desfaz um convidado aprovado (o QR deixa de valer na portaria; a vaga volta para o promoter) */
export async function cancelarConvidado(id: number, adminId: number): Promise<{ erro?: string; ok?: string }> {
  const db = await getDb();
  const [c] = await db.update(prConvidados).set({ status: 'recusado', decididoEm: new Date(), decididoPor: adminId })
    .where(and(eq(prConvidados.id, id), eq(prConvidados.status, 'aprovado'))).returning();
  if (!c) return { erro: 'Só dá para cancelar um convidado aprovado.' };
  if (c.pedidoId) await trocarStatus(c.pedidoId, ['cortesia'], 'cancelado', 'Convidado cancelado pela Royals');
  return { ok: `Convite de ${c.nome} cancelado: o QR não vale mais.` };
}

/** fila do admin por evento (com o promoter e a equipe). Dados pessoais do convidado só aqui (admin). */
export async function filaDeConvidados(eventoId: number) {
  const r = await rodar(sql`
    select c.id, c.nome, c.email, c.status, c.criado_em, c.decidido_em, c.email_enviado_em, c.pedido_id,
      p.nome as promoter, p.codigo, p.tipo, r.nome as recrutador, x.entraram, x.codigo as pedido_codigo, x.status as pedido_status
    from pr_convidados c join pr_promoters p on p.id = c.promoter_id
    left join pr_promoters r on r.id = p.recrutador_id
    left join tk_pedidos x on x.id = c.pedido_id
    where c.evento_id = ${eventoId}
    order by case c.status when 'aguardando' then 0 when 'aprovado' then 1 else 2 end, c.id`);
  return r.map((l) => ({
    id: Number(l.id), nome: String(l.nome), email: String(l.email), status: String(l.status), criadoEm: new Date(String(l.criado_em)),
    promoter: String(l.promoter), codigo: String(l.codigo), tipo: String(l.tipo), recrutador: l.recrutador ? String(l.recrutador) : null,
    entrou: Number(l.entraram ?? 0) > 0, pedidoCodigo: l.pedido_codigo ? String(l.pedido_codigo) : null, pedidoStatus: l.pedido_status ? String(l.pedido_status) : null,
    emailEnviado: l.email_enviado_em != null,
  }));
}
export type LinhaFila = Awaited<ReturnType<typeof filaDeConvidados>>[number];

/** eventos com o programa ligado (para o filtro da fila) + quantos aguardam */
export async function eventosDaLista() {
  const r = await rodar(sql`
    select e.id, coalesce(e.nome, e.slug) as nome, e.data, e.convidados_limite, s.nome as setor,
      (select count(*) from pr_convidados c where c.evento_id = e.id and c.status = 'aguardando') as aguardando
    from tk_eventos e left join tk_setores s on s.id = e.setor_convidados_id
    where e.cadastrado and (e.programa_promoters or exists (select 1 from pr_convidados c where c.evento_id = e.id))
    order by e.data desc nulls last, e.id desc`);
  return r.map((l) => ({ id: Number(l.id), nome: String(l.nome), data: l.data ? String(l.data) : null, limite: Number(l.convidados_limite), setor: l.setor ? String(l.setor) : null, aguardando: Number(l.aguardando) }));
}

