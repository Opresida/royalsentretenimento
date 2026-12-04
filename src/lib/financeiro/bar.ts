// Bar consignado por evento (pedido do Humberto, 03/12/2026). Contas puras, sem banco: servem ao painel, ao relatório
// e à sincronização com o Financeiro. Valores em centavos; custo e preço unitários em reais (até 4 casas).
//
// Regras confirmadas pelo Humberto:
//   vendido      = entregue − devolvido − perdas (perda, quebra e cortesia, em linha separada)
//   receita      = vendido × nosso preço
//   a pagar      = (entregue − devolvido) × custo  = custo do vendido + custo das perdas
//   perda/quebra/cortesia é CUSTO (pago ao fornecedor) e nunca vira receita
//   lucro do bar = receita − a pagar
//   pedido × entregue: (entregue − pedido) × custo, em R$ (negativo = faltou)
import { totalUnidade } from './dinheiro';

/** Quem assina o pedido pela Royals (padrão decidido pelo Humberto em 03/12/2026). Troca por env, sem mexer no código,
 *  e também dá para trocar em cada pedido, no formulário "Gerar pedido timbrado". */
export function signatarioRoyals() {
  return {
    nome: process.env.BAR_ASSINA_ROYALS_NOME?.trim() || 'Ricardo Garrido',
    email: process.env.BAR_ASSINA_ROYALS_EMAIL?.trim() || 'contato@royalsentretenimento.com',
  };
}

export const TIPOS_PERDA = { perda: 'Perda', quebra: 'Quebra', cortesia: 'Cortesia' } as const;
export type TipoPerda = keyof typeof TIPOS_PERDA;
export const ehTipoPerda = (t: string): t is TipoPerda => t in TIPOS_PERDA;

export type ItemCalc = { id: number; produto: string; qtdPedida: number; custoUnit: string | number; precoVenda: string | number | null; qtdEntregue: number | null; qtdDevolvida: number | null };
export type PerdaCalc = { itemId: number; tipo: string; qtd: number };

const num = (v: string | number | null | undefined) => (v == null || v === '' ? null : Number(v));

/** potencial do pedido: se vender tudo o que foi pedido */
export function potencial(itens: ItemCalc[]) {
  const linhas = itens.map((i) => {
    const custo = num(i.custoUnit) ?? 0;
    const preco = num(i.precoVenda);
    const custoTotal = totalUnidade(i.qtdPedida, custo);
    const faturamento = preco == null ? 0 : totalUnidade(i.qtdPedida, preco);
    return { id: i.id, produto: i.produto, qtd: i.qtdPedida, custo, preco, custoTotal, faturamento, lucro: faturamento - custoTotal };
  });
  const faturamento = linhas.reduce((s, l) => s + l.faturamento, 0);
  const custo = linhas.reduce((s, l) => s + l.custoTotal, 0);
  const lucro = faturamento - custo;
  return {
    linhas, faturamento, custo, lucro, qtd: linhas.reduce((s, l) => s + l.qtd, 0),
    margemBp: faturamento > 0 ? Math.round((lucro / faturamento) * 10000) : null,
    semPreco: linhas.filter((l) => l.preco == null).length,
  };
}

