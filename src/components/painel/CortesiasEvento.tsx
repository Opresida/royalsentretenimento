'use client';
// Aba "Cortesias" do evento no /painel: links dos sócios (copiar, teto, ligar/desligar) e quem pegou cortesia por cada um.
import { useActionState, useState } from 'react';
import { novoLinkCortesia, salvarLinkCortesia, cancelarCortesiaAcao } from '@/app/painel/_eventos/acoes-cortesia';
import type { Estado } from '@/app/painel/_eventos/acoes';
import type { LinkPainel } from '@/lib/tickets/cortesias';
import { enviarSemLimpar } from './enviar';

function Aviso({ e }: { e: Estado }) {
  if (e?.erro) return <p className="fin-aviso fin-aviso--erro" role="alert">{e.erro}</p>;
  if (e?.ok) return <p className="fin-aviso fin-aviso--ok" role="status">{e.ok}</p>;
  return null;
}

const quando = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(d)).replace(',', ' às');

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="fin-mini" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1800); }}>
      {ok ? 'Copiado ✓' : 'Copiar link'}
    </button>
  );
}

export function NovoLinkCortesia({ eventoId }: { eventoId: number }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(novoLinkCortesia, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form" style={{ maxWidth: 720 }}>
      <input type="hidden" name="eventoId" value={eventoId} />
      <label className="fin-campo"><span>Nome do sócio (aparece na página e no convite)</span><input name="socio" required maxLength={60} placeholder="Ex.: Renan" /></label>
      <label className="fin-campo"><span>Teto de cortesias deste link (opcional)</span>
        <input type="number" name="limite" min={1} max={5000} step={1} inputMode="numeric" placeholder="sem teto" style={{ maxWidth: 160 }} />
      </label>
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Criando…' : 'Criar link'}</button></div>
    </form>
  );
}

function EditarLink({ l }: { l: LinkPainel }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(salvarLinkCortesia, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form" style={{ maxWidth: 720 }}>
      <input type="hidden" name="id" value={l.id} />
      <label className="fin-campo"><span>Nome do sócio</span><input name="socio" defaultValue={l.socio} required maxLength={60} /></label>
      <label className="fin-campo"><span>Teto de cortesias (vazio = sem teto)</span>
        <input type="number" name="limite" defaultValue={l.limite ?? ''} min={1} max={5000} step={1} inputMode="numeric" placeholder="sem teto" style={{ maxWidth: 160 }} />
      </label>
      <label className="fin-check"><input type="checkbox" name="ativo" defaultChecked={l.ativo} /><span>Link ligado<small>Desligado, a página avisa que o link foi desligado e ninguém pega cortesia.</small></span></label>
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Salvando…' : 'Salvar link'}</button></div>
    </form>
  );
}

export function LinksCortesia({ eventoId, links }: { eventoId: number; links: LinkPainel[] }) {
  if (!links.length) return <p className="fin-sub">Nenhum link ainda. Crie um por sócio abaixo.</p>;
  return (
    <>
      {links.map((l) => {
        const validas = l.cortesias.filter((c) => c.status === 'cortesia');
        return (
          <section key={l.id} className="pn-setor" aria-label={`Link de ${l.socio}`}>
            <header>
              <div className="pn-setor__nome"><b>{l.socio}</b>
                <span className={`pn-st ${l.ativo ? 'pn-st--ativo' : 'pn-st--desligado'}`}>{l.ativo ? 'ligado' : 'desligado'}</span>
                <span className="fin-sub" style={{ margin: 0 }}>{validas.length} {validas.length === 1 ? 'cortesia' : 'cortesias'}{l.limite != null ? ` de ${l.limite}` : ' · sem teto'} · {validas.filter((c) => c.entrou).length} já entraram</span>
              </div>
              <Copiar texto={l.url} />
            </header>
            <div className="pn-setor__corpo">
              <p className="fin-sub" style={{ wordBreak: 'break-all', margin: '0 0 12px' }}>{l.url}</p>
              {l.cortesias.length ? (
                <div className="fin-tabela-rolo">
                  <table className="pn-tabela">
                    <thead><tr><th>Convidado</th><th>E-mail</th><th>Quando</th><th>Código</th><th>Portaria</th><th></th></tr></thead>
                    <tbody>
                      {l.cortesias.map((c) => (
                        <tr key={c.id}>
                          <td>{c.nome}</td>
                          <td data-r="E-mail" className="pn-larga">{c.email}{c.emailEnviado ? '' : ' · e-mail pendente'}</td>
                          <td data-r="Quando">{quando(c.criadoEm)}</td>
                          <td data-r="Código">{c.codigo.slice(0, 4)}-{c.codigo.slice(4)}</td>
                          <td data-r="Portaria">{c.status !== 'cortesia' ? <span className="pn-st pn-st--desligado">cancelada</span> : c.entrou ? <span className="pn-st pn-st--ativo">entrou</span> : <span className="pn-st">ainda não</span>}</td>
                          <td>{c.status === 'cortesia' && !c.entrou ? (
                            <form action={cancelarCortesiaAcao} onSubmit={(ev) => { if (!confirm(`Cancelar a cortesia de ${c.nome}? O QR deixa de valer.`)) ev.preventDefault(); }}>
                              <input type="hidden" name="pedidoId" value={c.id} /><input type="hidden" name="eventoId" value={eventoId} />
                              <button className="fin-mini fin-mini--perigo">Cancelar</button>
                            </form>
                          ) : null}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="fin-sub">Ninguém pegou cortesia por este link ainda.</p>}
              <details className="pn-editar" style={{ marginTop: 14 }}>
                <summary>Editar link (nome, teto, ligar/desligar)</summary>
                <EditarLink l={l} />
              </details>
            </div>
          </section>
        );
      })}
    </>
  );
}
