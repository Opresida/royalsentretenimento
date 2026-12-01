// Aviso no painel do promoter quando uma venda dele sai da comissão (reembolso ou contestação no cartão).
// Chamado pelo webhook do Asaas depois que o pedido muda de status. Um aviso por pedido/promoter/tipo (idempotente).
// O texto não leva o código do pedido (ele vale na portaria) nem dados do comprador: só o nome abreviado.
import { sql } from 'drizzle-orm';
import { rodar } from '@/lib/tickets/estoque';
import type { ItemPedido } from '@/lib/tickets/pedidos';
import { abreviarNome, quando } from './area';

export async function avisarEstorno(pedidoId: number, tipo: 'reembolso' | 'contestacao') {
  const [p] = await rodar(sql`
    select x.promoter_id, x.recrutador_id, x.nome, x.itens, x.criado_em, x.teste, coalesce(e.nome, e.slug) as evento, v.nome as vendedor
    from tk_pedidos x join tk_eventos e on e.id = x.evento_id left join pr_promoters v on v.id = x.promoter_id
    where x.id = ${pedidoId}`);
  if (!p || p.promoter_id == null || p.teste === true || p.teste === 't') return 0;
  const itens = (typeof p.itens === 'string' ? JSON.parse(p.itens) : p.itens) as ItemPedido[];
  const venda = `a venda de ${abreviarNome(String(p.nome))} (${itens.map((i) => `${i.qtd}× ${i.nome}`).join(' + ')}, ${quando(new Date(String(p.criado_em)))}, ${String(p.evento)})`;
  const verbo = tipo === 'reembolso' ? 'foi reembolsada' : 'foi contestada no cartão';
  const avisos: { id: number; texto: string }[] = [{ id: Number(p.promoter_id), texto: `${venda.charAt(0).toUpperCase()}${venda.slice(1)} ${verbo} e saiu da sua comissão.` }];
  if (p.recrutador_id != null && Number(p.recrutador_id) !== Number(p.promoter_id)) {
    avisos.push({ id: Number(p.recrutador_id), texto: `Equipe: ${venda} feita por ${abreviarNome(String(p.vendedor ?? ''))} ${verbo} e saiu do seu extra sobre a equipe.` });
  }
  let n = 0;
  for (const a of avisos) {
    const r = await rodar(sql`insert into pr_avisos (promoter_id, pedido_id, tipo, texto) values (${a.id}, ${pedidoId}, ${tipo}, ${a.texto})
      on conflict (promoter_id, pedido_id, tipo) do nothing returning id`);
    n += r.length;
  }
  return n;
}
