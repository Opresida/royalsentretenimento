// Teste do gerador de cortesias do sócio (12/12/2026): teto atômico com cliques simultâneos, pedido não nominal fora da
// venda, QR que vale na portaria uma vez só, página do ingresso, cancelar, isolamento entre links e eventos.
// Roda contra um banco de TESTE (sem DATABASE_URL = PGlite local em .data/; derrube o dev antes):
//   pnpm exec tsx scripts/teste-gerador-cortesia.ts
// Cria eventos "teste-gerador-*" com links de mentira, testa e apaga tudo no fim. Nunca rode com o banco de produção.
import { sql } from 'drizzle-orm';
import { rodar } from '../src/lib/tickets/estoque';
import { criarLink, lerLinkPublico, linksDoEvento, resgatarCortesia, salvarLink } from '../src/lib/tickets/cortesias';
import { POR_LINK_10MIN, cancelarDoGerador, gerarCortesia, ingressoPublico, lerGerador } from '../src/lib/tickets/gerador-cortesia';
import { ler } from '../src/lib/tickets/portaria';
import { lerTokenIngresso, payloadQr, tokenIngresso } from '../src/lib/tickets/qr';

const dia = (desloc: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Manaus' }).format(new Date(Date.now() + desloc * 864e5));
const conta = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length;
const ok: boolean[] = [];
const checa = (nome: string, passou: boolean, detalhe = '') => { ok.push(passou); console.log(`${passou ? 'OK  ' : 'FALHOU'} ${nome}${detalhe ? ` → ${detalhe}` : ''}`); };

async function evento(slug: string, data: string) {
  await rodar(sql`delete from tk_eventos where slug = ${slug}`);
  const [ev] = await rodar(sql`insert into tk_eventos (slug, capacidade, cadastrado, nome, data, hora, local, cidade, cor, sobre_cor)
    values (${slug}, 100, true, ${`TESTE ${slug}`}, ${data}, '17:00', 'Local de teste', 'Manaus', '#BB9E38', '#050505') returning id`);
  const id = Number(ev.id);
  const [s] = await rodar(sql`insert into tk_setores (evento_id, nome, cor) values (${id}, 'Convidados', '#BB9E38') returning id`);
  await rodar(sql`update tk_eventos set setor_convidados_id = ${Number(s.id)} where id = ${id}`);
  return id;
}

async function main() {
  if (/royals(\?|$)/.test(new URL(process.env.DATABASE_URL ?? 'x://x/x').pathname + '?')) throw new Error('Isto parece o banco de PRODUÇÃO. Use o banco de teste.');
  const evA = await evento('teste-gerador-a', dia(0));
  const evB = await evento('teste-gerador-b', dia(0));
  try {
    // A · teto atômico: 30 cliques ao mesmo tempo num gerador com teto 20 → exatamente 20 cortesias
    const renan = await criarLink(evA, 'Renan', 20, 'gerador');
    const r = await Promise.all(Array.from({ length: 30 }, (_, i) => gerarCortesia(renan.token, i % 2 ? `Amigo ${i}` : '', `10.0.0.${i}`)));
    const [ln] = await rodar(sql`select usados from tk_cortesia_links where id = ${renan.id}`);
    const [np] = await rodar(sql`select count(*)::int as n from tk_pedidos where cortesia_link_id = ${renan.id} and status = 'cortesia'`);
    checa('A · 30 cliques simultâneos, teto 20', conta(r, (x) => !!x.ok) === 20 && Number(ln.usados) === 20 && Number(np.n) === 20,
      `${conta(r, (x) => !!x.ok)} geradas, ${conta(r, (x) => !!x.erro)} recusadas ("${r.find((x) => x.erro)?.erro}"), usados ${ln.usados}, pedidos ${np.n}`);

    // B · pedido NÃO nominal, valor 0, fora de venda; "para quem" só como anotação; item creditado ao sócio
    const um = r.find((x) => x.ok?.para)!.ok!;
    const [p] = await rodar(sql`select * from tk_pedidos where codigo = ${um.codigo}`);
    const item = (typeof p.itens === 'string' ? JSON.parse(p.itens) : p.itens)[0];
    checa('B · titular "Cortesia Renan", sem e-mail, valor 0, status/modalidade cortesia, item "Cortesia - Renan"',
      p.nome === 'Cortesia Renan' && p.email === '' && Number(p.total) === 0 && Number(p.valor_cobrado) === 0 && p.status === 'cortesia' && p.modalidade === 'cortesia'
      && item.nome === 'Cortesia - Renan' && p.cortesia_para === um.para && p.convidado_de == null,
      `nome "${p.nome}", para "${p.cortesia_para}", item "${item.nome}", setor ${item.setor}`);
    const [oc] = await rodar(sql`select ocupado from tk_eventos where id = ${evA}`);
    checa('B2 · não ocupa a lotação de venda', Number(oc.ocupado) === 0, `ocupado ${oc.ocupado}`);

    // C · página do ingresso: token certo abre, token mexido não
    const ing = await ingressoPublico(um.tokenIngresso);
    const mexido = um.tokenIngresso.slice(0, -1) + (um.tokenIngresso.endsWith('A') ? 'B' : 'A');
    checa('C · ingresso abre pelo token; token alterado e código puro não', ing?.situacao === 'valida' && ing.socio === 'Renan' && !(await ingressoPublico(mexido))
      && !(await ingressoPublico(um.codigo)) && lerTokenIngresso(tokenIngresso(um.codigo)) === um.codigo, `situação ${ing?.situacao}, setor ${ing?.setor}`);

    // D · portaria: 10 leituras do mesmo QR ao mesmo tempo → 1 LIBERADO, "Convidado de Renan"
    const leituras = await Promise.all(Array.from({ length: 10 }, (_, i) => ler(payloadQr(um.codigo), `cel-${i}`)));
    const lib = leituras.find((x) => x.situacao === 'liberado');
    checa('D · 10 leituras simultâneas do QR', conta(leituras, (x) => x.situacao === 'liberado') === 1 && conta(leituras, (x) => x.situacao === 'ja_entrou') === 9 && lib?.convidadoDe === 'Renan',
      `${conta(leituras, (x) => x.situacao === 'liberado')} LIBERADO, ${conta(leituras, (x) => x.situacao === 'ja_entrou')} JÁ ENTROU, convidado de "${lib?.convidadoDe}"`);
    checa('D2 · depois de entrar, o ingresso mostra "entrou" e o gerador não cancela', (await ingressoPublico(um.tokenIngresso))?.situacao === 'entrou'
      && !(await cancelarDoGerador(renan.token, Number(p.id))));

    // E · cancelar: 5 cancelamentos simultâneos da mesma cortesia → 1 só, devolve 1 vaga, QR vira CANCELADO
    const outro = r.find((x) => x.ok && x.ok.codigo !== um.codigo)!.ok!;
    const [po] = await rodar(sql`select id from tk_pedidos where codigo = ${outro.codigo}`);
    const canc = await Promise.all(Array.from({ length: 5 }, () => cancelarDoGerador(renan.token, Number(po.id))));
    const [ln2] = await rodar(sql`select usados from tk_cortesia_links where id = ${renan.id}`);
    const porta = await ler(payloadQr(outro.codigo), 'cel-1');
    checa('E · cancelar (5 ao mesmo tempo)', conta(canc, Boolean) === 1 && Number(ln2.usados) === 19 && porta.situacao === 'cancelado' && (await ingressoPublico(outro.tokenIngresso))?.situacao === 'cancelada',
      `${conta(canc, Boolean)} cancelamento, usados ${ln2.usados}, portaria ${porta.situacao}`);
    const volta = await gerarCortesia(renan.token, '', null);
    checa('E2 · a vaga devolvida pode ser usada de novo e o teto volta a travar', !!volta.ok && !!(await gerarCortesia(renan.token, '', null)).erro);

    // F · isolamento: o gerador do Ricardo e o link nominal não veem nem cancelam as cortesias do Renan
    const ricardo = await criarLink(evA, 'Ricardo', null, 'gerador');
    const nominal = await criarLink(evA, 'Humberto', null, 'link');
    const ric = await gerarCortesia(ricardo.token, 'Teste', null);
    const gR = await lerGerador(renan.token), gRic = await lerGerador(ricardo.token);
    checa('F · cada gerador só vê as suas cortesias', gR?.cortesias.length === 21 && gRic?.cortesias.length === 1 && gRic.cortesias[0].codigo === ric.ok?.codigo
      && !(await cancelarDoGerador(ricardo.token, Number(po.id))), `Renan ${gR?.cortesias.length}, Ricardo ${gRic?.cortesias.length}`);
    checa('F2 · token do gerador não abre o link nominal e vice-versa', !(await lerLinkPublico(renan.token)) && !!(await resgatarCortesia(renan.token, 'Ana Souza', 'ana@exemplo.com', null)).erro
      && !(await lerGerador(nominal.token)) && !!(await gerarCortesia(nominal.token, '', null)).erro);

    // G · o link nominal segue igual: 1 por e-mail (as cortesias sem e-mail do gerador não atrapalham)
    const n1 = await resgatarCortesia(nominal.token, 'Ana Souza', 'ana@exemplo.com', null);
    const n2 = await resgatarCortesia(nominal.token, 'Ana Souza', 'ana@exemplo.com', null);
    checa('G · link nominal: 1ª ok, mesmo e-mail de novo recusado', !!n1.ok && !!n2.erro, n2.erro);

    // H · desligado, evento passado, sem setor, outro evento
    await salvarLink(ricardo.id, { socio: 'Ricardo', limite: null, ativo: false });
    const desl = await gerarCortesia(ricardo.token, '', null);
    await rodar(sql`update tk_eventos set data = ${dia(-1)} where id = ${evA}`);
    const pass = await gerarCortesia(renan.token, '', null);
    const gPass = await lerGerador(renan.token);
    checa('H · gerador desligado e evento que já passou não geram', !!desl.erro && !!pass.erro && gPass?.situacao === 'encerrado', `${desl.erro} / ${pass.erro}`);
    const geradorB = await criarLink(evB, 'Renan', null, 'gerador');
    const gB = await lerGerador(geradorB.token);
    checa('H2 · gerador de outro evento não traz nada do primeiro', gB?.cortesias.length === 0 && gB.evento.slug === 'teste-gerador-b');

    // I · freio por gerador: no máximo POR_LINK_10MIN em 10 minutos
    const rapido = await criarLink(evB, 'Freio', null, 'gerador');
    const seq: boolean[] = [];
    for (let i = 0; i <= POR_LINK_10MIN; i++) seq.push(!!(await gerarCortesia(rapido.token, '', null)).ok);
    checa(`I · freio de ${POR_LINK_10MIN} por gerador em 10 min`, conta(seq, Boolean) === POR_LINK_10MIN && !seq.at(-1));

    // J · painel: o gerador aparece com o tipo, "para quem" e o link do ingresso
    const painel = await linksDoEvento(evA);
    const pg = painel.find((l) => l.id === renan.id);
    checa('J · painel lista gerador, anotação e link do ingresso', pg?.modo === 'gerador' && pg.url.includes('/cortesia/gerar/') && pg.cortesias.some((c) => c.para && c.ingresso.includes('/ingresso/'))
      && painel.find((l) => l.id === nominal.id)?.modo === 'link');
    checa('J2 · token do gerador com 32 caracteres (192 bits)', renan.token.length === 32 && nominal.token.length === 12);
  } finally {
    for (const id of [evA, evB]) {
      await rodar(sql`delete from tk_entradas where pedido_id in (select id from tk_pedidos where evento_id = ${id})`);
      await rodar(sql`delete from tk_pedidos where evento_id = ${id}`);
      await rodar(sql`delete from tk_eventos where id = ${id}`);
    }
  }
  console.log(ok.every(Boolean) ? `\nTUDO CERTO (${ok.length} conferências).` : '\nHOUVE FALHA.');
  process.exit(ok.every(Boolean) ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
