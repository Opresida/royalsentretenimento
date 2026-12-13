// Portaria da Royals Tickets (/portaria). Vários celulares ao mesmo tempo, sem entrada dupla:
// cada entrada é UMA instrução SQL (UPDATE condicional em tk_pedidos.entraram + registro em tk_entradas).
// Precisa de internet: a garantia contra entrada dupla está no banco (sem modo offline, de propósito).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { rodar } from './estoque';
import { lerEntrada } from './qr';
import { itensAtuais } from './itens-atuais';
import type { ItemPedido } from './pedidos';
import { seloSetor, type Setor } from '@/data/tickets';

// ——— sessão (senha única em PORTARIA_SENHA; o cookie é assinado com ela: trocar a senha derruba todo mundo) ———
export const COOKIE_PORTARIA = 'royals_portaria';
export const DURACAO_PORTARIA_S = 14 * 60 * 60; // uma noite de portaria

const senha = () => process.env.PORTARIA_SENHA?.trim() ?? '';
export const portariaConfigurada = () => senha().length >= 8;
const assinar = (t: string) => createHmac('sha256', `portaria:${senha()}`).update(t).digest('base64url');
const igual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export const senhaPortariaConfere = (tentativa: string) => portariaConfigurada() && igual(assinar(`senha:${String(tentativa).trim()}`), assinar(`senha:${senha()}`));

/** cookie: "<expira>.<aparelho em base64url>.<assinatura>" (o nome do aparelho/portão aparece no "já entrou") */
export function novaSessaoPortaria(dispositivo: string) {
  const exp = Math.floor(Date.now() / 1000) + DURACAO_PORTARIA_S;
  const disp = Buffer.from(dispositivo.slice(0, 40)).toString('base64url');
  return `${exp}.${disp}.${assinar(`${exp}.${disp}`)}`;
}

export function lerSessaoPortaria(valor: string | undefined): { dispositivo: string } | null {
  if (!valor || !portariaConfigurada()) return null;
  const [exp, disp, ass] = valor.split('.');
  if (!exp || !disp || !ass || Number(exp) < Date.now() / 1000) return null;
  if (!igual(ass, assinar(`${exp}.${disp}`))) return null;
  return { dispositivo: Buffer.from(disp, 'base64url').toString('utf8') };
}

// ——— limite de tentativas (por instância do servidor) ———
const janelas = new Map<string, number[]>();
export function limite(chave: string, max: number, janelaMs: number): boolean {
  const agora = Date.now();
  const l = (janelas.get(chave) ?? []).filter((t) => agora - t < janelaMs);
  l.push(agora);
  janelas.set(chave, l);
  if (janelas.size > 5000) janelas.clear();
  return l.length > max;
}

// ——— leitura e entrada ———
export type Situacao =
  | 'liberado' | 'ja_entrou' | 'falta_pagar' | 'invalido' | 'nao_encontrado' | 'pendente' | 'cancelado' | 'reembolsado' | 'contestado' | 'outro'
  // fase 1 dos promoters: com vários eventos no painel, o ingresso de OUTRA data não entra (ex.: o da Varandinha da semana passada)
  | 'outro_evento';

export type Resultado = {
  situacao: Situacao;
  codigo?: string;
  nome?: string;
  itens?: string;
  pessoas?: number;
  entraram?: number;
  agora?: number; // quantos entraram NESTA leitura
  naPorta?: number;
  saldoRecebido?: boolean;
  ultima?: { em: string; dispositivo: string | null } | null;
  teste?: boolean;
  viaQr?: boolean;
  setores?: { setor: Setor; texto: string; cor: string; corTexto: string }[];
  /** evento do pedido (nome e data), para a porta conferir */
  evento?: { nome: string; data: string | null };
  /** fase 2 dos promoters: convidado free da lista ("Convidado de <promoter>"), entrada sem valor */
  convidadoDe?: string;
};

type Linha = { id: number; codigo: string; status: string; nome: string; itens: ItemPedido[]; pessoas: number; entraram: number; naPorta: number; saldoRecebido: boolean; teste: boolean; evento: { nome: string; data: string | null }; convidadoDe: string | null };

/** status que entram pela porta: venda paga e convidado free aprovado (cortesia) */
const ENTRA = ['pago', 'cortesia'];

/** data de hoje em Manaus (AAAA-MM-DD), com deslocamento em dias */
function diaManaus(deslocamento = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date(Date.now() + deslocamento * 864e5));
}
/** o ingresso vale na porta no dia do evento e na madrugada seguinte (evento que vira a noite). Evento sem data = não confere. */
export const eventoDeHoje = (data: string | null) => !data || data === diaManaus(0) || data === diaManaus(-1);

