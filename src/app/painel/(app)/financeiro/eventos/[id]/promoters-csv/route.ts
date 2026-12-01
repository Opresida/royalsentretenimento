// CSV da aba Promoters (fase 3): uma linha por promoter de cada evento de venda ligado a esta edição. SÓ ADMIN (tem a
// chave Pix): o proxy já responde 401 sem sessão e a rota confere o admin de novo no banco.
import { adminAtual } from '@/lib/financeiro/auth';
import { painelPromoters } from '@/lib/promoters/fechamento';

export const dynamic = 'force-dynamic';

// célula segura: aspas quando precisa e sem fórmula (nome/Pix digitados por promoters não viram fórmula no Excel)
const cel = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const reais = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminAtual())) return new Response('Não autorizado', { status: 401 });
  const finId = Number((await params).id);
  if (!Number.isInteger(finId) || finId <= 0) return new Response('Não encontrado', { status: 404 });
  const so = Number(new URL(req.url).searchParams.get('tk')) || null;
  const painel = (await painelPromoters(finId)).filter((p) => !so || p.ev.id === so);
  const cab = ['evento', 'data', 'situacao_comissoes', 'equipe', 'promoter', 'tipo', 'codigo', 'pedidos', 'itens', 'pessoas', 'vendido', 'recebido',
    'comissao_propria', 'extra_equipe', 'comissao_total', 'chave_pix', 'pago_em'];
  const linhas = [cab.join(';')];
  for (const { ev, fechamento: f, apuracao: a } of painel) {
    const pagos = new Map((f?.itens ?? []).map((i) => [i.promoterId, i.pagoEm]));
    const nomeEquipe = new Map(a.equipes.map((e) => [e.recrutadorId ?? 0, e.nome]));
    for (const p of a.promoters) {
      const equipe = p.tipo === 'recrutador' ? p.nome : nomeEquipe.get(p.equipeId ?? 0) ?? 'Sem equipe';
      linhas.push([ev.nome, ev.data ?? '', f ? 'fechado' : 'aberto', equipe, p.nome, p.tipo, p.codigo, p.pedidos, p.itens, p.pessoas, reais(p.vendido), reais(p.recebido),
        reais(p.comissaoPropria), reais(p.comissaoEquipe), reais(p.total), p.pix ?? '', pagos.get(p.id) ?? ''].map(cel).join(';'));
    }
    linhas.push([ev.nome, ev.data ?? '', f ? 'fechado' : 'aberto', 'TOTAL', '', '', '', a.pedidos, a.itens, a.pessoas, reais(a.vendido), reais(a.recebido),
      reais(a.comissaoInfluencers + a.comissaoRecrutadores), reais(a.comissaoExtra), reais(a.comissao), '', ''].map(cel).join(';'));
  }
  return new Response('﻿' + linhas.join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="promoters-evento-${finId}.csv"`, 'Cache-Control': 'no-store' },
  });
}
