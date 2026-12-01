'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { corSetor } from '@/data/tickets';
import type { EventoVenda, ProdutoVenda } from '@/lib/tickets/catalogo';
import { brl, celularValido, cpfValido, emailValido, mascaraCelular, mascaraCpf, nomeValido } from '@/lib/tickets/validacao';
import './checkout.css';
import './tickets.css';

// Royals Tickets · checkout com pagamento no Asaas (/<evento>/checkout). Mesma linguagem visual do checkout-modelo
// (Checkout.tsx). O valor mostrado é só a conta para a pessoa ver: o servidor recalcula tudo a partir do catálogo.
// Pix: o QR aparece na página do pedido. Cartão: a pessoa paga na página segura do Asaas (o número do cartão
// nunca passa pelo nosso servidor) e volta para a página do pedido.
// Fase 1 dos promoters: setores com nome livre e lotação própria, preço do lote em vigor, "o que acompanha" e a faixa
// "Você veio pelo convite de <nome>" (o código do promoter vai junto no pedido).

type Metodo = 'pix' | 'cartao';
type Modalidade = 'integral' | 'reserva50';
type Form = { nome: string; email: string; cpf: string; celular: string; termos: boolean; site: string };

const dataHora = (iso: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Manaus', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(',', ' às');

/** pessoas já escolhidas no mesmo setor do produto (para não passar da lotação do setor) */
const noSetor = (produtos: ProdutoVenda[], qtd: Record<string, number>, p: ProdutoVenda) =>
  produtos.filter((x) => x.setorId != null && x.setorId === p.setorId).reduce((s, x) => s + (qtd[x.id] || 0) * x.pessoas, 0);

export function CheckoutTickets({ evento, restantes, dataCurta, convite }: { evento: EventoVenda; restantes: number; dataCurta: string; convite?: { codigo: string; nome: string } | null }) {
  const router = useRouter();
  const [qtd, setQtd] = useState<Record<string, number>>({});
  const [modalidade, setModalidade] = useState<Modalidade>('integral');
  const [metodo, setMetodo] = useState<Metodo>('pix');
  const [form, setForm] = useState<Form>({ nome: '', email: '', cpf: '', celular: '', termos: false, site: '' });
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroServidor, setErroServidor] = useState<string | null>(null);

  const conta = useMemo(() => {
    const itens = evento.produtos.map((p) => {
      const q = qtd[p.id] || 0;
      const subtotal = q * p.preco;
      const cobrado = modalidade === 'reserva50' && p.reserva50 ? Math.ceil(subtotal / 2) : subtotal;
      return { p, q, subtotal, cobrado, naPorta: subtotal - cobrado };
    }).filter((i) => i.q > 0);
    const total = itens.reduce((s, i) => s + i.subtotal, 0);
    const agora = itens.reduce((s, i) => s + i.cobrado, 0);
    const pessoas = itens.reduce((s, i) => s + i.q * i.p.pessoas, 0);
    const agora50 = itens.reduce((s, i) => s + (i.p.reserva50 ? Math.ceil(i.subtotal / 2) : i.subtotal), 0);
    return { itens, total, agora, naPorta: total - agora, pessoas, agora50 };
  }, [qtd, modalidade, evento.produtos]);

  const aceita50 = evento.produtos.some((p) => p.reserva50 && (qtd[p.id] || 0) > 0) || (!conta.itens.length && evento.produtos.some((p) => p.reserva50));
  const modalidadeEfetiva: Modalidade = aceita50 ? modalidade : 'integral';
  const esgotado = restantes <= 0;

  const erros = useMemo(() => {
    const e: Partial<Record<'nome' | 'email' | 'cpf' | 'celular' | 'termos' | 'carrinho', string>> = {};
    if (!nomeValido(form.nome)) e.nome = 'Informe nome e sobrenome';
    if (!emailValido(form.email)) e.email = 'Informe um e-mail válido';
    if (!cpfValido(form.cpf)) e.cpf = 'CPF inválido';
    if (!celularValido(form.celular)) e.celular = 'Celular com DDD (11 dígitos)';
    if (!form.termos) e.termos = 'Aceite os termos para continuar';
    if (!conta.itens.length) e.carrinho = 'Escolha ao menos um ingresso ou mesa.';
    if (conta.pessoas > restantes) e.carrinho = `Restam ${restantes} lugares.`;
    // mínimo do Asaas no cartão (o servidor confere de novo)
    if (metodo === 'cartao' && conta.agora > 0 && conta.agora < 500) e.carrinho = 'No cartão, o valor mínimo é R$ 5,00. Pague com Pix ou escolha pagar 100%.';
    return e;
  }, [form, conta, restantes, metodo]);
  const erro = (k: keyof typeof erros) => (tentou ? erros[k] : undefined);

  const passo = (id: string, d: number) => setQtd((q) => {
    const p = evento.produtos.find((x) => x.id === id)!;
    const atual = q[id] || 0;
    const novo = Math.max(0, Math.min(p.maxPorPedido, atual + d));
    if (d > 0 && conta.pessoas + p.pessoas > restantes) return q;
    if (d > 0 && p.restantesSetor != null && noSetor(evento.produtos, q, p) + p.pessoas > p.restantesSetor) return q;
    if (d > 0 && p.lote?.restam != null && atual + 1 > p.lote.restam) return q;
    return { ...q, [id]: novo };
  });

  async function pagar() {
    setTentou(true);
    setErroServidor(null);
    if (Object.keys(erros).length || enviando) return;
    setEnviando(true);
    try {
      const r = await fetch('/api/tickets/pedidos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evento: evento.slug, itens: conta.itens.map((i) => ({ produto: i.p.id, qtd: i.q })), modalidade: modalidadeEfetiva, metodo, convite: convite?.codigo ?? null,
          nome: form.nome, email: form.email, cpf: form.cpf, celular: form.celular, termos: form.termos, site: form.site,
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.codigo) { setErroServidor(j.erro ?? 'Não foi possível criar o pedido. Tente de novo.'); setEnviando(false); return; }
      router.push(`/${evento.slug}/pedido/${j.codigo}`);
    } catch {
      setErroServidor('Sem conexão. Confira a internet e tente de novo.');
      setEnviando(false);
    }
  }

  const cta = esgotado ? 'Esgotado' : !conta.itens.length ? 'Escolha seus ingressos' : enviando ? 'Gerando pagamento…'
    : `${metodo === 'pix' ? 'Pagar com Pix' : 'Pagar com cartão'} · ${brl(conta.agora)}`;
  const estilo = { '--event-accent': evento.cor, '--event-on-accent': evento.sobreCor } as React.CSSProperties;
  const local = [evento.local, evento.endereco, evento.cidade].filter(Boolean).join(' · ');

  return (
    <div className="ck tk" style={estilo}>
      <header className="ck-topo">
        <Link href="/" aria-label="Royals Tickets, voltar ao site da Royals">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={170} height={61} />
        </Link>
        <span className="ck-seguro"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="5" y="10" width="14" height="10" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>Compra segura</span>
      </header>

      {convite ? (
        <p className="tk-convite" role="status">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18M4 17l-1-9 5 4 4-7 4 7 5-4-1 9" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="miter" /></svg>
          <span>Você veio pelo convite de <b>{convite.nome}</b></span>
        </p>
      ) : null}

      {evento.hero ? (
        <section className="tk-hero" aria-labelledby="tk-titulo">
          <picture>
            <source media="(min-width: 900px)" srcSet={`${evento.hero.desktopPequeno} 1440w, ${evento.hero.desktop} 2400w`} sizes="100vw" />
            { }
            <img src={evento.hero.celular} srcSet={`${evento.hero.celularPequeno} 720w, ${evento.hero.celular} 1080w`} sizes="100vw" alt={evento.hero.alt} fetchPriority="high" />
          </picture>
        </section>
      ) : null}

      <section className="tk-info">
        <div>
          <h1 id="tk-titulo" className="tk-info__titulo">{evento.nome}</h1>
          {evento.recorrencia ? <p className="tk-info__rec">{evento.recorrencia}</p> : null}
        </div>
        <dl className="tk-info__dados">
          <div><dt>Data</dt><dd>{evento.diaSemana}, {dataCurta}</dd></div>
          {evento.abertura ? <div><dt>Horário</dt><dd>{evento.abertura}</dd></div> : null}
          {local ? <div><dt>Local</dt><dd>{local}</dd></div> : null}
          {evento.lineup.map((g) => <div key={g.grupo}><dt>{g.grupo}</dt><dd>{g.nomes.join(' · ')}</dd></div>)}
        </dl>
      </section>

      <div className="ck-corpo">
        <main className="ck-etapas">
          <section className="ck-etapa">
            <h2><span>01</span>Escolha</h2>
            <div className="ck-ingressos">
              {evento.produtos.map((p) => {
                const q = qtd[p.id] || 0;
                const setorLivre = p.restantesSetor != null ? p.restantesSetor - noSetor(evento.produtos, qtd, p) : Infinity;
                const semLugar = p.pessoas > restantes - conta.pessoas + q * p.pessoas || p.pessoas > setorLivre || (p.lote?.restam != null && q >= p.lote.restam);
                const esgotou = !p.lote || p.pessoas > restantes || (p.restantesSetor != null && p.pessoas > p.restantesSetor);
                const cor = corSetor(p.setor, p.setorCor);
                const lote = p.lote && !p.lote.unico ? p.lote : null;
                return (
                  <article key={p.id} className="ck-ingresso" data-ativo={q > 0} data-esgotado={esgotou}>
                    <header>
                      <div>
                        <span className="tk-setor tk-setor--grande" style={{ background: cor.cor, color: cor.texto }}>{p.setor}</span><h3>{p.nome}</h3>{p.descricao ? <p>{p.descricao}</p> : null}
                      </div>
                      <div className="ck-selos">{esgotou ? <span className="ck-selo ck-selo--mudo">Esgotado</span> : p.reserva50 ? <span className="ck-selo">Reserva com 50%</span> : null}</div>
                    </header>
                    {p.acompanha.length || (lote && !esgotou) ? (
                      <div className="tk-extra">
                        {p.acompanha.length ? <p className="tk-acompanha"><b>Acompanha:</b> {p.acompanha.join(' · ')}</p> : null}
                        {lote && !esgotou ? (
                          <p className="tk-lote">
                            {lote.nome}
                            {lote.restam != null && lote.restam <= 10 ? ` · ${lote.restam === 1 ? 'resta 1' : `restam ${lote.restam}`} neste lote` : ''}
                            {lote.viraEm ? ` · vira ${dataHora(lote.viraEm)}` : ''}
                            {lote.proximoPreco != null ? ` · depois ${brl(lote.proximoPreco)}` : ''}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="ck-linha">
                      <div><b>{p.pessoas > 1 ? `${p.pessoas} pessoas` : '1 pessoa'}</b><small>Preço final, sem taxa de serviço</small></div>
                      <strong>{brl(p.preco)}</strong>
                      <div className="ck-passo">
                        <button type="button" aria-label={`Menos ${p.nome}`} onClick={() => passo(p.id, -1)} disabled={!q}>−</button>
                        <output aria-live="polite">{q}</output>
                        <button type="button" aria-label={`Mais ${p.nome}`} onClick={() => passo(p.id, 1)} disabled={q >= p.maxPorPedido || semLugar || esgotou}>+</button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="ck-nota">Lotação de {evento.capacidade} pessoas. Seus lugares ficam reservados por {evento.reservaMinutos} minutos enquanto você paga.</p>
          </section>

          {evento.produtos.some((p) => p.reserva50) ? (
            <section className="ck-etapa">
              <h2><span>02</span>Quanto pagar agora</h2>
              <div className="ck-metodos tk-modos" role="radiogroup" aria-label="Quanto pagar agora">
                <button type="button" role="radio" aria-checked={modalidadeEfetiva === 'integral'} className="ck-metodo" onClick={() => setModalidade('integral')}>
                  <b>Pagar 100%</b><small>{conta.total ? `${brl(conta.total)} agora` : 'O valor inteiro agora'}</small>
                </button>
                <button type="button" role="radio" aria-checked={modalidadeEfetiva === 'reserva50'} className="ck-metodo" onClick={() => setModalidade('reserva50')} disabled={!aceita50}>
                  <b>Pagar 50% agora (reserva)</b><small>{conta.total && aceita50 ? `${brl(conta.agora50)} agora + ${brl(conta.total - conta.agora50)} na entrada` : 'Metade agora, o resto na entrada'}</small>
                </button>
              </div>
              {modalidadeEfetiva === 'reserva50' && conta.total ? (
                <div className="ck-caixa tk-reserva">
                  <p>Você paga <b>{brl(conta.agora)}</b> agora e <b>{brl(conta.naPorta)}</b> na entrada do evento, com o código do pedido.</p>
                  <small>O preço total do pedido continua {brl(conta.total)}.</small>
                </div>
              ) : (
                <p className="ck-nota">Na reserva você paga metade agora e o restante na entrada do evento, apresentando o código do pedido. O preço total é o mesmo.</p>
              )}
            </section>
          ) : null}

          <section className="ck-etapa">
            <h2><span>{evento.produtos.some((p) => p.reserva50) ? '03' : '02'}</span>Seus dados</h2>
            <div className="ck-campos">
              <Campo rotulo="Nome completo" valor={form.nome} aoMudar={(v) => setForm((f) => ({ ...f, nome: v }))} erro={erro('nome')} placeholder="Como no documento" auto="name" />
              <Campo rotulo="E-mail" valor={form.email} aoMudar={(v) => setForm((f) => ({ ...f, email: v.trim() }))} erro={erro('email')} placeholder="voce@email.com" tipo="email" auto="email" />
              <Campo rotulo="CPF" valor={form.cpf} aoMudar={(v) => setForm((f) => ({ ...f, cpf: mascaraCpf(v) }))} erro={erro('cpf')} placeholder="000.000.000-00" modo="numeric" />
              <Campo rotulo="Celular (WhatsApp)" valor={form.celular} aoMudar={(v) => setForm((f) => ({ ...f, celular: mascaraCelular(v) }))} erro={erro('celular')} placeholder="(92) 90000-0000" modo="tel" auto="tel" />
              {/* campo-isca contra robôs: invisível para pessoas */}
              <label className="tk-isca" aria-hidden="true">Site<input tabIndex={-1} autoComplete="off" value={form.site} onChange={(e) => setForm((f) => ({ ...f, site: e.target.value }))} /></label>
            </div>
            <p className="ck-nota">O pedido é nominal. Na entrada, apresente o código do pedido e um documento com foto.</p>
          </section>

          <section className="ck-etapa">
            <h2><span>{evento.produtos.some((p) => p.reserva50) ? '04' : '03'}</span>Pagamento</h2>
            <div className="ck-metodos" role="radiogroup" aria-label="Forma de pagamento">
              <button type="button" role="radio" aria-checked={metodo === 'pix'} className="ck-metodo" onClick={() => setMetodo('pix')}><b>Pix</b><small>QR Code nesta página, aprovação na hora</small></button>
              <button type="button" role="radio" aria-checked={metodo === 'cartao'} className="ck-metodo" onClick={() => setMetodo('cartao')}><b>Cartão de crédito</b><small>À vista, na página segura do Asaas</small></button>
            </div>
            <p className="ck-nota ck-nota--seguro"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="5" y="10" width="14" height="10" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
              {metodo === 'pix' ? 'Ao finalizar, o QR Code e o código copia e cola aparecem na tela.' : 'Você digita o cartão na página do Asaas, instituição de pagamento que processa a compra. A Royals Tickets não recebe nem guarda o número do cartão.'}</p>
          </section>
        </main>

        <aside className="ck-lado">
          <div className="ck-resumo">
            <header><span className="ck-rotulo">Resumo</span><small>{evento.diaSemana} · {dataCurta}</small></header>
            {conta.itens.length ? <ul>{conta.itens.map((i) => <li key={i.p.id}><span>{i.q}× {i.p.nome}</span><span>{brl(i.subtotal)}</span></li>)}</ul> : <p className="ck-vazio">Nada escolhido ainda.</p>}
            <dl>
              <div><dt>Taxa de serviço</dt><dd>Sem taxa</dd></div>
              {modalidadeEfetiva === 'reserva50' && conta.total ? <><div><dt>Pago agora (50%)</dt><dd>{brl(conta.agora)}</dd></div><div className="tk-porta"><dt>Na entrada do evento</dt><dd>{brl(conta.naPorta)}</dd></div></> : null}
            </dl>
            <div className="ck-total"><span>Total do pedido</span><strong>{brl(conta.total)}</strong></div>
            <p className="ck-total-nota">{modalidadeEfetiva === 'reserva50' && conta.total ? `Agora: ${brl(conta.agora)} · na entrada: ${brl(conta.naPorta)}` : 'Preço final, sem taxas'}</p>
            <label className="ck-termos" data-erro={!!erro('termos')}>
              <input type="checkbox" checked={form.termos} onChange={(ev) => setForm((f) => ({ ...f, termos: ev.target.checked }))} />
              <span>Li e aceito os <Link href="/termos#compra" target="_blank">Termos de compra</Link> (com o <Link href="/termos#arrependimento" target="_blank">direito de arrependimento</Link>) e a <Link href="/privacidade" target="_blank">Política de Privacidade</Link>.</span>
            </label>
            <button type="button" className="ck-pagar" data-vazio={!conta.itens.length || esgotado} onClick={pagar} disabled={enviando || esgotado}>{cta}</button>
            {(tentou && Object.keys(erros).length > 0) || erroServidor ? <p className="ck-erro-geral" role="alert">{erroServidor ?? erros.carrinho ?? 'Revise os campos destacados.'}</p> : null}
          </div>
          <div className="ck-confianca">
            <p><b>Pagamento pelo Asaas</b>Instituição de pagamento autorizada pelo Banco Central. Conexão criptografada de ponta a ponta.</p>
            <p><b>Confirmação na hora</b>Assim que o pagamento é aprovado, o pedido aparece como pago com o código para a entrada.</p>
            <p className="ck-bandeiras">Pix · Visa · Mastercard · Elo · Amex · Hipercard</p>
          </div>
        </aside>
      </div>

      {conta.itens.length > 0 && (
        <div className="ck-barra"><div><small>{modalidadeEfetiva === 'reserva50' ? 'Agora (50%)' : 'Total'}</small><strong>{brl(conta.agora)}</strong></div><button type="button" className="ck-pagar" onClick={pagar} disabled={enviando}>{enviando ? 'Gerando…' : metodo === 'pix' ? 'Pagar com Pix' : 'Pagar com cartão'}</button></div>
      )}

      <footer className="ck-rodape">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/tickets/royals-tickets-gold.svg" alt="Royals Tickets" width={110} height={39} />
        <span>Uma empresa do grupo Royals</span>
        <nav><Link href="/termos#compra">Termos</Link><Link href="/privacidade">Privacidade</Link><Link href="/termos#arrependimento">Arrependimento</Link></nav>
      </footer>
    </div>
  );
}

function Campo({ rotulo, valor, aoMudar, erro, placeholder, tipo = 'text', modo, auto }: { rotulo: string; valor: string; aoMudar: (v: string) => void; erro?: string; placeholder?: string; tipo?: string; modo?: 'numeric' | 'tel'; auto?: string }) {
  return (
    <label className="ck-campo" data-erro={!!erro}>
      <span>{rotulo}</span>
      <input type={tipo} value={valor} onChange={(e) => aoMudar(e.target.value)} placeholder={placeholder} inputMode={modo} autoComplete={auto} aria-invalid={!!erro} />
      {erro && <small role="alert">{erro}</small>}
    </label>
  );
}
