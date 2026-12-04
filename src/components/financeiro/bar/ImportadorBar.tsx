'use client';
// Importar a tabela do fornecedor (CSV, PDF ou foto) para os itens do bar: 1) a IA lê; 2) a pessoa confere com o total
// e corrige; 3) adiciona aos itens (ou substitui). No CSV a IA só mapeia as colunas e o sistema lê as linhas.
import { startTransition, useActionState, useRef, useState, useTransition } from 'react';
import { adicionarImportados, lerTabelaBar, type EstadoBar } from '@/app/painel/_financeiro/acoes-bar';
import type { LeituraTabela } from '@/lib/financeiro/bar-importar';
import { lerNumero, reais, totalUnidade } from '@/lib/financeiro/dinheiro';
import { Arquivo } from '@/components/financeiro/icones';

type Linha = { marcado: boolean; produto: string; qtd: string; custo: string; preco: string };
const virgula = (v: number | null) => (v == null ? '' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false }));
const n = (t: string) => { const v = lerNumero(t); return Number.isFinite(v) ? v : NaN; };

export function ImportadorBar({ eventoId, temItens }: { eventoId: number; temItens: boolean }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [leitura, setLeitura] = useState<LeituraTabela | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [modo, setModo] = useState<'somar' | 'substituir'>('somar');
  const [lendo, iniciarLeitura] = useTransition();
  const [estado, adicionar, adicionando] = useActionState<EstadoBar, FormData>(adicionarImportados, null);
  const campo = useRef<HTMLInputElement>(null);

  function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] ?? null;
    setErro(null);
    if (f && f.size > 4 * 1024 * 1024) { setErro('O arquivo passa de 4 MB.'); setArquivo(null); return; }
    setArquivo(f);
  }

  function ler() {
    if (!arquivo) { setErro('Escolha um arquivo.'); return; }
    setErro(null);
    const fd = new FormData();
    fd.set('eventoId', String(eventoId));
    fd.set('arquivo', arquivo);
    iniciarLeitura(async () => {
      const r = await lerTabelaBar(fd).catch(() => ({ erro: 'A conexão caiu durante a leitura. Tente de novo.' }));
      if ('erro' in r) { setErro(r.erro); return; }
      setLeitura(r.leitura);
      setLinhas(r.leitura.itens.map((i) => ({ marcado: true, produto: i.produto, qtd: i.qtd == null ? '' : String(i.qtd), custo: virgula(i.custo), preco: virgula(i.preco) })));
    });
  }

  const mudar = (i: number, p: Partial<Linha>) => setLinhas((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));
  const marcadas = linhas.filter((l) => l.marcado);
  const soma = marcadas.reduce((s, l) => s + (Number.isFinite(n(l.qtd)) && Number.isFinite(n(l.custo)) ? totalUnidade(Math.round(n(l.qtd)), n(l.custo)) : 0), 0);
  const invalidas = marcadas.filter((l) => !l.produto.trim() || !(n(l.custo) > 0) || (l.qtd.trim() && !Number.isInteger(n(l.qtd)))).length;
  const semQtd = marcadas.filter((l) => !l.qtd.trim()).length;
  const ref = leitura?.totalLido ?? leitura?.somaColunaTotal?.soma ?? null;
  const bate = ref == null ? null : Math.abs(ref - soma) <= Math.max(1, marcadas.length);

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('eventoId', String(eventoId));
    fd.set('modo', modo);
    fd.set('arquivoNome', arquivo?.name ?? '');
    fd.set('itens', JSON.stringify(marcadas.map((l) => ({ produto: l.produto.trim(), qtd: l.qtd, custo: l.custo, preco: l.preco }))));
    startTransition(() => adicionar(fd));
  }

  if (!leitura) {
    return (
      <section className="fin-bloco fin-importar" style={{ maxWidth: 720 }}>
        <div className="fin-anexo">
          <Arquivo />
          <b>{arquivo ? arquivo.name : 'Tabela do fornecedor'}</b>
          <small>CSV (planilha salva como CSV), PDF ou foto · até 4 MB</small>
          <input ref={campo} type="file" accept=".csv,text/csv,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={escolher} hidden />
          <div className="fin-anexo__botoes"><button type="button" className="fin-mini" onClick={() => campo.current?.click()}>{arquivo ? 'Trocar arquivo' : 'Escolher arquivo'}</button></div>
        </div>
        <ul className="fin-sub" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13 }}>
          <li>Planilha: a IA só descobre as colunas (produto, preço do fornecedor, quantidade); o sistema lê linha por linha.</li>
          <li>PDF ou foto: a IA lê a tabela e você confere com o total impresso antes de adicionar.</li>
          <li>Nada entra no pedido antes de você conferir. O nosso preço de venda dá para pôr depois, na aba Bar.</li>
        </ul>
        {erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{erro}</p> : null}
        {lendo ? <p className="fin-aviso fin-aviso--ambar" role="status">Lendo a tabela com IA… pode levar até 1 minuto. Não feche esta tela.</p> : null}
        <div><button type="button" className="botao botao--lg" onClick={ler} disabled={!arquivo || lendo}>{lendo ? 'Lendo…' : 'Ler com IA'}</button></div>
      </section>
    );
  }

  return (
    <form onSubmit={enviar} className="fin-importar">
      <section className="fin-bloco">
        <div className="fin-bloco__cab">
          <h2 className="fin-h2">Confira antes de adicionar</h2>
          <button type="button" className="fin-mini" onClick={() => { setLeitura(null); setLinhas([]); setArquivo(null); }}>Trocar arquivo</button>
        </div>
        <p className="fin-sub" style={{ marginTop: -6, marginBottom: 14, fontSize: 13 }}>{arquivo?.name} · {linhas.length} {linhas.length === 1 ? 'item encontrado' : 'itens encontrados'}{leitura.linhasIgnoradas ? ` · ${leitura.linhasIgnoradas} linhas ignoradas` : ''}</p>
        <div className="fin-imp-soma">
          <div><span className="fin-rot">Qtd × custo (marcados)</span><b>{reais(soma)}</b>{semQtd ? <small className="fin-sub ambar" style={{ fontSize: 11 }}>{semQtd} sem quantidade</small> : null}</div>
          {leitura.totalLido != null ? <div><span className="fin-rot">Total no documento (IA)</span><b>{reais(leitura.totalLido)}</b></div> : null}
          {leitura.somaColunaTotal ? <div><span className="fin-rot">Soma da coluna “{leitura.somaColunaTotal.coluna}”</span><b>{reais(leitura.somaColunaTotal.soma)}</b><small className="fin-sub" style={{ fontSize: 11 }}>conta direta da planilha</small></div> : null}
        </div>
        {bate === true ? <p className="fin-aviso fin-aviso--ok" style={{ marginTop: 14 }}>Bate com o total {leitura.modo === 'csv' ? 'da planilha' : 'do documento'}.</p> : null}
        {bate === false ? <p className="fin-aviso fin-aviso--ambar" style={{ marginTop: 14 }}>Não bate com o total {leitura.modo === 'csv' ? 'da planilha' : 'do documento'}. Confira as quantidades e os custos, ou se algum item ficou desmarcado.</p> : null}
        {ref == null ? <p className="fin-sub" style={{ fontSize: 13 }}>O arquivo não traz um total para conferir: confira item a item.</p> : null}
        {leitura.observacoes ? <p className="fin-sub" style={{ marginTop: 14, fontSize: 13 }}><b className="ouro">Nota da IA:</b> {leitura.observacoes}</p> : null}
      </section>

      <section className="fin-bloco">
        <div className="fin-imp-lista">
          {linhas.map((l, i) => (
            <div key={i} className={`fin-imp-item ${l.marcado ? '' : 'fin-imp-item--off'}`}>
              <input type="checkbox" checked={l.marcado} onChange={(e) => mudar(i, { marcado: e.target.checked })} aria-label={`Adicionar ${l.produto}`} />
              <div className="fin-imp-campos bar-imp-campos">
                <label className="fin-imp-desc"><span>Bebida</span><input value={l.produto} onChange={(e) => mudar(i, { produto: e.target.value })} maxLength={120} /></label>
                <label><span>Qtd</span><input value={l.qtd} onChange={(e) => mudar(i, { qtd: e.target.value })} inputMode="numeric" placeholder="0" /></label>
                <label><span>Custo un.</span><input value={l.custo} onChange={(e) => mudar(i, { custo: e.target.value })} inputMode="decimal" style={l.marcado && !(n(l.custo) > 0) ? { borderColor: 'var(--vermelho)' } : undefined} /></label>
                <label><span>Nosso preço</span><input value={l.preco} onChange={(e) => mudar(i, { preco: e.target.value })} inputMode="decimal" placeholder="depois" /></label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {temItens ? (
        <div className="fin-alternar" role="radiogroup" aria-label="O que fazer com os itens que já estão no pedido" style={{ maxWidth: 520 }}>
          <label><input type="radio" name="modoImp" checked={modo === 'somar'} onChange={() => setModo('somar')} /><span>Somar aos itens</span></label>
          <label><input type="radio" name="modoImp" checked={modo === 'substituir'} onChange={() => setModo('substituir')} /><span>Substituir itens</span></label>
        </div>
      ) : null}
      {estado?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{estado.erro}</p> : null}
      <div className="fin-imp-barra">
        <span className="fin-sub" style={{ margin: 0 }}><b>{marcadas.length}</b> marcados{invalidas ? <span className="vermelho"> · {invalidas} para corrigir</span> : null}</span>
        <button className="botao" disabled={!marcadas.length || !!invalidas || adicionando}>{adicionando ? 'Adicionando…' : `Adicionar ${marcadas.length} ao pedido`}</button>
      </div>
    </form>
  );
}
