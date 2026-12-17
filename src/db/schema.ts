// Banco do Financeiro Royals (/financeiro e /socio). Pedido do Humberto em 25/11/2026.
// Valores em centavos (inteiro). Cota e taxa percentual em pontos-base (5000 = 50%).
import { sql } from 'drizzle-orm';
import { bigint, boolean, index, integer, jsonb, numeric, pgTable, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const finAdmins = pgTable('fin_admins', {
  id: serial('id').primaryKey(),
  usuario: text('usuario').notNull(),
  nome: text('nome').notNull(),
  senhaHash: text('senha_hash').notNull(),
  ativo: boolean('ativo').notNull().default(true),
  // primeiro acesso: link de uso único para a pessoa criar a própria senha (nenhuma senha passa por mensagem)
  convite: text('convite'),
  conviteExpira: timestamp('convite_expira', { withTimezone: true }),
  // sócio da Royals: a parte dele no Caixa Royals, em pontos-base (3334 = 33,34%). null = não é sócio da Royals.
  cotaBp: integer('cota_bp'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('fin_admins_usuario').on(t.usuario)]);

// status: montagem (antes) · ao_vivo (acontecendo / acertando contas) · fechado (travado)
// taxaTipo: nenhuma · pct_receita · pct_lucro · fixo   (taxa de produção da Royals, opcional)
export const finEventos = pgTable('fin_eventos', {
  id: serial('id').primaryKey(),
  nome: text('nome').notNull(),
  data: text('data'), // AAAA-MM-DD
  local: text('local'),
  status: text('status').notNull().default('montagem'),
  taxaTipo: text('taxa_tipo').notNull().default('nenhuma'),
  taxaValor: bigint('taxa_valor', { mode: 'number' }).notNull().default(0), // pontos-base ou centavos (fixo)
  observacoes: text('observacoes'),
  fechadoEm: timestamp('fechado_em', { withTimezone: true }),
  // edição de uma série recorrente (null = evento avulso)
  serieId: integer('serie_id'),
  edicao: integer('edicao'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_eventos_serie').on(t.serieId)]);

// Série = evento recorrente (Varandinha toda semana etc.). Pedido do Humberto em 26/11/2026.
// Cada data vira uma EDIÇÃO (um fin_eventos com serie_id) com lançamentos e fechamento próprios.
// Sócios e custos fixos da série são o MODELO: a edição copia na hora em que é criada ("Próxima edição");
// mudar a série vale para as próximas edições, as que já existem ficam como foram.
export const finSeries = pgTable('fin_series', {
  id: serial('id').primaryKey(),
  nome: text('nome').notNull(),
  frequencia: text('frequencia').notNull().default('semanal'), // semanal · quinzenal · mensal
  primeiraData: text('primeira_data'), // AAAA-MM-DD, sugestão da 1ª edição
  local: text('local'),
  taxaTipo: text('taxa_tipo').notNull().default('nenhuma'),
  taxaValor: bigint('taxa_valor', { mode: 'number' }).notNull().default(0),
  observacoes: text('observacoes'),
  ativa: boolean('ativa').notNull().default(true), // encerrada = some o "Próxima edição"
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});

// sócio da série: ativo = entra nas próximas edições. Quem sai fica inativo (o link da série continua mostrando as edições dele).
export const finSerieSocios = pgTable('fin_serie_socios', {
  id: serial('id').primaryKey(),
  serieId: integer('serie_id').notNull().references(() => finSeries.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  contato: text('contato'),
  aporte: bigint('aporte', { mode: 'number' }).notNull().default(0), // aporte padrão por edição
  cotaBp: integer('cota_bp').notNull().default(0),
  eRoyals: boolean('e_royals').notNull().default(false),
  ativo: boolean('ativo').notNull().default(true),
  token: text('token').notNull(),
  linkAtivo: boolean('link_ativo').notNull().default(true),
  ultimoAcesso: timestamp('ultimo_acesso', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('fin_serie_socios_token').on(t.token), index('fin_serie_socios_serie').on(t.serieId)]);

// custos fixos de toda edição: entram como "a pagar" na edição nova
export const finSerieCustos = pgTable('fin_serie_custos', {
  id: serial('id').primaryKey(),
  serieId: integer('serie_id').notNull().references(() => finSeries.id, { onDelete: 'cascade' }),
  descricao: text('descricao').notNull(),
  categoria: text('categoria').notNull(),
  valor: bigint('valor', { mode: 'number' }).notNull(),
  quantidade: numeric('quantidade', { precision: 14, scale: 3 }),
  valorUnitario: numeric('valor_unitario', { precision: 16, scale: 4 }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_serie_custos_serie').on(t.serieId)]);

export const finSocios = pgTable('fin_socios', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull().references(() => finEventos.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  contato: text('contato'),
  aporte: bigint('aporte', { mode: 'number' }).notNull().default(0),
  cotaBp: integer('cota_bp').notNull().default(0),
  eRoyals: boolean('e_royals').notNull().default(false),
  token: text('token').notNull(),
  linkAtivo: boolean('link_ativo').notNull().default(true),
  ultimoAcesso: timestamp('ultimo_acesso', { withTimezone: true }),
  serieSocioId: integer('serie_socio_id'), // veio do sócio da série (liga as edições no link da série)
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('fin_socios_token').on(t.token), index('fin_socios_evento').on(t.eventoId)]);

export const finComprovantes = pgTable('fin_comprovantes', {
  id: serial('id').primaryKey(),
  nome: text('nome').notNull(),
  mime: text('mime').notNull(),
  tamanho: integer('tamanho').notNull(),
  dados: text('dados').notNull(), // base64 (cabe em qualquer driver; arquivo até ~4 MB)
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});

// eventoId nulo = lançamento do caixa da própria Royals.
// origem: manual · importacao (Importar com IA; vários podem dividir o mesmo comprovante) · fechamento (criado ao fechar um evento; some ao reabrir)
export const finLancamentos = pgTable('fin_lancamentos', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').references(() => finEventos.id, { onDelete: 'cascade' }),
  tipo: text('tipo').notNull(), // custo · receita
  descricao: text('descricao').notNull(),
  categoria: text('categoria').notNull(),
  valor: bigint('valor', { mode: 'number' }).notNull(),
  // lançamento por unidade (opcional): valor = quantidade × valor unitário (em reais, até 4 casas), arredondado em centavos
  quantidade: numeric('quantidade', { precision: 14, scale: 3 }),
  valorUnitario: numeric('valor_unitario', { precision: 16, scale: 4 }),
  quitado: boolean('quitado').notNull().default(true), // pago / recebido
  data: text('data').notNull(), // AAAA-MM-DD
  vencimento: text('vencimento'),
  comprovanteId: integer('comprovante_id').references(() => finComprovantes.id, { onDelete: 'set null' }),
  // comprovantes a mais do mesmo lançamento (07/12/2026): o 1º fica em comprovanteId, os outros aqui, na ordem em que entraram.
  // Só lançamento manual usa; nunca são divididos com outro lançamento, então apagam junto com ele.
  comprovantesExtras: jsonb('comprovantes_extras').notNull().$type<number[]>().default([]),
  mostrarAoSocio: boolean('mostrar_ao_socio').notNull().default(false),
  origem: text('origem').notNull().default('manual'),
  origemEventoId: integer('origem_evento_id'),
  // origem 'royals_tickets': chave da linha automática (vendas do site), uma por evento/produto. Manual = null.
  origemChave: text('origem_chave'),
  criadoPor: integer('criado_por'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_lanc_evento').on(t.eventoId), index('fin_lanc_data').on(t.data), uniqueIndex('fin_lanc_origem_chave').on(t.origemChave)]);

// Pagamentos parciais de um lançamento: sinal e parcelas (pedido do Humberto em 17/12/2026, cachê do Brenno Paixão).
// O lançamento continua com o VALOR TOTAL (o compromisso); aqui fica o que já saiu do caixa. Pago = soma destes;
// saldo = total − pago. Sem nenhum pagamento, vale o `quitado` do lançamento como sempre (compatível com o que existe).
// Com pagamentos, `quitado` é derivado: true quando a soma chega ao total (o servidor nunca deixa passar do total).
export const finLancamentoPagamentos = pgTable('fin_lancamento_pagamentos', {
  id: serial('id').primaryKey(),
  lancamentoId: integer('lancamento_id').notNull().references(() => finLancamentos.id, { onDelete: 'cascade' }),
  valor: bigint('valor', { mode: 'number' }).notNull(), // centavos, como fin_lancamentos.valor
  data: text('data').notNull(), // AAAA-MM-DD
  descricao: text('descricao').notNull(), // "Sinal", "2ª parcela", "Saldo (quitação)"
  comprovanteId: integer('comprovante_id').references(() => finComprovantes.id, { onDelete: 'set null' }),
  criadoPor: integer('criado_por'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_lanc_pag_lancamento').on(t.lancamentoId)]);

export const finHistorico = pgTable('fin_historico', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id'),
  adminId: integer('admin_id'),
  acao: text('acao').notNull(),
  detalhe: jsonb('detalhe'),
  em: timestamp('em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_hist_evento').on(t.eventoId)]);

// ——— Bar consignado por evento (pedido do Humberto, 03/12/2026; storyboard aprovado) ———
// Um bar por evento: itens (custo da tabela do fornecedor + o nosso preço), o PEDIDO timbrado emitido pela Royals
// (conteúdo congelado com SHA-256, assinado pela Royals e confirmado pelo fornecedor, os dois com código por e-mail),
// a conferência da entrega, a devolução com as perdas/quebras/cortesias em linha própria e o fechamento do bar.
// Fechar o bar lança no evento as linhas automáticas (fin_lancamentos.origem 'bar_consignado', chave 'bar:<id>:…').
export const finBar = pgTable('fin_bar', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull().references(() => finEventos.id, { onDelete: 'cascade' }),
  fornecedorNome: text('fornecedor_nome'), // razão social / nome
  fornecedorDoc: text('fornecedor_doc'), // CNPJ ou CPF (opcional)
  fornecedorContato: text('fornecedor_contato'), // pessoa e telefone/WhatsApp
  fornecedorEmail: text('fornecedor_email'),
  entregaPrevista: text('entrega_prevista'), // texto livre: "06.12, até 14h"
  observacoes: text('observacoes'), // vai no pedido
  // pedido emitido (versão atual). versao 0 = nunca emitido. Cancelar volta o emitidoEm para null (as assinaturas ficam canceladas).
  versao: integer('versao').notNull().default(0),
  numero: text('numero'),
  emitidoEm: timestamp('emitido_em', { withTimezone: true }),
  emitidoPor: integer('emitido_por'),
  conteudo: text('conteudo'), // JSON congelado do documento
  sha256: text('sha256'),
  // conferência da entrega
  entregaEm: timestamp('entrega_em', { withTimezone: true }),
  entregaPorNome: text('entrega_por_nome'), // sócio da Royals que conferiu
  entregaRegistradoPor: integer('entrega_registrado_por'), // admin logado que salvou
  entregaComprovanteId: integer('entrega_comprovante_id').references(() => finComprovantes.id, { onDelete: 'set null' }),
  // devolução
  devolucaoEm: timestamp('devolucao_em', { withTimezone: true }),
  devolucaoPorNome: text('devolucao_por_nome'),
  devolucaoRegistradoPor: integer('devolucao_registrado_por'),
  // fechamento do bar
  fechadoEm: timestamp('fechado_em', { withTimezone: true }),
  fechadoPor: integer('fechado_por'),
  pagoFornecedorEm: timestamp('pago_fornecedor_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('fin_bar_evento').on(t.eventoId)]);

// item do bar: quantidades em unidades inteiras; custo e preço em reais (até 4 casas), como o lançamento por unidade.
// qtdEntregue / qtdDevolvida null = ainda não contado.
export const finBarItens = pgTable('fin_bar_itens', {
  id: serial('id').primaryKey(),
  barId: integer('bar_id').notNull().references(() => finBar.id, { onDelete: 'cascade' }),
  ordem: integer('ordem').notNull().default(0),
  produto: text('produto').notNull(),
  qtdPedida: integer('qtd_pedida').notNull().default(0),
  custoUnit: numeric('custo_unit', { precision: 16, scale: 4 }).notNull(),
  precoVenda: numeric('preco_venda', { precision: 16, scale: 4 }),
  qtdEntregue: integer('qtd_entregue'),
  qtdDevolvida: integer('qtd_devolvida'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_bar_itens_bar').on(t.barId)]);

// perda / quebra / cortesia: LINHA SEPARADA por item, com motivo. É custo (paga ao fornecedor), nunca receita.
export const finBarPerdas = pgTable('fin_bar_perdas', {
  id: serial('id').primaryKey(),
  barId: integer('bar_id').notNull().references(() => finBar.id, { onDelete: 'cascade' }),
  itemId: integer('item_id').notNull().references(() => finBarItens.id, { onDelete: 'cascade' }),
  tipo: text('tipo').notNull(), // perda · quebra · cortesia
  qtd: integer('qtd').notNull(),
  motivo: text('motivo').notNull(),
  porNome: text('por_nome'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_bar_perdas_bar').on(t.barId)]);

// cardápio do bar (Humberto, 06/12/2026): combos, drinks e doses vendidos a partir dos itens do bar. Cada produto
// tem preço e receita (composição): o combo "Tanqueray + 4 Red Bull" consome 1 garrafa + 4 latas, e essas latas saem do
// disponível para venda solta. qtdVendida null = ainda não contado. O cardápio é nosso: não entra no pedido timbrado.
export const finBarCardapio = pgTable('fin_bar_cardapio', {
  id: serial('id').primaryKey(),
  barId: integer('bar_id').notNull().references(() => finBar.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  tipo: text('tipo').notNull(), // combo · drink · dose · outro
  preco: numeric('preco', { precision: 16, scale: 4 }).notNull(),
  qtdVendida: integer('qtd_vendida'),
  ordem: integer('ordem').notNull().default(0),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_bar_cardapio_bar').on(t.barId), uniqueIndex('fin_bar_cardapio_nome').on(t.barId, t.nome)]);

// componente de um produto do cardápio: itemIds = itens do bar que se substituem ("4 Red Bull, qualquer sabor" = as 3
// latas); qtd em unidades do item (aceita fração). Dose: doseMl preenchido e qtd = doseMl / ml da garrafa (do 1º item).
export const finBarCardapioComp = pgTable('fin_bar_cardapio_comp', {
  id: serial('id').primaryKey(),
  cardapioId: integer('cardapio_id').notNull().references(() => finBarCardapio.id, { onDelete: 'cascade' }),
  itemIds: jsonb('item_ids').notNull().$type<number[]>(),
  qtd: numeric('qtd', { precision: 16, scale: 4 }).notNull(),
  doseMl: integer('dose_ml'),
}, (t) => [index('fin_bar_cardapio_comp_produto').on(t.cardapioId)]);

// assinatura eletrônica do pedido: uma linha por parte (royals · fornecedor) e por versão. Link próprio (token),
// código de 6 dígitos por e-mail (só o HMAC fica no banco), prova (IP, aparelho, data/hora, SHA-256).
export const finBarAssinaturas = pgTable('fin_bar_assinaturas', {
  id: serial('id').primaryKey(),
  barId: integer('bar_id').notNull().references(() => finBar.id, { onDelete: 'cascade' }),
  versao: integer('versao').notNull(),
  papel: text('papel').notNull(), // royals · fornecedor
  nome: text('nome').notNull(),
  email: text('email').notNull(),
  token: text('token').notNull(),
  codigoHash: text('codigo_hash'),
  codigoExpira: timestamp('codigo_expira', { withTimezone: true }),
  tentativas: integer('tentativas').notNull().default(0),
  conviteEnviadoEm: timestamp('convite_enviado_em', { withTimezone: true }),
  visualizadoEm: timestamp('visualizado_em', { withTimezone: true }),
  assinadoEm: timestamp('assinado_em', { withTimezone: true }),
  assinadoNome: text('assinado_nome'),
  ip: text('ip'),
  aparelho: text('aparelho'),
  assinaturaSha256: text('assinatura_sha256'),
  canceladaEm: timestamp('cancelada_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('fin_bar_assinaturas_token').on(t.token), index('fin_bar_assinaturas_bar').on(t.barId)]);

// trilha do bar (emissão, links, código pedido/errado, assinatura, entrega, devolução, fechamento), com IP/aparelho nas ações públicas
export const finBarRegistros = pgTable('fin_bar_registros', {
  id: serial('id').primaryKey(),
  barId: integer('bar_id').notNull().references(() => finBar.id, { onDelete: 'cascade' }),
  assinaturaId: integer('assinatura_id'),
  tipo: text('tipo').notNull(),
  quem: text('quem'),
  ip: text('ip'),
  aparelho: text('aparelho'),
  dados: jsonb('dados'),
  em: timestamp('em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_bar_registros_bar').on(t.barId)]);

// ——— Royals Tickets (venda de ingressos com o Asaas, pedido do Humberto em 28/11/2026) ———
// Preços e produtos ficam no código (src/data/tickets.ts); o banco guarda o estoque e os pedidos.
// Estoque: `ocupado` = pessoas em pedidos pendentes (reserva de 15 min) + pagos. Só muda por UPDATE condicional
// numa única instrução (nunca passa da capacidade, mesmo com compras simultâneas).
// Programa de promoters, fase 1 (01/12/2026): o evento passa a ser cadastrado no /painel/eventos (cadastrado = true).
// Linha com cadastrado = false é só o estoque de um evento do catálogo antigo (src/data/tickets.ts), que vale como
// reserva enquanto o evento não existir no banco.
// `contadores` (jsonb) = lugares ocupados por setor ("s<id>") e unidades por lote ("l<id>"), na MESMA linha do evento:
// a reserva muda tudo numa única instrução com trava da linha (sem venda acima do setor nem do lote).
export const tkEventos = pgTable('tk_eventos', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull(),
  capacidade: integer('capacidade').notNull(),
  ocupado: integer('ocupado').notNull().default(0),
  finEventoId: integer('fin_evento_id'), // edição do Financeiro que recebe as vendas (aba Ingressos)
  cadastrado: boolean('cadastrado').notNull().default(false),
  nome: text('nome'),
  data: text('data'), // AAAA-MM-DD (Manaus)
  hora: text('hora'), // HH:MM, abertura
  local: text('local'),
  endereco: text('endereco'),
  cidade: text('cidade'),
  recorrencia: text('recorrencia'),
  lineup: jsonb('lineup'), // [{ grupo, nomes[] }]
  reservaMinutos: integer('reserva_minutos').notNull().default(15),
  vendasAbertas: boolean('vendas_abertas').notNull().default(false),
  serieFinanceiro: text('serie_financeiro'), // nome da série no Financeiro: liga sozinho à edição da mesma data
  cor: text('cor'),
  sobreCor: text('sobre_cor'),
  hero: jsonb('hero'), // { desktop, desktopPequeno, celular, celularPequeno, alt } (opcional)
  og: text('og'),
  comboNoQr: boolean('combo_no_qr').notNull().default(false), // "combo retirado" na portaria (fase 1: só o campo)
  programaPromoters: boolean('programa_promoters').notNull().default(false),
  setorConvidadosId: integer('setor_convidados_id'), // setor dos convidados free +2 do programa (vale para todos)
  // fase 2: quantos convidados free cada promoter pode pedir neste evento (0 = lista fechada)
  convidadosLimite: integer('convidados_limite').notNull().default(2),
  contadores: jsonb('contadores').notNull().default({}),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('tk_eventos_slug').on(t.slug)]);

// setor do evento (Pista, Mesa, Front, Camarote…): nome livre e lotação própria (null = só a lotação do evento)
export const tkSetores = pgTable('tk_setores', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull().references(() => tkEventos.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  capacidade: integer('capacidade'),
  cor: text('cor'), // cor do selo (checkout, pedido, e-mail, portaria); vazio = automática
  ordem: integer('ordem').notNull().default(0),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('tk_setores_evento').on(t.eventoId)]);

// produto dentro do setor. `codigo` = id do produto no pedido (itens[].produto); a Varandinha manteve "ingresso" e "mesa4".
// Comissão (só cadastro na fase 1): tipo 'reais' (valor em centavos) ou 'pct' (pontos-base, 1000 = 10%); null = vazio.
// - influencer: por unidade vendida pelo link dele
// - recrutador: venda própria (pelo link do recrutador)
// - equipe: extra do recrutador sobre cada venda dos influencers dele, PAGO POR CIMA pela Royals (não sai do influencer)
export const tkProdutos = pgTable('tk_produtos', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull().references(() => tkEventos.id, { onDelete: 'cascade' }),
  setorId: integer('setor_id').notNull().references(() => tkSetores.id, { onDelete: 'cascade' }),
  codigo: text('codigo').notNull(),
  nome: text('nome').notNull(),
  pessoas: integer('pessoas').notNull().default(1),
  acompanha: jsonb('acompanha').notNull().default([]), // lista livre, só informativa
  vantagens: text('vantagens'), // texto que o comprador vê
  reserva50: boolean('reserva50').notNull().default(false),
  maxPorPedido: integer('max_por_pedido').notNull().default(10),
  ativo: boolean('ativo').notNull().default(true),
  ordem: integer('ordem').notNull().default(0),
  comInfluencerTipo: text('com_influencer_tipo'),
  comInfluencerValor: integer('com_influencer_valor'),
  comRecrutadorTipo: text('com_recrutador_tipo'),
  comRecrutadorValor: integer('com_recrutador_valor'),
  comEquipeTipo: text('com_equipe_tipo'),
  comEquipeValor: integer('com_equipe_valor'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('tk_produtos_evento_codigo').on(t.eventoId, t.codigo), index('tk_produtos_setor').on(t.setorId)]);

// lote do produto: o preço que o comprador paga. Vale o primeiro lote (por ordem) que ainda está aberto:
// vira quando passa `viraEm`, quando vende `quantidade` unidades, ou o que vier primeiro. Os dois vazios = até esgotar.
export const tkLotes = pgTable('tk_lotes', {
  id: serial('id').primaryKey(),
  produtoId: integer('produto_id').notNull().references(() => tkProdutos.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  preco: integer('preco').notNull(), // centavos
  ordem: integer('ordem').notNull().default(0),
  viraEm: timestamp('vira_em', { withTimezone: true }),
  quantidade: integer('quantidade'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('tk_lotes_produto').on(t.produtoId)]);

// status: pendente (reserva) · pago · expirado · cancelado · reembolsado · chargeback · falhou
// modalidade: integral · reserva50 (paga 50% agora e o resto na porta). Valores em centavos.
export const tkPedidos = pgTable('tk_pedidos', {
  id: serial('id').primaryKey(),
  codigo: text('codigo').notNull(),
  eventoId: integer('evento_id').notNull().references(() => tkEventos.id),
  status: text('status').notNull().default('pendente'),
  itens: jsonb('itens').notNull(), // [{ produto, nome, qtd, preco, pessoas, subtotal, cobrado, naPorta }]
  pessoas: integer('pessoas').notNull(),
  modalidade: text('modalidade').notNull(),
  metodo: text('metodo').notNull(), // pix · cartao
  total: integer('total').notNull(), // preço cheio do pedido
  valorCobrado: integer('valor_cobrado').notNull(), // cobrado agora pelo Asaas
  valorNaPorta: integer('valor_na_porta').notNull().default(0), // saldo da reserva de 50%, pago na entrada
  valorLiquido: integer('valor_liquido'), // netValue do Asaas (depois da tarifa)
  saldoRecebidoEm: timestamp('saldo_recebido_em', { withTimezone: true }),
  nome: text('nome').notNull(),
  cpf: text('cpf').notNull(),
  email: text('email').notNull(),
  telefone: text('telefone').notNull(),
  asaasClienteId: text('asaas_cliente_id'),
  asaasPagamentoId: text('asaas_pagamento_id'),
  asaasStatus: text('asaas_status'),
  invoiceUrl: text('invoice_url'),
  pixPayload: text('pix_payload'),
  pixImagem: text('pix_imagem'), // PNG em base64 devolvido pelo Asaas
  expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
  verificadoEm: timestamp('verificado_em', { withTimezone: true }), // última consulta ao Asaas (evita repetir a cada segundo)
  pagoEm: timestamp('pago_em', { withTimezone: true }),
  emailEnviadoEm: timestamp('email_enviado_em', { withTimezone: true }),
  aceiteEm: timestamp('aceite_em', { withTimezone: true }).notNull(), // aceite dos termos (Decreto 13.108/2026)
  ip: text('ip'),
  alerta: text('alerta'), // algo fora do normal para a Royals olhar (pago depois de expirar, valor diferente etc.)
  teste: boolean('teste').notNull().default(false), // pedido de teste: fora da aba e do Financeiro
  entraram: integer('entraram').notNull().default(0), // pessoas que já passaram na portaria (0 até `pessoas`)
  // programa de promoters: quem trouxe a venda, gravado NA HORA da compra (trocar de equipe não muda o histórico)
  promoterId: integer('promoter_id'),
  recrutadorId: integer('recrutador_id'), // recrutador da equipe naquele momento (o próprio, se a venda é dele)
  promoterCodigo: text('promoter_codigo'),
  // fase 2: convidado free +2 (status 'cortesia', valor 0): o promoter que pediu. Nunca é venda, receita nem comissão.
  convidadoDe: integer('convidado_de'),
  // fase 3: regras de comissão CONGELADAS na hora da venda (só pedido com promoter). Mudar a comissão do produto depois
  // não muda o histórico. { "<codigo do produto>": { influencer: {tipo, valor}, recrutador: {…}, equipe: {…} } }
  regrasComissao: jsonb('regras_comissao'),
  // link de cortesia do sócio (tk_cortesia_links): a pessoa preencheu o link e recebeu o convite nominal. Nunca é venda.
  cortesiaLinkId: integer('cortesia_link_id'),
  // gerador do sócio (12/12/2026): "para quem" é só a anotação do sócio, NUNCA o titular (o titular é "Cortesia <sócio>")
  cortesiaPara: text('cortesia_para'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('tk_pedidos_codigo').on(t.codigo), index('tk_pedidos_evento').on(t.eventoId, t.status), index('tk_pedidos_pagamento').on(t.asaasPagamentoId), index('tk_pedidos_promoter').on(t.promoterId),
  // um e-mail = uma cortesia por evento, pelos links dos sócios (dois envios ao mesmo tempo não passam). As do gerador do
  // sócio não têm e-mail (email '') e ficam fora da regra.
  uniqueIndex('tk_pedidos_cortesia_email').on(t.eventoId, t.email).where(sql`cortesia_link_id is not null and status = 'cortesia' and email <> ''`)]);

// ——— Links de cortesia dos sócios (04/12/2026, pedido do Humberto) ———
// Cada sócio (Renan, Ricardo, Humberto…) tem um link por evento: /cortesia/<token>. Quem abre preenche nome e e-mail e recebe
// na hora o convite nominal com QR (pedido 'cortesia', modalidade 'cortesia', no setor dos convidados do evento), creditado
// ao sócio. `limite` vazio = sem teto; `usados` sobe na mesma instrução que confere o teto (dois envios não passam dele).
// modo 'gerador' (12/12/2026): o PRÓPRIO sócio abre /cortesia/gerar/<token> e gera na hora a cortesia NÃO nominal com QR,
// para mandar no WhatsApp (o convidado abre /ingresso/<token do ingresso>). Token longo (192 bits), só para o sócio.
export const tkCortesiaLinks = pgTable('tk_cortesia_links', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull().references(() => tkEventos.id, { onDelete: 'cascade' }),
  socio: text('socio').notNull(),
  modo: text('modo').notNull().default('link'), // 'link' (o convidado preenche, nominal) · 'gerador' (o sócio gera, não nominal)
  token: text('token').notNull(),
  ativo: boolean('ativo').notNull().default(true),
  limite: integer('limite'),
  usados: integer('usados').notNull().default(0),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('tk_cortesia_links_token').on(t.token), index('tk_cortesia_links_evento').on(t.eventoId)]);

// avisos do Asaas já recebidos (idempotência: o mesmo id nunca é processado duas vezes)
export const tkWebhookEventos = pgTable('tk_webhook_eventos', {
  id: serial('id').primaryKey(),
  asaasEventoId: text('asaas_evento_id').notNull(),
  tipo: text('tipo').notNull(),
  pagamentoId: text('pagamento_id'),
  pedidoId: integer('pedido_id'),
  payload: jsonb('payload'),
  recebidoEm: timestamp('recebido_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('tk_webhook_evento_id').on(t.asaasEventoId)]);

// portaria: cada entrada (ou saldo dos 50% recebido na porta) fica registrada, com o aparelho que leu
// tipo: entrada · saldo · desfeita
export const tkEntradas = pgTable('tk_entradas', {
  id: serial('id').primaryKey(),
  pedidoId: integer('pedido_id').notNull().references(() => tkPedidos.id, { onDelete: 'cascade' }),
  tipo: text('tipo').notNull().default('entrada'),
  pessoas: integer('pessoas').notNull().default(0),
  dispositivo: text('dispositivo'),
  em: timestamp('em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('tk_entradas_pedido').on(t.pedidoId), index('tk_entradas_em').on(t.em)]);

// ——— Programa de promoters · ROYALS CLUB (fase 1, 01/12/2026) ———
// Só 2 níveis: RECRUTADOR → INFLUENCER. Recrutador não tem recrutador. Status: ativo · pausado · desligado.
// Senha criada pelo próprio promoter no link de convite de uso único (7 dias, scrypt), como o admin do Financeiro.
// Dados pessoais (WhatsApp, e-mail, Pix) só aparecem no /painel (admin) e nunca vão para log.
// O setor dos convidados free +2 é do EVENTO (tk_eventos.setor_convidados_id), igual para todos os promoters.
export const prPromoters = pgTable('pr_promoters', {
  id: serial('id').primaryKey(),
  tipo: text('tipo').notNull(), // recrutador · influencer
  nome: text('nome').notNull(),
  whatsapp: text('whatsapp'),
  email: text('email'),
  pix: text('pix'),
  codigo: text('codigo').notNull(), // código do link (?p=CODIGO), maiúsculas, único
  recrutadorId: integer('recrutador_id'), // só influencer
  status: text('status').notNull().default('ativo'),
  senhaHash: text('senha_hash'),
  convite: text('convite'),
  conviteExpira: timestamp('convite_expira', { withTimezone: true }),
  // fase 2: "esqueci a senha" = link de uso único (guarda só o SHA-256 do token) com validade curta
  redefinirHash: text('redefinir_hash'),
  redefinirExpira: timestamp('redefinir_expira', { withTimezone: true }),
  // fase 2: link de convite do RECRUTADOR para trazer influencers (entram direto na equipe dele, ativos)
  conviteEquipe: text('convite_equipe'),
  // de onde a pessoa veio: null/'admin' (cadastrada no painel) · 'link_recrutador' (pelo link de convite de um recrutador)
  origem: text('origem'),
  origemRecrutadorId: integer('origem_recrutador_id'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('pr_promoters_codigo').on(t.codigo), uniqueIndex('pr_promoters_convite').on(t.convite), index('pr_promoters_recrutador').on(t.recrutadorId),
  uniqueIndex('pr_promoters_convite_equipe').on(t.conviteEquipe), uniqueIndex('pr_promoters_redefinir').on(t.redefinirHash)]);

// histórico de troca de equipe (as vendas ficam no pedido; isto é só a trilha de quem mudou e quando)
export const prTrocasEquipe = pgTable('pr_trocas_equipe', {
  id: serial('id').primaryKey(),
  promoterId: integer('promoter_id').notNull().references(() => prPromoters.id, { onDelete: 'cascade' }),
  deRecrutadorId: integer('de_recrutador_id'),
  paraRecrutadorId: integer('para_recrutador_id'),
  adminId: integer('admin_id'),
  em: timestamp('em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('pr_trocas_promoter').on(t.promoterId)]);

// pedidos de cadastro (o "Quero ser promoter" da página pública, numa fase seguinte). status: novo · aprovado · recusado
export const prPedidosCadastro = pgTable('pr_pedidos_cadastro', {
  id: serial('id').primaryKey(),
  nome: text('nome').notNull(),
  whatsapp: text('whatsapp'),
  email: text('email'),
  instagram: text('instagram'),
  cidade: text('cidade'),
  mensagem: text('mensagem'),
  status: text('status').notNull().default('novo'),
  promoterId: integer('promoter_id'), // virou promoter (aprovado)
  // fase 5 (página pública /promoters): o papel que a pessoa quer, o aceite da política (LGPD) e quem decidiu
  tipoDesejado: text('tipo_desejado'), // influencer · recrutador
  consentimentoEm: timestamp('consentimento_em', { withTimezone: true }),
  decididoEm: timestamp('decidido_em', { withTimezone: true }),
  decididoPor: integer('decidido_por'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
});

// ——— Programa de promoters, fase 2 (01/12/2026) ———
// Lista FREE +2: o promoter pede até `tk_eventos.convidados_limite` convidados por evento; o admin aprova ou recusa.
// Aprovado = um pedido `cortesia` (valor 0, no setor dos convidados do evento) com QR para a portaria. Nunca é venda.
// `vaga` (1..limite) + índice único parcial: dois pedidos ao mesmo tempo não passam do limite. status: aguardando · aprovado · recusado
export const prConvidados = pgTable('pr_convidados', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull().references(() => tkEventos.id, { onDelete: 'cascade' }),
  promoterId: integer('promoter_id').notNull().references(() => prPromoters.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  email: text('email').notNull(),
  vaga: integer('vaga').notNull(),
  status: text('status').notNull().default('aguardando'),
  pedidoId: integer('pedido_id'), // tk_pedidos (cortesia) criado na aprovação
  decididoEm: timestamp('decidido_em', { withTimezone: true }),
  decididoPor: integer('decidido_por'),
  emailEnviadoEm: timestamp('email_enviado_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('pr_convidados_evento').on(t.eventoId, t.status),
  uniqueIndex('pr_convidados_vaga').on(t.eventoId, t.promoterId, t.vaga).where(sql`status in ('aguardando', 'aprovado')`),
  uniqueIndex('pr_convidados_email').on(t.eventoId, t.email).where(sql`status in ('aguardando', 'aprovado')`),
]);

// avisos no painel do promoter (venda reembolsada ou contestada saiu da comissão). Um por pedido/promoter/tipo.
export const prAvisos = pgTable('pr_avisos', {
  id: serial('id').primaryKey(),
  promoterId: integer('promoter_id').notNull().references(() => prPromoters.id, { onDelete: 'cascade' }),
  pedidoId: integer('pedido_id').notNull(),
  tipo: text('tipo').notNull(), // reembolso · contestacao
  texto: text('texto').notNull(),
  lidoEm: timestamp('lido_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('pr_avisos_unico').on(t.promoterId, t.pedidoId, t.tipo), index('pr_avisos_promoter').on(t.promoterId)]);

// ——— Programa de promoters, fase 3 (01/12/2026): fechamento e pagamento das comissões ———
// Um fechamento por evento de venda, só depois da data do evento. Fechar congela o valor de cada promoter (só pedidos
// PAGOS; reembolsado, contestado e cancelado ficam fora) e lança UM custo "Comissões de promoters" na edição do
// Financeiro ligada (fin_lancamentos.origem 'promoters', origem_chave 'pr:fech:<id>'). Reabrir apaga esse lançamento e
// marca o fechamento como 'reaberto' (fica de histórico). Só um fechamento 'fechado' por evento (índice único parcial).
export const prFechamentos = pgTable('pr_fechamentos', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull().references(() => tkEventos.id, { onDelete: 'cascade' }),
  finEventoId: integer('fin_evento_id'), // edição do Financeiro que recebeu o custo
  status: text('status').notNull().default('fechado'), // fechado · reaberto
  total: bigint('total', { mode: 'number' }).notNull().default(0),
  lancamentoChave: text('lancamento_chave'),
  fechadoPor: integer('fechado_por'),
  fechadoEm: timestamp('fechado_em', { withTimezone: true }).notNull().defaultNow(),
  reabertoPor: integer('reaberto_por'),
  reabertoEm: timestamp('reaberto_em', { withTimezone: true }),
}, (t) => [index('pr_fechamentos_evento').on(t.eventoId), uniqueIndex('pr_fechamentos_ativo').on(t.eventoId).where(sql`status = 'fechado'`)]);

// valor a pagar de cada promoter no fechamento (congelado) e o registro do pagamento (sem Pix automático: só registro).
// pedidos = [{ id, codigo, valor }] (a comissão de cada pedido que entrou), para o alerta de reembolso depois do fechamento.
export const prFechamentoItens = pgTable('pr_fechamento_itens', {
  id: serial('id').primaryKey(),
  fechamentoId: integer('fechamento_id').notNull().references(() => prFechamentos.id, { onDelete: 'cascade' }),
  promoterId: integer('promoter_id').notNull(),
  tipo: text('tipo').notNull(), // recrutador · influencer (no momento do fechamento)
  nome: text('nome').notNull(),
  equipeId: integer('equipe_id'), // recrutador da equipe nas vendas (o próprio, se recrutador)
  pedidos: integer('pedidos').notNull().default(0),
  itens: integer('itens').notNull().default(0),
  vendido: bigint('vendido', { mode: 'number' }).notNull().default(0),
  comissaoPropria: bigint('comissao_propria', { mode: 'number' }).notNull().default(0),
  comissaoEquipe: bigint('comissao_equipe', { mode: 'number' }).notNull().default(0),
  total: bigint('total', { mode: 'number' }).notNull().default(0),
  detalhe: jsonb('detalhe').notNull().default([]),
  pagoEm: text('pago_em'), // AAAA-MM-DD (data do pagamento informada pelo admin)
  pagoRegistradoEm: timestamp('pago_registrado_em', { withTimezone: true }),
  pagoPor: integer('pago_por'),
  comprovanteId: integer('comprovante_id'), // fin_comprovantes (o mesmo mecanismo do Financeiro)
}, (t) => [uniqueIndex('pr_fechamento_itens_unico').on(t.fechamentoId, t.promoterId), index('pr_fechamento_itens_promoter').on(t.promoterId)]);

// alerta para o admin: algo mudou DEPOIS do fechamento (reembolso, contestação ou pagamento atrasado). Nunca recalcula
// sozinho: o admin ajusta e marca como resolvido. valor = ajuste em centavos (negativo = pagar menos).
export const prAlertas = pgTable('pr_alertas', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id').notNull(),
  fechamentoId: integer('fechamento_id').notNull(),
  pedidoId: integer('pedido_id').notNull(),
  tipo: text('tipo').notNull(), // reembolso · contestacao · pago_depois
  valor: bigint('valor', { mode: 'number' }).notNull().default(0),
  texto: text('texto').notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  resolvidoEm: timestamp('resolvido_em', { withTimezone: true }),
  resolvidoPor: integer('resolvido_por'),
}, (t) => [uniqueIndex('pr_alertas_unico').on(t.fechamentoId, t.pedidoId, t.tipo), index('pr_alertas_evento').on(t.eventoId)]);

// ——— Programa de promoters, fase 4 (01/12/2026): bônus e mural ———
// Desafio = disputa entre as equipes num evento (ou só num período, todos os eventos). Critério oficial: VALOR VENDIDO (R$)
// em pedidos PAGOS (sem teste, sem convidado free) com a hora do pagamento dentro do período. Equipe = recrutador + os
// influencers dele (recrutador_id gravado no pedido). Empate: na frente quem chegou primeiro ao valor (a última venda
// que somou o total foi paga antes). status: rascunho · publicado · encerrado · cancelado.
// categorias = [{ tipo, premio (texto livre), dinheiro (centavos ou null), meta (centavos, só meta_equipe) }]
// resultado = placar CONGELADO no encerramento (pelo prazo ou pelo botão); reembolso depois disso não muda o resultado.
export const prDesafios = pgTable('pr_desafios', {
  id: serial('id').primaryKey(),
  nome: text('nome').notNull(),
  eventoId: integer('evento_id'), // tk_eventos; null = vale o período, em todos os eventos
  inicio: timestamp('inicio', { withTimezone: true }).notNull(),
  fim: timestamp('fim', { withTimezone: true }).notNull(),
  status: text('status').notNull().default('rascunho'),
  categorias: jsonb('categorias').notNull().default([]),
  resultado: jsonb('resultado'),
  fimEfetivo: timestamp('fim_efetivo', { withTimezone: true }), // até quando as vendas contaram (encerrar antes do prazo)
  publicadoEm: timestamp('publicado_em', { withTimezone: true }),
  encerradoEm: timestamp('encerrado_em', { withTimezone: true }),
  encerradoPor: integer('encerrado_por'), // null = encerrado sozinho, no fim do prazo
  canceladoEm: timestamp('cancelado_em', { withTimezone: true }),
  canceladoPor: integer('cancelado_por'),
  criadoPor: integer('criado_por'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('pr_desafios_status').on(t.status)]);

// vencedor de um desafio (gravado no encerramento, na MESMA instrução que congela o resultado). Prêmio em dinheiro
// "lançado no Financeiro" = UM custo automático (fin_lancamentos.origem 'bonus', origem_chave 'pr:bonus:<id>').
export const prDesafioVencedores = pgTable('pr_desafio_vencedores', {
  id: serial('id').primaryKey(),
  desafioId: integer('desafio_id').notNull().references(() => prDesafios.id, { onDelete: 'cascade' }),
  categoria: text('categoria').notNull(),
  promoterId: integer('promoter_id').notNull(),
  nome: text('nome').notNull(),
  equipeId: integer('equipe_id'),
  valor: bigint('valor', { mode: 'number' }).notNull().default(0), // vendido (centavos)
  premio: text('premio').notNull(),
  dinheiro: bigint('dinheiro', { mode: 'number' }), // valor do prêmio em dinheiro (centavos), se houver
  desempate: text('desempate'),
  entregueEm: timestamp('entregue_em', { withTimezone: true }),
  entreguePor: integer('entregue_por'),
  lancamentoChave: text('lancamento_chave'),
  finEventoId: integer('fin_evento_id'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('pr_desafio_vencedores_unico').on(t.desafioId, t.categoria, t.promoterId), index('pr_desafio_vencedores_desafio').on(t.desafioId)]);

export type PrDesafio = typeof prDesafios.$inferSelect;
export type PrFechamento = typeof prFechamentos.$inferSelect;
export type PrFechamentoItem = typeof prFechamentoItens.$inferSelect;
export type PrConvidado = typeof prConvidados.$inferSelect;
export type TkPedido = typeof tkPedidos.$inferSelect;
export type TkEvento = typeof tkEventos.$inferSelect;
export type TkSetor = typeof tkSetores.$inferSelect;
export type TkProduto = typeof tkProdutos.$inferSelect;
export type TkLote = typeof tkLotes.$inferSelect;
export type PrPromoter = typeof prPromoters.$inferSelect;

export type FinEvento = typeof finEventos.$inferSelect;
export type FinSocio = typeof finSocios.$inferSelect;
export type FinLancamento = typeof finLancamentos.$inferSelect;
export type FinLancamentoPagamento = typeof finLancamentoPagamentos.$inferSelect;
export type FinSerie = typeof finSeries.$inferSelect;
export type FinSerieSocio = typeof finSerieSocios.$inferSelect;
export type FinSerieCusto = typeof finSerieCustos.$inferSelect;
export type FinBar = typeof finBar.$inferSelect;
export type FinBarItem = typeof finBarItens.$inferSelect;
export type FinBarPerda = typeof finBarPerdas.$inferSelect;
export type FinBarAssinatura = typeof finBarAssinaturas.$inferSelect;
export type FinBarCardapio = typeof finBarCardapio.$inferSelect;
export type FinBarCardapioComp = typeof finBarCardapioComp.$inferSelect;
