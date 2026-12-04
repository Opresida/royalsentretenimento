'use client';
// Formulários da aba Bar (computador e celular): fornecedor, itens (digitar linha a linha), emitir o pedido timbrado,
// reenviar o link, copiar/mandar o link e fechar o bar. Envio por onSubmit (sem o reset do React 19).
import { useActionState, useMemo, useState } from 'react';
import { emitirPedidoAcao, fecharBarAcao, reenviarConviteAcao, salvarFornecedor, salvarItens, type EstadoBar } from '@/app/painel/_financeiro/acoes-bar';
import { enviarSemLimpar } from '@/components/painel/enviar';
import { lerNumero, reais, totalUnidade } from '@/lib/financeiro/dinheiro';

const Aviso = ({ e }: { e: EstadoBar }) => e?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p> : e?.ok ? <p className="fin-aviso fin-aviso--ok" role="status">{e.ok}</p> : null;

export type FornecedorForm = { nome: string; doc: string; contato: string; email: string; entrega: string; observacoes: string };

export function FormFornecedor({ eventoId, f }: { eventoId: number; f: FornecedorForm }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(salvarFornecedor, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="bar-form">
      <input type="hidden" name="eventoId" value={eventoId} />
      <div className="fin-linha2">
        <label className="fin-campo"><span>Fornecedor (razão social)</span><input name="fornecedorNome" defaultValue={f.nome} required maxLength={140} /></label>
        <label className="fin-campo"><span>CNPJ ou CPF (opcional)</span><input name="fornecedorDoc" defaultValue={f.doc} maxLength={40} /></label>
      </div>
      <div className="fin-linha2">
        <label className="fin-campo"><span>Contato (nome e WhatsApp)</span><input name="fornecedorContato" defaultValue={f.contato} maxLength={140} /></label>
        <label className="fin-campo"><span>E-mail do fornecedor</span><input name="fornecedorEmail" type="email" defaultValue={f.email} maxLength={140} autoCapitalize="none" /></label>
      </div>
      <label className="fin-campo"><span>Entrega (quando e onde)</span><input name="entregaPrevista" defaultValue={f.entrega} maxLength={120} placeholder="06.12, até 14h, na casa" /></label>
      <label className="fin-campo"><span>Observações do pedido (opcional)</span><textarea name="observacoes" defaultValue={f.observacoes} maxLength={1000} /></label>
      <Aviso e={e} />
      <div><button className="botao botao--secundario botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar fornecedor'}</button></div>
    </form>
  );
}

export type LinhaItem = { id: number | null; produto: string; qtd: string; custo: string; preco: string };
const n = (t: string) => { const v = lerNumero(t); return Number.isFinite(v) ? v : 0; };

/** itens do pedido: digitar linha a linha com o potencial ao vivo. so='precos' = pedido emitido (só o nosso preço muda). */
export function EditorItens({ eventoId, inicial, so }: { eventoId: number; inicial: LinhaItem[]; so?: 'precos' }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(salvarItens, null);
  const [linhas, setLinhas] = useState<LinhaItem[]>(inicial.length ? inicial : [{ id: null, produto: '', qtd: '', custo: '', preco: '' }]);
  const mudar = (i: number, p: Partial<LinhaItem>) => setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const pot = useMemo(() => {
    let fat = 0, custo = 0;
    for (const l of linhas) { const q = Math.round(n(l.qtd)); custo += totalUnidade(q, n(l.custo)); fat += totalUnidade(q, n(l.preco)); }
    return { fat, custo, lucro: fat - custo };
  }, [linhas]);
  const precos = so === 'precos';

  return (
    <form onSubmit={enviarSemLimpar(acao)} className="bar-editor" aria-label="Itens do bar">
      <input type="hidden" name="eventoId" value={eventoId} />
      <input type="hidden" name="itens" value={JSON.stringify(linhas)} />
      <div className="bar-ed-cab" aria-hidden><span>Bebida</span><span>Qtd pedida</span><span>Custo un. (R$)</span><span>Nosso preço (R$)</span><span>Faturamento</span><span>Lucro possível</span><span /></div>
      <div className="bar-ed-lista">
        {linhas.map((l, i) => {
          const q = Math.round(n(l.qtd));
          const fat = totalUnidade(q, n(l.preco)), cus = totalUnidade(q, n(l.custo));
          return (
            <div key={i} className="bar-ed-linha">
              <label className="bar-ed-prod"><span>Bebida</span><input value={l.produto} onChange={(ev) => mudar(i, { produto: ev.target.value })} maxLength={120} placeholder="Heineken long neck" readOnly={precos} aria-label={`Bebida da linha ${i + 1}`} /></label>
              <label><span>Qtd pedida</span><input value={l.qtd} onChange={(ev) => mudar(i, { qtd: ev.target.value })} inputMode="numeric" placeholder="0" readOnly={precos} aria-label={`Quantidade da linha ${i + 1}`} /></label>
              <label><span>Custo un. (R$)</span><input value={l.custo} onChange={(ev) => mudar(i, { custo: ev.target.value })} inputMode="decimal" placeholder="0,00" readOnly={precos} aria-label={`Custo da linha ${i + 1}`} /></label>
              <label><span>Nosso preço (R$)</span><input value={l.preco} onChange={(ev) => mudar(i, { preco: ev.target.value })} inputMode="decimal" placeholder="0,00" className="bar-ed-preco" aria-label={`Nosso preço da linha ${i + 1}`} /></label>
              <span className="bar-ed-num"><small>Faturamento</small>{reais(fat)}</span>
              <span className={`bar-ed-num ${fat - cus >= 0 ? 'ouro' : 'vermelho'}`}><small>Lucro possível</small>{reais(fat - cus)}</span>
              {!precos ? <button type="button" className="fin-mini fin-mini--perigo bar-ed-tirar" onClick={() => setLinhas((ls) => ls.filter((_, k) => k !== i))} aria-label={`Tirar a linha ${i + 1}`}>Tirar</button> : <span />}
            </div>
          );
        })}
      </div>
      <div className="bar-ed-total"><span>Total</span><span>{linhas.reduce((s, l) => s + Math.round(n(l.qtd)), 0).toLocaleString('pt-BR')} un.</span><span>custo {reais(pot.custo)}</span><span>faturamento {reais(pot.fat)}</span><b className="ouro">lucro {reais(pot.lucro)}</b></div>
      <Aviso e={e} />
      <div className="bar-botoes">
        {!precos ? <button type="button" className="fin-mini" onClick={() => setLinhas((ls) => [...ls, { id: null, produto: '', qtd: '', custo: '', preco: '' }])}>+ Bebida</button> : null}
        <button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : precos ? 'Salvar preços' : 'Salvar itens'}</button>
      </div>
    </form>
  );
}

