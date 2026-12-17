'use client';
// Lançamento de custo ou receita. Pensado para o celular no meio do evento: valor grande, categoria em um toque,
// comprovantes opcionais, quantos precisar (câmera ou arquivo; 07/12/2026: vários no mesmo lançamento). Foto é reduzida no próprio aparelho antes de subir (máx. 1600 px, JPEG).
// Custo pode ter sinal e parcelas (17/12/2026): o valor é o TOTAL; a seção "Pagamentos" guarda o que já foi pago.
import { useActionState, useRef, useState } from 'react';
import { salvarLancamento, type Estado } from '@/app/painel/_financeiro/acoes';
import { dataCurta, hojeManaus, lerNumero, lerReais, qtdTxt, reais, totalUnidade, unitTxt } from '@/lib/financeiro/dinheiro';
import { proximaDescricao } from '@/lib/financeiro/pagamentos';
import { Arquivo, Camera, Clipe } from './icones';

type PagExistente = { id: number; valor: number; data: string; descricao: string; comprovanteId: number | null; comprovanteNome?: string | null };
type PagNovo = { k: number; valor: string; data: string; desc: string; arquivo: File | null };

type Inicial = {
  id?: number; tipo: 'custo' | 'receita'; descricao?: string; categoria?: string; valor?: string; quitado?: boolean;
  quantidade?: string; valorUnitario?: string; // preenchidos = lançamento por unidade
  data: string; vencimento?: string | null; mostrarAoSocio?: boolean; comprovantes?: { id: number; nome: string }[];
  pagamentos?: PagExistente[]; // sinal e parcelas já registrados
};

export async function reduzirFoto(f: File): Promise<File> {
  if (!f.type.startsWith('image/') || f.type === 'image/gif' || f.size < 600_000) return f;
  try {
    const img = await createImageBitmap(f);
    const esc = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * esc); c.height = Math.round(img.height * esc);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return f; }
}

