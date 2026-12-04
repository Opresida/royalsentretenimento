// Tabela do fornecedor do bar consignado → itens do pedido (pedido do Humberto, 03/12/2026: "importar em PDF e em CSV,
// os dois; digitar à mão continua"). Reaproveita o "Importar com IA" do Financeiro e a lição de lá:
// - CSV: a IA só diz QUAIS colunas usar (e em que linha está o cabeçalho); quem lê as linhas e soma é o código.
// - PDF/foto: a IA lê o documento e devolve os itens + o total impresso; a pessoa confere com o total antes de lançar.
// Nada é gravado aqui. Só servidor; a chave fica em GEMINI_API_KEY.
import { lerNumero } from './dinheiro';
import { ehCsv, ErroImportar, numeroBr, pedirJson, quebrar, separador, textoDoCsv } from './importar';

export type ItemTabela = { produto: string; qtd: number | null; custo: number; preco: number | null }; // custo/preço em reais
export type LeituraTabela = {
  itens: ItemTabela[]; modo: 'csv' | 'documento'; observacoes: string; modelo: string;
  totalLido: number | null; // PDF/foto: total impresso (centavos)
  somaColunaTotal: { coluna: string; soma: number } | null; // CSV: soma direta da coluna de total da planilha (centavos)
  linhasLidas: number; linhasIgnoradas: number;
};

const ESQUEMA_CSV = {
  type: 'OBJECT',
  properties: {
    linha_cabecalho: { type: 'INTEGER', description: 'número (começando em 0) da linha que tem os nomes das colunas' },
    coluna_produto: { type: 'STRING', description: 'coluna com o nome do produto/bebida' },
    coluna_custo: { type: 'STRING', description: 'coluna com o preço que o FORNECEDOR cobra da Royals' },
    custo_e_total_da_linha: { type: 'BOOLEAN', description: 'true se coluna_custo é o total da linha (quantidade × unitário), e não o preço unitário' },
    coluna_quantidade: { type: 'STRING', nullable: true, description: 'coluna da quantidade pedida, se houver' },
    coluna_preco_venda: { type: 'STRING', nullable: true, description: 'coluna do preço de venda ao público, se houver' },
    coluna_total: { type: 'STRING', nullable: true, description: 'coluna com o total da linha, se houver (para conferência)' },
    observacoes: { type: 'STRING' },
  },
  required: ['linha_cabecalho', 'coluna_produto', 'coluna_custo', 'custo_e_total_da_linha', 'observacoes'],
};

const ESQUEMA_DOC = {
  type: 'OBJECT',
  properties: {
    itens: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          produto: { type: 'STRING' },
          quantidade: { type: 'NUMBER', nullable: true, description: 'quantidade em unidades, se o documento mostrar' },
          custo_unitario: { type: 'NUMBER', nullable: true, description: 'preço unitário cobrado pelo fornecedor, em reais' },
          total_linha: { type: 'NUMBER', nullable: true, description: 'total da linha em reais, se o documento mostrar' },
          preco_venda: { type: 'NUMBER', nullable: true, description: 'preço de venda sugerido ao público, se houver' },
        },
        required: ['produto'],
      },
    },
    total_lido: { type: 'NUMBER', nullable: true, description: 'total geral impresso no documento, em reais; null se não houver' },
    observacoes: { type: 'STRING' },
  },
  required: ['itens', 'observacoes'],
};

const contexto = (ev: { nome: string; data: string | null }) => `Evento da Royals Entretenimento: "${ev.nome}"${ev.data ? ` (${ev.data})` : ''}. O arquivo é a TABELA DE PREÇOS ou o PEDIDO de um fornecedor de bebidas em consignação.`;

function instrucoesCsv(ev: { nome: string; data: string | null }) {
  return [
    contexto(ev),
    'Você recebe as primeiras linhas de uma planilha CSV, numeradas a partir de 0. NÃO some nada e NÃO invente valores: o sistema lê as linhas.',
    '- linha_cabecalho: o número da linha que tem os nomes das colunas (tabelas de fornecedor às vezes têm título antes).',
    '- coluna_produto, coluna_custo, coluna_quantidade, coluna_preco_venda, coluna_total: use o texto EXATO da linha de cabeçalho.',
    '- coluna_custo é o preço que o fornecedor cobra (custo da Royals). Preço de venda ao público vai em coluna_preco_venda.',
    '- Se só houver o total da linha (sem unitário), use-o em coluna_custo e marque custo_e_total_da_linha = true.',
    '- observacoes: 1 a 2 frases sobre o que é a planilha e qualquer dúvida.',
  ].join('\n');
}

function instrucoesDoc(ev: { nome: string; data: string | null }) {
  return [
    contexto(ev),
    'Leia o documento e devolva um item por produto/bebida, com a quantidade e o preço que o fornecedor cobra.',
    '- NUNCA invente número. Use só o que está escrito. Se não tiver certeza, deixe null e explique em observacoes.',
    '- custo_unitario em reais (ponto como decimal). Se o documento mostrar só o total da linha e a quantidade, preencha total_linha e quantidade.',
    '- Linhas de subtotal, frete, desconto ou total geral NÃO são itens. O total geral vai em total_lido.',
    '- produto: nome curto e claro (ex.: "Heineken long neck 330 ml").',
  ].join('\n');
}

const norm = (s: string) => s.trim().toLowerCase();
const RODAPE = /^(sub)?total\b|^total geral|^soma\b/i;