export function FormEmitir({ eventoId, nome, email, pronto }: { eventoId: number; nome: string; email: string; pronto: string | null }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(emitirPedidoAcao, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="bar-form">
      <input type="hidden" name="eventoId" value={eventoId} />
      <p className="fin-sub" style={{ marginTop: 0 }}>O pedido sai no papel timbrado da Royals e fica congelado (SHA-256). Assina primeiro a Royals, com código no e-mail abaixo; depois o fornecedor confirma pelo link dele.</p>
      <div className="fin-linha2">
        <label className="fin-campo"><span>Assina pela Royals</span><input name="signatarioNome" defaultValue={nome} required maxLength={120} /></label>
        <label className="fin-campo"><span>E-mail do código</span><input name="signatarioEmail" type="email" defaultValue={email} required maxLength={140} autoCapitalize="none" /></label>
      </div>
      {pronto ? <p className="fin-aviso fin-aviso--ambar">{pronto}</p> : null}
      <Aviso e={e} />
      <div><button className="botao" disabled={enviando || !!pronto}>{enviando ? 'Gerando…' : 'Gerar pedido timbrado'}</button></div>
    </form>
  );
}

export function ReenviarLink({ eventoId, papel }: { eventoId: number; papel: 'royals' | 'fornecedor' }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(reenviarConviteAcao, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} style={{ display: 'grid', gap: 8 }}>
      <input type="hidden" name="eventoId" value={eventoId} />
      <input type="hidden" name="papel" value={papel} />
      <button className="fin-mini" disabled={enviando}>{enviando ? 'Enviando…' : 'Reenviar e-mail'}</button>
      <Aviso e={e} />
    </form>
  );
}

export function CopiarLinkBar({ url, nome, contato, papel, numero }: { url: string; nome: string; contato?: string | null; papel: 'royals' | 'fornecedor'; numero: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = papel === 'royals'
    ? `${nome.split(' ')[0]}, o pedido ${numero} do bar está pronto para a sua assinatura pela Royals: ${url}`
    : `Olá! Segue o pedido ${numero} de bebidas em consignação da Royals Entretenimento para conferir e confirmar (o código chega no seu e-mail): ${url}`;
  const numeroZap = (contato ?? '').replace(/\D/g, '');
  const zap = `https://wa.me/${numeroZap.length >= 10 ? (numeroZap.length <= 11 ? '55' + numeroZap : numeroZap) : ''}?text=${encodeURIComponent(texto)}`;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div className="fin-copiar">
        <input readOnly value={url} aria-label={`Link de ${nome}`} onFocus={(ev) => ev.currentTarget.select()} />
        <button type="button" className="fin-mini fin-mini--ouro" style={{ height: 44 }} onClick={async () => { await navigator.clipboard.writeText(url).catch(() => {}); setCopiado(true); setTimeout(() => setCopiado(false), 1800); }}>{copiado ? 'Copiado' : 'Copiar'}</button>
      </div>
      <a className="fin-mini fin-mini--zap" href={zap} target="_blank" rel="noreferrer">Enviar no WhatsApp</a>
    </div>
  );
}

export function FormFecharBar({ eventoId, bloqueio }: { eventoId: number; bloqueio: string | null }) {
  const [e, acao, enviando] = useActionState<EstadoBar, FormData>(fecharBarAcao, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} style={{ display: 'grid', gap: 8 }}>
      <input type="hidden" name="eventoId" value={eventoId} />
      <button className="botao" disabled={enviando || !!bloqueio} title={bloqueio ?? undefined}>{enviando ? 'Fechando…' : 'Fechar o bar e lançar no evento'}</button>
      {bloqueio ? <small className="fin-sub" style={{ margin: 0 }}>{bloqueio}</small> : null}
      <Aviso e={e} />
    </form>
  );
}