export function FormLancamento({ eventoId, eventoNome, categorias, inicial, socios }: {
  eventoId: number | null; eventoNome: string; categorias: { custo: string[]; receita: string[] }; inicial: Inicial; socios: boolean;
}) {
  const [estado, acao, enviando] = useActionState<Estado, FormData>(salvarLancamento, null);
  const [tipo, setTipo] = useState<'custo' | 'receita'>(inicial.tipo);
  // situação "de sempre" (sem pagamentos). Quem já tem pagamentos e tira todos volta como "a pagar".
  const [quitado, setQuitado] = useState(inicial.pagamentos?.length ? false : (inicial.quitado ?? true));
  const lista = categorias[tipo];
  const catInicial = inicial.categoria && !lista.includes(inicial.categoria) ? 'outra' : (inicial.categoria ?? lista[0]);
  const [cat, setCat] = useState(catInicial);
  // arquivos novos escolhidos nesta tela: somam aos que o lançamento já tem (câmera várias vezes, ou vários de uma vez)
  const [novos, setNovos] = useState<File[]>([]);
  const campoArq = useRef<HTMLInputElement>(null);
  const jaTem = inicial.comprovantes ?? [];
  // por unidade: valor unitário × quantidade, total na hora (o servidor recalcula ao salvar)
  const [modo, setModo] = useState<'total' | 'unidade'>(inicial.quantidade && inicial.valorUnitario ? 'unidade' : 'total');
  const [unit, setUnit] = useState(inicial.valorUnitario ?? '');
  const [qtd, setQtd] = useState(inicial.quantidade ?? '');
  const u = lerNumero(unit), q = lerNumero(qtd);
  const totalOk = Number.isFinite(u) && u > 0 && Number.isFinite(q) && q > 0;
  const [valorTxt, setValorTxt] = useState(inicial.valor ?? '');

  // ——— sinal e parcelas ———
  const existentes = inicial.pagamentos ?? [];
  const [tirados, setTirados] = useState<number[]>([]);
  const [novosPag, setNovosPag] = useState<PagNovo[]>([]);
  const [quitarSaldo, setQuitarSaldo] = useState(false);
  const proxK = useRef(1);
  const ficam = existentes.filter((p) => !tirados.includes(p.id));
  const valNovo = (p: PagNovo) => { const v = lerReais(p.valor); return Number.isFinite(v) && v > 0 ? v : 0; };
  const somaPag = ficam.reduce((t, p) => t + p.valor, 0) + novosPag.reduce((t, p) => t + valNovo(p), 0);
  const temPag = tipo === 'custo' && (ficam.length > 0 || novosPag.some((p) => valNovo(p) > 0));
  const totalLanc = modo === 'unidade' ? (totalOk ? totalUnidade(q, u) : 0) : (Number.isFinite(lerReais(valorTxt)) ? lerReais(valorTxt) : 0);
  const falta = totalLanc - somaPag;
  const quitadoPelosPag = temPag && totalLanc > 0 && falta <= 0;
  const passou = temPag && totalLanc > 0 && falta < 0;
  const quitadoEfetivo = temPag ? quitadoPelosPag || quitarSaldo : quitado;
  const mostrarPag = tipo === 'custo' && (existentes.length > 0 || novosPag.length > 0 || !quitado);
  function novoPag() {
    const n = ficam.length + novosPag.length;
    setNovosPag([...novosPag, { k: proxK.current++, valor: '', data: hojeManaus(), desc: proximaDescricao(n), arquivo: null }]);
  }
  const mudarPag = (k: number, m: Partial<PagNovo>) => setNovosPag((l) => l.map((p) => (p.k === k ? { ...p, ...m } : p)));

  // o campo que vai no formulário (name="comprovante") é escondido e recebe a lista inteira a cada mudança
  function aplicar(lista: File[]) {
    const dt = new DataTransfer(); lista.forEach((f) => dt.items.add(f));
    if (campoArq.current) campoArq.current.files = dt.files;
    setNovos(lista);
  }
  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const escolhidos = [...(e.target.files ?? [])];
    e.target.value = ''; // deixa escolher o mesmo arquivo de novo / tirar outra foto
    if (!escolhidos.length) return;
    const menores = await Promise.all(escolhidos.map(reduzirFoto));
    aplicar([...novos, ...menores]);
  }
  const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
  const totalNovos = novos.reduce((t, f) => t + f.size, 0);

  return (
    <form action={acao} className="fin-form">
      {inicial.id ? <input type="hidden" name="id" value={inicial.id} /> : null}
      {eventoId ? <input type="hidden" name="eventoId" value={eventoId} /> : null}
      <p className="fin-rot fin-rot--ouro">{eventoNome}</p>

      <div className="fin-alternar" role="radiogroup" aria-label="Tipo">
        <label><input type="radio" name="tipo" value="custo" checked={tipo === 'custo'} onChange={() => { setTipo('custo'); setCat(categorias.custo[0]); }} /><span className="custo">Custo</span></label>
        <label><input type="radio" name="tipo" value="receita" checked={tipo === 'receita'} onChange={() => { setTipo('receita'); setCat(categorias.receita[0]); }} /><span>Receita</span></label>
      </div>

      <div className="fin-alternar fin-alternar--baixo" role="radiogroup" aria-label="Como lançar o valor">
        <label><input type="radio" name="modo" value="total" checked={modo === 'total'} onChange={() => setModo('total')} /><span>Valor total</span></label>
        <label><input type="radio" name="modo" value="unidade" checked={modo === 'unidade'} onChange={() => setModo('unidade')} /><span>Por unidade</span></label>
      </div>

      {modo === 'total' ? (
        <label className="fin-campo"><span>Valor (R$)</span>
          <input name="valor" inputMode="decimal" autoComplete="off" placeholder="0,00" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} required className="fin-valor-grande" />
        </label>
      ) : (
        <div className="fin-unidade">
          <div className="fin-linha2">
            <label className="fin-campo"><span>Valor unitário (R$)</span>
              <input name="valorUnitario" inputMode="decimal" autoComplete="off" placeholder="0,70" value={unit} onChange={(e) => setUnit(e.target.value)} required />
            </label>
            <label className="fin-campo"><span>Quantidade</span>
              <input name="quantidade" inputMode="decimal" autoComplete="off" placeholder="300" value={qtd} onChange={(e) => setQtd(e.target.value)} required />
            </label>
          </div>
          <div className="fin-unidade__total" aria-live="polite">
            <span>{totalOk ? `${qtdTxt(q)} × ${unitTxt(u)}` : 'Valor da unidade × quantidade'}</span>
            <b>{totalOk ? reais(totalUnidade(q, u)) : 'R$ 0,00'}</b>
          </div>
        </div>
      )}

      <label className="fin-campo"><span>Descrição</span>
        <input name="descricao" defaultValue={inicial.descricao} placeholder={modo === 'unidade' ? (tipo === 'custo' ? 'Ex.: Pulseira' : 'Ex.: Ingresso 1º lote') : tipo === 'custo' ? 'Ex.: Cachê do DJ · 2ª parcela' : 'Ex.: Bilheteria do 1º lote'} required maxLength={140} />
      </label>

      <fieldset className="fin-campo" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="fin-legenda" style={{ marginBottom: 8 }}>Categoria</legend>
        <div className="fin-chips">
          {lista.map((c) => (
            <label key={c}><input type="radio" name="categoria" value={c} checked={cat === c} onChange={() => setCat(c)} /><span>{c}</span></label>
          ))}
          <label><input type="radio" name="categoria" value="" checked={cat === 'outra'} onChange={() => setCat('outra')} /><span>+ Outra</span></label>
        </div>
        {cat === 'outra' ? <input name="categoriaOutra" placeholder="Nome da categoria" defaultValue={catInicial === 'outra' ? inicial.categoria : ''} maxLength={40} required style={{ marginTop: 10 }} /> : null}
      </fieldset>

      <div className="fin-campo"><span>Situação</span>
        {!temPag ? (
          <div className="fin-alternar" role="radiogroup" aria-label="Situação">
            <label><input type="radio" name="quitado" value="sim" checked={quitado} onChange={() => setQuitado(true)} /><span>{tipo === 'custo' ? 'Pago' : 'Recebido'}</span></label>
            <label><input type="radio" name="quitado" value="nao" checked={!quitado} onChange={() => setQuitado(false)} /><span className="pendente">{tipo === 'custo' ? 'A pagar' : 'A receber'}</span></label>
          </div>
        ) : quitadoPelosPag ? (
          <>
            <input type="hidden" name="quitado" value="sim" />
            <p className="fin-aviso fin-aviso--ok" style={{ margin: 0 }}>{passou ? 'Os pagamentos passam do total.' : 'Pago: os pagamentos abaixo somam o total.'}</p>
          </>
        ) : (
          <>
            <div className="fin-alternar" role="radiogroup" aria-label="Situação">
              <label><input type="radio" name="quitado" value="sim" checked={quitarSaldo} onChange={() => setQuitarSaldo(true)} /><span>Pago</span></label>
              <label><input type="radio" name="quitado" value="nao" checked={!quitarSaldo} onChange={() => setQuitarSaldo(false)} /><span className="pendente">Parcial</span></label>
            </div>
            <small style={{ display: 'block', marginTop: 8, color: 'var(--text-muted)', fontSize: 13 }}>
              {quitarSaldo ? `Ao salvar, entra o pagamento do saldo de ${reais(Math.max(0, falta))} com a data de hoje e o lançamento fica pago.` : `Pago ${reais(somaPag)} · falta ${reais(Math.max(0, falta))}.`}
            </small>
          </>
        )}
      </div>

      {mostrarPag ? (
        <div className="fin-pags">
          <div className="fin-pags__cab"><b>Pagamentos (sinal e parcelas)</b><small>o valor acima é o total; aqui entra o que já foi pago</small></div>
          {temPag || existentes.length ? (
            <div className="fin-pags__resumo" aria-live="polite">
              <div><span>Total</span><b>{reais(totalLanc)}</b></div>
              <div><span>Pago</span><b className="verde">{reais(somaPag)}</b></div>
              <div><span>Falta</span><b className={falta > 0 ? 'ambar' : falta < 0 ? 'vermelho' : ''}>{reais(Math.max(0, falta))}</b></div>
            </div>
          ) : null}
          {existentes.length ? (
            <ul className="fin-pags__lista" aria-label="Pagamentos já registrados">
              {existentes.map((p) => {
                const fora = tirados.includes(p.id);
                return (
                  <li key={p.id} className={fora ? 'fin-pags__fora' : undefined}>
                    <span className="fin-pags__item">
                      <b>{reais(p.valor)}</b>
                      <small>{p.descricao} · {dataCurta(p.data)}{p.comprovanteId ? <> · <a href={`/painel/financeiro/comprovante/${p.comprovanteId}`} target="_blank" rel="noreferrer">comprovante</a></> : null}</small>
                    </span>
                    <label className="fin-check" style={{ fontSize: 13 }}>
                      <input type="checkbox" name="removerPagamento" value={p.id} checked={fora} onChange={(e) => setTirados(e.target.checked ? [...tirados, p.id] : tirados.filter((x) => x !== p.id))} />remover
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {novosPag.map((p, i) => <LinhaPagamento key={p.k} p={p} n={ficam.length + i} mudar={(m) => mudarPag(p.k, m)} tirar={() => setNovosPag(novosPag.filter((x) => x.k !== p.k))} />)}
          <input type="hidden" name="pagNovos" value={novosPag.map((p) => p.k).join(',')} />
          {passou ? <p className="fin-aviso fin-aviso--erro" role="alert" style={{ margin: 0 }}>Os pagamentos somam {reais(somaPag)} e passam do total ({reais(totalLanc)}). Confira os valores.</p> : null}
          <div className="fin-pags__botoes">
            <button type="button" className="fin-mini" onClick={novoPag}>+ {ficam.length + novosPag.length === 0 ? 'Registrar sinal' : 'Adicionar parcela'}</button>
          </div>
        </div>
      ) : null}

      <div className="fin-linha2">
        <label className="fin-campo"><span>Data</span><input type="date" name="data" defaultValue={inicial.data} required /></label>
        {!quitadoEfetivo ? <label className="fin-campo"><span>{temPag ? 'Vencimento do saldo' : 'Vencimento'}</span><input type="date" name="vencimento" defaultValue={inicial.vencimento ?? ''} /></label> : <span />}
      </div>

      <div className="fin-anexo">
        <Clipe className="" />
        <b>{jaTem.length || novos.length ? 'Comprovantes' : 'Anexar comprovantes'}</b>
        <small>opcional · foto, PDF ou print · pode anexar vários (até 4 MB por envio)</small>
        {jaTem.length ? (
          <ul className="fin-anexo__lista" aria-label="Comprovantes já anexados">
            {jaTem.map((c, i) => (
              <li key={c.id} className="fin-anexo__arquivo">
                <a href={`/painel/financeiro/comprovante/${c.id}`} target="_blank" rel="noreferrer">{i + 1}. {c.nome}</a>
                <label className="fin-check" style={{ fontSize: 13 }}><input type="checkbox" name="removerComprovante" value={c.id} />remover</label>
              </li>
            ))}
          </ul>
        ) : null}
        {novos.length ? (
          <ul className="fin-anexo__lista" aria-label="Comprovantes novos">
            {novos.map((f, i) => (
              <li key={`${f.name}-${i}`} className="fin-anexo__arquivo">
                <span>{f.name} · {mb(f.size)}</span>
                <button type="button" className="fin-mini" onClick={() => aplicar(novos.filter((_, j) => j !== i))} aria-label={`Tirar ${f.name}`}>tirar</button>
              </li>
            ))}
          </ul>
        ) : null}
        {totalNovos > 4 * 1024 * 1024 ? <p className="fin-aviso fin-aviso--erro" role="alert">Os novos somam {mb(totalNovos)}: passa de 4 MB. Salve com parte deles e adicione o resto depois, editando o lançamento.</p> : null}
        <input ref={campoArq} type="file" name="comprovante" multiple hidden tabIndex={-1} aria-hidden />
        <input type="file" accept="image/*,application/pdf" multiple hidden onChange={escolher} id="arq" />
        <input type="file" accept="image/*" capture="environment" hidden onChange={escolher} id="cam" />
        <div className="fin-anexo__botoes">
          <label htmlFor="cam" className="fin-mini"><Camera />{jaTem.length || novos.length ? 'Mais uma foto' : 'Câmera'}</label>
          <label htmlFor="arq" className="fin-mini"><Arquivo />{jaTem.length || novos.length ? 'Mais arquivos' : 'Arquivos'}</label>
        </div>
      </div>

      {socios ? (
        <label className="fin-check">
          <input type="checkbox" name="mostrarAoSocio" defaultChecked={inicial.mostrarAoSocio} />
          <span>Mostrar os comprovantes aos sócios<small>O lançamento aparece para eles de qualquer jeito; você escolhe se os comprovantes também aparecem.</small></span>
        </label>
      ) : null}

      {estado?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert">{estado.erro}</p> : null}
      <div className="fin-salvar">
        <button className="botao botao--lg" disabled={enviando}>{enviando ? 'Salvando…' : inicial.id ? 'Salvar alteração' : 'Salvar lançamento'}</button>
      </div>
    </form>
  );
}

// Um pagamento novo (sinal ou parcela): valor, data, descrição e comprovante opcional (foto reduzida no aparelho).
function LinhaPagamento({ p, n, mudar, tirar }: { p: PagNovo; n: number; mudar: (m: Partial<PagNovo>) => void; tirar: () => void }) {
  const campo = useRef<HTMLInputElement>(null);
  const idArq = `pag-arq-${p.k}`;
  function guardar(f: File | null) {
    const dt = new DataTransfer(); if (f) dt.items.add(f);
    if (campo.current) campo.current.files = dt.files;
    mudar({ arquivo: f });
  }
  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) guardar(await reduzirFoto(f));
  }
  return (
    <div className="fin-pags__novo">
      <div className="fin-linha2">
        <label className="fin-campo"><span>Valor pago (R$)</span>
          <input name={`pag_${p.k}_valor`} inputMode="decimal" autoComplete="off" placeholder="0,00" value={p.valor} onChange={(e) => mudar({ valor: e.target.value })} required />
        </label>
        <label className="fin-campo"><span>Data</span><input type="date" name={`pag_${p.k}_data`} value={p.data} onChange={(e) => mudar({ data: e.target.value })} required /></label>
      </div>
      <label className="fin-campo"><span>Descrição</span>
        <input name={`pag_${p.k}_desc`} value={p.desc} onChange={(e) => mudar({ desc: e.target.value })} placeholder={proximaDescricao(n)} maxLength={60} />
      </label>
      <input ref={campo} type="file" name={`pag_${p.k}_arq`} hidden tabIndex={-1} aria-hidden />
      <input type="file" accept="image/*,application/pdf" hidden id={idArq} onChange={escolher} />
      <div className="fin-pags__novo-pe">
        {p.arquivo ? <span>{p.arquivo.name} <button type="button" className="fin-mini" style={{ height: 28 }} onClick={() => guardar(null)}>tirar</button></span>
          : <label htmlFor={idArq} className="fin-mini"><Clipe className="" />Comprovante (opcional)</label>}
        <button type="button" className="fin-mini fin-mini--perigo" onClick={tirar}>Remover</button>
      </div>
    </div>
  );
}
