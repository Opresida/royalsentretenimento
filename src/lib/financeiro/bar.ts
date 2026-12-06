// Bar consignado por evento (pedido do Humberto, 03/12/2026). Contas puras, sem banco: servem ao painel, ao relatório
// e à sincronização com o Financeiro. Valores em centavos; custo e preço unitários em reais (até 4 casas).
//
// Regras confirmadas pelo Humberto:
//   vendido      = entregue − devolvido − perdas (perda, quebra e cortesia, em linha separada)
//   receita      = vendido × nosso preço (com cardápio: avulso × nosso preço + combos/drinks/doses, ver abaixo)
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

// ——— cardápio do bar (Humberto, 06/12/2026): combos, drinks e doses ———
// Cada produto do cardápio tem preço e receita (composição em itens do bar). O que ele consome sai do disponível para
// venda solta (as 4 latas de Red Bull de cada combo) e a receita do bar passa a ser:
//   receita = Σ cardápio (vendidos × preço) + Σ itens com nosso preço: avulso × preço, avulso = vendido − consumo no cardápio
// Item sem nosso preço usado no cardápio (as garrafas) só sai pelo cardápio: o que saiu do estoque e o cardápio não
// explica é FURO (unidades e R$ a custo). Consumo acima do que saiu do estoque = alerta (contagem errada).
// O custo e o a pagar não mudam: (entregue − devolvido) × custo.
export const TIPOS_CARDAPIO = { combo: 'Combo', drink: 'Drink', dose: 'Dose', outro: 'Outro' } as const;
export type TipoCardapio = keyof typeof TIPOS_CARDAPIO;
export const ehTipoCardapio = (t: string): t is TipoCardapio => t in TIPOS_CARDAPIO;

export type CompCalc = { itemIds: number[]; qtd: string | number; doseMl?: number | null };
export type ProdutoCalc = { id: number; nome: string; tipo: string; preco: string | number; qtdVendida: number | null; comps: CompCalc[] };

const q4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** ml da garrafa pelo nome do item: "750 ml", "1 L", "998 ml", "1,5 L". Sem volume no nome → null. */
export function volumeMl(produto: string): number | null {
  const m = produto.match(/(\d+(?:[.,]\d+)?)\s*(ml|l)(?![a-zà-ú])/i);
  if (!m) return null;
  const v = Number(m[1].replace(',', '.'));
  if (!(v > 0)) return null;
  return Math.round(m[2].toLowerCase() === 'l' ? v * 1000 : v);
}

/** itens do bar usados em algum produto do cardápio */
export function usadosNoCardapio(produtos: ProdutoCalc[]): Set<number> {
  return new Set(produtos.flatMap((p) => p.comps.flatMap((c) => c.itemIds)));
}

/** reparte `total` entre os pesos, com o maior resto (a soma fecha exata). inteiro = em unidades; senão em 0,0001. */
export function repartir(total: number, pesos: number[], inteiro: boolean): number[] {
  if (!pesos.length) return [];
  const passo = inteiro ? 1 : 1e-4;
  const ticks = Math.round(total / passo);
  const p = pesos.map((x) => Math.max(0, x));
  const soma = p.reduce((s, x) => s + x, 0);
  const w = soma > 0 ? p : p.map(() => 1);
  const sw = w.reduce((s, x) => s + x, 0);
  const exatos = w.map((x) => (ticks * x) / sw);
  const base = exatos.map((x) => Math.floor(x));
  let falta = ticks - base.reduce((s, x) => s + x, 0);
  const ordem = exatos.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (const o of ordem) { if (falta <= 0) break; base[o.i] += 1; falta -= 1; }
  return base.map((t) => q4(t * passo));
}

/** consumo de cada item pelo cardápio (unidades, até 4 casas). Grupo ("qualquer sabor") reparte pelo disponível de cada
 *  item (entregue − devolvido − perdas; antes da entrega, o pedido); dose converte por ml da garrafa. */