async function lerPedido(codigo: string): Promise<Linha | null> {
  const [l] = await rodar(sql`select p.id, p.evento_id, p.codigo, p.status, p.nome, p.itens, p.pessoas, p.entraram, p.valor_na_porta, p.saldo_recebido_em, p.teste,
      coalesce(e.nome, e.slug) as evento_nome, e.data as evento_data, coalesce(pr.nome, cl.socio) as convidado_de
    from tk_pedidos p join tk_eventos e on e.id = p.evento_id left join pr_promoters pr on pr.id = p.convidado_de
    left join tk_cortesia_links cl on cl.id = p.cortesia_link_id where p.codigo = ${codigo}`);
  if (!l) return null;
  return {
    evento: { nome: String(l.evento_nome), data: l.evento_data ? String(l.evento_data) : null },
    id: Number(l.id), codigo: String(l.codigo), status: String(l.status), nome: String(l.nome),
    itens: await itensAtuais(Number(l.evento_id), (typeof l.itens === 'string' ? JSON.parse(l.itens) : l.itens) as ItemPedido[]), pessoas: Number(l.pessoas), entraram: Number(l.entraram),
    naPorta: Number(l.valor_na_porta), saldoRecebido: l.saldo_recebido_em != null, teste: l.teste === true || l.teste === 't',
    convidadoDe: l.status === 'cortesia' ? String(l.convidado_de ?? 'Royals') : null,
  };
}

async function ultimaEntrada(pedidoId: number) {
  const [e] = await rodar(sql`select em, dispositivo from tk_entradas where pedido_id = ${pedidoId} and tipo = 'entrada' order by id desc limit 1`);
  return e ? { em: new Date(String(e.em)).toISOString(), dispositivo: e.dispositivo ? String(e.dispositivo) : null } : null;
}

function base(p: Linha): Resultado {
  return { codigo: p.codigo, nome: p.nome, itens: p.itens.map((i) => `${i.qtd}× ${i.nome}`).join(' + '), pessoas: p.pessoas, entraram: p.entraram, naPorta: p.naPorta, saldoRecebido: p.saldoRecebido, teste: p.teste, setores: seloSetor(p.itens), evento: p.evento, situacao: 'outro', ...(p.convidadoDe ? { convidadoDe: p.convidadoDe } : {}) };
}

/** entrada atômica de n pessoas: só passa se pago, se cabe no pedido e se o saldo dos 50% já foi recebido */
export async function registrarEntrada(pedidoId: number, n: number, dispositivo: string): Promise<{ entraram: number } | null> {
  const [u] = await rodar(sql`
    with u as (
      update tk_pedidos set entraram = entraram + ${n}, atualizado_em = now()
      where id = ${pedidoId} and status in ('pago', 'cortesia') and ${n} > 0 and entraram + ${n} <= pessoas
        and (valor_na_porta = 0 or saldo_recebido_em is not null)
      returning id, entraram
    ), e as (
      insert into tk_entradas (pedido_id, tipo, pessoas, dispositivo) select id, 'entrada', ${n}, ${dispositivo} from u returning id
    )
    select entraram from u`);
  return u ? { entraram: Number(u.entraram) } : null;
}

/** saldo dos 50% recebido na porta (uma vez só, atômico) */
export async function registrarSaldo(pedidoId: number, dispositivo: string): Promise<boolean> {
  const r = await rodar(sql`
    with u as (
      update tk_pedidos set saldo_recebido_em = now(), atualizado_em = now()
      where id = ${pedidoId} and status = 'pago' and valor_na_porta > 0 and saldo_recebido_em is null
      returning id
    ), e as (
      insert into tk_entradas (pedido_id, tipo, pessoas, dispositivo) select id, 'saldo', 0, ${dispositivo} from u returning id
    )
    select id from u`);
  return r.length > 0;
}

/** desfaz entradas por engano (n pessoas), sem ficar negativo */
export async function desfazerEntrada(pedidoId: number, n: number, dispositivo: string): Promise<{ entraram: number } | null> {
  const [u] = await rodar(sql`
    with u as (
      update tk_pedidos set entraram = entraram - ${n}, atualizado_em = now()
      where id = ${pedidoId} and ${n} > 0 and entraram - ${n} >= 0
      returning id, entraram
    ), e as (
      insert into tk_entradas (pedido_id, tipo, pessoas, dispositivo) select id, 'desfeita', ${n}, ${dispositivo} from u returning id
    )
    select entraram from u`);
  return u ? { entraram: Number(u.entraram) } : null;
}

