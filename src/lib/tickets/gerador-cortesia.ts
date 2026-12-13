// Gerador de cortesias do sócio (12/12/2026, pedido do Humberto para a Varandinha 13/12): Renan e Ricardo geram, no
// próprio celular, a cortesia NÃO nominal com QR e mandam no WhatsApp para quem quiserem.
// - O gerador é um tk_cortesia_links com modo 'gerador' (um por sócio e por evento), aberto em /cortesia/gerar/<token>.
//   Token de 192 bits, só o sócio tem. O link nominal (/cortesia/<token>) não abre um gerador e vice-versa.
// - Cada clique em "Gerar cortesia" cria um pedido 'cortesia' (modalidade 'cortesia', valor 0, 1 pessoa) no setor dos
//   convidados, creditado ao sócio igual aos links nominais (cortesia_link_id + item "Cortesia - <sócio>"): aparece no
//   quadro Cortesias do Financeiro, fora da lotação de venda, da receita, de venda e de comissão.
// - Titular "Cortesia <sócio>", sem e-mail (fica fora da regra de 1 por e-mail). "Para quem" é só anotação do sócio
//   (tk_pedidos.cortesia_para): nunca aparece no ingresso.
// - Teto opcional do link: `usados` sobe na MESMA instrução que confere o teto (dois cliques ao mesmo tempo não passam).
//   No máximo POR_LINK_10MIN cortesias por gerador em 10 minutos. Só vale até o dia do evento (Manaus).
// - O convidado abre /ingresso/<token do ingresso> (qr.ts: tokenIngresso), que mostra o QR RT1 de sempre: vale na portaria.
// - O sócio pode cancelar uma cortesia dele que ainda não entrou: o QR deixa de valer e a vaga volta para o teto.
import { and, eq, sql } from 'drizzle-orm';
import { getDb, schema } from '@/db';
import { carregarEvento, type EventoVenda } from './catalogo';
import { codigoExibido, novoCodigo } from './codigo';
import { hojeManaus, linkIngresso, unico, type Situacao } from './cortesias';
import { rodar } from './estoque';
import { itensAtuais } from './itens-atuais';
import { lerTokenIngresso, tokenIngresso } from './qr';

const { tkCortesiaLinks, tkEventos, tkSetores, tkPedidos } = schema;

export const POR_LINK_10MIN = 40; // cortesias por gerador em 10 minutos (freio se o link vazar)
const TOKEN_GERADOR = /^[A-Za-z0-9_-]{32}$/;

type Link = typeof tkCortesiaLinks.$inferSelect;

async function linkDoGerador(token: string): Promise<Link | null> {
  if (!TOKEN_GERADOR.test(String(token ?? ''))) return null;
  const db = await getDb();
  const [l] = await db.select().from(tkCortesiaLinks).where(and(eq(tkCortesiaLinks.token, token), eq(tkCortesiaLinks.modo, 'gerador'))).limit(1);
  return l ?? null;
}

export type CortesiaGerada = { id: number; codigo: string; codigoExibido: string; para: string | null; criadoEm: string; situacao: 'valida' | 'entrou' | 'cancelada'; url: string };
export type Gerador = {
  socio: string; situacao: Situacao; evento: EventoVenda; limite: number | null; usados: number; restam: number | null; cortesias: CortesiaGerada[];
};

/** a página do gerador: evento, sócio, contagem e as cortesias DESTE gerador (nada de outros links nem de outros eventos) */
export async function lerGerador(token: string): Promise<Gerador | null> {
  const l = await linkDoGerador(token);
  if (!l) return null;
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, l.eventoId)).limit(1);
  const e = ev ? await carregarEvento(ev.slug) : undefined;
  if (!ev || !e) return null;
  const situacao: Situacao = !l.ativo ? 'desligado'
    : (ev.data && ev.data < hojeManaus()) ? 'encerrado'
      : (l.limite != null && l.usados >= l.limite) ? 'esgotado'
        : !ev.setorConvidadosId ? 'sem-setor' : 'ok';
  const pedidos = await rodar(sql`select id, codigo, cortesia_para, criado_em, status, entraram from tk_pedidos
    where cortesia_link_id = ${l.id} and evento_id = ${l.eventoId} order by id desc limit 500`);
  return {
    socio: l.socio, situacao, evento: e, limite: l.limite, usados: l.usados, restam: l.limite == null ? null : Math.max(l.limite - l.usados, 0),
    cortesias: pedidos.map((p) => ({
      id: Number(p.id), codigo: String(p.codigo), codigoExibido: codigoExibido(String(p.codigo)), para: p.cortesia_para ? String(p.cortesia_para) : null,
      criadoEm: new Date(String(p.criado_em)).toISOString(),
      situacao: p.status !== 'cortesia' ? 'cancelada' : Number(p.entraram) > 0 ? 'entrou' : 'valida',
      url: linkIngresso(String(p.codigo)),
    })),
  };
}

export type Geracao = { erro?: string; ok?: { codigo: string; codigoExibido: string; para: string | null; url: string; tokenIngresso: string } };