export function consumoCardapio(itens: ItemCalc[], perdas: PerdaCalc[], produtos: ProdutoCalc[]) {
  const consumo = new Map<number, number>(itens.map((i) => [i.id, 0]));
  const porId = new Map(itens.map((i) => [i.id, i]));
  const livre = new Map(itens.map((i) => {
    const base = i.qtdEntregue ?? i.qtdPedida;
    const p = perdas.filter((x) => x.itemId === i.id).reduce((s, x) => s + x.qtd, 0);
    return [i.id, Math.max(0, base - (i.qtdDevolvida ?? 0) - p)];
  }));
  const somar = (id: number, q: number) => { consumo.set(id, q4((consumo.get(id) ?? 0) + q)); livre.set(id, Math.max(0, (livre.get(id) ?? 0) - q)); };
  const comps = produtos.flatMap((p) => p.comps.map((c) => ({ c, vendidos: p.qtdVendida ?? 0 })))
    .map(({ c, vendidos }) => ({ c, vendidos, ids: c.itemIds.filter((id) => porId.has(id)) }))
    .filter((x) => x.vendidos > 0 && x.ids.length);
  // 1º os componentes de um item só, depois os grupos (que repartem o que sobrou)
  for (const fase of [1, 2]) {
    for (const { c, vendidos, ids } of comps) {
      if ((fase === 1) !== (ids.length === 1)) continue;
      const qtd = Number(c.qtd);
      if (c.doseMl && c.doseMl > 0) {
        const vol = (id: number) => volumeMl(porId.get(id)!.produto) ?? (qtd > 0 ? c.doseMl! / qtd : 0);
        const ml = vendidos * c.doseMl;
        const parte = ids.length === 1 ? [ml] : repartir(ml, ids.map((id) => (livre.get(id) ?? 0) * vol(id)), true);
        ids.forEach((id, k) => { const v = vol(id); if (v > 0) somar(id, q4(parte[k] / v)); });
      } else {
        const total = q4(vendidos * qtd);
        const parte = ids.length === 1 ? [total] : repartir(total, ids.map((id) => livre.get(id) ?? 0), Number.isInteger(total));
        ids.forEach((id, k) => somar(id, parte[k]));
      }
    }
  }
  return consumo;
}

/** texto do componente: "4 Red Bull (qualquer um dos 3)" · "1 Gin Tanqueray London Dry 750 ml" · "dose de 50 ml de Vodka Absolut 1 L" */
export function nomeComp(c: CompCalc, itens: { id: number; produto: string }[]): string {
  const nomes = c.itemIds.map((id) => itens.find((i) => i.id === id)?.produto).filter((x): x is string => !!x);
  if (!nomes.length) return 'item removido do bar';
  let nome = nomes[0];
  if (nomes.length > 1) {
    const pal = nomes.map((n) => n.split(/\s+/));
    const comum: string[] = [];
    for (let k = 0; k < pal[0].length && pal.every((p) => p[k] === pal[0][k]); k++) comum.push(pal[0][k]);
    nome = comum.length ? `${comum.join(' ')} (qualquer um dos ${nomes.length})` : nomes.join(' ou ');
  }
  if (c.doseMl) return `dose de ${c.doseMl} ml de ${nome}`;
  return `${Number(c.qtd).toLocaleString('pt-BR', { maximumFractionDigits: 4 })} ${nome}`;
}

/** potencial do pedido: se vender tudo o que foi pedido. Garrafas sem nosso preço que entram pelo cardápio não contam
 *  como "sem preço" (a receita delas vem do cardápio, que não tem projeção). */
