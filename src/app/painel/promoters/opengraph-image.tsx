// OG própria do Royals Club (pedido do Humberto, 01/12/2026): o link de convite do influencer/recrutador saía no WhatsApp
// com a imagem do FINANCEIRO (herdada de /painel). Vale para todas as telas do promoter (convite, entrar, cadastro pela equipe).
// Nunca leva nome nem código: a prévia aparece para qualquer um da conversa.
import { OG_TAMANHO, ogFinanceiro } from '@/lib/financeiro/og';

export const alt = 'Royals Club · painel do promoter';
export const size = OG_TAMANHO;
export const contentType = 'image/png';

export default async function Image() {
  return ogFinanceiro({ selo: 'Royals Club · Promoters', titulo: 'Seu acesso ao Royals Club', linha: 'Crie sua senha e acompanhe seu link, vendas e ranking' });
}
