'use client';
import { useCallback, useEffect, useState } from 'react';
import type { EdicaoFotos, FotoEdicao } from '@/data/fotos-edicoes';
import { Carregando } from './Carregando';

/** Convite para a próxima edição, mostrado depois que a pessoa baixa a foto (pedido do Humberto, 07/12/2026). */
export type ConviteProxima = { titulo: string; quando: string; onde: string; endereco?: string; href: string; cta: string; externo?: boolean; instagram?: string };

const CHAVE_R2 = (u: string) => u.replace(/^https?:\/\/[^/]+\//, '');
const dataCurta = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Fotos de um evento recorrente, separadas por edição: mosaico + visualizador com "baixar com a moldura" e "baixar sem
 *  moldura". O download passa por /api/fotos/baixar (attachment); depois dele aparece o convite para a próxima edição. */
export function GaleriaEdicoes({ edicoes, convite }: { edicoes: EdicaoFotos[]; convite?: ConviteProxima }) {
  const [ed, setEd] = useState(0);
  const lista = edicoes[ed]?.fotos ?? [];
  const [aberto, setAberto] = useState<number | null>(null);
  const [mostraConvite, setMostraConvite] = useState(false);
  const [aviso, setAviso] = useState(false);
  const fechar = useCallback(() => setAberto(null), []);
  const andar = useCallback((d: number) => setAberto((a) => (a === null ? a : (a + d + lista.length) % lista.length)), [lista.length]);

  useEffect(() => {
    if (aberto === null && !mostraConvite) return;
    document.body.style.overflow = 'hidden';
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (mostraConvite) setMostraConvite(false); else fechar(); }
      if (!mostraConvite && e.key === 'ArrowRight') andar(1);
      if (!mostraConvite && e.key === 'ArrowLeft') andar(-1);
    };
    window.addEventListener('keydown', k);
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', k); };
  }, [aberto, mostraConvite, fechar, andar]);

  const baixar = (f: FotoEdicao, tipo: 'moldura' | 'original') => {
    const url = tipo === 'moldura' && f.moldura ? f.moldura : f.original;
    const a = document.createElement('a');
    a.href = `/api/fotos/baixar?k=${encodeURIComponent(CHAVE_R2(url))}`;
    a.rel = 'noopener';
    a.download = ''; // download: a TransicaoPagina ignora o clique (sem o atributo, ela trataria como navegação)
    document.body.appendChild(a); a.click(); a.remove();
    if (!convite) return;
    // o convite inteiro aparece no 1º download da visita; nos seguintes, só o aviso curto no rodapé
    let jaViu = false;
    try { jaViu = sessionStorage.getItem('royals-convite-foto') === '1'; sessionStorage.setItem('royals-convite-foto', '1'); } catch { /* modo privado */ }
    if (jaViu) { setAviso(true); window.setTimeout(() => setAviso(false), 6000); }
    else window.setTimeout(() => setMostraConvite(true), 700);
  };

  const atual = aberto !== null ? lista[aberto] : null;
  const edicao = edicoes[ed];
  return (
    <>
      {edicoes.length > 1 && (
        <div className="abas" role="tablist">
          {edicoes.map((x, i) => (
            <button key={x.numero} type="button" role="tab" aria-selected={ed === i} onClick={() => { setEd(i); setAberto(null); }}>{x.titulo}<span>{x.fotos.length}</span></button>
          ))}
        </div>
      )}
      {edicao && (
        <div className="fotos-ed__cab">
          <span className="rotulo-texto">{edicao.titulo} · {dataCurta(edicao.data)}{edicao.local ? ` · ${edicao.local}` : ''}</span>
          <span className="fotos-ed__info">
            {edicao.fotos.length} fotos{edicao.fotografo && <> · Fotos: {edicao.fotografo.instagram
              ? <a href={`https://www.instagram.com/${edicao.fotografo.instagram}/`} target="_blank" rel="noopener noreferrer">{edicao.fotografo.nome}</a>
              : edicao.fotografo.nome}</>}
          </span>
        </div>
      )}
      <div className="grade grade--mosaico fotos-ed__grade">
        {lista.map((f, i) => (
          <div key={f.id} className="fotos-ed__item">
            <button type="button" className="midia midia--4x5" onClick={() => setAberto(i)} aria-label={`Abrir a foto ${i + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={f.p} alt="" loading="lazy" />
            </button>
            <button type="button" className="fotos-ed__baixar-rapido" onClick={() => baixar(f, 'moldura')} aria-label={`Baixar a foto ${i + 1}`} title="Baixar">
              <SetaBaixar />
            </button>
          </div>
        ))}
      </div>

      {atual && (
        <div className="dialogo" onClick={fechar}>
          <div className="dialogo__caixa" role="dialog" aria-modal="true" aria-label="Foto da edição" onClick={(e) => e.stopPropagation()}>
            <div className="dialogo__topo">
              <span className="rotulo-texto">{edicao?.titulo}{lista.length > 1 && ` · ${aberto! + 1}/${lista.length}`}</span>
              <div className="dialogo__nav">
                {lista.length > 1 && <button type="button" className="fechar" aria-label="Anterior" onClick={() => andar(-1)}>←</button>}
                {lista.length > 1 && <button type="button" className="fechar" aria-label="Próxima" onClick={() => andar(1)}>→</button>}
                <button type="button" className="fechar" aria-label="Fechar" onClick={fechar}>×</button>
              </div>
            </div>
            <Palco key={atual.id} f={atual} />
            <div className="fotos-ed__acoes">
              <button type="button" className="botao botao--evento" onClick={() => baixar(atual, 'moldura')}>{atual.moldura ? 'Baixar com a moldura' : 'Baixar foto'}<span className="seta" aria-hidden="true"><SetaBaixar /></span></button>
              {atual.moldura && <button type="button" className="botao botao--secundario" onClick={() => baixar(atual, 'original')}>Baixar sem moldura<span className="seta" aria-hidden="true"><SetaBaixar /></span></button>}
            </div>
          </div>
        </div>
      )}

      {mostraConvite && convite && (
        <div className="dialogo fotos-ed__convite-fundo" onClick={() => setMostraConvite(false)}>
          <div className="dialogo__caixa fotos-ed__convite" role="dialog" aria-modal="true" aria-label="Convite para a próxima edição" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="fechar fotos-ed__convite-fechar" aria-label="Fechar" onClick={() => setMostraConvite(false)}>×</button>
            <span className="rotulo-texto">Sua foto está baixando</span>
            <h2 className="h2" style={{ margin: 0 }}>Bora repetir?</h2>
            <p className="lead" style={{ margin: 0 }}>Domingo tem {convite.titulo} de novo. Te esperamos!</p>
            <dl className="fotos-ed__convite-dados">
              <div><dt>Quando</dt><dd>{convite.quando}</dd></div>
              <div><dt>Onde</dt><dd>{convite.onde}{convite.endereco && <span>{convite.endereco}</span>}</dd></div>
            </dl>
            <div className="fotos-ed__acoes">
              {convite.externo
                ? <a className="botao botao--evento" href={convite.href} target="_blank" rel="noopener noreferrer">{convite.cta}<span className="seta" aria-hidden="true">↗</span></a>
                : <a className="botao botao--evento" href={convite.href}>{convite.cta}<span className="seta" aria-hidden="true">→</span></a>}
              {convite.instagram && <a className="botao botao--secundario" href={convite.instagram} target="_blank" rel="noopener noreferrer">Seguir no Instagram<span className="seta" aria-hidden="true">↗</span></a>}
            </div>
            <button type="button" className="fotos-ed__continuar" onClick={() => setMostraConvite(false)}>Continuar vendo as fotos</button>
          </div>
        </div>
      )}

      {aviso && convite && (
        <div className="fotos-ed__aviso" role="status">
          <span>Foto baixando. Domingo tem {convite.titulo}!</span>
          <a href={convite.href} {...(convite.externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{convite.cta}</a>
        </div>
      )}
    </>
  );
}

function Palco({ f }: { f: FotoEdicao }) {
  const [pronta, setPronta] = useState(false);
  return (
    <div className="dialogo__palco">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={f.g} alt="" onLoad={() => setPronta(true)} style={{ opacity: pronta ? 1 : 0, transition: 'opacity var(--dur-element) linear' }} />
      {!pronta && <Carregando tamanho={32} />}
    </div>
  );
}

function SetaBaixar() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 2v9M4 7.5 8 11.5l4-4M2.5 14h11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
    </svg>
  );
}
