// Banco do Financeiro Royals (/financeiro e /socio). Pedido do Humberto em 25/11/2026.
// Valores em centavos (inteiro). Cota e taxa percentual em pontos-base (5000 = 50%).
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
  mostrarAoSocio: boolean('mostrar_ao_socio').notNull().default(false),
  origem: text('origem').notNull().default('manual'),
  origemEventoId: integer('origem_evento_id'),
  // origem 'royals_tickets': chave da linha automática (vendas do site), uma por evento/produto. Manual = null.
  origemChave: text('origem_chave'),
  criadoPor: integer('criado_por'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_lanc_evento').on(t.eventoId), index('fin_lanc_data').on(t.data), uniqueIndex('fin_lanc_origem_chave').on(t.origemChave)]);

export const finHistorico = pgTable('fin_historico', {
  id: serial('id').primaryKey(),
  eventoId: integer('evento_id'),
  adminId: integer('admin_id'),
  acao: text('acao').notNull(),
  detalhe: jsonb('detalhe'),
  em: timestamp('em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('fin_hist_evento').on(t.eventoId)]);

// ——— Royals Tickets (venda de ingressos com o Asaas, pedido do Humberto em 28/11/2026) ———
// Preços e produtos ficam no código (src/data/tickets.ts); o banco guarda o estoque e os pedidos.
// Estoque: `ocupado` = pessoas em pedidos pendentes (reserva de 15 min) + pagos. Só muda por UPDATE condicional
// numa única instrução (nunca passa da capacidade, mesmo com compras simultâneas).
export const tkEventos = pgTable('tk_eventos', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull(),
  capacidade: integer('capacidade').notNull(),
  ocupado: integer('ocupado').notNull().default(0),
  finEventoId: integer('fin_evento_id'), // edição do Financeiro que recebe as vendas (aba Ingressos)
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('tk_eventos_slug').on(t.slug)]);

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
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('tk_pedidos_codigo').on(t.codigo), index('tk_pedidos_evento').on(t.eventoId, t.status), index('tk_pedidos_pagamento').on(t.asaasPagamentoId)]);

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

export type TkPedido = typeof tkPedidos.$inferSelect;

export type FinEvento = typeof finEventos.$inferSelect;
export type FinSocio = typeof finSocios.$inferSelect;
export type FinLancamento = typeof finLancamentos.$inferSelect;
export type FinSerie = typeof finSeries.$inferSelect;
export type FinSerieSocio = typeof finSerieSocios.$inferSelect;
export type FinSerieCusto = typeof finSerieCustos.$inferSelect;