/** leitura do QR/código na portaria. Por padrão já deixa entrar 1 pessoa (o fluxo rápido da porta). */
export async function ler(texto: string, dispositivo: string, opcoes: { entrar?: number } = {}): Promise<Resultado> {
  const ent = lerEntrada(texto);
  if (!ent) return { situacao: 'invalido' };
  const p = await lerPedido(ent.codigo);
  if (!p) return { situacao: 'nao_encontrado', codigo: ent.codigo, viaQr: ent.viaQr };
  const r = { ...base(p), viaQr: ent.viaQr };
  if (p.status === 'pendente' || p.status === 'falhou' || p.status === 'expirado') return { ...r, situacao: 'pendente' };
  if (p.status === 'cancelado') return { ...r, situacao: 'cancelado' };
  if (p.status === 'reembolsado') return { ...r, situacao: 'reembolsado' };
  if (p.status === 'chargeback') return { ...r, situacao: 'contestado' };
  if (!ENTRA.includes(p.status)) return { ...r, situacao: 'outro' };
  if (!eventoDeHoje(p.evento.data)) return { ...r, situacao: 'outro_evento' };
  if (p.naPorta > 0 && !p.saldoRecebido) return { ...r, situacao: 'falta_pagar' };
  if (p.entraram >= p.pessoas) return { ...r, situacao: 'ja_entrou', ultima: await ultimaEntrada(p.id) };
  const n = Math.max(1, Math.min(opcoes.entrar ?? 1, p.pessoas - p.entraram));
  const e = await registrarEntrada(p.id, n, dispositivo);
  if (!e) {
    // outro celular foi mais rápido (ou o pedido mudou agora): relê e mostra a situação real
    const de = (await lerPedido(p.codigo)) ?? p;
    const cheio = de.entraram >= de.pessoas;
    return { ...base(de), viaQr: ent.viaQr, situacao: cheio ? 'ja_entrou' : 'outro', ultima: await ultimaEntrada(p.id) };
  }
  return { ...r, entraram: e.entraram, agora: n, situacao: 'liberado' };
}

/** ações depois da leitura: +1, todos, saldo recebido (e já entra 1), desfazer */
export async function agir(texto: string, acao: string, dispositivo: string, quantos?: number): Promise<Resultado> {
  const ent = lerEntrada(texto);
  if (!ent) return { situacao: 'invalido' };
  const p = await lerPedido(ent.codigo);
  if (!p) return { situacao: 'nao_encontrado' };
  if (acao === 'saldo') {
    if (!eventoDeHoje(p.evento.data)) return { ...base(p), situacao: 'outro_evento' };
    await registrarSaldo(p.id, dispositivo);
    const { sincronizarFinanceiro } = await import('./financeiro');
    const [ev] = await rodar(sql`select evento_id from tk_pedidos where id = ${p.id}`);
    await sincronizarFinanceiro(Number(ev.evento_id)).catch(() => {});
    return ler(texto, dispositivo, { entrar: 1 });
  }
  if (acao === 'desfazer') {
    const n = Math.max(1, Math.min(quantos ?? 1, p.entraram));
    const d = await desfazerEntrada(p.id, n, dispositivo);
    const de = (await lerPedido(p.codigo))!;
    return { ...base(de), entraram: d?.entraram ?? de.entraram, situacao: 'outro' };
  }
  if (acao === 'mais' || acao === 'todos') {
    const resta = p.pessoas - p.entraram;
    return ler(texto, dispositivo, { entrar: acao === 'todos' ? resta : 1 });
  }
  return { ...base(p), situacao: 'outro' };
}

/** placar da porta: entraram / vendidos (pedidos pagos reais) */
export async function placar(): Promise<{ entraram: number; vendidos: number }> {
  // só os eventos de hoje (e da madrugada de ontem): com vários eventos no painel, o placar é o da noite.
  // Conta quem é esperado na porta: vendidos pagos + convidados free aprovados (cortesia).
  const [l] = await rodar(sql`select coalesce(sum(p.entraram), 0) as e, coalesce(sum(p.pessoas), 0) as v
    from tk_pedidos p join tk_eventos ev on ev.id = p.evento_id
    where p.status in ('pago', 'cortesia') and not p.teste and (ev.data is null or ev.data in (${diaManaus(0)}, ${diaManaus(-1)}))`);
  return { entraram: Number(l.e), vendidos: Number(l.v) };
}
