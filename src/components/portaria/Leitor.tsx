'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import type { Resultado } from '@/lib/tickets/portaria';

// Leitor da portaria: câmera traseira (BarcodeDetector quando o navegador tem; senão jsQR, que funciona no iPhone),
// código digitado e foto do QR. Depois de cada leitura a câmera PAUSA até tocar em "Próximo" (não conta duas vezes
// a mesma pessoa). Sem internet não libera ninguém: a garantia contra entrada dupla está no servidor.

type Estado = { r: Resultado; texto: string } | { erro: string; texto?: string } | null;
type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> };

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: 'America/Manaus', hour: '2-digit', minute: '2-digit' });

let audio: AudioContext | null = null;
function som(tipo: 'ok' | 'aviso' | 'erro') {
  try {
    audio ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const notas = tipo === 'ok' ? [[880, 0], [1320, 0.12]] : tipo === 'aviso' ? [[660, 0], [660, 0.18]] : [[180, 0], [150, 0.2]];
    for (const [f, t] of notas) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = tipo === 'erro' ? 'square' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.25, audio.currentTime + t); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + t + 0.16);
      o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + 0.18);
    }
  } catch { /* sem som */ }
  try { navigator.vibrate?.(tipo === 'ok' ? 120 : tipo === 'aviso' ? [100, 80, 100] : [300, 100, 300]); } catch { /* iPhone não vibra pela web */ }
}

