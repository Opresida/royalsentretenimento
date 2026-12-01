// Reenvia o e-mail de confirmação COM o QR para quem pagou antes do QR existir (29/11/2026).
// Sem --enviar só lista (nome mascarado). Pedidos de teste ficam de fora.
// Precisa das MESMAS variáveis da produção: DATABASE_URL, TICKETS_SEGREDO (assina o QR), TICKETS_SMTP_*.
// Uso: pnpm exec tsx scripts/reenviar-qr.ts --antes 2026-11-29T02:00:00Z [--enviar]
import { sql } from 'drizzle-orm';
import { rodar } from '../src/lib/tickets/estoque';
import { enviarEmail, montarEmail } from '../src/lib/tickets/email';
import { payloadQr } from '../src/lib/tickets/qr';
import type { ItemPedido } from '../src/lib/tickets/pedidos';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };

async function main() {
  const antes = arg('--antes');
  if (!antes || Number.isNaN(Date.parse(antes))) throw new Error('Informe --antes <data ISO> (quando o QR foi publicado)');
  const enviar = process.argv.includes('--enviar');
  const lista = await rodar(sql`
    select p.id, p.codigo, p.nome, p.email, p.itens, p.total, p.valor_cobrado, p.valor_na_porta, p.metodo, e.slug
    from tk_pedidos p join tk_eventos e on e.id = p.evento_id
    where p.status = 'pago' and not p.teste and p.pago_em < ${antes}`);
  console.log(`${lista.length} pedido(s) pago(s) antes de ${antes}`);
  const base = process.env.NEXT_PUBLIC_SITE_URL || 'https://royalsentretenimento.com';
  for (const p of lista) {
    const codigo = String(p.codigo);
    console.log(`- ${codigo} · ${String(p.nome).split(' ')[0]} ***`);
    if (!enviar) continue;
    const msg = await montarEmail({ nome: String(p.nome), codigo, itens: (typeof p.itens === 'string' ? JSON.parse(p.itens) : p.itens) as ItemPedido[], valorCobrado: Number(p.valor_cobrado),
      valorNaPorta: Number(p.valor_na_porta), total: Number(p.total), metodo: String(p.metodo), link: `${base}/${p.slug}/pedido/${codigo}`, slug: String(p.slug) });
    await enviarEmail(String(p.email), { ...msg, assunto: `Seu QR de entrada · ${msg.assunto}`, qr: payloadQr(codigo) });
    console.log('  enviado');
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
