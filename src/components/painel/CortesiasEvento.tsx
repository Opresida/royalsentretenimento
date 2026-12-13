'use client';
// Aba "Cortesias" do evento no /painel: links dos sócios (copiar, teto, ligar/desligar) e quem pegou cortesia por cada um.
// Dois tipos: link do convidado (nominal, ele preenche) e gerador do sócio (12/12/2026: o sócio gera o QR e manda no WhatsApp).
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

function Copiar({ texto, rotulo = 'Copiar link' }: { texto: string; rotulo?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="fin-mini" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1800); }}>
      {ok ? 'Copiado ✓' : rotulo}
    </button>
  );
}

export function NovoLinkCortesia({ eventoId }: { eventoId: number }) {
  const [e, acao, enviando] = useActionState<Estado, FormData>(novoLinkCortesia, null);
  const [modo, setModo] = useState<'gerador' | 'link'>('gerador');
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="pn-form" style={{ maxWidth: 720 }}>
      <input type="hidden" name="eventoId" value={eventoId} />
      <fieldset className="fin-campo" style={{ border: 0, padding: 0, margin: 0 }}>
        <span>Tipo</span>
        <label className="fin-check"><input type="radio" name="modo" value="gerador" checked={modo === 'gerador'} onChange={() => setModo('gerador')} />
          <span>Gerador do sócio (QR na hora, não nominal)<small>O sócio abre o link dele no celular, toca em &quot;Gerar cortesia&quot; e manda o QR no WhatsApp para quem quiser. Sai como &quot;Cortesia &lt;sócio&gt;&quot;. O link é só dele.</small></span></label>
        <label className="fin-check"><input type="radio" name="modo" value="link" checked={modo === 'link'} onChange={() => setModo('link')} />
          <span>Link para o convidado preencher (nominal)<small>Quem abre preenche nome e e-mail e recebe o convite no nome dele. Um e-mail = uma cortesia.</small></span></label>
      </fieldset>
      <label className="fin-campo"><span>Nome do sócio (aparece na página e no convite)</span><input name="socio" required maxLength={60} placeholder="Ex.: Renan" /></label>
      <label className="fin-campo"><span>Teto de cortesias deste {modo === 'gerador' ? 'gerador' : 'link'} (opcional)</span>
        <input key={modo} type="number" name="limite" defaultValue={modo === 'gerador' ? 100 : ''} min={1} max={5000} step={1} inputMode="numeric" placeholder="sem teto" style={{ maxWidth: 160 }} />
      </label>
      <Aviso e={e} />
      <div><button className="botao botao--sm" disabled={enviando}>{enviando ? 'Criando…' : modo === 'gerador' ? 'Criar gerador' : 'Criar link'}</button></div>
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
      <label className="fin-check"><input type="checkbox" name="ativo" defaultChecked={l.ativo} /><span>{l.modo === 'gerador' ? 'Gerador ligado' : 'Link ligado'}<small>{l.modo === 'gerador' ? 'Desligado, o sócio não gera mais cortesias. As que ele já mandou continuam valendo (cancele uma a uma se precisar).' : 'Desligado, a página avisa que o link foi desligado e ninguém pega cortesia.'}</small></span></label>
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
        const gerador = l.modo === 'gerador';
        return (
          <section key={l.id} className="pn-setor" aria-label={`${gerador ? 'Gerador' : 'Link'} de ${l.socio}`}>
            <header>
              <div className="pn-setor__nome"><b>{l.socio}</b>
                <span className="pn-st pn-st--ouro">{gerador ? 'gerador do sócio' : 'link do convidado'}</span>
                <span className={`pn-st ${l.ativo ? 'pn-st--ativo' : 'pn-st--desligado'}`}>{l.ativo ? 'ligado' : 'desligado'}</span>
                <span className="fin-sub" style={{ margin: 0 }}>{validas.length} {validas.length === 1 ? 'cortesia' : 'cortesias'}{l.limite != null ? ` de ${l.limite}` : ' · sem teto'} · {validas.filter((c) => c.entrou).length} já entraram</span>
              </div>
              <Copiar texto={l.url} rotulo={gerador ? 'Copiar gerador' : 'Copiar link'} />
            </header>
            <div className="pn-setor__corpo">
              {gerador ? <p className="fin-sub" style={{ margin: '0 0 6px' }}>Mande este link SÓ para {l.socio}: quem tiver ele gera cortesias no nome dele. <a href={l.url} target="_blank" rel="noopener noreferrer">Abrir o gerador</a></p> : null}
              <p className="fin-sub" style={{ wordBreak: 'break-all', margin: '0 0 12px' }}>{l.url}</p>
              {l.cortesias.length ? (
                <div className="fin-tabela-rolo">
                  <table className="pn-tabela">
                    <thead><tr><th>{gerador ? 'Para quem (anotação)' : 'Convidado'}</th><th>{gerador ? 'Ingresso' : 'E-mail'}</th><th>Quando</th><th>Código</th><th>Portaria</th><th></th></tr></thead>
                    <tbody>
                      {l.cortesias.map((c) => (
                        <tr key={c.id}>
                          <td>{gerador ? (c.para ?? '—') : c.nome}</td>
                          {gerador
                            ? <td data-r="Ingresso">{c.status === 'cortesia' ? <Copiar texto={c.ingresso} rotulo="Copiar link do ingresso" /> : '—'}</td>
                            : <td data-r="E-mail" className="pn-larga">{c.email}{c.emailEnviado ? '' : ' · e-mail pendente'}</td>}
                          <td data-r="Quando">{quando(c.criadoEm)}</td>
                          <td data-r="Código">{c.codigo.slice(0, 4)}-{c.codigo.slice(4)}</td>
                          <td data-r="Portaria">{c.status !== 'cortesia' ? <span className="pn-st pn-st--desligado">cancelada</span> : c.entrou ? <span className="pn-st pn-st--ativo">entrou</span> : <span className="pn-st">ainda não</span>}</td>
                          <td>{c.status === 'cortesia' && !c.entrou ? (
                            <form action={cancelarCortesiaAcao} onSubmit={(ev) => { if (!confirm(`Cancelar a cortesia ${gerador ? (c.para ? `(${c.para})` : c.codigo) : `de ${c.nome}`}? O QR deixa de valer.`)) ev.preventDefault(); }}>
                              <input type="hidden" name="pedidoId" value={c.id} /><input type="hidden" name="eventoId" value={eventoId} />
                              <button className="fin-mini fin-mini--perigo">Cancelar</button>
                            </form>
                          ) : null}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="fin-sub">{gerador ? `${l.socio} ainda não gerou cortesia.` : 'Ninguém pegou cortesia por este link ainda.'}</p>}
              <details className="pn-editar" style={{ marginTop: 14 }}>
                <summary>{gerador ? 'Editar gerador (nome, teto, ligar/desligar)' : 'Editar link (nome, teto, ligar/desligar)'}</summary>
                <EditarLink l={l} />
              </details>
            </div>
          </section>
        );
      })}
    </>
  );
}