export function Leitor({ dispositivo, sair }: { dispositivo: string; sair: () => Promise<void> }) {
  const video = useRef<HTMLVideoElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const pausado = useRef(false);
  const [camera, setCamera] = useState<'desligada' | 'ligando' | 'ligada' | 'erro'>('desligada');
  const [estado, setEstado] = useState<Estado>(null);
  const [ocupado, setOcupado] = useState(false);
  const [manual, setManual] = useState('');
  const [online, setOnline] = useState(true);
  const [placar, setPlacar] = useState<{ entraram: number; vendidos: number } | null>(null);

  const atualizarPlacar = useCallback(async () => {
    try { const r = await fetch('/api/portaria/placar', { cache: 'no-store' }); if (r.ok) setPlacar(await r.json()); else if (r.status === 401) location.reload(); } catch { /* sem rede */ }
  }, []);

  useEffect(() => {
    const t0 = setTimeout(atualizarPlacar, 0);
    const t = setInterval(atualizarPlacar, 15000);
    const on = () => setOnline(navigator.onLine);
    const t1 = setTimeout(on, 0);
    window.addEventListener('online', on); window.addEventListener('offline', on);
    return () => { clearTimeout(t0); clearTimeout(t1); clearInterval(t); window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, [atualizarPlacar]);

  const enviar = useCallback(async (texto: string, acao?: string, quantos?: number) => {
    pausado.current = true;
    setOcupado(true);
    try {
      const r = await fetch('/api/portaria/ler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto, acao, quantos }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { location.reload(); return; }
      if (!r.ok) { setEstado({ erro: j.erro ?? 'Falha ao consultar. NÃO libere: tente de novo.', texto }); som('erro'); return; }
      const res = j as Resultado;
      setEstado({ r: res, texto });
      som(res.situacao === 'liberado' ? 'ok' : res.situacao === 'falta_pagar' || res.situacao === 'outro' ? 'aviso' : 'erro');
      atualizarPlacar();
    } catch {
      setEstado({ erro: 'Sem conexão. NÃO libere: confira a internet e leia de novo.', texto });
      som('erro');
    } finally { setOcupado(false); }
  }, [atualizarPlacar]);

  // laço da câmera: um quadro a cada ~180 ms
  useEffect(() => {
    if (camera !== 'ligada') return;
    let vivo = true;
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    const detector: Detector | null = BD ? new BD({ formats: ['qr_code'] }) : null;
    const passo = async () => {
      if (!vivo) return;
      const v = video.current, c = tela.current;
      if (!pausado.current && v && c && v.readyState >= 2) {
        try {
          let lido: string | null = null;
          if (detector) {
            const r = await detector.detect(v);
            lido = r[0]?.rawValue ?? null;
          } else {
            const w = Math.min(640, v.videoWidth), h = Math.round((v.videoHeight / v.videoWidth) * w);
            c.width = w; c.height = h;
            const ctx = c.getContext('2d', { willReadFrequently: true })!;
            ctx.drawImage(v, 0, 0, w, h);
            lido = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })?.data ?? null;
          }
          if (lido && !pausado.current) await enviar(lido);
        } catch { /* quadro ruim, segue */ }
      }
      if (vivo) setTimeout(passo, 180);
    };
    passo();
    return () => { vivo = false; };
  }, [camera, enviar]);

  useEffect(() => () => fluxo.current?.getTracks().forEach((t) => t.stop()), []);

  async function ligarCamera() {
    som('ok'); // destrava o som no iPhone (precisa de um toque)
    setCamera('ligando');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      fluxo.current = s;
      if (video.current) { video.current.srcObject = s; await video.current.play(); }
      pausado.current = false;
      setCamera('ligada');
    } catch { setCamera('erro'); }
  }

  async function lerFoto(ev: React.ChangeEvent<HTMLInputElement>) {
    const f = ev.target.files?.[0];
    ev.target.value = '';
    if (!f) return;
    const img = await createImageBitmap(f);
    const w = Math.min(1200, img.width), h = Math.round((img.height / img.width) * w);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d')!; ctx.drawImage(img, 0, 0, w, h);
    const lido = jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data;
    if (lido) enviar(lido); else { setEstado({ erro: 'Não achei um QR nessa foto. Tente de novo ou digite o código.' }); som('erro'); }
  }

  const proximo = () => { setEstado(null); setManual(''); pausado.current = false; };

  return (
    <main className="pt">
      <header className="pt-topo">
        <div><b>Portaria · Royals Tickets</b><small>{dispositivo}</small></div>
        <div className="pt-placar" aria-live="polite">{placar ? <><b>{placar.entraram}</b>/{placar.vendidos}<small>entraram</small></> : '…'}</div>
        <form action={sair}><button className="pt-sair">Sair</button></form>
      </header>
      {!online ? <p className="pt-offline">SEM INTERNET · não libere ninguém até a conexão voltar</p> : null}

      <section className="pt-camera" data-camera={camera}>
        <video ref={video} playsInline muted autoPlay />
        <canvas ref={tela} hidden />
        {camera !== 'ligada' ? (
          <div className="pt-camera__capa">
            {camera === 'erro' ? <p>Não consegui abrir a câmera. Libere a câmera para este site nas configurações do navegador, ou use o código / a foto abaixo.</p> : null}
            <button type="button" className="pt-botao pt-botao--ouro" onClick={ligarCamera} disabled={camera === 'ligando'}>{camera === 'ligando' ? 'Abrindo…' : 'Abrir câmera'}</button>
          </div>
        ) : <div className="pt-mira" aria-hidden />}
      </section>

      <form className="pt-manual" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) enviar(manual.trim()); }}>
        <input value={manual} onChange={(e) => setManual(e.target.value.toUpperCase())} placeholder="Código do pedido (ex.: K7M3-Q9XA)" autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text" maxLength={12} />
        <button className="pt-botao" disabled={ocupado || !manual.trim()}>Conferir</button>
      </form>
      <label className="pt-foto">Ler QR de uma foto<input type="file" accept="image/*" onChange={lerFoto} /></label>

      {estado ? <Painel estado={estado} ocupado={ocupado} acao={enviar} proximo={proximo} /> : null}
    </main>
  );
}

