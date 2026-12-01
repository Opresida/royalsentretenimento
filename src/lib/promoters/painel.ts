// Leitura da gestão de promoters (/painel/promoters/gestao). Só para o admin: inclui WhatsApp, e-mail e Pix.
import { asc, desc, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { rodar } from '@/lib/tickets/estoque';

const { prPromoters, prPedidosCadastro } = schema;

export type SituacaoConvite = 'senha' | 'enviado' | 'expirado';

export async function listarPromoters() {
  const db = await getDb();
  const todos = await db.select().from(prPromoters).orderBy(asc(prPromoters.nome));
  // vendas pagas (sem pedidos de teste): pelo link de cada um e pela equipe (recrutador gravado no pedido)
  const proprias = await rodar(sql`select promoter_id as id, count(*) as pedidos, coalesce(sum(total), 0) as valor
    from tk_pedidos where promoter_id is not null and status in ('pago', 'chargeback') and not teste group by promoter_id`);
  const equipe = await rodar(sql`select recrutador_id as id, count(*) as pedidos, coalesce(sum(total), 0) as valor
    from tk_pedidos where recrutador_id is not null and status in ('pago', 'chargeback') and not teste group by recrutador_id`);
  const mapa = (r: Record<string, unknown>[]) => new Map(r.map((l) => [Number(l.id), { pedidos: Number(l.pedidos), valor: Number(l.valor) }]));
  const mp = mapa(proprias), me = mapa(equipe);
  const agora = Date.now();
  const lista = todos.map((p) => ({
    ...p,
    convite: p.convite, // token do link de convite (só admin)
    situacao: (p.senhaHash ? 'senha' : p.conviteExpira && p.conviteExpira.getTime() > agora ? 'enviado' : 'expirado') as SituacaoConvite,
    vendas: mp.get(p.id) ?? { pedidos: 0, valor: 0 },
    vendasEquipe: me.get(p.id) ?? { pedidos: 0, valor: 0 },
  }));
  const recrutadores = lista.filter((p) => p.tipo === 'recrutador');
  const equipes = recrutadores.map((r) => ({ recrutador: r, influencers: lista.filter((i) => i.tipo === 'influencer' && i.recrutadorId === r.id) }));
  const semEquipe = lista.filter((i) => i.tipo === 'influencer' && !recrutadores.some((r) => r.id === i.recrutadorId));
  return { lista, recrutadores, equipes, semEquipe };
}
export type PromoterLinha = Awaited<ReturnType<typeof listarPromoters>>['lista'][number];

export async function pedidosDeCadastro() {
  const db = await getDb();
  return db.select().from(prPedidosCadastro).orderBy(desc(prPedidosCadastro.criadoEm));
}
