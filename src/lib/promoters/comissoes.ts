// Conta da comissão do programa de promoters (fase 3, 01/12/2026). Usada pelo painel do promoter, pela aba Promoters do
// Financeiro e pelo fechamento, para os três darem SEMPRE o mesmo número.
// - A regra vale a do PEDIDO (tk_pedidos.regras_comissao, congelada na hora da venda). Pedido sem regras gravadas
//   (só se o backfill ainda não passou) usa as regras atuais do produto.
// - R$ = valor por unidade × quantidade; % = pontos-base sobre o valor CHEIO do item (a reserva de 50% conta cheia).
// - Venda de influencer: comissão de influencer para ele + EXTRA da equipe para o recrutador do pedido (pago por cima).
//   Venda do recrutador pelo próprio link: comissão de "recrutador (venda própria)" e nenhum extra.

export type TipoValor = 'reais' | 'pct' | null;
export type Regra = { tipo: TipoValor; valor: number | null };
export type Papel = 'influencer' | 'recrutador' | 'equipe';
export type RegrasProdutoCongeladas = Partial<Record<Papel, Regra>>;
export type RegrasCongeladas = Record<string, RegrasProdutoCongeladas>;

export const tipoDe = (v: unknown): TipoValor => (v === 'reais' || v === 'pct' ? v : null);

/** comissão de UM item: R$ por unidade (centavos × qtd) ou % (pontos-base) do valor cheio do item */
export function comissaoItem(regra: Regra | undefined, item: { qtd: number; subtotal: number }): number {
  if (!regra?.tipo || regra.valor == null || regra.valor <= 0) return 0;
  if (regra.tipo === 'reais') return regra.valor * (Number(item.qtd) || 0);
  return Math.round(((Number(item.subtotal) || 0) * regra.valor) / 10000);
}

/** lê o jsonb gravado no pedido (string no PGlite antigo, objeto no Neon). null = pedido sem regras congeladas */
export function lerRegrasCongeladas(v: unknown): RegrasCongeladas | null {
  if (v == null) return null;
  const o = typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  const r: RegrasCongeladas = {};
  for (const [codigo, x] of Object.entries(o as Record<string, Record<string, { tipo?: unknown; valor?: unknown }>>)) {
    const papel = (k: Papel): Regra => ({ tipo: tipoDe(x?.[k]?.tipo), valor: x?.[k]?.valor == null ? null : Number(x[k].valor) });
    r[codigo] = { influencer: papel('influencer'), recrutador: papel('recrutador'), equipe: papel('equipe') };
  }
  return r;
}

export type ItemComissao = { produto: string; qtd: number; subtotal: number };
export type PedidoComissao = { id: number; promoterId: number | null; recrutadorId: number | null; itens: ItemComissao[]; regras: RegrasCongeladas | null };
export type Parte = { promoterId: number; papel: Papel; valor: number };

/** quem recebe o quê num pedido. `atuais` = regras de hoje (só para pedido sem regras congeladas). */
export function partesDoPedido(p: PedidoComissao, atuais?: RegrasCongeladas): Parte[] {
  if (p.promoterId == null) return [];
  const regras = p.regras ?? atuais ?? {};
  const soma = (papel: Papel) => p.itens.reduce((s, i) => s + comissaoItem(regras[i.produto]?.[papel], i), 0);
  const propria: Papel = p.recrutadorId != null && p.recrutadorId === p.promoterId ? 'recrutador' : 'influencer';
  const partes: Parte[] = [{ promoterId: p.promoterId, papel: propria, valor: soma(propria) }];
  if (p.recrutadorId != null && p.recrutadorId !== p.promoterId) partes.push({ promoterId: p.recrutadorId, papel: 'equipe', valor: soma('equipe') });
  return partes;
}