function Painel({ estado, ocupado, acao, proximo }: { estado: NonNullable<Estado>; ocupado: boolean; acao: (t: string, a?: string, q?: number) => void; proximo: () => void }) {
  if ('erro' in estado) {
    return (
      <div className="pt-painel pt-painel--erro" role="alert">
        <strong>NÃO LIBERE</strong><p>{estado.erro}</p>
        <div className="pt-acoes">{estado.texto ? <button className="pt-botao" onClick={() => acao(estado.texto!)}>Tentar de novo</button> : null}<button className="pt-botao pt-botao--claro" onClick={proximo}>Próximo</button></div>
      </div>
    );
  }
  const { r, texto } = estado;
  const resta = (r.pessoas ?? 0) - (r.entraram ?? 0);
  // convidado free da lista do promoter: a porta vê de quem é o convite (entrada sem valor)
  const quem = r.nome ? <p className="pt-quem">{r.nome}<small>{r.convidadoDe ? `Convidado de ${r.convidadoDe}` : r.itens}</small></p> : null;
  const tag = r.teste ? <span className="pt-tag">PEDIDO DE TESTE</span> : null;
  // setor enorme, na cor do setor: a equipe manda a pessoa para a área certa de longe
  const unico = r.setores?.length === 1 ? r.setores[0] : null;
  const setor = r.setores?.length ? (
    <div className="pt-setores">{r.setores.map((s) => (
      <span key={s.setor} className="pt-setor" data-longo={s.setor.length > 6 || undefined} style={{ background: s.cor, color: s.corTexto }}>
        {unico && r.pessoas && r.pessoas > 1 && ['liberado', 'ja_entrou', 'outro'].includes(r.situacao) ? `${s.setor} · ${r.entraram}/${r.pessoas}` : s.texto}
      </span>
    ))}</div>
  ) : null;
  const dataBr = (d: string | null) => (d ? d.split('-').reverse().slice(0, 2).join('/') : '');
  const evento = r.evento ? <p className="pt-evento">{r.evento.nome}{r.evento.data ? ` · ${dataBr(r.evento.data)}` : ''}</p> : null;
  const contagem = r.pessoas ? <p className="pt-contagem"><b>{r.entraram}</b> de {r.pessoas} {r.pessoas === 1 ? 'pessoa entrou' : 'pessoas entraram'}</p> : null;
  let tom = 'erro', titulo = 'INVÁLIDO', corpo: React.ReactNode = null, botoes: React.ReactNode = null;
  switch (r.situacao) {
    case 'liberado':
      tom = 'ok'; titulo = r.agora && r.agora > 1 ? `LIBERADO · ${r.agora} PESSOAS` : 'LIBERADO';
      corpo = <>{quem}{contagem}</>;
      botoes = <>
        {resta > 0 ? <button className="pt-botao" disabled={ocupado} onClick={() => acao(texto, 'mais')}>+1 pessoa</button> : null}
        {resta > 1 ? <button className="pt-botao" disabled={ocupado} onClick={() => acao(texto, 'todos')}>Entrar todos ({resta})</button> : null}
        <button className="pt-botao pt-botao--linha" disabled={ocupado} onClick={() => acao(texto, 'desfazer', r.agora ?? 1)}>Desfazer</button>
      </>;
      break;
    case 'ja_entrou':
      titulo = r.ultima ? `JÁ ENTROU ÀS ${hora(r.ultima.em)}` : 'JÁ ENTROU';
      corpo = <>{quem}{contagem}{r.ultima?.dispositivo ? <p>Leitura anterior: {r.ultima.dispositivo}</p> : null}</>;
      break;
    case 'falta_pagar':
      tom = 'aviso'; titulo = `FALTA PAGAR ${brl(r.naPorta ?? 0)} NA PORTA`;
      corpo = <>{quem}<p>Reserva de 50%. Receba o restante e confirme.</p></>;
      botoes = <button className="pt-botao pt-botao--ouro" disabled={ocupado} onClick={() => acao(texto, 'saldo')}>Recebido {brl(r.naPorta ?? 0)} · liberar</button>;
      break;
    case 'pendente': titulo = 'NÃO PAGO'; corpo = <>{quem}<p>O pagamento deste pedido não foi concluído.</p></>; break;
    case 'cancelado': titulo = 'CANCELADO'; corpo = quem; break;
    case 'reembolsado': titulo = 'REEMBOLSADO'; corpo = quem; break;
    case 'contestado': titulo = 'CONTESTADO'; corpo = <>{quem}<p>Pagamento em contestação (chargeback). Chame a produção.</p></>; break;
    case 'nao_encontrado': titulo = 'INVÁLIDO'; corpo = <p>Pedido não encontrado.</p>; break;
    case 'outro_evento': titulo = 'OUTRO EVENTO'; corpo = <>{quem}<p>Este ingresso é de {r.evento?.nome}{r.evento?.data ? `, ${dataBr(r.evento.data)}` : ''}. Não vale hoje.</p></>; break;
    case 'outro': tom = 'aviso'; titulo = 'CONFIRA'; corpo = <>{quem}{contagem}</>; botoes = resta > 0 ? <button className="pt-botao" disabled={ocupado} onClick={() => acao(texto, 'mais')}>Liberar 1 pessoa</button> : null; break;
    default: corpo = <p>QR ou código inválido (não é da Royals Tickets ou foi alterado).</p>;
  }
  return (
    <div className={`pt-painel pt-painel--${tom}`} role="alert">
      {tag}
      {setor}
      <strong>{titulo}</strong>
      {r.situacao !== 'outro_evento' ? evento : null}
      {corpo}
      <div className="pt-acoes">{botoes}<button className="pt-botao pt-botao--claro" onClick={proximo}>Próximo</button></div>
    </div>
  );
}
