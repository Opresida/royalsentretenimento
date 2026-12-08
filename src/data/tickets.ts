// Royals Tickets · eventos à venda pelo site com pagamento no Asaas (pedido do Humberto em 28/11/2026).
// DESDE A FASE 1 DOS PROMOTERS (01/12/2026) os eventos são cadastrados no /painel/eventos (banco). Esta lista é só a
// RESERVA: vale enquanto o evento não estiver cadastrado no banco (src/lib/tickets/catalogo.ts). A Varandinha foi
// copiada para o banco pela migration 0007, com os mesmos ids, preços, lotação e setores.
// Rota limpa: /<slug>/checkout (só os slugs desta lista existem; nada colide com /sobre, /eventos, /financeiro…).
// Valores em CENTAVOS. O servidor calcula tudo a partir daqui: o navegador só manda produto e quantidade.
// Regra: nada inventado. Preço, produtos, lotação, data, local e line-up são os que o Humberto passou.

export type ProdutoTicket = {
  /** código do produto no pedido (itens[].produto). A Varandinha mantém "ingresso" e "mesa4". */
  id: string;
  nome: string;
  descricao: string;
  /** preço do lote atual (centavos) */
  preco: number;
  /** pessoas que o produto ocupa na lotação (mesa para 4 = 4) */
  pessoas: number;
  /** aceita "Pagar 50% agora (reserva)": o resto é pago na entrada, com o código do pedido */
  reserva50: boolean;
  /** limite técnico por pedido (contra compra em massa, Decreto 13.108/2026, art. 4º, I). Ajustável. */
  maxPorPedido: number;
  /** setor do evento (pedido do Humberto, 29/11: "saber se a pessoa é MESA ou PISTA"). Nome livre desde a fase 1 dos promoters. */
  setor: Setor;
  /** cor do selo do setor (vazio = PISTA/MESA nas cores de sempre, outros em ouro) */
  setorCor?: string | null;
};

/** setor = nome livre em maiúsculas (PISTA, MESA, FRONT, CAMAROTE…) */
export type Setor = string;
/** cor de cada setor conhecido (selo no checkout, no pedido, no e-mail, no QR e na portaria) */
export const SETORES: Record<string, { cor: string; texto: string; rotulo: string }> = {
  PISTA: { cor: '#F28C28', texto: '#140A00', rotulo: 'Pista' },
  MESA: { cor: '#1F4FA3', texto: '#FFFFFF', rotulo: 'Mesa' },
};
/** texto legível sobre a cor do selo (preto ou branco, pelo brilho da cor) */
function textoSobre(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#050505';
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.55 ? '#140A00' : '#FFFFFF';
}
/** cor do selo de um setor: a cor cadastrada no setor, senão a dos setores conhecidos, senão o ouro da Royals */
export function corSetor(setor: string, cor?: string | null): { cor: string; texto: string } {
  if (cor && /^#[0-9a-f]{6}$/i.test(cor)) return { cor, texto: textoSobre(cor) };
  const k = SETORES[setor.toUpperCase()];
  return k ? { cor: k.cor, texto: k.texto } : { cor: '#BB9E38', texto: '#050505' };
}
type ItemComSetor = { produto: string; setor?: string | null; setorCor?: string | null };
/** setor do item do pedido. Pedidos da fase 1 em diante guardam o setor; os antigos (Varandinha até 01/12) vão pelo id
 *  do produto ("mesa…" = MESA, o resto = PISTA), que vale também para quem guardou o nome "Ingresso individual". */
export const setorDe = (item: string | ItemComSetor): Setor =>
  typeof item === 'string' ? (item.startsWith('mesa') ? 'MESA' : 'PISTA') : (item.setor || (item.produto.startsWith('mesa') ? 'MESA' : 'PISTA'));
/** selo curto: "PISTA" · "MESA (4 pessoas)" · "MESA ×2 (8 pessoas)" · "CAMAROTE (10 pessoas)" */
export function seloSetor(itens: (ItemComSetor & { qtd: number; pessoas: number })[]): { setor: Setor; texto: string; cor: string; corTexto: string }[] {
  const por = new Map<Setor, { qtd: number; pessoas: number; cor?: string | null }>();
  for (const i of itens) { const s = setorDe(i); const a = por.get(s) ?? { qtd: 0, pessoas: 0, cor: i.setorCor }; por.set(s, { qtd: a.qtd + i.qtd, pessoas: a.pessoas + i.pessoas, cor: a.cor ?? i.setorCor }); }
  return [...por.entries()].map(([setor, v]) => {
    const c = corSetor(setor, v.cor);
    return { setor, cor: c.cor, corTexto: c.texto, texto: `${setor}${v.qtd > 1 ? ` ×${v.qtd}` : ''}${v.pessoas > v.qtd ? ` (${v.pessoas} pessoas)` : ''}` };
  });
}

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
  hero?: { desktop: string; desktopPequeno: string; celular: string; celularPequeno: string; alt: string } | null;
  og?: string | null;
};