/** fechamento do bar, item a item (usa o ENTREGUE; sem conferência, o entregue ainda não existe) */
export function fechamentoBar(itens: ItemCalc[], perdas: PerdaCalc[]) {
  const linhas = itens.map((i) => {
    const custo = num(i.custoUnit) ?? 0;
    const preco = num(i.precoVenda) ?? 0;
    const entregue = i.qtdEntregue ?? 0;
    const devolvido = i.qtdDevolvida ?? 0;
    const minhas = perdas.filter((p) => p.itemId === i.id);
    const qtdPerdas = minhas.reduce((s, p) => s + p.qtd, 0);
    const porTipo = { perda: 0, quebra: 0, cortesia: 0 } as Record<TipoPerda, number>;
    for (const p of minhas) if (ehTipoPerda(p.tipo)) porTipo[p.tipo] += p.qtd;
    const vendido = entregue - devolvido - qtdPerdas;
    const receita = totalUnidade(Math.max(0, vendido), preco);
    const custoVendido = totalUnidade(Math.max(0, vendido), custo);
    const custoPerdas = totalUnidade(qtdPerdas, custo);
    const aPagar = custoVendido + custoPerdas;
    const difQtd = i.qtdEntregue == null ? 0 : entregue - i.qtdPedida;
    return {
      id: i.id, produto: i.produto, pedido: i.qtdPedida, entregue: i.qtdEntregue, devolvido: i.qtdDevolvida, perdas: qtdPerdas, porTipo,
      vendido, custo, preco, receita, custoVendido, custoPerdas, aPagar, lucro: receita - aPagar,
      difQtd, difReais: totalUnidade(difQtd, custo), // negativo = faltou
      invalido: vendido < 0,
    };
  });
  const soma = (k: 'receita' | 'custoVendido' | 'custoPerdas' | 'aPagar' | 'lucro' | 'difReais') => linhas.reduce((s, l) => s + l[k], 0);
  const qtd = (k: 'pedido' | 'perdas' | 'vendido') => linhas.reduce((s, l) => s + l[k], 0);
  return {
    linhas,
    receita: soma('receita'), custoVendido: soma('custoVendido'), custoPerdas: soma('custoPerdas'), aPagar: soma('aPagar'), lucro: soma('lucro'),
    difReais: soma('difReais'),
    faltou: linhas.reduce((s, l) => s + (l.difReais < 0 ? -l.difReais : 0), 0), // R$ que faltou na entrega (custo)
    sobrou: linhas.reduce((s, l) => s + (l.difReais > 0 ? l.difReais : 0), 0),
    qtdPedida: qtd('pedido'), qtdEntregue: linhas.reduce((s, l) => s + (l.entregue ?? 0), 0), qtdDevolvida: linhas.reduce((s, l) => s + (l.devolvido ?? 0), 0),
    qtdPerdas: qtd('perdas'), qtdVendida: qtd('vendido'),
    invalidos: linhas.filter((l) => l.invalido).length,
  };
}
export type FechamentoBar = ReturnType<typeof fechamentoBar>;

/** etapa do bar (1 pedido · 2 documento · 3 entrega · 4 devolução · 5 fechado) */
export function etapaBar(b: { emitidoEm: Date | null; entregaEm: Date | null; devolucaoEm: Date | null; fechadoEm: Date | null }): 1 | 2 | 3 | 4 | 5 {
  if (b.fechadoEm) return 5;
  if (b.devolucaoEm) return 4;
  if (b.entregaEm) return 3;
  if (b.emitidoEm) return 2;
  return 1;
}

/** número do pedido: 0006-BAR (1ª emissão), 0006-BAR-2 (reemitido depois de cancelar) */
export const numeroPedido = (eventoId: number, versao: number) => `${String(eventoId).padStart(4, '0')}-BAR${versao > 1 ? `-${versao}` : ''}`;

/** e-mail mascarado para a tela pública: c•••o@royalsentretenimento.com */
export function mascararEmail(e: string) {
  const [u, d] = e.split('@');
  if (!d) return e;
  return `${u.slice(0, 1)}${'•'.repeat(Math.max(1, Math.min(4, u.length - 2)))}${u.length > 1 ? u.slice(-1) : ''}@${d}`;
}

/** documento congelado do pedido (o que é assinado): é este JSON que vira o SHA-256 */
export type DocPedido = {
  numero: string; versao: number; emitidoEm: string; emitidoPor: string;
  royals: { marca: string; razaoSocial: string; cnpj: string; endereco: string; signatario: { nome: string; email: string } };
  fornecedor: { nome: string; doc: string | null; contato: string | null; email: string };
  evento: { nome: string; data: string | null; local: string | null };
  entrega: string | null; observacoes: string | null;
  itens: { produto: string; qtd: number; custoUnit: string; total: number }[];
  total: number; qtdTotal: number;
  condicoes: string[];
};

export const CONDICOES_PEDIDO = [
  'Pedido em consignação: a Royals paga ao fornecedor só o que sair do estoque do bar (vendido, perdido, quebrado ou dado em cortesia). O que não sair volta ao fornecedor no fim do evento e não é cobrado.',
  'Na entrega, a Royals confere a quantidade de cada item. A diferença para este pedido (falta ou sobra) fica registrada.',
  'O acerto usa o custo unitário de cada item deste pedido, sobre a quantidade entregue menos a devolvida.',
  'As partes aceitam a assinatura eletrônica deste pedido (Lei 14.063/2020 e MP 2.200-2/2001, art. 10, § 2º), confirmada por código enviado ao e-mail de cada signatário.',
];