export function potencial(itens: ItemCalc[], produtos: ProdutoCalc[] = []) {
  const usados = usadosNoCardapio(produtos);
  // 06/12/2026 (Humberto): a garrafa sem nosso preço que tem COMBO entra no faturamento possível como combo vendido
  // (uma garrafa = um combo, pelo maior preço entre os combos dela). Os outros itens do combo (as 4 latas de Red Bull)
  // saem da venda solta projetada, para a lata não contar duas vezes. Disponível = entregue (ou o pedido, antes da conferência).
  const disp = new Map(itens.map((i) => [i.id, Math.max(0, i.qtdEntregue ?? i.qtdPedida)]));
  const consumido = new Map<number, number>(itens.map((i) => [i.id, 0]));
  const combosDa = new Map<number, { nome: string; preco: number; n: number }>();
  for (const i of itens) {
    if (num(i.precoVenda) != null) continue;
    const cands = produtos
      .map((p) => ({ p, c: p.comps.find((c) => c.itemIds.length === 1 && c.itemIds[0] === i.id && !c.doseMl && Number(c.qtd) >= 1) }))
      .filter((x): x is { p: ProdutoCalc; c: CompCalc } => !!x.c)
      .sort((a, b) => Number(b.p.preco) - Number(a.p.preco));
    if (!cands.length) continue;
    const { p, c } = cands[0];
    const n = Math.floor((disp.get(i.id) ?? 0) / Number(c.qtd));
    if (n <= 0) continue;
    combosDa.set(i.id, { nome: p.nome, preco: num(p.preco) ?? 0, n });
    consumido.set(i.id, (consumido.get(i.id) ?? 0) + n * Number(c.qtd));
    for (const o of p.comps) {
      if (o === c || o.doseMl) continue;
      const ids = o.itemIds.filter((id) => disp.has(id));
      if (!ids.length) continue;
      const livre = ids.map((id) => Math.max(0, (disp.get(id) ?? 0) - (consumido.get(id) ?? 0)));
      const parte = ids.length === 1 ? [n * Number(o.qtd)] : repartir(n * Number(o.qtd), livre, true);
      ids.forEach((id, k) => consumido.set(id, (consumido.get(id) ?? 0) + parte[k]));
    }
  }
  const linhas = itens.map((i) => {
    const custo = num(i.custoUnit) ?? 0;
    const preco = num(i.precoVenda);
    const custoTotal = totalUnidade(i.qtdPedida, custo);
    const combo = combosDa.get(i.id) ?? null;
    const noCombo = combo ? 0 : Math.min(consumido.get(i.id) ?? 0, disp.get(i.id) ?? 0);
    const faturamento = combo ? totalUnidade(combo.n, combo.preco) : preco == null ? 0 : totalUnidade(Math.max(0, (disp.get(i.id) ?? 0) - noCombo), preco);
    return { id: i.id, produto: i.produto, qtd: i.qtdPedida, custo, preco, custoTotal, faturamento, lucro: faturamento - custoTotal, cardapio: usados.has(i.id), combo, noCombo };
  });
  const faturamento = linhas.reduce((s, l) => s + l.faturamento, 0);
  const custo = linhas.reduce((s, l) => s + l.custoTotal, 0);
  const lucro = faturamento - custo;
  return {
    linhas, faturamento, custo, lucro, qtd: linhas.reduce((s, l) => s + l.qtd, 0),
    margemBp: faturamento > 0 ? Math.round((lucro / faturamento) * 10000) : null,
    semPreco: linhas.filter((l) => l.preco == null && !l.cardapio).length,
    soCardapio: linhas.filter((l) => l.preco == null && l.cardapio && !l.combo).length,
    combos: linhas.reduce((s, l) => s + (l.combo?.n ?? 0), 0),
  };
}

/** fechamento do bar, item a item (usa o ENTREGUE; sem conferência, o entregue ainda não existe). Com cardápio: consumo,
 *  avulso, furo e a receita dos combos/drinks/doses. Sem cardápio, as contas são as de antes. */
