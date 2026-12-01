'use client';
// Menu do /painel (área interna da Royals, login do admin do Financeiro).
// Computador: lateral fixa com as seções; dentro do Financeiro aparecem as páginas dele logo abaixo.
// Celular: barra de cima com "Menu" (abre as seções em tela cheia) e, só no Financeiro, a barra de baixo com o "+".
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { sair } from '@/app/painel/_financeiro/acoes';
import { Caixa, Calendario, Equipe, Mais } from './icones';

const SECOES: { href: string; rotulo: string; novo?: boolean; emBreve?: boolean; ativo: (c: string) => boolean }[] = [
  { href: '/painel', rotulo: 'Visão geral', ativo: (c) => c === '/painel' },
  { href: '/painel/financeiro', rotulo: 'Financeiro', ativo: (c) => c.startsWith('/painel/financeiro') },
  { href: '/painel/eventos', rotulo: 'Eventos', ativo: (c) => c.startsWith('/painel/eventos') },
  { href: '/painel/promoters/gestao', rotulo: 'Promoters', novo: true, ativo: (c) => c.startsWith('/painel/promoters') },
  { href: '/painel/bonus', rotulo: 'Bônus', emBreve: true, ativo: (c) => c.startsWith('/painel/bonus') },
  { href: '/painel/portaria', rotulo: 'Portaria', ativo: (c) => c.startsWith('/painel/portaria') },
];

export function Navegacao({ nome }: { nome: string }) {
  const caminho = usePathname();
  const [menu, setMenu] = useState<{ aberto: boolean; em: string }>({ aberto: false, em: caminho });
  // o menu do celular fecha sozinho quando a página muda
  const aberto = menu.aberto && menu.em === caminho;
  const noFinanceiro = caminho.startsWith('/painel/financeiro');
  const ev = caminho.match(/^\/painel\/financeiro\/eventos\/(\d+)/)?.[1];
  const lancar = ev ? `/painel/financeiro/lancar?evento=${ev}` : '/painel/financeiro/lancar';
  const atual = (h: string, exato = false) => (exato ? caminho === h : caminho.startsWith(h) || (h === '/painel/financeiro/eventos' && caminho.startsWith('/painel/financeiro/series'))) ? 'page' : undefined;
  const secaoAtual = SECOES.find((s) => s.ativo(caminho));

  useEffect(() => {
    if (!aberto) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu({ aberto: false, em: caminho }); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [aberto, caminho]);

  const itens = (
    <>
      {SECOES.map((s) => (
        <div key={s.href} className="pn-secao">
          <Link href={s.href} aria-current={s.ativo(caminho) ? 'page' : undefined}>
            {s.rotulo}{s.novo ? <i className="pn-tag">Novo</i> : null}{s.emBreve ? <i className="pn-tag pn-tag--mudo">Em breve</i> : null}
          </Link>
          {s.href === '/painel/financeiro' && noFinanceiro ? (
            <div className="pn-sub">
              <Link href="/painel/financeiro" aria-current={atual('/painel/financeiro', true)}><Caixa />Caixa Royals</Link>
              <Link href="/painel/financeiro/eventos" aria-current={atual('/painel/financeiro/eventos')}><Calendario />Eventos e séries</Link>
              <Link href={lancar} aria-current={atual('/painel/financeiro/lancar')}><Mais />Lançamento</Link>
              <Link href="/painel/financeiro/equipe" aria-current={atual('/painel/financeiro/equipe')}><Equipe />Equipe</Link>
            </div>
          ) : null}
        </div>
      ))}
    </>
  );

  return (
    <>
      <aside className="fin-lateral pn-lateral">
        <div className="fin-marca">
          <img src="/marca/royals-gold-transparent.svg" alt="Royals Entretenimento" />
          <span>Painel</span>
        </div>
        <nav aria-label="Painel">{itens}</nav>
        <div className="fin-sair">
          {nome} · <form action={sair} style={{ display: 'inline' }}><button type="submit">sair</button></form>
        </div>
      </aside>

      <header className="fin-topo-cel pn-topo-cel">
        <img src="/marca/royals-gold-transparent.svg" alt="Royals" />
        <button type="button" className="pn-menu-botao" aria-expanded={aberto} aria-controls="pn-menu-cel" onClick={() => setMenu({ aberto: !aberto, em: caminho })}>
          <span>{secaoAtual?.rotulo ?? 'Painel'}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>{aberto ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
        </button>
      </header>
      <div id="pn-menu-cel" className="pn-menu-cel" hidden={!aberto}>
        <nav aria-label="Painel (celular)">{itens}</nav>
        <div className="pn-menu-cel__pe">{nome} · <form action={sair} style={{ display: 'inline' }}><button type="submit">sair</button></form></div>
      </div>

      {noFinanceiro ? (
        <nav className="fin-baixo" aria-label="Financeiro">
          <Link href="/painel/financeiro" aria-current={atual('/painel/financeiro', true)}><Caixa />Caixa</Link>
          <Link href="/painel/financeiro/eventos" aria-current={atual('/painel/financeiro/eventos')}><Calendario />Eventos</Link>
          <Link href={lancar} className="fin-mais" aria-label="Novo lançamento">+</Link>
          <Link href="/painel/financeiro/equipe" aria-current={atual('/painel/financeiro/equipe')}><Equipe />Equipe</Link>
          <form action={sair} style={{ display: 'contents' }}><button type="submit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M15 4h5v16h-5M10 8l-4 4 4 4M6 12h10" /></svg>Sair</button></form>
        </nav>
      ) : null}
    </>
  );
}
