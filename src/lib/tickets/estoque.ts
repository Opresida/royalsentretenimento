// Estoque da Royals Tickets. Cada mudança de lotação é UMA instrução SQL (CTE): o UPDATE condicional na linha do
// evento trava a linha e reavalia a condição depois da espera, então duas compras ao mesmo tempo nunca passam da
// capacidade. Funciona no Neon (HTTP, sem transação interativa) e no PGlite.
// Fase 1 dos promoters (01/12/2026): a MESMA instrução também confere e soma os contadores do evento (jsonb na linha do
// evento): pessoas por setor ("s<id>", contra a lotação do setor) e unidades por lote ("l<id>", o lote tem que estar aberto).
// Como tudo está na linha do evento, a trava é uma só (sem venda acima do setor e sem deadlock entre setores).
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
  /** somas nos contadores do evento ("s<setor>" pessoas, "l<lote>" unidades) */
  contadores?: Record<string, number>;
  /** limites conferidos na mesma instrução: setor = a soma cabe no máximo; lote = o lote ainda está aberto */
  limites?: { chave: string; max: number; tipo: 'setor' | 'lote' }[];
  /** programa de promoters: quem trouxe a venda (gravado na hora) */
  promoterId?: number | null; recrutadorId?: number | null; promoterCodigo?: string | null;
};

/** contadores || jsonb_build_object(k, contador(k) ± n, …): soma (ou subtrai, nunca abaixo de 0) nas chaves pedidas */
function somarContadores(col: SQL, deltas: Record<string, number>, sinal: 1 | -1): SQL | null {
  const ks = Object.entries(deltas).filter(([, n]) => n);
  if (!ks.length) return null;
  const pares = ks.map(([k, n]) => sql`${k}::text, greatest(0, coalesce((${col}->>${k}::text)::int, 0) + ${sinal * n}::int)`);
  return sql`${col} || jsonb_build_object(${sql.join(pares, sql`, `)})`;
}

/** regras de comissão ATUAIS de todos os produtos do evento, no formato congelado no pedido (fase 3 dos promoters):
 *  { "<codigo>": { influencer: {tipo, valor}, recrutador: {…}, equipe: {…} } } */
export function sqlRegrasComissao(eventoId: SQL): SQL {
  return sql`(select jsonb_object_agg(pr.codigo, jsonb_build_object(
      'influencer', jsonb_build_object('tipo', pr.com_influencer_tipo, 'valor', pr.com_influencer_valor),
      'recrutador', jsonb_build_object('tipo', pr.com_recrutador_tipo, 'valor', pr.com_recrutador_valor),
      'equipe', jsonb_build_object('tipo', pr.com_equipe_tipo, 'valor', pr.com_equipe_valor)))
    from tk_produtos pr where pr.evento_id = ${eventoId})`;
}

/** congela (uma vez só) as regras nos pedidos com promoter que ainda não têm: os antigos e os criados pelo código
 *  anterior durante um deploy. Idempotente: nunca muda um pedido que já tem regras gravadas. */
export async function congelarRegrasFaltantes(eventoId?: number) {
  await rodar(sql`update tk_pedidos p set regras_comissao = ${sqlRegrasComissao(sql`p.evento_id`)}
    where p.regras_comissao is null and (p.promoter_id is not null or p.recrutador_id is not null)
      and exists (select 1 from tk_produtos x where x.evento_id = p.evento_id)
      ${eventoId ? sql`and p.evento_id = ${eventoId}` : sql``}`);
}

/** reserva os lugares e cria o pedido na MESMA instrução. null = não cabe (lotação do evento, do setor ou lote fechado). */
export async function reservar(p: NovoPedido): Promise<number | null> {
  const soma0 = somarContadores(sql`contadores`, p.contadores ?? {}, 1);
  // lote por quantidade que fecha nesta compra fica FECHADO de vez ("f<id>" = 1): reembolso ou reserva vencida devolvem
  // a unidade ao contador, mas o preço não volta para o lote anterior (quem pagou mais caro não vê o preço cair)
  const fechas = (p.limites ?? []).filter((l) => l.tipo === 'lote').map((l) => {
    const f = `f${l.chave.slice(1)}`;
    return sql`${f}::text, case when coalesce((contadores->>${l.chave}::text)::int, 0) + ${p.contadores?.[l.chave] ?? 0}::int >= ${l.max}::int then 1 else coalesce((contadores->>${f}::text)::int, 0) end`;
  });
  const soma = soma0 && fechas.length ? sql`${soma0} || jsonb_build_object(${sql.join(fechas, sql`, `)})` : soma0;
  const conds = (p.limites ?? []).map((l) => l.tipo === 'setor'
    ? sql` and coalesce((contadores->>${l.chave}::text)::int, 0) + ${p.contadores?.[l.chave] ?? 0}::int <= ${l.max}::int`
    : sql` and coalesce((contadores->>${l.chave}::text)::int, 0) < ${l.max}::int`);
  const [l] = await rodar(sql`
    with r as (
      update tk_eventos set ocupado = ocupado + ${p.pessoas}${soma ? sql`, contadores = ${soma}` : sql``}
      where id = ${p.eventoId} and ocupado + ${p.pessoas} <= capacidade${sql.join(conds, sql``)}
      returning id
    )
    insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
                            nome, cpf, email, telefone, expira_em, aceite_em, ip, teste, promoter_id, recrutador_id, promoter_codigo,
                            regras_comissao)
    select ${p.codigo}, r.id, 'pendente', ${JSON.stringify(p.itens)}::jsonb, ${p.pessoas}, ${p.modalidade}, ${p.metodo}, ${p.total},
           ${p.valorCobrado}, ${p.valorNaPorta}, ${p.nome}, ${p.cpf}, ${p.email}, ${p.telefone},
           now() + make_interval(mins => ${p.minutos}), now(), ${p.ip}, ${p.teste ?? false},
           ${p.promoterId ?? null}::int, ${p.recrutadorId ?? null}::int, ${p.promoterCodigo ?? null}::text,
           -- fase 3: venda com promoter congela a comissão do momento (mudar o produto depois não muda este pedido)
           ${p.promoterId != null || p.recrutadorId != null ? sqlRegrasComissao(sql`r.id`) : sql`null::jsonb`}
    from r
    returning id`);
  return l ? Number(l.id) : null;
}

