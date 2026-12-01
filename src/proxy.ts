// Portão do /painel (Financeiro, Eventos, Promoters, Portaria): sem sessão válida do admin, nada da área interna é
// renderizado (vai para o login). As páginas, rotas e Server Actions conferem o admin de novo no banco (exigirAdmin):
// isto é só a primeira barreira. O /financeiro antigo redireciona para /painel/financeiro (next.config.ts).
// Fase 2 dos promoters: a ÁREA DO PROMOTER (/painel/promoters, menos a /gestao do admin) usa OUTRA sessão (royals_pr).
// A sessão do promoter não abre nenhuma rota do admin, e a do admin não abre o painel do promoter.
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, lerToken } from '@/lib/financeiro/sessao';
import { COOKIE_PROMOTER, lerTokenPromoter } from '@/lib/promoters/sessao';

// livres: login, primeiro acesso do admin, OG; do promoter: convite (cria a senha), login, esqueci/redefinir a senha
// e o cadastro pelo link de convite do recrutador
const LIVRES = [
  /^\/painel\/entrar\/?$/, /^\/painel\/convite\//, /^\/painel\/opengraph-image/,
  /^\/painel\/promoters\/convite\//, /^\/painel\/promoters\/opengraph-image/, /^\/painel\/promoters\/senha-criada\/?$/,
  /^\/painel\/promoters\/entrar\/?$/, /^\/painel\/promoters\/esqueci\/?$/, /^\/painel\/promoters\/redefinir\//, /^\/painel\/promoters\/cadastro\//,
];
// área do promoter: /painel/promoters e as subpáginas, MENOS a gestão (admin)
const AREA_PROMOTER = /^\/painel\/promoters(?!\/gestao(?:\/|$))(?:\/|$)/;
// arquivos e respostas de dados: sem sessão, 401 (não faz sentido redirecionar para o login)
const SO_401 = [/^\/painel\/financeiro\/comprovante\//, /^\/painel\/financeiro\/eventos\/\d+\/(?:ingressos|promoters)-csv/];

function para(req: NextRequest, caminho: string) {
  const url = req.nextUrl.clone();
  url.pathname = caminho;
  url.search = '';
  return NextResponse.redirect(url);
}

export function proxy(req: NextRequest) {
  const caminho = req.nextUrl.pathname;
  if (LIVRES.some((r) => r.test(caminho))) return NextResponse.next();
  if (AREA_PROMOTER.test(caminho)) {
    if (lerTokenPromoter(req.cookies.get(COOKIE_PROMOTER)?.value)) return NextResponse.next();
    // o admin que abre /painel/promoters sem ser promoter vai para a gestão (como antes da fase 2)
    if (lerToken(req.cookies.get(COOKIE)?.value) && /^\/painel\/promoters\/?$/.test(caminho)) return para(req, '/painel/promoters/gestao');
    return para(req, '/painel/promoters/entrar');
  }
  if (lerToken(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (SO_401.some((r) => r.test(caminho))) return new NextResponse('Não autorizado', { status: 401 });
  return para(req, '/painel/entrar');
}

export const config = { matcher: ['/painel', '/painel/:caminho*'] };
