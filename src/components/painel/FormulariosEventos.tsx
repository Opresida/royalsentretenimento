'use client';
// Formulários do /painel/eventos: dados do evento, setores, produtos (lotes e comissão), programa de promoters e duplicar.
import { enviarSemLimpar } from './enviar';
import { useActionState, useState } from 'react';
import { duplicarDeOutro, salvarEventoVenda, salvarPrograma, salvarProduto, salvarSetor, type Estado } from '@/app/painel/_eventos/acoes';

function Aviso({ e }: { e: Estado }) {
  if (e?.erro) return <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p>;
  if (e?.ok) return <p className="fin-aviso fin-aviso--ok" role="status">{e.ok}</p>;
  return null;
}

const reaisTxt = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
const pctTxt = (bp: number | null | undefined) => (bp == null ? '' : String(bp / 100).replace('.', ','));
/** Date → "AAAA-MM-DDTHH:MM" no horário de Manaus (campo datetime-local) */
function manausLocal(d: Date | string | null | undefined): string {
  if (!d) return '';
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(d)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

type Edicao = { id: number; nome: string; data: string | null; status: string };
type Dup = { id: number; nome: string; data: string | null; setores: number };
type EvForm = {
  id?: number; nome?: string | null; slug?: string; data?: string | null; hora?: string | null; capacidade?: number; local?: string | null; endereco?: string | null;
  cidade?: string | null; recorrencia?: string | null; lineup?: unknown; reservaMinutos?: number; vendasAbertas?: boolean; cor?: string | null;
  comboNoQr?: boolean; finEventoId?: number | null;
};

const dataBr = (iso: string | null) => (iso ? iso.split('-').reverse().join('/') : 'sem data');

export function FormEventoVenda({ ev, edicoes, duplicaveis, temPedidos }: { ev: EvForm; edicoes: Edicao[]; duplicaveis?: Dup[]; temPedidos?: boolean }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(salvarEventoVenda, null);
  const [nome, setNome] = useState(ev.nome ?? '');
  const [slug, setSlug] = useState(ev.slug ?? '');
  const [slugMexido, setSlugMexido] = useState(!!ev.id);
  const sugerido = nome.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const lineup = Array.isArray(ev.lineup) ? (ev.lineup as { grupo: string; nomes: string[] }[]).map((g) => `${g.grupo}: ${g.nomes.join(', ')}`).join('\n') : '';
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form">
      {ev.id ? <input type="hidden" name="id" value={ev.id} /> : null}
      <div className="pn-grade pn-grade--2">
        <label className="fin-campo"><span>Nome do evento</span><input name="nome" value={nome} onChange={(x) => { setNome(x.target.value); }} required maxLength={80} /></label>
        <label className="fin-campo"><span>Endereço do checkout</span>
          <input name="slug" value={slugMexido ? slug : sugerido} onChange={(x) => { setSlugMexido(true); setSlug(x.target.value.toLowerCase()); }} required maxLength={40} pattern="[a-z0-9]+(-[a-z0-9]+)*" readOnly={temPedidos} />
          <small>royalsentretenimento.com/<b>{(slugMexido ? slug : sugerido) || '…'}</b>/checkout{temPedidos ? ' · não muda depois do primeiro pedido' : ''}</small>
        </label>
      </div>
      <div className="pn-grade pn-grade--3">
        <label className="fin-campo"><span>Data</span><input type="date" name="data" defaultValue={ev.data ?? ''} required /></label>
        <label className="fin-campo"><span>Abertura</span><input type="time" name="hora" defaultValue={ev.hora ?? ''} /></label>
        <label className="fin-campo"><span>Lotação total</span><input type="number" name="capacidade" min={1} max={100000} step={1} defaultValue={ev.capacidade ?? ''} required inputMode="numeric" /></label>
      </div>
      <div className="pn-grade pn-grade--3">
        <label className="fin-campo"><span>Local</span><input name="local" defaultValue={ev.local ?? ''} maxLength={80} /></label>
        <label className="fin-campo"><span>Endereço do local</span><input name="endereco" defaultValue={ev.endereco ?? ''} maxLength={120} /></label>
        <label className="fin-campo"><span>Cidade</span><input name="cidade" defaultValue={ev.cidade ?? ''} maxLength={60} /></label>
      </div>
      <label className="fin-campo"><span>Edição no Financeiro</span>
        <select name="finEventoId" defaultValue={ev.finEventoId ?? ''}>
          <option value="">Ainda não ligar</option>
          {edicoes.map((x) => <option key={x.id} value={x.id}>{x.nome} · {dataBr(x.data)}{x.status === 'fechado' ? ' (fechado)' : ''}</option>)}
        </select>
        <small>As vendas pagas entram sozinhas como receita dessa edição (aba Ingressos do Financeiro).</small>
      </label>
      <details className="pn-editar">
        <summary>Mais detalhes (line-up, recorrência, cor, reserva)</summary>
        <label className="fin-campo"><span>Line-up</span><textarea name="lineup" defaultValue={lineup} rows={3} placeholder={'Uma linha por grupo, no formato  Grupo: Nome, Nome'} /></label>
        <div className="pn-grade pn-grade--3">
          <label className="fin-campo"><span>Recorrência</span><input name="recorrencia" defaultValue={ev.recorrencia ?? ''} maxLength={80} /></label>
          <label className="fin-campo"><span>Reserva enquanto paga (min)</span><input type="number" name="reservaMinutos" min={5} max={60} defaultValue={ev.reservaMinutos ?? 15} /></label>
          <label className="fin-campo"><span>Cor do evento</span><input name="cor" defaultValue={ev.cor ?? ''} placeholder="#BB9E38" maxLength={7} /></label>
        </div>
      </details>
      <label className="fin-check"><input type="checkbox" name="vendasAbertas" defaultChecked={ev.vendasAbertas ?? false} /><span>Vendas abertas<small>Desligado, o checkout mostra o evento mas não vende.</small></span></label>
      <label className="fin-check"><input type="checkbox" name="comboNoQr" defaultChecked={ev.comboNoQr ?? false} /><span>Combo retirado no QR<small>Deixa pronto o botão &quot;combo retirado&quot; na portaria. Nesta fase é só o campo; o combo continua informativo.</small></span></label>
      {!ev.id && duplicaveis?.length ? (
        <label className="fin-campo"><span>Duplicar de outro evento</span>
          <select name="duplicarDe" defaultValue="">
            <option value="">Começar vazio</option>
            {duplicaveis.map((d) => <option key={d.id} value={d.id}>{d.nome} · {dataBr(d.data)} ({d.setores} {d.setores === 1 ? 'setor' : 'setores'})</option>)}
          </select>
          <small>Copia setores, produtos, lotes (sem as datas de virada), comissões e o programa de promoters.</small>
        </label>
      ) : null}
      <Aviso e={e} />
      <div><button className="botao" disabled={enviando}>{enviando ? 'Salvando…' : ev.id ? 'Salvar evento' : 'Criar evento'}</button></div>
    </form>
  );
}