/** o que um pedido soma nos contadores do evento. Itens novos guardam setorId/loteId; os antigos (Varandinha até 01/12)
 *  vão pelo código do produto no catálogo do banco (setor do produto e o 1º lote). Evento sem catálogo no banco = nada. */
export async function deltasDoPedido(id: number): Promise<Record<string, number>> {
  const [p] = await rodar(sql`select evento_id, itens from tk_pedidos where id = ${id}`);
  if (!p) return {};
  const itens = (typeof p.itens === 'string' ? JSON.parse(p.itens) : p.itens) as { produto: string; qtd: number; pessoas: number; setorId?: number; loteId?: number }[];
  if (!Array.isArray(itens) || !itens.length) return {};
  const cat = await rodar(sql`
    select p.codigo, p.setor_id, (select l.id from tk_lotes l where l.produto_id = p.id order by l.ordem, l.id limit 1) as lote_id
    from tk_produtos p where p.evento_id = ${Number(p.evento_id)}`);
  const porCodigo = new Map(cat.map((c) => [String(c.codigo), { setor: Number(c.setor_id), lote: c.lote_id == null ? null : Number(c.lote_id) }]));
  const d: Record<string, number> = {};
  for (const i of itens) {
    const c = porCodigo.get(i.produto);
    const setor = i.setorId ?? c?.setor;
    const lote = i.loteId ?? c?.lote;
    if (setor) d[`s${setor}`] = (d[`s${setor}`] ?? 0) + (Number(i.pessoas) || 0);
    if (lote) d[`l${lote}`] = (d[`l${lote}`] ?? 0) + (Number(i.qtd) || 0);
  }
  return d;
}

/** pedido sai da lotação (expirou, cancelou, reembolsou…). Só muda se o status atual estiver em `de`. */
export async function liberar(id: number, de: string[], para: string, alerta?: string): Promise<boolean> {
  // os itens do pedido nunca mudam: dá para calcular antes o que sai dos contadores (setor/lote)
  const menos = somarContadores(sql`e.contadores`, await deltasDoPedido(id), -1);
  const r = await rodar(sql`
    with p as (
      update tk_pedidos set status = ${para}, atualizado_em = now(), alerta = coalesce(${alerta ?? null}, alerta)
      where id = ${id} and status in (${lista(de)})
      returning evento_id, pessoas
    )
    update tk_eventos e set ocupado = greatest(0, e.ocupado - p.pessoas)${menos ? sql`, contadores = ${menos}` : sql``} from p where e.id = p.evento_id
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
  const mais = somarContadores(sql`e.contadores`, await deltasDoPedido(id), 1);
  const r2 = await rodar(sql`
    with p as (
      update tk_pedidos set status = 'pago', pago_em = coalesce(pago_em, now()), asaas_status = ${d.asaasStatus},
        valor_liquido = coalesce(${d.liquido}, valor_liquido), atualizado_em = now(),
        alerta = 'Pago depois que a reserva venceu: confira a lotação.'
      where id = ${id} and status in ('expirado', 'cancelado', 'falhou')
      returning evento_id, pessoas
    )
    update tk_eventos e set ocupado = e.ocupado + p.pessoas${mais ? sql`, contadores = ${mais}` : sql``} from p where e.id = p.evento_id returning e.id`);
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

/** refaz os contadores (setor/lote) a partir dos pedidos que ocupam lugar. Usado quando o admin muda a estrutura de venda
 *  do evento. Uma compra exatamente no mesmo instante pode ficar fora da conta (raro; a próxima mudança no painel refaz). */
export async function recalcularContadores(eventoId: number) {
  const pedidos = await rodar(sql`select id from tk_pedidos where evento_id = ${eventoId} and status in (${lista(OCUPA)})`);
  const total: Record<string, number> = {};
  for (const p of pedidos) for (const [k, n] of Object.entries(await deltasDoPedido(Number(p.id)))) total[k] = (total[k] ?? 0) + n;
  // as marcas de lote fechado ("f<id>") ficam, desde que o lote ainda exista e continue com limite por quantidade
  const [ev] = await rodar(sql`select contadores from tk_eventos where id = ${eventoId}`);
  const atuais = (typeof ev?.contadores === 'string' ? JSON.parse(ev.contadores) : ev?.contadores ?? {}) as Record<string, number>;
  const lotes = new Set((await rodar(sql`select l.id from tk_lotes l join tk_produtos p on p.id = l.produto_id where p.evento_id = ${eventoId} and l.quantidade is not null`)).map((l) => `f${l.id}`));
  for (const [k, v] of Object.entries(atuais)) if (k.startsWith('f') && v && lotes.has(k)) total[k] = 1;
  await rodar(sql`update tk_eventos set contadores = ${JSON.stringify(total)}::jsonb where id = ${eventoId}`);
  return total;
}

export { rodar };