export async function lerTabelaFornecedor(arq: { nome: string; mime: string; buf: Buffer }, ev: { nome: string; data: string | null }): Promise<LeituraTabela> {
  const chave = process.env.GEMINI_API_KEY?.trim();
  if (!chave) throw new ErroImportar('A leitura com IA ainda não está ligada neste site (falta a chave do Gemini). Digite os itens por enquanto.');

  if (ehCsv(arq.nome, arq.mime)) {
    const brutas = textoDoCsv(arq.buf).split(/\r?\n/).filter((l) => l.trim());
    if (brutas.length < 2) throw new ErroImportar('A planilha está vazia.');
    if (brutas.length > 3000) throw new ErroImportar('A tabela tem mais de 3 mil linhas. Mande só a parte das bebidas do evento.');
    const sep = separador(brutas.slice(0, 15).sort((a, b) => b.length - a.length)[0]);
    const amostra = brutas.slice(0, 40).map((l, i) => `${i}: ${quebrar(l, sep).join(' ; ')}`).join('\n');
    const { dados, modelo } = await pedirJson(chave, instrucoesCsv(ev), [{ text: `Planilha "${arq.nome}" (${brutas.length} linhas):\n\n${amostra}` }], ESQUEMA_CSV);
    const iCab = Math.max(0, Math.min(brutas.length - 2, Number(dados.linha_cabecalho) || 0));
    const cab = quebrar(brutas[iCab], sep);
    const idx = (n: unknown) => (typeof n === 'string' && n.trim() ? cab.findIndex((c) => norm(c) === norm(n)) : -1);
    const iP = idx(dados.coluna_produto), iC = idx(dados.coluna_custo), iQ = idx(dados.coluna_quantidade), iV = idx(dados.coluna_preco_venda), iT = idx(dados.coluna_total);
    if (iP < 0 || iC < 0) throw new ErroImportar('A IA não achou as colunas de produto e de preço do fornecedor. Confira o arquivo ou digite os itens.');
    const ehTotal = dados.custo_e_total_da_linha === true;
    const itens: ItemTabela[] = [];
    let ignoradas = 0, somaTotal = 0, temTotal = false;
    for (const linha of brutas.slice(iCab + 1)) {
      const c = quebrar(linha, sep);
      const produto = (c[iP] ?? '').trim();
      if (!produto || RODAPE.test(produto)) { ignoradas++; continue; }
      const qtdN = iQ >= 0 ? lerNumero(c[iQ]) : NaN;
      const qtd = Number.isFinite(qtdN) && qtdN > 0 ? Math.round(qtdN) : null;
      let custo = lerNumero(c[iC]);
      if (ehTotal && Number.isFinite(custo) && qtd) custo = custo / qtd;
      if (!Number.isFinite(custo) || custo <= 0) { ignoradas++; continue; }
      const preco = iV >= 0 ? lerNumero(c[iV]) : NaN;
      if (iT >= 0) { const t = numeroBr(c[iT] ?? ''); if (Number.isFinite(t)) { somaTotal += t; temTotal = true; } }
      itens.push({ produto: produto.slice(0, 120), qtd, custo: Math.round(custo * 10000) / 10000, preco: Number.isFinite(preco) && preco > 0 ? Math.round(preco * 10000) / 10000 : null });
    }
    if (!itens.length) throw new ErroImportar('Nenhuma linha com produto e preço foi encontrada. Confira o arquivo ou digite os itens.');
    const notas = [`Lido linha a linha pelo sistema: ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}.`];
    if (ignoradas) notas.push(`${ignoradas} ${ignoradas === 1 ? 'linha ficou' : 'linhas ficaram'} de fora (sem produto ou sem preço, ou linha de total).`);
    return {
      itens: itens.slice(0, 300), modo: 'csv', modelo, observacoes: [String(dados.observacoes ?? '').slice(0, 400), ...notas].filter(Boolean).join(' '),
      totalLido: null, somaColunaTotal: temTotal ? { coluna: cab[iT], soma: somaTotal } : null, linhasLidas: itens.length, linhasIgnoradas: ignoradas,
    };
  }

  const { dados, modelo } = await pedirJson(chave, instrucoesDoc(ev), [{ inline_data: { mime_type: arq.mime, data: arq.buf.toString('base64') } }, { text: 'Liste os itens desta tabela/pedido do fornecedor seguindo as regras.' }], ESQUEMA_DOC);
  const itens: ItemTabela[] = [];
  let ignoradas = 0;
  for (const x of Array.isArray(dados.itens) ? dados.itens : []) {
    const o = (x ?? {}) as Record<string, unknown>;
    const produto = String(o.produto ?? '').trim();
    const qtd = typeof o.quantidade === 'number' && o.quantidade > 0 ? Math.round(o.quantidade) : null;
    let custo = typeof o.custo_unitario === 'number' ? o.custo_unitario : NaN;
    if (!(custo > 0) && typeof o.total_linha === 'number' && qtd) custo = o.total_linha / qtd;
    if (!produto || RODAPE.test(produto) || !(custo > 0)) { ignoradas++; continue; }
    const preco = typeof o.preco_venda === 'number' && o.preco_venda > 0 ? Math.round(o.preco_venda * 10000) / 10000 : null;
    itens.push({ produto: produto.slice(0, 120), qtd, custo: Math.round(custo * 10000) / 10000, preco });
  }
  const total = typeof dados.total_lido === 'number' && Number.isFinite(dados.total_lido) ? Math.round(dados.total_lido * 100) : null;
  return { itens: itens.slice(0, 300), modo: 'documento', modelo, observacoes: String(dados.observacoes ?? '').slice(0, 800), totalLido: total, somaColunaTotal: null, linhasLidas: itens.length, linhasIgnoradas: ignoradas };
}
