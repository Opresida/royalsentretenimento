// Pedido de bebidas em consignação no papel timbrado da Royals (mesmo molde dos contratos de /contratos).
// Mostra o documento CONGELADO na emissão (DocPedido) e o certificado da assinatura das duas partes.
// O nosso preço de venda não aparece: o documento vai para o fornecedor.
import { Timbrado } from '@/components/contratos/Contrato';
import { mascararEmail, type DocPedido } from '@/lib/financeiro/bar';
import { dataLonga, qtdTxt, reais, unitTxt } from '@/lib/financeiro/dinheiro';
import { BOOKING_CONTATOS, EMPRESA, SITE_URL } from '@/lib/site';

export type ParteAssinatura = {
  papel: string; nome: string; email: string; assinadoEm: Date | null; assinadoNome: string | null; ip: string | null; aparelho: string | null;
  assinaturaSha256: string | null; canceladaEm: Date | null;
};

const hora = (d: Date) => d.toLocaleString('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const aparelhoCurto = (ua: string | null) => {
  if (!ua) return '—';
  const so = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'outro';
  const nav = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'navegador';
  return `${nav} · ${so}`;
};

export function PedidoTimbrado({ doc, sha256, royals, fornecedor, cancelado = false }: { doc: DocPedido; sha256: string | null; royals: ParteAssinatura | null; fornecedor: ParteAssinatura | null; cancelado?: boolean }) {
  const emitido = new Date(doc.emitidoEm);
  const aCotar = doc.itens.some((i) => !(Number(i.custoUnit) > 0));
  const partes: [string, ParteAssinatura | null, string][] = [
    ['Pela Royals (emitente)', royals, `${doc.royals.marca} · CNPJ ${doc.royals.cnpj}`],
    ['Pelo fornecedor', fornecedor, `${doc.fornecedor.nome}${doc.fornecedor.doc ? ` · ${doc.fornecedor.doc}` : ''}`],
  ];
  const duas = !!royals?.assinadoEm && !!fornecedor?.assinadoEm;
  return (
    <Timbrado artista={null} empresa={EMPRESA} booking={BOOKING_CONTATOS[0].exibido} site={SITE_URL} rotulo="Pedido de bebidas" contato="contato@royalsentretenimento.com">
      {cancelado ? <p className="pb-cancelado">Pedido cancelado pela Royals: não vale mais.</p> : null}
      <div className="cdoc-titulo">
        <span className="cdoc-sobre">Pedido nº {doc.numero} · emitido em {dataLonga(emitido.toLocaleDateString('en-CA', { timeZone: 'America/Manaus' }))}</span>
        <h2>Pedido de bebidas em consignação</h2>
        <p className="cdoc-sub">{[doc.evento.nome, doc.evento.data && dataLonga(doc.evento.data), doc.evento.local].filter(Boolean).join(' · ')}</p>
      </div>

      <table className="cdoc-ficha">
        <tbody>
          <tr><th>De</th><td><b>{doc.royals.marca}</b> · {doc.royals.razaoSocial} · CNPJ {doc.royals.cnpj}<br />{doc.royals.endereco}</td></tr>
          <tr><th>Para</th><td><b>{doc.fornecedor.nome}</b>{doc.fornecedor.doc ? ` · ${doc.fornecedor.doc}` : ''}{doc.fornecedor.contato ? <><br />{doc.fornecedor.contato}</> : null}<br />{doc.fornecedor.email}</td></tr>
          <tr><th>Evento</th><td>{[doc.evento.nome, doc.evento.data && dataLonga(doc.evento.data), doc.evento.local].filter(Boolean).join(' · ')}</td></tr>
          {doc.entrega ? <tr><th>Entrega</th><td>{doc.entrega}</td></tr> : null}
        </tbody>
      </table>

      <h3 className="cdoc-clausula">Itens do pedido</h3>
      <table className="pb-itens">
        <thead><tr><th>Item</th><th>Qtd</th><th>Custo un.</th><th>Total</th></tr></thead>
        <tbody>
          {doc.itens.map((i, k) => <tr key={k}><td>{i.produto}</td><td>{qtdTxt(i.qtd)}</td><td>{Number(i.custoUnit) > 0 ? unitTxt(Number(i.custoUnit)) : 'a cotar'}</td><td>{Number(i.custoUnit) > 0 ? reais(i.total) : 'a cotar'}</td></tr>)}
        </tbody>
        <tfoot><tr><td>Total do pedido</td><td>{qtdTxt(doc.qtdTotal)}</td><td></td><td>{aCotar ? (doc.total > 0 ? `${reais(doc.total)} + itens a cotar` : 'a cotar') : reais(doc.total)}</td></tr></tfoot>
      </table>

      {aCotar ? <p className="cdoc-nota"><b>Pedido para cotação:</b> o fornecedor informa o custo unitário dos itens &ldquo;a cotar&rdquo;; com os valores, a Royals reemite o pedido com o total.</p> : null}
      <h3 className="cdoc-clausula">Condições</h3>
      <ol className="cdoc-lista">{doc.condicoes.map((c, k) => <li key={k}>{c}</li>)}</ol>
      {doc.observacoes ? <p className="cdoc-pre"><b>Observações:</b> {doc.observacoes}</p> : null}
      <p className="cdoc-nota">Pedido emitido por {doc.royals.marca} ({doc.emitidoPor}) no Financeiro Royals.</p>

      <div className="cdoc-assinaturas">
        {partes.map(([rot, p, sub]) => (
          <div key={rot}>
            <span className="cdoc-linha" />
            <b>{rot.toUpperCase()}</b>
            {p?.assinadoEm ? <span>Assinado eletronicamente por <strong>{p.assinadoNome}</strong> em {hora(p.assinadoEm)} (Manaus)</span> : <span>{p?.nome ?? '—'} · aguardando assinatura</span>}
            <span>{sub}</span>
          </div>
        ))}
      </div>

      <section className="pb-certificado" aria-label="Certificado da assinatura">
        <h3 className="cdoc-clausula">Certificado da assinatura eletrônica</h3>
        <p className="cdoc-nota">Impressão digital do documento (SHA-256): <code>{sha256 ?? '—'}</code></p>
        {partes.map(([rot, p]) => p ? (
          <table key={rot} className="cdoc-ficha pb-cert">
            <tbody>
              <tr><th>{rot}</th><td>{p.assinadoEm ? <><b>{p.assinadoNome}</b> · signatário indicado: {p.nome}</> : `${p.nome} · ainda não assinou`}</td></tr>
              <tr><th>E-mail do código</th><td>{mascararEmail(p.email)}</td></tr>
              {p.assinadoEm ? <>
                <tr><th>Data e hora</th><td>{hora(p.assinadoEm)} (horário de Manaus) · código de 6 dígitos confirmado</td></tr>
                <tr><th>IP · aparelho</th><td>{p.ip ?? '—'} · {aparelhoCurto(p.aparelho)}</td></tr>
                <tr><th>SHA-256 da assinatura</th><td><code>{p.assinaturaSha256}</code></td></tr>
              </> : null}
            </tbody>
          </table>
        ) : null)}
        {duas ? <p><span className="pb-selo">Assinatura validada · SHA-256</span> Pedido assinado pelas duas partes.</p> : null}
      </section>
    </Timbrado>
  );
}
