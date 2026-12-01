// Leitura do /painel/eventos: eventos de venda (banco), setores, produtos, lotes e contadores. Só para páginas do admin.
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { EVENTOS_TICKETS } from '@/data/tickets';
import { lerContadores, loteEmVigor, montarDoBanco } from './catalogo';
import { rodar } from './estoque';

const { tkEventos, tkSetores, tkProdutos, tkLotes, finEventos } = schema;

export async function listarEventosVenda() {
  const db = await getDb();
  const linhas = await db.select().from(tkEventos).orderBy(desc(tkEventos.data), desc(tkEventos.id));
  const pagos = await rodar(sql`select evento_id, coalesce(sum(pessoas), 0) as pessoas, count(*) as pedidos from tk_pedidos where status in ('pago', 'chargeback') and not teste group by evento_id`);
  const porEvento = new Map(pagos.map((p) => [Number(p.evento_id), { pessoas: Number(p.pessoas), pedidos: Number(p.pedidos) }]));
  const cadastrados = linhas.filter((l) => l.cadastrado).map((l) => ({ ...l, vendidos: porEvento.get(l.id) ?? { pessoas: 0, pedidos: 0 } }));
  // eventos do catálogo antigo (código) que ainda não estão no banco: aparecem para o admin saber que existem
  const slugs = new Set(cadastrados.map((l) => l.slug));
  const doCodigo = Object.values(EVENTOS_TICKETS).filter((e) => !slugs.has(e.slug));
  return { cadastrados, doCodigo };
}

export async function lerEventoPainel(id: number) {
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, id)).limit(1);
  if (!ev?.cadastrado) return null;
  const setores = await db.select().from(tkSetores).where(eq(tkSetores.eventoId, id)).orderBy(asc(tkSetores.ordem), asc(tkSetores.id));
  const produtos = await db.select().from(tkProdutos).where(eq(tkProdutos.eventoId, id)).orderBy(asc(tkProdutos.ordem), asc(tkProdutos.id));
  const lotes = produtos.length ? await db.select().from(tkLotes).where(inArray(tkLotes.produtoId, produtos.map((p) => p.id))).orderBy(asc(tkLotes.ordem), asc(tkLotes.id)) : [];
  const cont = lerContadores(ev.contadores);
  const agora = new Date();
  const [{ n: pedidos }] = (await rodar(sql`select count(*) as n from tk_pedidos where evento_id = ${id}`)) as { n: number }[];
  return {
    ev, pedidos: Number(pedidos), venda: await montarDoBanco(ev, agora),
    setores: setores.map((s) => ({
      ...s, ocupados: cont[`s${s.id}`] ?? 0,
      produtos: produtos.filter((p) => p.setorId === s.id).map((p) => {
        const ls = lotes.filter((l) => l.produtoId === p.id);
        const vigor = loteEmVigor(ls, cont, agora);
        return { ...p, acompanha: Array.isArray(p.acompanha) ? (p.acompanha as unknown[]).map(String) : [], loteAtualId: vigor?.id ?? null,
          lotes: ls.map((l) => ({ ...l, vendidos: cont[`l${l.id}`] ?? 0 })) };
      }),
    })),
  };
}
export type EventoPainel = NonNullable<Awaited<ReturnType<typeof lerEventoPainel>>>;

/** edições do Financeiro para ligar a venda (as abertas primeiro) */
export async function edicoesFinanceiro() {
  const db = await getDb();
  const r = await db.select({ id: finEventos.id, nome: finEventos.nome, data: finEventos.data, status: finEventos.status }).from(finEventos).orderBy(desc(finEventos.data), desc(finEventos.id));
  return r.filter((e) => e.status !== 'fechado').concat(r.filter((e) => e.status === 'fechado'));
}

/** eventos cadastrados com setores (para "Duplicar de outro evento") */
export async function eventosParaDuplicar(menos?: number) {
  const r = await rodar(sql`select e.id, e.nome, e.data, count(s.id) as setores from tk_eventos e join tk_setores s on s.evento_id = e.id
    where e.cadastrado ${menos ? sql`and e.id <> ${menos}` : sql``} group by e.id, e.nome, e.data order by e.data desc nulls last, e.id desc`);
  return r.map((l) => ({ id: Number(l.id), nome: String(l.nome ?? ''), data: l.data ? String(l.data) : null, setores: Number(l.setores) }));
}
