// Busca e agrupamento dos lançamentos da aba Custos (pedido do Humberto em 05/12/2026). Funções puras: a aba (no
// navegador) e o relatório timbrado em PDF (no servidor) usam as MESMAS, então a tela e o papel mostram o mesmo número.
import { dataCurta, detalheUnidade, reais } from './dinheiro';
import { ehParcial, pagoDe, pagoFalta, saldoDe, situacaoDe } from './pagamentos';

type Lanc = {
  descricao: string; categoria: string; valor: number; data: string; quitado: boolean; tipo: string;
  vencimento?: string | null; quantidade?: string | null; valorUnitario?: string | null;
  pagamentos?: { valor: number; descricao: string }[] | null; // sinal e parcelas (17/12/2026)
};

export type VisaoCustos = 'lancamentos' | 'categorias';
export const lerVisao = (v: string | null | undefined): VisaoCustos => (v === 'categorias' ? 'categorias' : 'lancamentos');

// sem acento, minúsculo e espaços normais (o R$ formatado usa espaço fino)
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s\u00a0\u202f]+/g, ' ').trim();

// "Pago" · "A pagar" · "Parcial" (sinal/parcelas pagos, falta o saldo) · "Recebido" · "A receber"
export const situacao = (l: Lanc) => situacaoDe(l);

// Texto em que a busca procura: descrição (onde vai o fornecedor), categoria, valor em vários formatos, data e situação.
function textoBusca(l: Lanc): string {
  const v = (Math.abs(l.valor) / 100).toFixed(2);
  return semAcento([
    l.descricao, l.categoria, detalheUnidade(l) ?? '', reais(l.valor), v, v.replace('.', ','), dataCurta(l.data), dataCurta(l.data).replace('.', '/'),
    situacao(l), l.vencimento ? `vence ${dataCurta(l.vencimento)}` : '',
    ehParcial(l) ? `a pagar ${pagoFalta(l)}` : '', ...(l.pagamentos ?? []).map((p) => p.descricao),
  ].join(' | '));
}

// Cada palavra digitada precisa aparecer (em qualquer ordem). Categoria escolhida filtra antes.
export function filtrarLancamentos<T extends Lanc>(lancs: T[], q: string | null | undefined, categoria?: string | null): T[] {
  const termos = semAcento(q ?? '').split(' ').filter(Boolean);
  return lancs.filter((l) => (!categoria || l.categoria === categoria) && (!termos.length || termos.every((t) => textoBusca(l).includes(t))));
}

export type LinhaCategoria = { categoria: string; total: number; n: number; pago: number; aPagar: number; bp: number };

// Total por categoria, do maior para o menor; bp = participação no total (pontos-base, 10000 = 100%).
export function porCategoria(lancs: Lanc[]): { linhas: LinhaCategoria[]; total: number; n: number } {
  const m = new Map<string, LinhaCategoria>();
  for (const l of lancs) {
    const c = m.get(l.categoria) ?? { categoria: l.categoria, total: 0, n: 0, pago: 0, aPagar: 0, bp: 0 };
    c.total += l.valor; c.n += 1;
    c.pago += pagoDe(l); c.aPagar += saldoDe(l); // parcial: o sinal entra no pago, o saldo no a pagar
    m.set(l.categoria, c);
  }
  const total = lancs.reduce((s, l) => s + l.valor, 0);
  const linhas = [...m.values()].map((c) => ({ ...c, bp: total > 0 ? Math.round((c.total / total) * 10000) : 0 }))
    .sort((a, b) => b.total - a.total || a.categoria.localeCompare(b.categoria, 'pt-BR'));
  return { linhas, total, n: lancs.length };
}

export const nLanc = (n: number) => `${n} ${n === 1 ? 'lançamento' : 'lançamentos'}`;

// Endereço do relatório timbrado com a visão e o filtro atuais
export function linkPdfCustos(eventoId: number, visao: VisaoCustos, q: string, categoria: string | null): string {
  const p = new URLSearchParams();
  if (visao === 'categorias') p.set('visao', 'categorias');
  if (q.trim()) p.set('q', q.trim());
  if (categoria && visao === 'lancamentos') p.set('cat', categoria);
  const s = p.toString();
  return `/painel/financeiro/eventos/${eventoId}/custos-pdf${s ? `?${s}` : ''}`;
}
