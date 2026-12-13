'use client';
// Gerador de cortesias do sócio (/cortesia/gerar/<token>): "Gerar cortesia" → QR na hora + "Enviar no WhatsApp" (o sócio
// escolhe o contato) + "Baixar QR"; lista das cortesias dele com entrou/não entrou e cancelar. Pensado para o celular.
import { useActionState, useEffect, useRef } from 'react';
import { gerarCortesiaAcao, cancelarCortesiaGeradorAcao, type Cancelamento } from '@/app/cortesia/gerar/acoes';
import type { CortesiaGerada, Geracao } from '@/lib/tickets/gerador-cortesia';

type Props = {
  token: string; socio: string; ok: boolean; aviso: string | null;
  evento: { nome: string; quando: string }; limite: number | null; restam: number | null; cortesias: CortesiaGerada[];
};

/** mensagem curta do WhatsApp: evento, data, de quem é a cortesia e o link do ingresso (abre o QR) */
export const textoWhats = (evento: Props['evento'], socio: string, url: string) =>
  `Sua cortesia para a ${evento.nome} (${evento.quando}) é por conta de ${socio}. Abra o link e mostre o QR na entrada:\n${url}`;
const whats = (texto: string) => `https://wa.me/?text=${encodeURIComponent(texto)}`;
const caminho = (url: string) => { try { return new URL(url).pathname; } catch { return url; } };
const hora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(',', ' às');

function IconeWhats() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s1 2.5 1.1 2.7c.1.2 1.9 2.9 4.6 4.1 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" /></svg>;
}

function Cancelar({ token, c }: { token: string; c: CortesiaGerada }) {
  const [e, acao, enviando] = useActionState<Cancelamento, FormData>(cancelarCortesiaGeradorAcao, null);
  return (
    <form action={acao} onSubmit={(ev) => { if (!confirm(`Cancelar a cortesia ${c.codigoExibido}${c.para ? ` (${c.para})` : ''}? O QR deixa de valer na entrada.`)) ev.preventDefault(); }}>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="pedidoId" value={c.id} />
      <button className="gc-mini gc-mini--perigo" disabled={enviando}>{enviando ? 'Cancelando…' : 'Cancelar'}</button>
      {e?.erro ? <small className="gc-erro" role="alert">{e.erro}</small> : null}
    </form>
  );
}

export function GeradorCortesia({ token, socio, ok, aviso, evento, limite, restam, cortesias }: Props) {
  const [estado, gerar, gerando] = useActionState<Geracao | null, FormData>(gerarCortesiaAcao, null);
  const form = useRef<HTMLFormElement>(null);
  const pronto = useRef<HTMLDivElement>(null);
  // a última gerada some do destaque se o sócio cancelar ela (o QR não vale mais)
  const feita = estado?.ok && cortesias.find((c) => c.codigo === estado.ok!.codigo)?.situacao !== 'cancelada' ? estado.ok : undefined;
  useEffect(() => {
    if (!feita) return;
    form.current?.reset();
    pronto.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [feita]);
  const validas = cortesias.filter((c) => c.situacao !== 'cancelada');
  const entraram = cortesias.filter((c) => c.situacao === 'entrou').length;

  return (
    <>
      <section className="gc-placar" aria-label="Suas cortesias">
        <div><strong>{validas.length}</strong><span>{validas.length === 1 ? 'gerada' : 'geradas'}</span></div>
        <div><strong>{limite == null ? '∞' : restam}</strong><span>{limite == null ? 'sem teto' : `restam de ${limite}`}</span></div>
        <div><strong>{entraram}</strong><span>já {entraram === 1 ? 'entrou' : 'entraram'}</span></div>
      </section>

      {ok ? (
        <form ref={form} action={gerar} className="gc-gerar">
          <input type="hidden" name="token" value={token} />
          <label className="ck-campo ck-campo--largo">
            <span>Para quem? (opcional, só para sua referência)</span>
            <input name="para" maxLength={60} autoComplete="off" placeholder="Ex.: Lucas do bar" />
          </label>
          <p className="ck-nota">O nome não vai no ingresso: a cortesia sai como &quot;Cortesia {socio}&quot;, vale para 1 pessoa.</p>
          <button type="submit" className="ck-pagar gc-botao" disabled={gerando}>{gerando ? 'Gerando…' : 'Gerar cortesia'}</button>
          {estado?.erro ? <p className="ck-erro-geral" role="alert">{estado.erro}</p> : null}
        </form>
      ) : <p className="tk-cortesia-aviso" role="alert">{aviso}</p>}

      {feita ? (
        <div ref={pronto} className="gc-pronta" role="status" aria-live="polite">
          <p className="tk-cortesia-ok__selo">Cortesia pronta</p>
          {feita.para ? <p className="gc-pronta__para">Para: <b>{feita.para}</b></p> : null}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="gc-qr" src={`/ingresso/${feita.tokenIngresso}/qr`} width={280} height={280} alt={`QR da cortesia ${feita.codigoExibido}`} />
          <p className="gc-codigo"><small>Código</small><strong>{feita.codigoExibido}</strong></p>
          <a className="ck-pagar gc-botao gc-botao--whats" href={whats(textoWhats(evento, socio, feita.url))} target="_blank" rel="noopener noreferrer"><IconeWhats /> Enviar no WhatsApp</a>
          <div className="gc-acoes">
            <a className="gc-secundario" href={`/ingresso/${feita.tokenIngresso}/qr?baixar=1`} download>Baixar QR</a>
            <a className="gc-secundario" href={caminho(feita.url)} target="_blank" rel="noopener noreferrer">Ver ingresso</a>
          </div>
          <p className="ck-nota">Quem tiver o link vê o QR, que vale 1 entrada. Mande só para a pessoa certa.</p>
        </div>
      ) : null}

      <section className="gc-lista" aria-labelledby="gc-lista-titulo">
        <h2 id="gc-lista-titulo">Cortesias geradas</h2>
        {cortesias.length ? (
          <ul>
            {cortesias.map((c) => (
              <li key={c.id} className={c.situacao === 'cancelada' ? 'gc-item gc-item--cancelada' : 'gc-item'}>
                <div className="gc-item__info">
                  <b>{c.para ?? 'Sem nome'}</b>
                  <span>{c.codigoExibido} · {hora(c.criadoEm)}</span>
                </div>
                <span className={`gc-st gc-st--${c.situacao}`}>{c.situacao === 'entrou' ? 'Entrou' : c.situacao === 'cancelada' ? 'Cancelada' : 'Não entrou'}</span>
                {c.situacao === 'valida' ? (
                  <div className="gc-item__acoes">
                    <a className="gc-mini" href={whats(textoWhats(evento, socio, c.url))} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                    <a className="gc-mini" href={caminho(c.url)} target="_blank" rel="noopener noreferrer">Abrir</a>
                    <Cancelar token={token} c={c} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : <p className="ck-nota">Nenhuma cortesia gerada ainda.</p>}
      </section>
    </>
  );
}
