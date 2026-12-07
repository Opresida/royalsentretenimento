import type { Evento } from '@/data/eventos';
import { INSTAGRAM_URL, dataCurta, nomeCompleto } from '@/lib/acervo';
import { AVISO_SEM_EVENTO } from '@/lib/site';
import { BarraFixa } from './BarraFixa';

/** No mobile, a barra de ingressos fica fixa no rodapé (wireframe do brandbook). Leva sempre ao canal oficial.
 *  Some enquanto os botões do topo estão na tela (BarraFixa). Montada no servidor: o acervo não vai para o navegador. */
export function BarraIngressos({ e }: { e?: Evento }) {
  // sem evento à venda: a faixa fica, com o recado da próxima data (AVISO_SEM_EVENTO) e o Instagram, onde ela sai primeiro
  if (!e) return (
    <BarraFixa>
      <div className="barra-ingressos__info">
        <span>{AVISO_SEM_EVENTO.olho}</span>
        <strong className="barra-ingressos__aviso">{AVISO_SEM_EVENTO.frase}</strong>
      </div>
      <a className="botao botao--sm" href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Seguir<span className="seta" aria-hidden="true">↗</span></a>
    </BarraFixa>
  );
  const estilo = e.cor ? ({ '--event-accent': e.cor, '--event-on-accent': e.sobreCor ?? '#050505' } as React.CSSProperties) : undefined;
  return (
    <BarraFixa estilo={estilo} slug={e.slug} serie={e.serie}>
      <div className="barra-ingressos__info">
        <span>{dataCurta(e.data)} · {e.local ?? e.cidade}</span>
        <strong>{nomeCompleto(e)}</strong>
      </div>
      {e.ingressos
        ? <a className="botao botao--evento botao--sm" href={e.ingressos} target="_blank" rel="noopener noreferrer">Ingressos<span className="seta" aria-hidden="true">↗</span></a>
        // próximo evento ainda sem venda aberta: a barra leva à página dele (ingressos em breve)
        : <a className="botao botao--evento botao--sm" href={`/eventos/${e.slug}`}>Ver evento<span className="seta" aria-hidden="true">→</span></a>}
    </BarraFixa>
  );
}
