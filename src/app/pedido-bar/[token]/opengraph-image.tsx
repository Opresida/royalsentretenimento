// OG própria do link do pedido do bar (nome do evento, sem números nem fornecedor).
import { porToken } from '@/lib/financeiro/bar-dados';
import { OG_TAMANHO, ogFinanceiro } from '@/lib/financeiro/og';

export const alt = 'Pedido de bebidas em consignação · Royals Entretenimento';
export const size = OG_TAMANHO;
export const contentType = 'image/png';

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const p = await porToken((await params).token);
  return ogFinanceiro({
    selo: 'Pedido de bebidas',
    titulo: p?.doc?.evento.nome ?? 'Royals',
    linha: 'Pedido em consignação com assinatura eletrônica · Royals Entretenimento',
  });
}