export function fechamentoBar(itens: ItemCalc[], perdas: PerdaCalc[], produtos: ProdutoCalc[] = []) {
  const consumo = consumoCardapio(itens, perdas, produtos);
  const usados = usadosNoCardapio(produtos);
  const linhas = itens.map((i) => {
    const custo = num(i.custoUnit) ?? 0;
    const precoN = num(i.precoVenda);
    const preco = precoN ?? 0;
    const entregue = i.qtdEntregue ?? 0;
    const devolvido = i.qtdDevolvida ?? 0;
    const minhas = perdas.filter((p) => p.itemId === i.id);
    const qtdPerdas = minhas.reduce((s, p) => s + p.qtd, 0);
    const porTipo = { perda: 0, quebra: 0, cortesia: 0 } as Record<TipoPerda, number>;
    for (const p of minhas) if (ehTipoPerda(p.tipo)) porTipo[p.tipo] += p.qtd;
    const vendido = entregue - devolvido - qtdPerdas;
    const noCardapio = consumo.get(i.id) ?? 0;
    const usado = usados.has(i.id);
    const sobra = q4(Math.max(0, vendido) - noCardapio);
    // avulso: o que saiu do estoque e não foi para o cardápio (item com nosso preço = vendido solto)
    const avulso = precoN == null && usado ? 0 : Math.max(0, sobra);
    const furo = precoN == null && usado ? Math.max(0, sobra) : 0;
    const excesso = sobra < 0 ? -sobra : 0; // o cardápio consumiu mais do que saiu do estoque
    const receita = totalUnidade(avulso, preco);
    const custoVendido = totalUnidade(Math.max(0, vendido), custo);
    const custoPerdas = totalUnidade(qtdPerdas, custo);
    const aPagar = custoVendido + custoPerdas;
    const difQtd = i.qtdEntregue == null ? 0 : entregue - i.qtdPedida;
    // disponível para venda solta (ao vivo): o que está no bar menos o que o cardápio já consumiu
    const disponivel = q4((i.qtdEntregue ?? i.qtdPedida) - (i.qtdDevolvida ?? 0) - qtdPerdas - noCardapio);
    return {
      id: i.id, produto: i.produto, pedido: i.qtdPedida, entregue: i.qtdEntregue, devolvido: i.qtdDevolvida, perdas: qtdPerdas, porTipo,
      vendido, custo, preco, semPreco: precoN == null, receita, custoVendido, custoPerdas, aPagar, lucro: receita - aPagar,
      difQtd, difReais: totalUnidade(difQtd, custo), // negativo = faltou
      invalido: vendido < 0,
      usado, noCardapio, avulso, furo, furoReais: totalUnidade(furo, custo), excesso, disponivel,
    };
  });
  const cardapio = produtos.map((p) => {
    const preco = num(p.preco) ?? 0;
    return { id: p.id, nome: p.nome, tipo: p.tipo, preco, qtdVendida: p.qtdVendida, receita: totalUnidade(p.qtdVendida ?? 0, preco), comps: p.comps };
  });
  const receitaAvulsa = linhas.reduce((s, l) => s + l.receita, 0);
  const receitaCardapio = cardapio.reduce((s, c) => s + c.receita, 0);
  const soma = (k: 'custoVendido' | 'custoPerdas' | 'aPagar' | 'difReais' | 'furoReais') => linhas.reduce((s, l) => s + l[k], 0);
  const qtd = (k: 'pedido' | 'perdas' | 'vendido') => linhas.reduce((s, l) => s + l[k], 0);
  const receita = receitaAvulsa + receitaCardapio;
  const aPagar = soma('aPagar');
  return {
    linhas, cardapio,
    receita, receitaAvulsa, receitaCardapio, custoVendido: soma('custoVendido'), custoPerdas: soma('custoPerdas'), aPagar, lucro: receita - aPagar,
    difReais: soma('difReais'),
    faltou: linhas.reduce((s, l) => s + (l.difReais < 0 ? -l.difReais : 0), 0), // R$ que faltou na entrega (custo)
    sobrou: linhas.reduce((s, l) => s + (l.difReais > 0 ? l.difReais : 0), 0),
    qtdPedida: qtd('pedido'), qtdEntregue: linhas.reduce((s, l) => s + (l.entregue ?? 0), 0), qtdDevolvida: linhas.reduce((s, l) => s + (l.devolvido ?? 0), 0),
    qtdPerdas: qtd('perdas'), qtdVendida: qtd('vendido'),
    qtdCardapio: cardapio.reduce((s, c) => s + (c.qtdVendida ?? 0), 0),
    furo: q4(linhas.reduce((s, l) => s + l.furo, 0)), furoReais: soma('furoReais'),
    excessos: linhas.filter((l) => l.excesso > 0).length,
    cardapioSemContagem: cardapio.filter((c) => c.qtdVendida == null).length,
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
