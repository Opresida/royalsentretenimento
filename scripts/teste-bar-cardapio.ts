// Teste das contas do cardápio do bar (combos, drinks e doses), só funções puras, sem banco:
//   pnpm exec tsx scripts/teste-bar-cardapio.ts
import { consumoCardapio, fechamentoBar, nomeComp, potencial, repartir, volumeMl, type ItemCalc, type ProdutoCalc } from '../src/lib/financeiro/bar';

let falhas = 0;
function igual(nome: string, obtido: unknown, esperado: unknown) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${nome}: ${JSON.stringify(obtido)}${ok ? '' : ` (esperado ${JSON.stringify(esperado)})`}`);
}

const it = (id: number, produto: string, entregue: number | null, devolvido: number | null, custo: number, preco: number | null, pedido = entregue ?? 0): ItemCalc =>
  ({ id, produto, qtdPedida: pedido, custoUnit: custo, precoVenda: preco, qtdEntregue: entregue, qtdDevolvida: devolvido });

// volume pelo nome
igual('volume 750 ml', volumeMl('Gin Tanqueray London Dry 750 ml'), 750);
igual('volume 1 L', volumeMl('Vodka Absolut 1 L'), 1000);
igual('volume 998 ml', volumeMl('Vodka Smirnoff 998 ml'), 998);
igual('volume sem número', volumeMl('Baldes'), null);
igual('repartir 20 em 68/60/60', repartir(20, [68, 60, 60], true), [7, 7, 6]);
igual('repartir 10 em pesos zero', repartir(10, [0, 0], true), [5, 5]);

// exemplo da Varandinha: 3 sabores de Red Bull a R$ 18, Tanqueray sem nosso preço (só sai no combo)
const itens = [
  it(30, 'Red Bull Tropical Edition 250 ml', 168, 100, 8.2496, 18),
  it(31, 'Red Bull Energy Drink 250 ml', 120, 60, 8.2504, 18),
  it(32, 'Red Bull Melancia Edition 250 ml', 120, 60, 9.23, 18),
  it(33, 'Gin Tanqueray London Dry 750 ml', 20, 12, 122.8, null),
];
const combo: ProdutoCalc = { id: 1, nome: 'Combo Tanqueray + 4 Red Bull', tipo: 'combo', preco: 380, qtdVendida: 5, comps: [{ itemIds: [33], qtd: 1 }, { itemIds: [30, 31, 32], qtd: 4 }] };
const c = fechamentoBar(itens, [], [combo]);
const l = (id: number) => c.linhas.find((x) => x.id === id)!;
igual('consumo RB repartido (68/60/60 → 7/7/6)', [l(30).noCardapio, l(31).noCardapio, l(32).noCardapio], [7, 7, 6]);
igual('Tanqueray: consumo 5, furo 3', [l(33).noCardapio, l(33).furo], [5, 3]);
igual('furo em R$ (3 × 122,80)', c.furoReais, 36840);
igual('RB avulso (188 − 20 = 168)', l(30).avulso + l(31).avulso + l(32).avulso, 168);
igual('receita do cardápio (5 × 380)', c.receitaCardapio, 190000);
igual('receita avulsa (168 × 18)', c.receitaAvulsa, 302400);
igual('receita total (1.900 + 3.024)', c.receita, 492400);
// a pagar: (68×8,2496 + 60×8,2504 + 60×9,23 + 8×122,80) = 560,97 + 495,02 + 553,80 + 982,40
igual('a pagar', c.aPagar, 56097 + 49502 + 55380 + 98240);
igual('lucro = receita − a pagar', c.lucro, 492400 - (56097 + 49502 + 55380 + 98240));
igual('nome do grupo', nomeComp(combo.comps[1], itens), '4 Red Bull (qualquer um dos 3)');

// sem cardápio: mesmas contas de antes (vendido × preço)
const s = fechamentoBar(itens.slice(0, 3), []);
igual('sem cardápio: receita = 188 × 18', s.receita, 338400);

// disponível ao vivo (antes da devolução): entregue − perdas − consumo
const vivo = fechamentoBar([it(30, 'Red Bull Tropical Edition 250 ml', 168, null, 8.25, 18), it(33, 'Gin Tanqueray London Dry 750 ml', 20, null, 122.8, null)], [{ itemId: 30, tipo: 'quebra', qtd: 2 }], [{ ...combo, comps: [{ itemIds: [33], qtd: 1 }, { itemIds: [30], qtd: 4 }], qtdVendida: 3 }]);
igual('disponível RB (168 − 2 − 12)', vivo.linhas[0].disponivel, 154);
igual('disponível Tanqueray (20 − 3)', vivo.linhas[1].disponivel, 17);

// excesso: vendeu mais combos do que saiu do estoque
const ex = fechamentoBar(itens, [], [{ ...combo, qtdVendida: 9 }]);
igual('excesso no Tanqueray (9 − 8)', [ex.excessos, ex.linhas.find((x) => x.id === 33)!.excesso], [1, 1]);

// dose: 50 ml de uma garrafa de 1 L = 0,05 garrafa
const dose = consumoCardapio([it(34, 'Vodka Absolut 1 L', 10, 6, 109.908, null)], [], [{ id: 2, nome: 'Dose Absolut', tipo: 'dose', preco: 28, qtdVendida: 70, comps: [{ itemIds: [34], qtd: 0.05, doseMl: 50 }] }]);
igual('70 doses de 50 ml = 3,5 garrafas', dose.get(34), 3.5);

// potencial (06/12): garrafa com combo entra como combo vendido; as latas do combo saem da venda solta
const pot = potencial(itens, [combo]);
igual('potencial: sem preço 0, só cardápio 0, 20 combos', [pot.semPreco, pot.soCardapio, pot.combos], [0, 0, 20]);
igual('potencial: 20 × 380 + (408 − 80) × 18', pot.faturamento, 760000 + 328 * 1800);
igual('potencial: 80 latas nos combos', pot.linhas.filter((x) => x.id !== 33).reduce((s, x) => s + x.noCombo, 0), 80);

console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
