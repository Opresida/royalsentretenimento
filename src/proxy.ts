// Portão do /painel (Financeiro, Eventos, Promoters, Portaria): sem sessão válida do admin, nada da área interna é
// renderizado (vai para o login). As páginas, rotas e Server Actions conferem o admin de novo no banco (exigirAdmin):
// isto é só a primeira barreira. O /financeiro antigo redireciona para /painel/financeiro (next.config.ts).
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, lerToken } from '@/lib/financeiro/sessao';

// livres: login, primeiro acesso do admin, OG e o convite do promoter (ele cria a senha dele; não é admin)
const LIVRES = [/^\/painel\/entrar\/?$/, /^\/painel\/convite\//, /^\/painel\/opengraph-image/, /^\/painel\/promoters\/convite\//, /^\/painel\/promoters\/senha-criada\/?$/];
// arquivos e respostas de dados: sem sessão, 401 (não faz sentido redirecionar para o login)
const SO_401 = [/^\/painel\/financeiro\/comprovante\//, /^\/painel\/financeiro\/eventos\/\d+\/ingressos-csv/];

export function proxy(req: NextRequest) {
  const caminho = req.nextUrl.pathname;
  if (LIVRES.some((r) => r.test(caminho))) return NextResponse.next();
  if (lerToken(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (SO_401.some((r) => r.test(caminho))) return new NextResponse('Não autorizado', { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = '/painel/entrar';
  url.search = '';
  return NextResponse.redirect(url);
}

export const config = { matcher: ['/painel', '/painel/:caminho*'] };