export function FormDuplicar({ id, opcoes }: { id: number; opcoes: Dup[] }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(duplicarDeOutro, null);
  if (!opcoes.length) return null;
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form" style={{ maxWidth: 640 }}>
      <input type="hidden" name="id" value={id} />
      <label className="fin-campo"><span>Duplicar de outro evento</span>
        <select name="origem" defaultValue="" required>
          <option value="" disabled>Escolha o evento</option>
          {opcoes.map((d) => <option key={d.id} value={d.id}>{d.nome} · {dataBr(d.data)} ({d.setores} {d.setores === 1 ? 'setor' : 'setores'})</option>)}
        </select>
        <small>Copia setores, produtos, lotes (sem as datas de virada), comissões e o programa de promoters.</small>
      </label>
      <Aviso e={e} />
      <div><button className="botao botao--secundario" disabled={enviando}>{enviando ? 'Copiando…' : 'Duplicar'}</button></div>
    </form>
  );
}

type SetorForm = { id?: number; nome?: string; capacidade?: number | null; cor?: string | null };
export function FormSetor({ eventoId, setor }: { eventoId: number; setor?: SetorForm }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(salvarSetor, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form">
      <input type="hidden" name="eventoId" value={eventoId} />
      {setor?.id ? <input type="hidden" name="id" value={setor.id} /> : null}
      <div className="pn-grade pn-grade--3">
        <label className="fin-campo"><span>Nome do setor</span><input name="nome" defaultValue={setor?.nome ?? ''} required maxLength={30} style={{ textTransform: 'uppercase' }} /></label>
        <label className="fin-campo"><span>Lotação do setor</span><input type="number" name="capacidade" min={1} step={1} defaultValue={setor?.capacidade ?? ''} inputMode="numeric" /><small>Vazio = só a lotação do evento.</small></label>
        <label className="fin-campo"><span>Cor do selo</span><input name="cor" defaultValue={setor?.cor ?? ''} placeholder="#F28C28" maxLength={7} /><small>Vazio = automática.</small></label>
      </div>
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : setor?.id ? 'Salvar setor' : '+ Criar setor'}</button></div>
    </form>
  );
}

