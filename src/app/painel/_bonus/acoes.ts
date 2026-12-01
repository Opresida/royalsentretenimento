'use server';
// Ações do bônus (/painel/bonus), fase 4 dos promoters. SÓ ADMIN: toda ação chama exigirAdmin() no topo.
// Criar/editar (só rascunho), publicar, encerrar, cancelar, prêmio entregue, lançar no Financeiro e desfazer.
import { sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { exigirAdmin, type Admin } from '@/lib/financeiro/auth';
import { lerReais } from '@/lib/financeiro/dinheiro';
import { rodar } from '@/lib/tickets/estoque';
import {
  ROTULO_CATEGORIA, TIPOS_CATEGORIA, desfazerEntrega, encerrarDesafio, lancarBonus, lerCampoData, lerDesafio, marcarEntregue,
  type Categoria, type ErroBonus,
} from '@/lib/promoters/bonus';

export type EstadoBonus = { erro?: string } | null;
const txt = (f: FormData, k: string) => String(f.get(k) ?? '').trim();

async function registrar(admin: Admin, acao: string, detalhe: Record<string, unknown>) {
  await rodar(sql`insert into fin_historico (evento_id, admin_id, acao, detalhe) values (null, ${admin.id}, ${acao}, ${JSON.stringify(detalhe)}::jsonb)`);
}
const atualizar = () => { revalidatePath('/painel/bonus', 'layout'); revalidatePath('/painel/promoters', 'layout'); };
const voltar = (id: number, tipo: 'ok' | 'erro', codigo: string) => redirect(`/painel/bonus/${id}?${tipo}=${codigo}`);

type Lido = { erro: string } | { nome: string; eventoId: number | null; inicio: Date; fim: Date; categorias: Categoria[] };

async function lerFormulario(f: FormData): Promise<Lido> {
  const nome = txt(f, 'nome').replace(/\s+/g, ' ');
  if (nome.length < 3 || nome.length > 80) return { erro: 'Dê um nome ao desafio (3 a 80 letras).' };
  const ev = txt(f, 'eventoId');
  let eventoId: number | null = null;
  if (ev) {
    eventoId = Number(ev);
    const [e] = Number.isInteger(eventoId) ? await rodar(sql`select id from tk_eventos where id = ${eventoId} and cadastrado and programa_promoters`) : [];
    if (!e) return { erro: 'Escolha um evento com o programa de promoters ligado (ou "só o período").' };
  }
  const inicio = lerCampoData(txt(f, 'inicio'));
  const fim = lerCampoData(txt(f, 'fim'));
  if (!inicio || !fim) return { erro: 'Datas inválidas: preencha o início e o fim (dia e hora).' };
  if (fim.getTime() <= inicio.getTime()) return { erro: 'O fim precisa ser depois do início.' };
  if (fim.getTime() <= Date.now()) return { erro: 'O fim do desafio já passou: escolha uma data futura.' };
  const categorias: Categoria[] = [];
  for (const tipo of TIPOS_CATEGORIA) {
    if (f.get(`cat_${tipo}`) !== 'on') continue;
    const premio = txt(f, `premio_${tipo}`).replace(/\s+/g, ' ');
    if (premio.length < 2 || premio.length > 120) return { erro: `Escreva o prêmio de "${ROTULO_CATEGORIA[tipo]}" (até 120 letras).` };
    const dTxt = txt(f, `dinheiro_${tipo}`);
    const dinheiro = dTxt ? lerReais(dTxt) : null;
    if (dTxt && (!Number.isFinite(dinheiro) || (dinheiro ?? 0) <= 0)) return { erro: `Valor em dinheiro de "${ROTULO_CATEGORIA[tipo]}" inválido (deixe vazio se o prêmio não é dinheiro).` };
    let meta: number | null = null;
    if (tipo === 'meta_equipe') {
      meta = lerReais(txt(f, 'meta'));
      if (!Number.isFinite(meta) || meta <= 0) return { erro: 'Meta da equipe: informe o valor vendido (R$) que a equipe precisa bater.' };
    }
    categorias.push({ tipo, premio, dinheiro, meta });
  }
  if (!categorias.length) return { erro: 'Marque pelo menos um "quem ganha".' };
  return { nome, eventoId, inicio, fim, categorias };
}

/** cria (rascunho) ou salva o rascunho; com acao=publicar já publica */
export async function salvarDesafio(_: EstadoBonus, f: FormData): Promise<EstadoBonus> {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id')) || null;
  const d = await lerFormulario(f);
  if ('erro' in d) return d;
  const publicar = txt(f, 'acao') === 'publicar';
  const cats = JSON.stringify(d.categorias);
  let alvo: number;
  if (id) {
    const [u] = await rodar(sql`update pr_desafios set nome = ${d.nome}, evento_id = ${d.eventoId}, inicio = ${d.inicio.toISOString()}::timestamptz, fim = ${d.fim.toISOString()}::timestamptz,
      categorias = ${cats}::jsonb, atualizado_em = now() where id = ${id} and status = 'rascunho' returning id`);
    if (!u) return { erro: 'Só rascunho pode ser editado. Desafio publicado: cancele e crie outro.' };
    alvo = id;
    await registrar(admin, 'bonus_editado', { id, nome: d.nome });
  } else {
    const [n] = await rodar(sql`insert into pr_desafios (nome, evento_id, inicio, fim, status, categorias, criado_por)
      values (${d.nome}, ${d.eventoId}, ${d.inicio.toISOString()}::timestamptz, ${d.fim.toISOString()}::timestamptz, 'rascunho', ${cats}::jsonb, ${admin.id}) returning id`);
    alvo = Number(n.id);
    await registrar(admin, 'bonus_criado', { id: alvo, nome: d.nome });
  }
  if (publicar) {
    await rodar(sql`update pr_desafios set status = 'publicado', publicado_em = now(), atualizado_em = now() where id = ${alvo} and status = 'rascunho' and fim > now()`);
    await registrar(admin, 'bonus_publicado', { id: alvo });
  }
  atualizar();
  redirect(`/painel/bonus/${alvo}?ok=${publicar ? 'publicado' : 'salvo'}`);
}

export async function publicarDesafio(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const d = await lerDesafio(id);
  if (!d) redirect('/painel/bonus');
  if (d.status !== 'rascunho') voltar(id, 'erro', 'publicar' satisfies ErroBonus);
  if (d.fim.getTime() <= Date.now()) voltar(id, 'erro', 'publicar_data' satisfies ErroBonus);
  const [u] = await rodar(sql`update pr_desafios set status = 'publicado', publicado_em = now(), atualizado_em = now() where id = ${id} and status = 'rascunho' and fim > now() returning id`);
  if (!u) voltar(id, 'erro', 'publicar' satisfies ErroBonus);
  await registrar(admin, 'bonus_publicado', { id });
  atualizar();
  voltar(id, 'ok', 'publicado');
}

export async function encerrarDesafioAcao(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const d = await lerDesafio(id);
  if (!d) redirect('/painel/bonus');
  if (f.get('confirmar') !== 'on') voltar(id, 'erro', 'confirmar' satisfies ErroBonus);
  if (d.status !== 'publicado') voltar(id, 'erro', 'encerrar' satisfies ErroBonus);
  if (d.inicio.getTime() > Date.now()) voltar(id, 'erro', 'encerrar_inicio' satisfies ErroBonus);
  if (!(await encerrarDesafio(id, admin.id))) voltar(id, 'erro', 'encerrar' satisfies ErroBonus);
  await registrar(admin, 'bonus_encerrado', { id });
  atualizar();
  voltar(id, 'ok', 'encerrado');
}

export async function cancelarDesafio(f: FormData) {
  const admin = await exigirAdmin();
  const id = Number(txt(f, 'id'));
  const d = await lerDesafio(id);
  if (!d) redirect('/painel/bonus');
  if (f.get('confirmar') !== 'on') voltar(id, 'erro', 'confirmar' satisfies ErroBonus);
  const [u] = await rodar(sql`update pr_desafios set status = 'cancelado', cancelado_em = now(), cancelado_por = ${admin.id}, atualizado_em = now()
    where id = ${id} and status in ('rascunho', 'publicado') returning id`);
  if (!u) voltar(id, 'erro', 'cancelar' satisfies ErroBonus);
  await registrar(admin, 'bonus_cancelado', { id });
  atualizar();
  voltar(id, 'ok', 'cancelado');
}

async function idsVencedor(f: FormData) {
  const vencedorId = Number(txt(f, 'vencedorId'));
  const [l] = Number.isInteger(vencedorId) ? await rodar(sql`select desafio_id from pr_desafio_vencedores where id = ${vencedorId}`) : [];
  if (!l) redirect('/painel/bonus');
  return { vencedorId, desafioId: Number(l.desafio_id) };
}

export async function entregarPremio(f: FormData) {
  const admin = await exigirAdmin();
  const { vencedorId, desafioId } = await idsVencedor(f);
  const r = await marcarEntregue(vencedorId, admin.id, f.get('lancar') === 'on');
  if (!r.ok) voltar(desafioId, 'erro', r.erro);
  await registrar(admin, 'bonus_premio_entregue', { desafioId, vencedorId, lancado: f.get('lancar') === 'on' });
  atualizar();
  voltar(desafioId, 'ok', f.get('lancar') === 'on' ? 'entregue_lancado' : 'entregue');
}

export async function lancarPremio(f: FormData) {
  const admin = await exigirAdmin();
  const { vencedorId, desafioId } = await idsVencedor(f);
  const r = await lancarBonus(vencedorId, admin.id);
  if (!r.ok) voltar(desafioId, 'erro', r.erro);
  atualizar();
  voltar(desafioId, 'ok', 'lancado');
}

export async function desfazerPremio(f: FormData) {
  const admin = await exigirAdmin();
  const { vencedorId, desafioId } = await idsVencedor(f);
  if (f.get('confirmar') !== 'on') voltar(desafioId, 'erro', 'confirmar' satisfies ErroBonus);
  const r = await desfazerEntrega(vencedorId, admin.id);
  if (!r.ok) voltar(desafioId, 'erro', r.erro);
  await registrar(admin, 'bonus_entrega_desfeita', { desafioId, vencedorId });
  atualizar();
  voltar(desafioId, 'ok', 'desfeito');
}