/** o sócio clicou em "Gerar cortesia": cria na hora o pedido cortesia NÃO nominal (sem e-mail) */
export async function gerarCortesia(token: string, paraBruto: string, ip: string | null): Promise<Geracao> {
  const para = String(paraBruto ?? '').trim().replace(/\s+/g, ' ').slice(0, 60) || null;
  const l = await linkDoGerador(token);
  if (!l) return { erro: 'Gerador de cortesias inválido.' };
  const db = await getDb();
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, l.eventoId)).limit(1);
  if (!ev) return { erro: 'Evento não encontrado.' };
  if (!l.ativo) return { erro: 'Este gerador foi desligado pela Royals.' };
  if (ev.data && ev.data < hojeManaus()) return { erro: 'Este evento já aconteceu. O gerador não vale mais.' };
  if (!ev.setorConvidadosId) return { erro: 'As cortesias deste evento ainda não foram abertas (falta o setor dos convidados no painel).' };
  const [setor] = await db.select().from(tkSetores).where(and(eq(tkSetores.id, ev.setorConvidadosId), eq(tkSetores.eventoId, ev.id))).limit(1);
  if (!setor) return { erro: 'As cortesias deste evento ainda não foram abertas (falta o setor dos convidados no painel).' };

  const [n] = await rodar(sql`select count(*)::int as n from tk_pedidos where cortesia_link_id = ${l.id} and criado_em > now() - interval '10 minutes'`);
  if (Number(n?.n ?? 0) >= POR_LINK_10MIN) return { erro: 'Muitas cortesias seguidas. Espere alguns minutos e tente de novo.' };

  // reserva a vaga (teto opcional) na mesma instrução que confere o teto
  const [vaga] = await rodar(sql`update tk_cortesia_links set usados = usados + 1, atualizado_em = now()
    where id = ${l.id} and modo = 'gerador' and ativo and (limite is null or usados < limite) returning id`);
  if (!vaga) return { erro: 'As cortesias deste gerador acabaram (chegou no teto).' };
  const devolver = () => rodar(sql`update tk_cortesia_links set usados = greatest(usados - 1, 0), atualizado_em = now() where id = ${l.id}`);

  const item = { produto: 'cortesia-socio', nome: `Cortesia - ${l.socio}`, qtd: 1, preco: 0, pessoas: 1, subtotal: 0, cobrado: 0, naPorta: 0, setor: setor.nome.toUpperCase(), setorId: setor.id, setorCor: setor.cor ?? null };
  let codigo: string | null = null;
  try {
    for (let t = 0; t < 4 && !codigo; t++) {
      const c = novoCodigo();
      try {
        await rodar(sql`
          insert into tk_pedidos (codigo, evento_id, status, itens, pessoas, modalidade, metodo, total, valor_cobrado, valor_na_porta,
                                  nome, cpf, email, telefone, expira_em, aceite_em, pago_em, teste, ip, cortesia_link_id, cortesia_para)
          values (${c}, ${ev.id}, 'cortesia', ${JSON.stringify([item])}::jsonb, 1, 'cortesia', 'cortesia', 0, 0, 0,
                  ${`Cortesia ${l.socio}`}, '', '', '', now(), now(), now(), false, ${ip}, ${l.id}::int, ${para})`);
        codigo = c;
      } catch (e) {
        if (!unico(e, 'tk_pedidos_codigo')) throw e; // código repetido (raríssimo): sorteia outro
      }
    }
    if (!codigo) throw new Error('não gerou o código da cortesia');
  } catch (e) {
    await devolver();
    throw e;
  }
  return { ok: { codigo, codigoExibido: codigoExibido(codigo), para, url: linkIngresso(codigo), tokenIngresso: tokenIngresso(codigo) } };
}

/** o sócio cancela uma cortesia DELE que ainda não entrou: o QR deixa de valer e a vaga volta para o teto (uma instrução) */
export async function cancelarDoGerador(token: string, pedidoId: number): Promise<boolean> {
  const l = await linkDoGerador(token);
  if (!l || !Number.isInteger(pedidoId) || pedidoId <= 0) return false;
  const r = await rodar(sql`
    with u as (
      update tk_pedidos set status = 'cancelado', atualizado_em = now()
      where id = ${pedidoId} and cortesia_link_id = ${l.id} and status = 'cortesia' and entraram = 0
      returning id
    )
    update tk_cortesia_links set usados = greatest(usados - 1, 0), atualizado_em = now()
    where id = ${l.id} and exists (select 1 from u) returning id`);
  return r.length > 0;
}

// ——— página pública do ingresso (/ingresso/<token>) ———

export type IngressoPublico = {
  codigo: string; codigoExibido: string; situacao: 'valida' | 'entrou' | 'cancelada' | 'encerrado'; socio: string;
  setor: string; setorCor: string | null; evento: EventoVenda; tokenIngresso: string;
};

/** só cortesias dos sócios (links e geradores). Sem dado pessoal: nem titular, nem "para quem", nem e-mail. */
export async function ingressoPublico(token: string): Promise<IngressoPublico | null> {
  const codigo = lerTokenIngresso(token);
  if (!codigo) return null;
  const db = await getDb();
  const [p] = await db.select().from(tkPedidos).where(eq(tkPedidos.codigo, codigo)).limit(1);
  if (!p || !p.cortesiaLinkId) return null;
  const [l] = await db.select().from(tkCortesiaLinks).where(eq(tkCortesiaLinks.id, p.cortesiaLinkId)).limit(1);
  const [ev] = await db.select().from(tkEventos).where(eq(tkEventos.id, p.eventoId)).limit(1);
  const e = ev ? await carregarEvento(ev.slug) : undefined;
  if (!l || !ev || !e) return null;
  const item = (await itensAtuais(p.eventoId, p.itens as { setor?: string; setorId?: number | null; setorCor?: string | null }[]))[0] ?? {};
  // o ingresso vale no dia do evento e na madrugada seguinte (igual à portaria)
  const ontem = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date(Date.now() - 864e5));
  const situacao = p.status !== 'cortesia' ? 'cancelada' : p.entraram > 0 ? 'entrou' : (ev.data && ev.data < ontem) ? 'encerrado' : 'valida';
  return { codigo, codigoExibido: codigoExibido(codigo), situacao, socio: l.socio, setor: item.setor ?? 'CORTESIA', setorCor: item.setorCor ?? null, evento: e, tokenIngresso: tokenIngresso(codigo) };
}