type LoteLinha = { id?: number | null; nome: string; preco: string; viraEm: string; quantidade: string; vendidos?: number };
type ProdutoForm = {
  id?: number; nome?: string; pessoas?: number; acompanha?: string[]; vantagens?: string | null; reserva50?: boolean; maxPorPedido?: number; ativo?: boolean;
  comInfluencerTipo?: string | null; comInfluencerValor?: number | null; comRecrutadorTipo?: string | null; comRecrutadorValor?: number | null;
  comEquipeTipo?: string | null; comEquipeValor?: number | null;
  lotes?: { id: number; nome: string; preco: number; viraEm: Date | string | null; quantidade: number | null; vendidos: number }[];
};

function CampoComissao({ nome, rotulo, ajuda, tipo, valor }: { nome: string; rotulo: string; ajuda: string; tipo?: string | null; valor?: number | null }) {
  const [t, setT] = useState(tipo === 'pct' ? 'pct' : 'reais');
  return (
    <label className="fin-campo"><span>{rotulo}</span>
      <div className="pn-valor-tipo">
        <input name={`${nome}Valor`} defaultValue={t === 'pct' ? pctTxt(valor) : reaisTxt(valor)} inputMode="decimal" placeholder="vazio" aria-label={`${rotulo}: valor`} />
        <select name={`${nome}Tipo`} value={t} onChange={(x) => setT(x.target.value)} aria-label={`${rotulo}: R$ ou %`}><option value="reais">R$</option><option value="pct">%</option></select>
      </div>
      <small>{ajuda}</small>
    </label>
  );
}