export const EVENTOS_TICKETS: Record<string, EventoTicket> = {
  // Varandinha na Nexus Lounge: estreia domingo 06/12/2026, a partir das 17h, e depois todo domingo (Humberto, 28/11).
  varandinha: {
    slug: 'varandinha',
    nome: 'Varandinha',
    data: '2026-12-06',
    diaSemana: 'Domingo',
    abertura: 'a partir das 17h',
    local: 'Nexus Lounge',
    endereco: 'R. Monsenhor Coutinho, 246 – Centro',
    cidade: 'Manaus',
    recorrencia: 'Todo domingo na Nexus Lounge',
    lineup: [
      { grupo: 'Sertanejo', nomes: ['Jyou Guerra', 'Ricardo Mendes'] },
      { grupo: 'After', nomes: ['DJ Deshawn', 'DJ Meireles'] },
    ],
    capacidade: 400,
    reservaMinutos: 15,
    vendasAbertas: true,
    serieFinanceiro: 'Varandinha',
    produtos: [
      { id: 'ingresso', setor: 'PISTA', nome: 'Pista · ingresso individual', descricao: 'Entrada para 1 pessoa, área da pista', preco: 5000, pessoas: 1, reserva50: true, maxPorPedido: 10 },
      { id: 'mesa4', setor: 'MESA', nome: 'Mesa para 4 pessoas', descricao: 'Mesa para 4 pessoas + 1ª sessão de narguilé inclusa', preco: 35000, pessoas: 4, reserva50: true, maxPorPedido: 3 },
    ],
    cor: '#E58A4C',
    sobreCor: '#1A0F07',
    hero: {
      desktop: '/eventos/varandinha/checkout/hero-desktop-2400.webp',
      desktopPequeno: '/eventos/varandinha/checkout/hero-desktop-1440.webp',
      celular: '/eventos/varandinha/checkout/hero-celular-1080.webp',
      celularPequeno: '/eventos/varandinha/checkout/hero-celular-720.webp',
      alt: 'Varandinha, todo domingo na Nexus Lounge. Domingo, 06 de dezembro: Ricardo Mendes e Jyou Guerra no sertanejo; after com DJ Deshawn e DJ Meireles.',
    },
    og: '/eventos/varandinha/checkout/og.jpg',
  },
};

/** Arte do topo do checkout e imagem de compartilhamento dos eventos do BANCO (/painel/eventos ainda não tem campo de
 *  arte): vale quando o evento cadastrado está sem hero/og. Fonte das peças: pecas/hero-<evento>/ (render.mjs). */
export const ARTES_CHECKOUT: Record<string, { hero: NonNullable<EventoTicket['hero']>; og: string }> = {
  // Varandinha 2ª edição, domingo 13/12/2026 (Humberto, Telegram 8712/8715/8726): Andrew Aguiar + Jyou Guerra, after DJ Deshawn.
  'varandinha-13-12': {
    hero: {
      desktop: '/eventos/varandinha-13-12/checkout/hero-desktop-2400.webp',
      desktopPequeno: '/eventos/varandinha-13-12/checkout/hero-desktop-1440.webp',
      celular: '/eventos/varandinha-13-12/checkout/hero-celular-1080.webp',
      celularPequeno: '/eventos/varandinha-13-12/checkout/hero-celular-720.webp',
      alt: 'Varandinha, todo domingo na Nexus Lounge. Domingo, 13 de dezembro: Andrew Aguiar e Jyou Guerra no sertanejo; after com DJ Deshawn.',
    },
    og: '/eventos/varandinha-13-12/checkout/og.jpg',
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
