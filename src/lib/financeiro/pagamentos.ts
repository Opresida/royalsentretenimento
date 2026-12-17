// Pagamentos parciais (sinal e parcelas) de um lançamento. Pedido do Humberto em 17/12/2026: o cachê do Brenno Paixão
// é R$ 25.000 e já foi pago um sinal de R$ 5.000. Funções puras: a tela, o Caixa, a prestação, o sócio e o PDF usam
// as MESMAS, então o "pago" e o "a pagar" batem em todo lugar.
//
// Regra:
// - o lançamento guarda o VALOR TOTAL (o compromisso). O resultado do evento usa sempre o total.
// - pago = soma dos pagamentos; saldo (a pagar) = total − pago. O "a pagar" dos totais é o SALDO.
// - sem nenhum pagamento vale o `quitado` de sempre (pago = total ou 0).
// - com pagamentos, `quitado` é derivado e gravado pelo servidor: true quando a soma chega ao total.
// - marcar "Pago" num lançamento que já tem pagamentos = registrar um pagamento do saldo ("Saldo (quitação)", hoje).
import { dataCurta, reais } from './dinheiro';

export type PagamentoParcial = { id: number; valor: number; data: string; descricao: string; comprovanteId: number | null };

type ComPag = { valor: number; quitado: boolean; pagamentos?: { valor: number }[] | null };

export const somaPagamentos = (l: { pagamentos?: { valor: number }[] | null }) => (l.pagamentos ?? []).reduce((s, p) => s + p.valor, 0);
export const temPagamentos = (l: { pagamentos?: unknown[] | null }) => (l.pagamentos?.length ?? 0) > 0;

/** Quanto já saiu (custo) ou entrou (receita) deste lançamento. */
export function pagoDe(l: ComPag): number {
  if (l.quitado) return l.valor;
  return Math.max(0, Math.min(l.valor, somaPagamentos(l)));
}

/** Quanto ainda falta pagar/receber. */
export const saldoDe = (l: ComPag) => l.valor - pagoDe(l);

/** Pago em parte: tem pagamento, mas ainda falta. */
export const ehParcial = (l: ComPag) => !l.quitado && pagoDe(l) > 0;

/** "Pago", "A pagar", "Parcial" (custo) ou "Recebido"/"A receber" (receita). */
export function situacaoDe(l: ComPag & { tipo: string }): string {
  if (ehParcial(l)) return 'Parcial';
  if (l.tipo === 'custo') return l.quitado ? 'Pago' : 'A pagar';
  return l.quitado ? 'Recebido' : 'A receber';
}

/** "pago R$ 5.000,00 · falta R$ 20.000,00" (só para o parcial). */
export const pagoFalta = (l: ComPag) => `pago ${reais(pagoDe(l))} · falta ${reais(saldoDe(l))}`;

/** "Sinal 10.12 · R$ 5.000,00" */
export const pagamentoTxt = (p: { descricao: string; data: string; valor: number }) => `${p.descricao} ${dataCurta(p.data)} · ${reais(p.valor)}`;

/** Nome sugerido para o próximo pagamento: o 1º é o sinal, depois 2ª parcela, 3ª parcela… */
export const proximaDescricao = (n: number) => (n === 0 ? 'Sinal' : `${n + 1}ª parcela`);
