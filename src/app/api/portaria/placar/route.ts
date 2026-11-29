// GET /api/portaria/placar · quantos já entraram de quantos vendidos (só com a sessão da portaria)
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE_PORTARIA, lerSessaoPortaria, placar } from '@/lib/tickets/portaria';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!lerSessaoPortaria(req.cookies.get(COOKIE_PORTARIA)?.value)) return NextResponse.json({ erro: 'sessão' }, { status: 401 });
  return NextResponse.json(await placar(), { headers: { 'Cache-Control': 'no-store' } });
}
