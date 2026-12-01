// POST /api/promoters/cadastro · "Quero ser promoter" da página pública /promoters (fase 5 do programa).
// Grava um PEDIDO de cadastro em pr_pedidos_cadastro (ninguém vira promoter sozinho: a Royals aprova na gestão).
// Anti-spam como o do checkout: campo-isca (`site`) + limite por IP (por instância). Dados pessoais nunca vão para log.
import { NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { rodar } from '@/lib/tickets/estoque';

export const dynamic = 'force-dynamic';

// limite simples por IP: 5 envios a cada 10 minutos
const tentativas = new Map<string, number[]>();
function muitoRapido(ip: string) {
  const agora = Date.now();
  const lista = (tentativas.get(ip) ?? []).filter((t) => agora - t < 10 * 60000);
  lista.push(agora);
  tentativas.set(ip, lista);
  if (tentativas.size > 5000) tentativas.clear();
  return lista.length > 5;
}

const texto = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const erro = (msg: string, campo?: string, status = 400) => NextResponse.json({ ok: false, erro: msg, campo }, { status });

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  if (muitoRapido(ip)) return erro('Muitos envios seguidos. Espere alguns minutos e tente de novo.', undefined, 429);
  const d = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!d || typeof d !== 'object') return erro('Dados inválidos.');
  // campo-isca: robô preencheu → responde como se tivesse dado certo e não grava nada
  if (texto(d.site, 200)) return NextResponse.json({ ok: true });

  const nome = texto(d.nome, 80);
  const whatsapp = texto(d.whatsapp, 30).replace(/\D/g, '');
  const email = texto(d.email, 120).toLowerCase();
  const instagram = texto(d.instagram, 40).replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, '');
  const cidade = texto(d.cidade, 60);
  const tipo = d.tipo === 'recrutador' ? 'recrutador' : d.tipo === 'influencer' ? 'influencer' : '';

  if (nome.length < 3 || !/\p{L}{2,}/u.test(nome)) return erro('Escreva seu nome e sobrenome.', 'nome');
  if (whatsapp.length < 10 || whatsapp.length > 13) return erro('WhatsApp com DDD (só números).', 'whatsapp');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return erro('E-mail inválido.', 'email');
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) return erro('Instagram: só o @ do perfil (letras, números, ponto e _).', 'instagram');
  if (cidade.length < 2) return erro('Informe sua cidade.', 'cidade');
  if (!tipo) return erro('Escolha: quer ser influencer ou recrutador?', 'tipo');
  if (d.consentimento !== true) return erro('Para enviar, aceite a política de privacidade.', 'consentimento');

  try {
    // mesmo WhatsApp ou e-mail já aguardando: não duplica (responde igual, sem dizer quem é)
    const [ja] = await rodar(sql`select id from pr_pedidos_cadastro where status = 'novo' and (whatsapp = ${whatsapp} or email = ${email}) limit 1`);
    if (!ja) {
      await rodar(sql`insert into pr_pedidos_cadastro (nome, whatsapp, email, instagram, cidade, tipo_desejado, consentimento_em, status)
        values (${nome}, ${whatsapp}, ${email}, ${instagram ? `@${instagram}` : null}, ${cidade}, ${tipo}, now(), 'novo')`);
    }
    return NextResponse.json({ ok: true, repetido: Boolean(ja) });
  } catch (e) {
    console.error('[promoters] pedido de cadastro', e instanceof Error ? e.message : 'erro');
    return erro('Não deu para enviar agora. Tente de novo em instantes.', undefined, 500);
  }
}
