import type { Metadata } from 'next';
import { Botao } from '@/components/Botao';
import { CabecalhoSecao } from '@/components/CabecalhoSecao';
import { Revela } from '@/components/Revela';
import { FormularioPromoter } from './FormularioPromoter';
import './promoters.css';

const TITULO = 'Promoters · Royals Club';
const DESCRICAO = 'O programa de promoters da Royals Entretenimento: link exclusivo, comissão por ingresso pago, entrada free + 2 e bônus para a equipe campeã. Influencer ou recrutador, cadastre-se.';
const CANONICAL = 'https://royalsentretenimento.com/promoters';

// a imagem de compartilhamento é a OG EXCLUSIVA desta página (opengraph-image.jpg / twitter-image.jpg nesta pasta,
// fonte em pecas/og-promoters). Só a marca da Royals: nenhum parceiro do clube de descontos (sem contrato fechado).
export const metadata: Metadata = {
  title: TITULO,
  description: DESCRICAO,
  alternates: { canonical: CANONICAL },
  openGraph: { title: TITULO, description: DESCRICAO, url: CANONICAL, type: 'website', locale: 'pt_BR', siteName: 'Royals Entretenimento' },
  twitter: { card: 'summary_large_image', title: TITULO, description: DESCRICAO },
};

// Fase 5 do programa de promoters (tela 01 do storyboard). Só o que a Royals decidiu (CONCEITO FECHADO, 01/12/2026):
// nenhum valor de comissão (é definido POR EVENTO), nenhum prazo ou número inventado, nenhuma marca do clube de descontos.
const PASSOS = [
  ['Link exclusivo', 'Você recebe um link só seu para cada evento do programa. É ele que você divulga.'],
  ['Cada ingresso pago conta', 'Quem compra pelo seu link fica marcado no pedido. Cada ingresso pago pelo link conta para você.'],
  ['Painel para acompanhar', 'Vendas, comissão, ranking da equipe e convidados num painel só seu, com login e senha.'],
] as const;

const BENEFICIOS = [
  ['Entrada free + 2', 'Você e mais dois convidados nos eventos do programa, com aprovação da Royals. Os convidados recebem o QR de entrada por e-mail.'],
  ['Comissão por ingresso', 'Os valores são definidos por evento e aparecem no seu painel antes de você começar a vender.'],
  ['Bônus para a equipe campeã', 'Desafios entre as equipes, com placar ao vivo no mural do painel. O prêmio de cada desafio é anunciado pela Royals.'],
  ['Clube de descontos', 'Em breve.'],
] as const;

const REGRAS = [
  'Conta só pedido pago.',
  'Reembolso ou cancelamento sai da comissão, e você é avisado no painel.',
  'Vale o último link clicado pelo comprador, por 7 dias.',
  'O pagamento da comissão é feito depois do evento.',
  'O ranking e o bônus contam pelo valor vendido (R$).',
  'A Royals aprova os cadastros e os convidados da lista free.',
];

export default function Promoters() {
  return (
    <main className="pagina-topo rc">
      <section className="secao rc-hero" style={{ paddingTop: 0 }}>
        <div className="container rc-hero__grade">
          <div className="rc-hero__texto">
            <CabecalhoSecao nivel={1} olho="Royals Club · Promoters" titulo="Leve a galera. Ganhe com a noite." descricao="O programa de promoters da Royals Entretenimento. Você divulga os nossos eventos com um link só seu, acompanha tudo num painel e ganha por cada ingresso pago." />
            <Revela className="rc-hero__acoes">
              <div className="surge rc-botoes">
                <Botao href="#cadastro" tamanho="lg">Quero ser promoter</Botao>
                <Botao href="/painel/promoters/entrar" variante="secundario">Já sou promoter · Entrar</Botao>
              </div>
            </Revela>
          </div>
          <div className="rc-hero__cartao">
            {/* cartão Royals Club (frente), otimizado para a web; sem nenhum parceiro do clube de descontos */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/promoters/cartao-1200.webp" srcSet="/promoters/cartao-720.webp 720w, /promoters/cartao-1200.webp 1200w" sizes="(max-width: 900px) 90vw, 560px"
              width={1200} height={757} alt="Cartão Royals Club" fetchPriority="high" />
          </div>
        </div>
      </section>

      <section className="secao secao--fio">
        <div className="container">
          <CabecalhoSecao olho="Como funciona" titulo="Três passos" />
          <ol className="rc-passos">
            {PASSOS.map(([t, d], i) => (
              <li key={t} className="rc-card"><span className="rc-card__n">{String(i + 1).padStart(2, '0')}</span><h3 className="h3">{t}</h3><p>{d}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="secao secao--fio">
        <div className="container">
          <CabecalhoSecao olho="Os dois papéis" titulo="Influencer ou recrutador" />
          <div className="rc-papeis">
            <article className="rc-card">
              <span className="rotulo-texto">Influencer</span>
              <h3 className="h3">Vende pelo próprio link</h3>
              <p>Divulga o link dele e ganha comissão por cada ingresso pago. Faz parte da equipe de um recrutador.</p>
            </article>
            <article className="rc-card rc-card--ouro">
              <span className="rotulo-texto">Recrutador</span>
              <h3 className="h3">Monta a equipe</h3>
              <p>Traz os próprios influencers, vende pelo próprio link e ganha também por cima das vendas da equipe. Esse extra é pago pela Royals: não sai da comissão do influencer.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="secao secao--fio">
        <div className="container">
          <CabecalhoSecao olho="Benefícios" titulo="O que você ganha" />
          <ul className="rc-beneficios">
            {BENEFICIOS.map(([t, d]) => <li key={t} className="rc-card"><h3 className="h3">{t}</h3><p>{d}</p></li>)}
          </ul>
        </div>
      </section>

      <section className="secao secao--fio">
        <div className="container">
          <CabecalhoSecao olho="Regras" titulo="Como a venda conta" />
          <ul className="rc-lista">
            {REGRAS.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      </section>

      <section className="secao secao--fio" id="cadastro">
        <div className="container rc-cadastro">
          <div>
            <CabecalhoSecao olho="Cadastro" titulo="Quero ser promoter" descricao="Mande seus dados. A Royals analisa cada pedido; se for aprovado, você recebe pelo WhatsApp o link para criar a senha do painel." />
            <p className="rc-entrar">Já é promoter? <Botao href="/painel/promoters/entrar" variante="fantasma" tamanho="sm">Entrar no painel</Botao></p>
          </div>
          <FormularioPromoter />
        </div>
      </section>
    </main>
  );
}
