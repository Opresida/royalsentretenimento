// Programa de promoters (ROYALS CLUB), fase 1: código do link, convite de primeiro acesso e o promoter que trouxe a venda.
// Só 2 níveis: recrutador → influencer. Dados pessoais (WhatsApp, e-mail, Pix) nunca vão para log.
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/db';

const { prPromoters } = schema;

export const COOKIE_CONVITE = 'royals_convite';
export const DIAS_CONVITE = 7; // o link vale por 7 dias; vale o ÚLTIMO link clicado
export const TIPOS = { recrutador: 'Recrutador', influencer: 'Influencer' } as const;
export const STATUS = { ativo: 'Ativo', pausado: 'Pausado', desligado: 'Desligado' } as const;
export type TipoPromoter = keyof typeof TIPOS;
export type StatusPromoter = keyof typeof STATUS;

/** código do link: maiúsculas, números, 3 a 20 caracteres (BIA27, LEO, NANDA) */
export function normalizarCodigo(bruto: unknown): string | null {
  const c = String(bruto ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{3,20}$/.test(c) ? c : null;
}

export type Convite = { promoterId: number; recrutadorId: number | null; codigo: string; nome: string; tipo: TipoPromoter };

/** promoter ATIVO dono do código. Código inválido, desconhecido, pausado ou desligado = null (a compra segue sem convite). */
export async function promoterDoCodigo(bruto: unknown): Promise<Convite | null> {
  const codigo = normalizarCodigo(bruto);
  if (!codigo) return null;
  const db = await getDb();
  const [p] = await db.select().from(prPromoters).where(eq(prPromoters.codigo, codigo)).limit(1);
  if (!p || p.status !== 'ativo') return null;
  const tipo = (p.tipo === 'recrutador' ? 'recrutador' : 'influencer') as TipoPromoter;
  // recrutador: a venda é dele mesmo e conta para a equipe dele; influencer: a equipe é a do recrutador de AGORA
  return { promoterId: p.id, recrutadorId: tipo === 'recrutador' ? p.id : p.recrutadorId, codigo, nome: p.nome, tipo };
}

/** nome para a faixa do checkout: "Bia Santos" (nome completo é o que o promoter escolheu mostrar; sem outros dados) */
export const nomeNaFaixa = (c: Convite) => c.nome.trim().replace(/\s+/g, ' ');
