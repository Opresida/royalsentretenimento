// Página pública do pedido do bar (link pessoal de quem assina). Pedido do Humberto, 03/12/2026: a Royals emite e
// assina (padrão Ricardo Garrido), o fornecedor confere e confirma, cada um com código no próprio e-mail.
// Sem login; noindex; a OG não leva número (a prévia do WhatsApp fica visível para a conversa toda).
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Imprimir } from '@/components/financeiro/AoVivo';
import { PedidoTimbrado } from '@/components/financeiro/bar/PedidoTimbrado';
import { mascararEmail } from '@/lib/financeiro/bar';
import { marcarVisualizado, porToken } from '@/lib/financeiro/bar-dados';
import { PainelAssinatura } from '../PainelAssinatura';
import '@/app/painel/_financeiro/financeiro.css';
import '@/app/contratos/contratos.css';
import '../pedido-bar.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const p = await porToken((await params).token);
  const titulo = p?.doc ? `Pedido ${p.doc.numero} · ${p.doc.evento.nome}` : 'Pedido de bebidas · Royals';
  const desc = 'Pedido de bebidas em consignação da Royals Entretenimento, com assinatura eletrônica.';
  return {
    title: { absolute: titulo }, description: desc, robots: { index: false, follow: false }, referrer: 'no-referrer',
    openGraph: { title: titulo, description: desc, siteName: 'Royals Entretenimento', locale: 'pt_BR', type: 'website' },
    twitter: { card: 'summary_large_image', title: titulo, description: desc },
  };
}

function Fora({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="fin"><main className="fin-entrar"><div className="fin-entrar__caixa">
      <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
      <h1 className="fin-titulo" style={{ fontSize: 26 }}>{titulo}</h1>
      <p className="fin-sub">{texto}</p>
    </div></main></div>
  );
}

const hora = (d: Date) => d.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default async function PaginaPedidoBar({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await porToken(token);
  if (!p) return <Fora titulo="Link não encontrado" texto="Confira se o link está completo ou peça um novo à Royals." />;
  if (p.a.canceladaEm || !p.doc) return <Fora titulo="Pedido cancelado" texto="A Royals cancelou este pedido. Se houver um pedido novo, ele chega por outro link." />;
  const h = await headers();
  await marcarVisualizado(p.a, { ip: h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'desconhecido', aparelho: h.get('user-agent') || 'desconhecido' });
  const papel = p.a.papel === 'royals' ? 'royals' : 'fornecedor';
  const esperaRoyals = papel === 'fornecedor' && !p.royals?.assinadoEm;
  const duas = !!p.royals?.assinadoEm && !!p.fornecedor?.assinadoEm;

  return (
    <div className="fin pb">
      <header className="pb-topo pb-nao-imprime">
        <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
        <span className="fin-rot">Pedido {p.doc.numero}</span>
      </header>
      <div className="pb-grade">
        <aside className="pb-lado pb-nao-imprime">
          <p className="fin-rot fin-rot--ouro">Pedido de bebidas em consignação</p>
          <h1 className="fin-titulo pb-titulo">{p.doc.evento.nome}</h1>
          <ul className="pb-passos">
            <li className={p.royals?.assinadoEm ? 'ok' : ''}><b>Royals</b> {p.royals?.assinadoEm ? `assinou em ${hora(p.royals.assinadoEm)}` : 'aguardando assinatura'}</li>
            <li className={p.fornecedor?.assinadoEm ? 'ok' : ''}><b>Fornecedor</b> {p.fornecedor?.assinadoEm ? `confirmou em ${hora(p.fornecedor.assinadoEm)}` : 'aguardando confirmação'}</li>
          </ul>
          {p.a.assinadoEm ? (
            <div className="fin-aviso fin-aviso--ok" role="status">{duas ? 'Pedido assinado pelas duas partes.' : papel === 'royals' ? 'Você assinou. O fornecedor recebe agora o link para confirmar.' : 'Você confirmou o pedido.'} O certificado está no fim do documento.</div>
          ) : esperaRoyals ? (
            <div className="fin-aviso fin-aviso--ambar" role="status">O pedido ainda espera a assinatura da Royals. Você recebe um e-mail quando puder confirmar.</div>
          ) : (
            <PainelAssinatura token={token} papel={papel} email={mascararEmail(p.a.email)} nome={p.a.nome} />
          )}
          <div className="pb-imprimir"><Imprimir /></div>
        </aside>
        <div className="pb-papel"><PedidoTimbrado doc={p.doc} sha256={p.sha256} royals={p.royals} fornecedor={p.fornecedor} /></div>
      </div>
    </div>
  );
}
