'use client';
// Lançamento de custo ou receita. Pensado para o celular no meio do evento: valor grande, categoria em um toque,
// comprovantes opcionais, quantos precisar (câmera ou arquivo; 07/12/2026: vários no mesmo lançamento). Foto é reduzida no próprio aparelho antes de subir (máx. 1600 px, JPEG).
import { useActionState, useRef, useState } from 'react';
import { salvarLancamento, type Estado } from '@/app/painel/_financeiro/acoes';
import { lerNumero, qtdTxt, reais, totalUnidade, unitTxt } from '@/lib/financeiro/dinheiro';
import { Arquivo, Camera, Clipe } from './icones';

type Inicial = {
  id?: number; tipo: 'custo' | 'receita'; descricao?: string; categoria?: string; valor?: string; quitado?: boolean;
  quantidade?: string; valorUnitario?: string; // preenchidos = lançamento por unidade
  data: string; vencimento?: string | null; mostrarAoSocio?: boolean; comprovantes?: { id: number; nome: string }[];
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
  const [quitado, setQuitado] = useState(inicial.quitado ?? true);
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
          <input name="valor" inputMode="decimal" autoComplete="off" placeholder="0,00" defaultValue={inicial.valor} required className="fin-valor-grande" />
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
        <div className="fin-alternar" role="radiogroup" aria-label="Situação">
          <label><input type="radio" name="quitado" value="sim" checked={quitado} onChange={() => setQuitado(true)} /><span>{tipo === 'custo' ? 'Pago' : 'Recebido'}</span></label>
          <label><input type="radio" name="quitado" value="nao" checked={!quitado} onChange={() => setQuitado(false)} /><span className="pendente">{tipo === 'custo' ? 'A pagar' : 'A receber'}</span></label>
        </div>
      </div>

      <div className="fin-linha2">
        <label className="fin-campo"><span>Data</span><input type="date" name="data" defaultValue={inicial.data} required /></label>
        {!quitado ? <label className="fin-campo"><span>Vencimento</span><input type="date" name="vencimento" defaultValue={inicial.vencimento ?? ''} /></label> : <span />}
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
