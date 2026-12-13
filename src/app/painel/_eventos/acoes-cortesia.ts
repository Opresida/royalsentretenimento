'use server';
// Links de cortesia dos sócios no /painel/eventos (aba Cortesias). Toda ação confere o admin no banco (exigirAdmin).
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { getDb, schema } from '@/db';
import { exigirAdmin } from '@/lib/financeiro/auth';
import { cancelarCortesia, criarLink, salvarLink } from '@/lib/tickets/cortesias';
import type { Estado } from './acoes';

const { tkEventos, tkCortesiaLinks, finHistorico } = schema;
const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const limiteDe = (v: string) => { if (!v) return null; const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 5000 ? n : NaN; };

async function registrar(adminId: number, acao: string, detalhe: unknown) {
  const db = await getDb();
  await db.insert(finHistorico).values({ eventoId: null, adminId, acao, detalhe: detalhe as never });
}

export async function novoLinkCortesia(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const eventoId = Number(txt(f, 'eventoId'));
  const socio = txt(f, 'socio').replace(/\s+/g, ' ').slice(0, 60);
  const limite = limiteDe(txt(f, 'limite'));
  const modo = txt(f, 'modo') === 'gerador' ? 'gerador' : 'link';
  if (socio.length < 2) return { erro: 'Escreva o nome de quem vai compartilhar o link.' };
  if (Number.isNaN(limite)) return { erro: 'Teto: um número de 1 a 5000, ou vazio para sem teto.' };
  const db = await getDb();
  const [ev] = await db.select({ id: tkEventos.id, setor: tkEventos.setorConvidadosId }).from(tkEventos).where(eq(tkEventos.id, eventoId)).limit(1);
  if (!ev) return { erro: 'Evento não encontrado.' };
  const l = await criarLink(eventoId, socio, limite, modo);
  await registrar(admin.id, 'tk_cortesia_link_criado', { eventoId, linkId: l.id, socio, limite, modo });
  revalidatePath(`/painel/eventos/${eventoId}`);
  const oque = modo === 'gerador' ? `Gerador de ${socio} criado. Mande o link só para ${socio}.` : `Link de ${socio} criado.`;
  return { ok: `${oque}${ev.setor ? '' : ' Defina o setor dos convidados (aba Programa de promoters) para o link funcionar.'}` };
}

export async function salvarLinkCortesia(_: Estado, f: FormData): Promise<Estado> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const socio = txt(f, 'socio').replace(/\s+/g, ' ').slice(0, 60);
  const limite = limiteDe(txt(f, 'limite'));
  const ativo = f.get('ativo') === 'on';
  if (socio.length < 2) return { erro: 'Escreva o nome do sócio.' };
  if (Number.isNaN(limite)) return { erro: 'Teto: um número de 1 a 5000, ou vazio para sem teto.' };
  const db = await getDb();
  const [l] = await db.select({ eventoId: tkCortesiaLinks.eventoId }).from(tkCortesiaLinks).where(eq(tkCortesiaLinks.id, id)).limit(1);
  if (!l) return { erro: 'Link não encontrado.' };
  await salvarLink(id, { socio, limite, ativo });
  await registrar(admin.id, 'tk_cortesia_link_salvo', { id, socio, limite, ativo });
  revalidatePath(`/painel/eventos/${l.eventoId}`);
  return { ok: ativo ? 'Link salvo e ligado.' : 'Link salvo e DESLIGADO: quem abrir não consegue mais pegar cortesia.' };
}

export async function cancelarCortesiaAcao(f: FormData) {
  const admin = await exigirAdmin();
  const pedidoId = Number(txt(f, 'pedidoId'));
  const eventoId = Number(txt(f, 'eventoId'));
  if (await cancelarCortesia(pedidoId)) await registrar(admin.id, 'tk_cortesia_cancelada', { pedidoId });
  revalidatePath(`/painel/eventos/${eventoId}`);
}
