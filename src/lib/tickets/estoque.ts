// Estoque da Royals Tickets. Cada mudança de lotação é UMA instrução SQL (CTE): o UPDATE condicional na linha do
// evento trava a linha e reavalia a condição depois da espera, então duas compras ao mesmo tempo nunca passam da
// capacidade. Funciona no Neon (HTTP, sem transação interativa) e no PGlite.
import { sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import type { EventoTicket } from '@/data/tickets';

type Linha = Record<string, unknown>;
async function rodar(q: SQL): Promise<Linha[]> {
  const db = await getDb();
  const r = (await db.execute(q)) as unknown as { rows?: Linha[] } | Linha[];
  return Array.isArray(r) ? r : (r.rows ?? []);
}

const lista = (xs: string[]) => sql.join(xs.map((x) => sql`${x}`), sql`, `);

/** status que ocupam lugar na casa */
export const OCUPA = ['pendente', 'pago', 'chargeback'];

export type EstoqueEvento = { id: number; capacidade: number; ocupado: number; finEventoId: number | null };

/** cria a linha do evento na primeira venda e acompanha a capacidade do código */
export async function garantirEvento(e: EventoTicket): Promise<EstoqueEvento> {
  let [l] = await rodar(sql`select id, capacidade, ocupado, fin_evento_id from tk_eventos where slug = ${e.slug}`);
  if (!l) {
    await rodar(sql`insert into tk_eventos (slug, capacidade) values (${e.slug}, ${e.capacidade}) on conflict (slug) do nothing`);
    [l] = await rodar(sql`select id, capacidade, ocupado, fin_evento_id from tk_eventos where slug = ${e.slug}`);
  } else if (Number(l.capacidade) !== e.capacidade) {
    [l] = await rodar(sql`update tk_eventos set capacidade = ${e.capacidade} where id = ${Number(l.id)} returning id, capacidade, ocupado, fin_evento_id`);
  }
  return { id: Number(l.id), capacidade: Number(l.capacidade), ocupado: Number(l.ocupado), finEventoId: l.fin_evento_id == null ? null : Number(l.fin_evento_id) };
}

export type NovoPedido = {
  codigo: string; eventoId: number; itens: unknown; pessoas: number; modalidade: string; metodo: string;
  total: number; valorCobrado: number; valorNaPorta: number; nome: string; cpf: string; email: string; telefone: string;
  minutos: number; ip: string | null; teste?: boolean;
};

/** reserva os lugares e cria o pedido na MESMA instrução. null = não cabe (lotação). */
export async function reservar(p: NovoPedido): Promise<number | null> {
  const [l] = await rodar(sql`
    with r as (
      update tk_eventos set ocupado = ocupado + ${p.pessoas}
      where id = ${p.eventoId} and ocupado + ${p.pessoas} <= capacidade
      returning id
    )
    insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
                            nome, cpf, email, telefone, expira_em, aceite_em, ip, teste)
    select ${p.codigo}, r.id, 'pendente', ${JSON.stringify(p.itens)}::jsonb, ${p.pessoas}, ${p.modalidade}, ${p.metodo}, ${p.total},
           ${p.valorCobrado}, ${p.valorNaPorta}, ${p.nome}, ${p.cpf}, ${p.email}, ${p.telefone},
           now() + make_interval(mins => ${p.minutos}), now(), ${p.ip}, ${p.teste ?? false}
    from r
    returning id`);
  return l ? Number(l.id) : null;
}

/** pedido sai da lotação (expirou, cancelou, reembolsou…). Só muda se o status atual estiver em `de`. */
export async function liberar(id: number, de: string[], para: string, alerta?: string): Promise<boolean> {
  const r = await rodar(sql`
    with p as (
      update tk_pedidos set status = ${para}, atualizado_em = now(), alerta = coalesce(${alerta ?? null}, alerta)
      where id = ${id} and status in (${lista(de)})
      returning evento_id, pessoas
    )
    update tk_eventos e set ocupado = greatest(0, e.ocupado - p.pessoas) from p where e.id = p.evento_id
    returning e.id`);
  return r.length > 0;
}

/** muda de status sem mexer na lotação (os dois ocupam ou os dois não ocupam) */
export async function trocarStatus(id: number, de: string[], para: string, alerta?: string): Promise<boolean> {
  const r = await rodar(sql`
    update tk_pedidos set status = ${para}, atualizado_em = now(), alerta = coalesce(${alerta ?? null}, alerta)
    where id = ${id} and status in (${lista(de)}) returning id`);
  return r.length > 0;
}

/** pagou. Pendente → pago. Se já tinha expirado/cancelado (pagou depois da reserva vencer), volta a ocupar
 *  o lugar mesmo que passe da lotação (o dinheiro entrou) e deixa um alerta para a Royals. */
export async function marcarPago(id: number, d: { asaasStatus: string; liquido: number | null }): Promise<'pago' | 'ja_pago' | 'pago_fora_do_prazo'> {
  const r = await rodar(sql`
    update tk_pedidos set status = 'pago', pago_em = coalesce(pago_em, now()), asaas_status = ${d.asaasStatus},
      valor_liquido = coalesce(${d.liquido}, valor_liquido), atualizado_em = now()
    where id = ${id} and status = 'pendente' returning id`);
  if (r.length) return 'pago';
  const r2 = await rodar(sql`
    with p as (
      update tk_pedidos set status = 'pago', pago_em = coalesce(pago_em, now()), asaas_status = ${d.asaasStatus},
        valor_liquido = coalesce(${d.liquido}, valor_liquido), atualizado_em = now(),
        alerta = 'Pago depois que a reserva venceu: confira a lotação.'
      where id = ${id} and status in ('expirado', 'cancelado', 'falhou')
      returning evento_id, pessoas
    )
    update tk_eventos e set ocupado = e.ocupado + p.pessoas from p where e.id = p.evento_id returning e.id`);
  if (r2.length) return 'pago_fora_do_prazo';
  await rodar(sql`update tk_pedidos set asaas_status = ${d.asaasStatus}, valor_liquido = coalesce(${d.liquido}, valor_liquido), atualizado_em = now() where id = ${id}`);
  return 'ja_pago';
}

/** só uma requisição por vez consulta o Asaas sobre o mesmo pedido (no máximo a cada `segundos`) */
export async function reservarVerificacao(id: number, segundos: number, soVencido = false): Promise<boolean> {
  const r = await rodar(sql`
    update tk_pedidos set verificado_em = now()
    where id = ${id} and status = 'pendente'
      and (verificado_em is null or verificado_em < now() - make_interval(secs => ${segundos}))
      ${soVencido ? sql`and expira_em < now()` : sql``}
    returning id`);
  return r.length > 0;
}

export async function pendentesVencidos(eventoId?: number, limite = 10): Promise<number[]> {
  const r = await rodar(sql`
    select id from tk_pedidos where status = 'pendente' and expira_em < now()
      ${eventoId ? sql`and evento_id = ${eventoId}` : sql``}
    order by expira_em limit ${limite}`);
  return r.map((x) => Number(x.id));
}

export async function lerEstoque(eventoId: number): Promise<{ capacidade: number; ocupado: number }> {
  const [l] = await rodar(sql`select capacidade, ocupado from tk_eventos where id = ${eventoId}`);
  return { capacidade: Number(l?.capacidade ?? 0), ocupado: Number(l?.ocupado ?? 0) };
}

/** conferência: a lotação guardada bate com a soma dos pedidos que ocupam lugar? (usada nos testes e na aba) */
export async function conferirEstoque(eventoId: number): Promise<{ contador: number; somaPedidos: number }> {
  const [l] = await rodar(sql`
    select (select ocupado from tk_eventos where id = ${eventoId}) as contador,
           (select coalesce(sum(pessoas), 0) from tk_pedidos where evento_id = ${eventoId} and status in (${lista(OCUPA)})) as soma`);
  return { contador: Number(l.contador), somaPedidos: Number(l.soma) };
}

export { rodar };
