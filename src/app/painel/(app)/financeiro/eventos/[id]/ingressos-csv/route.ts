// CSV dos pedidos da Royals Tickets ligados a esta edição (só admin; o proxy já barra quem não tem sessão).
import { adminAtual } from '@/lib/financeiro/auth';
import { painelIngressos, pedidosCsv } from '@/lib/tickets/financeiro';
import { statusExibido } from '@/lib/tickets/validacao';
import { seloSetor } from '@/data/tickets';

export const dynamic = 'force-dynamic';

const cel = (v: unknown) => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const reais = (c: number | null) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
const dataHora = (d: Date | null) => (d ? d.toLocaleString('pt-BR', { timeZone: 'America/Manaus' }) : '');

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await adminAtual())) return new Response('Não autorizado', { status: 401 });
  const finId = Number((await params).id);
  const painel = await painelIngressos(finId);
  const cab = ['codigo', 'nome', 'cpf', 'email', 'celular', 'setor', 'itens', 'pessoas', 'status', 'modalidade', 'metodo', 'total', 'pago_online', 'liquido_asaas', 'na_porta', 'saldo_porta_recebido', 'criado_em', 'pago_em', 'entraram', 'primeira_entrada', 'ultima_entrada', 'cobranca_asaas', 'alerta', 'teste'];
  const linhas = [cab.join(';')];
  for (const v of painel.vendas) {
    for (const p of await pedidosCsv(v.tk.id)) {
      const pagou = ['pago', 'chargeback'].includes(p.status);
      linhas.push([p.codigo, p.nome, p.cpf, p.email, p.telefone, seloSetor(p.itens).map((s) => s.texto).join(' + '), p.itens.map((i) => `${i.qtd}x ${i.nome}`).join(' + '), p.pessoas, statusExibido(p),
        p.modalidade === 'reserva50' ? 'reserva 50%' : p.modalidade === 'cortesia' ? 'cortesia' : '100%', p.metodo === 'pix' ? 'Pix' : p.metodo === 'cortesia' ? 'cortesia' : 'cartão', reais(p.total), pagou ? reais(p.valorCobrado) : '0,00', reais(p.valorLiquido),
        reais(p.valorNaPorta), p.saldoRecebido ? 'sim' : p.valorNaPorta ? 'não' : '', dataHora(p.criadoEm), dataHora(p.pagoEm), `${p.entraram}/${p.pessoas}`, dataHora(p.primeiraEntrada), dataHora(p.ultimaEntrada), p.pagamentoId ?? '', p.alerta ?? '', p.teste ? 'sim' : ''].map(cel).join(';'));
    }
  }
  return new Response('﻿' + linhas.join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="royals-tickets-evento-${finId}.csv"`, 'Cache-Control': 'no-store' },
  });
}
