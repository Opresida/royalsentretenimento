// Royals Tickets · eventos à venda pelo site com pagamento no Asaas (pedido do Humberto em 28/11/2026).
// Rota limpa: /<slug>/checkout (só os slugs desta lista existem; nada colide com /sobre, /eventos, /financeiro…).
// Valores em CENTAVOS. O servidor calcula tudo a partir daqui: o navegador só manda produto e quantidade.
// Regra: nada inventado. Preço, produtos, lotação, data, local e line-up são os que o Humberto passou.

export type ProdutoTicket = {
  id: string;
  nome: string;
  descricao: string;
  preco: number;
  /** pessoas que o produto ocupa na lotação (mesa para 4 = 4) */
  pessoas: number;
  /** aceita "Pagar 50% agora (reserva)": o resto é pago na entrada, com o código do pedido */
  reserva50: boolean;
  /** limite técnico por pedido (contra compra em massa, Decreto 13.108/2026, art. 4º, I). Ajustável. */
  maxPorPedido: number;
};

export type EventoTicket = {
  slug: string;
  nome: string;
  /** data da edição à venda (AAAA-MM-DD, horário de Manaus) */
  data: string;
  diaSemana: string;
  abertura: string;
  local: string;
  endereco: string;
  cidade: string;
  recorrencia?: string;
  lineup: { grupo: string; nomes: string[] }[];
  capacidade: number;
  reservaMinutos: number;
  vendasAbertas: boolean;
  /** nome da série no Financeiro: liga sozinho à edição com a mesma data */
  serieFinanceiro?: string;
  produtos: ProdutoTicket[];
  cor: string;
  sobreCor: string;
  hero: { desktop: string; desktopPequeno: string; celular: string; celularPequeno: string; alt: string };
  og: string;
};

export const EVENTOS_TICKETS: Record<string, EventoTicket> = {
  // Varandinha na Nexus House: estreia domingo 06/12/2026, a partir das 17h, e depois todo domingo (Humberto, 28/11).
  varandinha: {
    slug: 'varandinha',
    nome: 'Varandinha',
    data: '2026-12-06',
    diaSemana: 'Domingo',
    abertura: 'a partir das 17h',
    local: 'Nexus House',
    endereco: 'R. Monsenhor Coutinho, 246 – Centro',
    cidade: 'Manaus',
    recorrencia: 'Todo domingo na Nexus House',
    lineup: [
      { grupo: 'Sertanejo', nomes: ['Jyou Guerra', 'Ricardo Mendes'] },
      { grupo: 'After', nomes: ['DJ Deshawn', 'DJ Meireles'] },
    ],
    capacidade: 400,
    reservaMinutos: 15,
    vendasAbertas: true,
    serieFinanceiro: 'Varandinha',
    produtos: [
      { id: 'ingresso', nome: 'Ingresso individual', descricao: 'Entrada para 1 pessoa', preco: 5000, pessoas: 1, reserva50: true, maxPorPedido: 10 },
      { id: 'mesa4', nome: 'Mesa para 4 pessoas', descricao: 'Mesa para 4 pessoas + 1ª sessão de narguilé inclusa', preco: 35000, pessoas: 4, reserva50: true, maxPorPedido: 3 },
    ],
    cor: '#E58A4C',
    sobreCor: '#1A0F07',
    hero: {
      desktop: '/eventos/varandinha/checkout/hero-desktop-2400.webp',
      desktopPequeno: '/eventos/varandinha/checkout/hero-desktop-1440.webp',
      celular: '/eventos/varandinha/checkout/hero-celular-1080.webp',
      celularPequeno: '/eventos/varandinha/checkout/hero-celular-720.webp',
      alt: 'Varandinha, todo domingo na Nexus House. Domingo, 06 de dezembro: Ricardo Mendes e Jyou Guerra no sertanejo; after com DJ Deshawn e DJ Meireles.',
    },
    og: '/eventos/varandinha/checkout/og.jpg',
  },
};

export const SLUGS_TICKETS = Object.keys(EVENTOS_TICKETS);
export const eventoTicket = (slug: string): EventoTicket | undefined => EVENTOS_TICKETS[slug];

/** Venda aberta até o fim do dia do evento (horário de Manaus). */
export function vendaAberta(e: EventoTicket, agora = new Date()): boolean {
  if (!e.vendasAbertas) return false;
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(agora);
  return hoje <= e.data;
}

/** Parte cobrada agora numa reserva de 50% (arredonda para cima; o resto é pago na porta). */
export const metadeAgora = (subtotal: number) => Math.ceil(subtotal / 2);
