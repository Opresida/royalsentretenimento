import type { Metadata } from 'next';
import { CabecalhoSecao } from '@/components/CabecalhoSecao';
import { INSTAGRAM_URL } from '@/lib/acervo';

export const metadata: Metadata = { title: 'Termos de uso', alternates: { canonical: '/termos' } };

// Termos simples para o estado atual do site. Revisão jurídica pendente (TODO).
// 28/11/2026: compra pela Royals Tickets (checkout com o Asaas) com preço total, reserva de 50% e arrependimento
// (CDC art. 49; Decreto 13.108/2026). Só regra de lei ou condição passada pelo Humberto; nada de política inventada.
export default function Termos() {
  return (
    <main className="pagina-topo">
      <section className="secao" style={{ paddingTop: 0 }}>
        <div className="container">
          <CabecalhoSecao nivel={1} olho="Legal" titulo="Termos de uso" descricao="Atualizados em novembro de 2026." />
          <div className="texto legal">
            <h2>Sobre o site</h2>
            <p>Este site é da Royals Entretenimento e serve para divulgar os eventos produzidos por ela e o acervo das edições anteriores.</p>
            <h2 id="compra">Compra de ingressos pela Royals Tickets</h2>
            <p>Alguns eventos são vendidos aqui no site, pela Royals Tickets (por exemplo, <a href="/varandinha/checkout">Varandinha</a>). O pagamento é processado pelo Asaas, instituição de pagamento: no Pix você paga pelo QR Code ou pelo código copia e cola; no cartão você digita os dados na página segura do Asaas, e a Royals Tickets não recebe nem guarda o número do cartão.</p>
            <p>O preço total aparece antes do pagamento, sem taxa de serviço. Ao iniciar o pagamento, seus lugares ficam reservados pelo tempo informado na tela (15 minutos); sem pagamento nesse prazo, a reserva vence, a cobrança é cancelada e os lugares voltam para a venda.</p>
            <p>Quando o evento oferece a reserva com 50%, você paga metade agora e o restante na entrada do evento, apresentando o código do pedido. O preço total do pedido é o mesmo.</p>
            <p>O pedido é nominal. Na entrada, apresente o código do pedido e um documento com foto.</p>
            <h2 id="arrependimento">Direito de arrependimento</h2>
            <p>Você pode desistir da compra feita pelo site em até 7 dias, contados da compra (Código de Defesa do Consumidor, art. 49). Peça pelo WhatsApp da Royals, <a href="https://wa.me/5579981169231" target="_blank" rel="noopener noreferrer">(79) 98116-9231</a>, ou pelo e-mail <a href="mailto:contato@royalsentretenimento.com">contato@royalsentretenimento.com</a>, informando o código do pedido. O valor pago volta pelo mesmo meio de pagamento.</p>
            <p>Se o evento for cancelado, adiado ou mudar de forma relevante, você escolhe entre a devolução integral do valor pago, a nova data ou um crédito (Decreto 13.108/2026).</p>
            <h2>Ingressos em outras plataformas</h2>
            <p>Quando um evento é vendido em outra plataforma, a página dele indica o canal oficial, que é responsável pela compra, pelo pagamento e pelas políticas de troca e reembolso. Compre só pelo canal indicado na página do evento.</p>
            <h2>Informações dos eventos</h2>
            <p>Datas, locais e atrações podem mudar por decisão da produção ou por motivo de força maior. As mudanças são comunicadas no Instagram oficial e na plataforma de ingressos.</p>
            <h2>Marcas e imagens</h2>
            <p>A marca Royals, as marcas dos eventos e o conteúdo do site pertencem aos seus titulares. Não é permitido usá-los sem autorização. As marcas de artistas e parceiros pertencem a eles.</p>
            <h2>Contato</h2>
            <p>Dúvidas sobre estes termos: direct do <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">Instagram da Royals</a>.</p>
          </div>
        </div>
      </section>
    </main>
  );
}