export function FormProduto({ eventoId, setorId, produto }: { eventoId: number; setorId: number; produto?: ProdutoForm }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(salvarProduto, null);
  const [lotes, setLotes] = useState<LoteLinha[]>(
    produto?.lotes?.length
      ? produto.lotes.map((l) => ({ id: l.id, nome: l.nome, preco: reaisTxt(l.preco), viraEm: manausLocal(l.viraEm), quantidade: l.quantidade == null ? '' : String(l.quantidade), vendidos: l.vendidos }))
      : [{ nome: '1º lote', preco: '', viraEm: '', quantidade: '' }],
  );
  const muda = (i: number, k: keyof LoteLinha, v: string) => setLotes((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form">
      <input type="hidden" name="eventoId" value={eventoId} />
      <input type="hidden" name="setorId" value={setorId} />
      {produto?.id ? <input type="hidden" name="id" value={produto.id} /> : null}
      <input type="hidden" name="lotes" value={JSON.stringify(lotes.map(({ vendidos: _v, ...l }) => { void _v; return l; }))} />
      <div className="pn-grade pn-grade--3">
        <label className="fin-campo"><span>Produto</span><input name="nome" defaultValue={produto?.nome ?? ''} required maxLength={80} placeholder="Ex.: Individual, Camarote p/ 10" /></label>
        <label className="fin-campo"><span>Quantas pessoas entram</span><input type="number" name="pessoas" min={1} max={100} defaultValue={produto?.pessoas ?? 1} required /></label>
        <label className="fin-campo"><span>Máximo por pedido</span><input type="number" name="maxPorPedido" min={1} max={50} defaultValue={produto?.maxPorPedido ?? 10} required /></label>
      </div>
      <div className="pn-grade pn-grade--2">
        <label className="fin-campo"><span>O que acompanha (lista livre)</span><textarea name="acompanha" rows={2} defaultValue={(produto?.acompanha ?? []).join('\n')} placeholder="Um item por linha" /><small>Só informativo: aparece no checkout.</small></label>
        <label className="fin-campo"><span>Vantagens (o comprador vê)</span><textarea name="vantagens" rows={2} defaultValue={produto?.vantagens ?? ''} maxLength={300} /></label>
      </div>
      <div className="pn-grade pn-grade--2">
        <label className="fin-check"><input type="checkbox" name="reserva50" defaultChecked={produto?.reserva50 ?? false} /><span>Aceita reserva de 50%<small>Metade agora, o resto na porta.</small></span></label>
        {produto?.id ? <label className="fin-check"><input type="checkbox" name="ativo" defaultChecked={produto.ativo ?? true} /><span>À venda<small>Desligado, some do checkout (os pedidos continuam).</small></span></label> : null}
      </div>

      <div className="fin-campo"><span>Lotes</span>
        <p className="pn-dica">O comprador paga o preço do primeiro lote aberto. O lote vira na data, quando vende a quantidade, ou o que vier primeiro. Os dois vazios = até esgotar.</p>
        {lotes.map((l, i) => (
          <div key={i} className="pn-linha-lote">
            <label className="fin-campo"><span>Lote</span><input value={l.nome} onChange={(x) => muda(i, 'nome', x.target.value)} maxLength={40} aria-label={`Nome do lote ${i + 1}`} /></label>
            <label className="fin-campo"><span>Preço (R$)</span><input value={l.preco} onChange={(x) => muda(i, 'preco', x.target.value)} inputMode="decimal" required aria-label={`Preço do lote ${i + 1}`} /></label>
            <label className="fin-campo"><span>Vira em (Manaus)</span><input type="datetime-local" value={l.viraEm} onChange={(x) => muda(i, 'viraEm', x.target.value)} aria-label={`Data de virada do lote ${i + 1}`} /></label>
            <label className="fin-campo"><span>Ou com</span><input type="number" min={1} value={l.quantidade} onChange={(x) => muda(i, 'quantidade', x.target.value)} placeholder="vendidos" aria-label={`Quantidade do lote ${i + 1}`} />{l.vendidos ? <small>{l.vendidos} vendido{l.vendidos === 1 ? '' : 's'}</small> : null}</label>
            <button type="button" className="fin-mini fin-mini--perigo" onClick={() => setLotes((ls) => ls.filter((_, j) => j !== i))} disabled={lotes.length === 1 || !!l.vendidos} aria-label={`Tirar o lote ${i + 1}`}>Tirar</button>
          </div>
        ))}
        <div><button type="button" className="fin-mini" onClick={() => setLotes((ls) => [...ls, { nome: `${ls.length + 1}º lote`, preco: '', viraEm: '', quantidade: '' }])} disabled={lotes.length >= 10}>+ Lote</button></div>
      </div>

      <div className="fin-campo"><span>Comissão deste produto</span>
        <p className="pn-dica">Por unidade vendida, em R$ ou %. O extra da equipe é <b>pago por cima</b> pela Royals: não sai da comissão do influencer. Vazio = sem valor ainda.</p>
        <div className="pn-comissao">
          <CampoComissao nome="comInfluencer" rotulo="Influencer" ajuda="Venda pelo link do influencer." tipo={produto?.comInfluencerTipo} valor={produto?.comInfluencerValor} />
          <CampoComissao nome="comRecrutador" rotulo="Recrutador · venda própria" ajuda="Venda pelo link do recrutador." tipo={produto?.comRecrutadorTipo} valor={produto?.comRecrutadorValor} />
          <CampoComissao nome="comEquipe" rotulo="Recrutador · extra da equipe" ajuda="Sobre cada venda dos influencers dele, por cima." tipo={produto?.comEquipeTipo} valor={produto?.comEquipeValor} />
        </div>
      </div>
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : produto?.id ? 'Salvar produto' : '+ Criar produto'}</button></div>
    </form>
  );
}

export function FormPrograma({ eventoId, ligado, setorConvidadosId, setores, convidadosLimite }: { eventoId: number; ligado: boolean; setorConvidadosId: number | null; setores: { id: number; nome: string }[]; convidadosLimite: number }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(salvarPrograma, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form" style={{ maxWidth: 720 }}>
      <input type="hidden" name="eventoId" value={eventoId} />
      <label className="fin-check"><input type="checkbox" name="programaPromoters" defaultChecked={ligado} /><span>Programa de promoters neste evento<small>Ligado, o link de cada promoter (?p=CODIGO) grava a venda no pedido e o checkout mostra &quot;Você veio pelo convite de…&quot;.</small></span></label>
      <label className="fin-campo"><span>Setor dos convidados free +2</span>
        <select name="setorConvidadosId" defaultValue={setorConvidadosId ?? ''}>
          <option value="">Ainda não definido</option>
          {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
        <small>Vale igual para todos os influencers e recrutadores deste evento, e é informado a todos.</small>
      </label>
      <label className="fin-campo"><span>Convidados free por promoter</span>
        <input type="number" name="convidadosLimite" defaultValue={convidadosLimite} min={0} max={20} step={1} inputMode="numeric" required style={{ maxWidth: 140 }} />
        <small>Quantos convidados cada influencer e recrutador pode pôr na lista deste evento (o padrão é 2). 0 = lista fechada.</small>
      </label>
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar programa'}</button></div>
    </form>
  );
}
