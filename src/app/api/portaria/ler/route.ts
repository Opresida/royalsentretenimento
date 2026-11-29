// POST /api/portaria/ler · leitura na portaria (QR ou código digitado) e ações (+1, todos, saldo recebido, desfazer).
// Só com a sessão da portaria. Limite de leituras por aparelho. O banco garante que ninguém entra duas vezes.
import { NextResponse, type NextRequest } from 'next/server';
import { agir, COOKIE_PORTARIA, ler, lerSessaoPortaria, limite } from '@/lib/tickets/portaria';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const sessao = lerSessaoPortaria(req.cookies.get(COOKIE_PORTARIA)?.value);
  if (!sessao) return NextResponse.json({ erro: 'Sessão da portaria expirada. Entre de novo.' }, { status: 401 });
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '-';
  if (limite(`ler:${sessao.dispositivo}:${ip}`, 120, 60000)) return NextResponse.json({ erro: 'Muitas leituras seguidas. Espere alguns segundos.' }, { status: 429 });
  let corpo: { texto?: string; acao?: string; quantos?: number };
  try { corpo = await req.json(); } catch { return NextResponse.json({ erro: 'Leitura inválida.' }, { status: 400 }); }
  const texto = String(corpo.texto ?? '').slice(0, 80);
  try {
    const r = corpo.acao ? await agir(texto, corpo.acao, sessao.dispositivo, Number(corpo.quantos) || undefined) : await ler(texto, sessao.dispositivo);
    return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[portaria]', e);
    return NextResponse.json({ erro: 'Falha ao consultar. NÃO libere: tente de novo.' }, { status: 500 });
  }
}
