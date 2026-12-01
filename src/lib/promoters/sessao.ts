// Sessão do PROMOTER (painel /painel/promoters), separada da do admin. Funções puras: usadas pelo proxy e pelo auth.
// Token: "p1.<id>.<expira>.<versão>.<hmac>". O HMAC leva o prefixo "promoter|": um token de promoter nunca passa como
// token do admin (que tem 3 partes e outro conteúdo assinado) e vice-versa.
// <versão> = 10 caracteres derivados do hash da senha: trocar/redefinir a senha derruba as sessões abertas.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const COOKIE_PROMOTER = 'royals_pr';
export const CAMINHO_COOKIE = '/painel/promoters';
export const DURACAO_PROMOTER_S = 60 * 60 * 24 * 14; // 14 dias

function segredo(): string {
  const s = process.env.FIN_SESSAO_SEGREDO?.trim();
  if (s) return s;
  if (process.env.NODE_ENV === 'production') throw new Error('FIN_SESSAO_SEGREDO não definida');
  return 'segredo-local-de-desenvolvimento-royals';
}

const assinar = (valor: string) => createHmac('sha256', segredo()).update(`promoter|${valor}`).digest('base64url');

/** versão da sessão a partir do hash da senha guardado (sem senha = "0") */
export const versaoSessao = (senhaHash: string | null | undefined) =>
  senhaHash ? createHmac('sha256', segredo()).update(`promoter-versao|${senhaHash}`).digest('base64url').slice(0, 10) : '0';

export function criarTokenPromoter(id: number, versao: string): string {
  const corpo = `p1.${id}.${Math.floor(Date.now() / 1000) + DURACAO_PROMOTER_S}.${versao}`;
  return `${corpo}.${assinar(corpo)}`;
}

export function lerTokenPromoter(token: string | undefined): { id: number; versao: string } | null {
  if (!token) return null;
  const partes = token.split('.');
  if (partes.length !== 5 || partes[0] !== 'p1') return null;
  const a = Buffer.from(assinar(partes.slice(0, 4).join('.')));
  const b = Buffer.from(partes[4]);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(partes[2]) < Date.now() / 1000) return null;
  const id = Number(partes[1]);
  return Number.isInteger(id) && id > 0 ? { id, versao: partes[3] } : null;
}
