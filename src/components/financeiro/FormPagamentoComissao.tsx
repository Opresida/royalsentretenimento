'use client';
// "Marcar como pago" de um promoter no fechamento das comissões: data do pagamento e comprovante opcional (foto reduzida
// no aparelho, como no lançamento do Financeiro). Só registro: a Royals paga o Pix por fora.
import { useActionState, useRef, useState } from 'react';
import { marcarPagoAcao, type EstadoPagamento } from '@/app/painel/_financeiro/acoes-promoters';
import { enviarSemLimpar } from '@/components/painel/enviar';
import { reduzirFoto } from './FormLancamento';
import { Arquivo, Camera } from './icones';

export function FormPagamentoComissao({ itemId, finId, hoje, nome }: { itemId: number; finId: number; hoje: string; nome: string }) {
  const [estado, acao, enviando] = useActionState<EstadoPagamento, FormData>(marcarPagoAcao, null);
  const [arquivo, setArquivo] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const idArq = `pg-arq-${itemId}`, idCam = `pg-cam-${itemId}`;

  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const menor = await reduzirFoto(f);
    const dt = new DataTransfer(); dt.items.add(menor);
    if (campo.current) campo.current.files = dt.files;
    setArquivo(`${menor.name} · ${(menor.size / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
  }

  return (
    <details className="fin-detalhes pc-pagar">
      <summary className="fin-mini fin-mini--ouro">Marcar como pago</summary>
      {/* onSubmit (sem o reset do React 19): um erro (data no futuro, arquivo errado) não apaga a data nem o comprovante */}
      <form onSubmit={enviarSemLimpar(acao)} className="pc-pagar__form" aria-label={`Pagamento de ${nome}`}>
        <input type="hidden" name="itemId" value={itemId} />
        <input type="hidden" name="finId" value={finId} />
        <label className="fin-campo"><span>Data do pagamento</span><input type="date" name="data" defaultValue={hoje} max={hoje} required /></label>
        <div className="pc-pagar__anexo">
          <span className="fin-rot">Comprovante (opcional)</span>
          {arquivo ? <small className="fin-sub" style={{ margin: 0 }}>{arquivo}</small> : null}
          <input ref={campo} type="file" name="comprovante" accept="image/*,application/pdf" hidden onChange={escolher} id={idArq} />
          <input type="file" accept="image/*" capture="environment" hidden onChange={escolher} id={idCam} />
          <div className="pc-pagar__botoes">
            <label htmlFor={idCam} className="fin-mini"><Camera />Câmera</label>
            <label htmlFor={idArq} className="fin-mini"><Arquivo />Arquivo</label>
          </div>
        </div>
        {estado?.erro ? <p className="fin-aviso fin-aviso--erro" role="alert" style={{ margin: 0 }}>{estado.erro}</p> : null}
        <button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : 'Confirmar pagamento'}</button>
      </form>
    </details>
  );
}
