// Selo do setor e nome do produto ATUAIS (pedido do Humberto, 12/12/2026: Varandinha 13/12, PISTA → VIP).
// O pedido guarda uma cópia na compra (itens[].setor / setorCor / nome). Na hora de MOSTRAR (página do pedido,
// portaria, aba Ingressos do Financeiro, CSV e e-mails novos):
// - item com setorId → nome e cor que estão em tk_setores agora;
// - item cujo produto (código) ainda existe no evento → nome que está em tk_produtos agora.
// Sem setorId / produto (pedidos antigos, cortesias) ou se o setor/produto foi apagado: fica a cópia, como antes.
// Só exibição: não grava nada no pedido e não toca em código, QR nem status.
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, schema } from '@/db';

export type Atuais = { setores: Map<number, { nome: string; cor: string | null }>; produtos: Map<string, string> };
type ItemAtual = { produto?: string; nome?: string; setorId?: number | null; setor?: string | null; setorCor?: string | null };

const VAZIO: Atuais = { setores: new Map(), produtos: new Map() };

/** troca setor (nome, cor) e nome do produto pelos atuais; o que não está no mapa fica como veio */
export function aplicarAtuais<T extends ItemAtual>(itens: T[], atuais: Atuais): T[] {
  return itens.map((i) => {
    const s = i.setorId != null ? atuais.setores.get(Number(i.setorId)) : undefined;
    const nome = i.produto != null ? atuais.produtos.get(i.produto) : undefined;
    if (!s && !nome) return i;
    return { ...i, ...(s ? { setor: s.nome.toUpperCase(), setorCor: s.cor || null } : {}), ...(nome ? { nome } : {}) };
  });
}

/** setores (por id) e produtos (por código, do evento) atuais: no máximo duas consultas.
 *  Se o banco falhar, mapa vazio (fica a cópia do pedido: a portaria não para). */
export async function lerAtuais(eventoId: number | null | undefined, itens: ItemAtual[]): Promise<Atuais> {
  const setorIds = [...new Set(itens.map((i) => Number(i.setorId)).filter((n) => Number.isInteger(n) && n > 0))];
  const codigos = [...new Set(itens.map((i) => i.produto).filter((c): c is string => typeof c === 'string' && c.length > 0))];
  const ev = Number(eventoId);
  const comProdutos = Number.isInteger(ev) && ev > 0 && codigos.length > 0;
  if (!setorIds.length && !comProdutos) return VAZIO;
  try {
    const db = await getDb();
    const [setores, produtos] = await Promise.all([
      setorIds.length
        ? db.select({ id: schema.tkSetores.id, nome: schema.tkSetores.nome, cor: schema.tkSetores.cor }).from(schema.tkSetores).where(inArray(schema.tkSetores.id, setorIds))
        : Promise.resolve([]),
      comProdutos
        ? db.select({ codigo: schema.tkProdutos.codigo, nome: schema.tkProdutos.nome }).from(schema.tkProdutos)
          .where(and(eq(schema.tkProdutos.eventoId, ev), inArray(schema.tkProdutos.codigo, codigos)))
        : Promise.resolve([]),
    ]);
    return {
      setores: new Map(setores.map((l) => [l.id, { nome: l.nome, cor: l.cor }])),
      produtos: new Map(produtos.filter((l) => l.nome).map((l) => [l.codigo, l.nome])),
    };
  } catch (e) {
    console.error('[tickets] setores/produtos atuais', e instanceof Error ? e.message : e);
    return VAZIO;
  }
}

/** itens de um pedido com setor e produto atuais */
export async function itensAtuais<T extends ItemAtual>(eventoId: number | null | undefined, itens: T[]): Promise<T[]> {
  return aplicarAtuais(itens, await lerAtuais(eventoId, itens));
}

/** vários pedidos do MESMO evento de uma vez (duas consultas para todos) */
export async function pedidosAtuais<P extends { itens: ItemAtual[] }>(eventoId: number, pedidos: P[]): Promise<P[]> {
  const atuais = await lerAtuais(eventoId, pedidos.flatMap((p) => p.itens));
  return pedidos.map((p) => ({ ...p, itens: aplicarAtuais(p.itens, atuais) }));
}
