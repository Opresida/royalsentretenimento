CREATE TABLE "fin_bar" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"fornecedor_nome" text,
	"fornecedor_doc" text,
	"fornecedor_contato" text,
	"fornecedor_email" text,
	"entrega_prevista" text,
	"observacoes" text,
	"versao" integer DEFAULT 0 NOT NULL,
	"numero" text,
	"emitido_em" timestamp with time zone,
	"emitido_por" integer,
	"conteudo" text,
	"sha256" text,
	"entrega_em" timestamp with time zone,
	"entrega_por_nome" text,
	"entrega_registrado_por" integer,
	"entrega_comprovante_id" integer,
	"devolucao_em" timestamp with time zone,
	"devolucao_por_nome" text,
	"devolucao_registrado_por" integer,
	"fechado_em" timestamp with time zone,
	"fechado_por" integer,
	"pago_fornecedor_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fin_bar_assinaturas" (
	"id" serial PRIMARY KEY NOT NULL,
	"bar_id" integer NOT NULL,
	"versao" integer NOT NULL,
	"papel" text NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"token" text NOT NULL,
	"codigo_hash" text,
	"codigo_expira" timestamp with time zone,
	"tentativas" integer DEFAULT 0 NOT NULL,
	"convite_enviado_em" timestamp with time zone,
	"visualizado_em" timestamp with time zone,
	"assinado_em" timestamp with time zone,
	"assinado_nome" text,
	"ip" text,
	"aparelho" text,
	"assinatura_sha256" text,
	"cancelada_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fin_bar_itens" (
	"id" serial PRIMARY KEY NOT NULL,
	"bar_id" integer NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"produto" text NOT NULL,
	"qtd_pedida" integer DEFAULT 0 NOT NULL,
	"custo_unit" numeric(16, 4) NOT NULL,
	"preco_venda" numeric(16, 4),
	"qtd_entregue" integer,
	"qtd_devolvida" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fin_bar_perdas" (
	"id" serial PRIMARY KEY NOT NULL,
	"bar_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"qtd" integer NOT NULL,
	"motivo" text NOT NULL,
	"por_nome" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fin_bar_registros" (
	"id" serial PRIMARY KEY NOT NULL,
	"bar_id" integer NOT NULL,
	"assinatura_id" integer,
	"tipo" text NOT NULL,
	"quem" text,
	"ip" text,
	"aparelho" text,
	"dados" jsonb,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fin_bar" ADD CONSTRAINT "fin_bar_evento_id_fin_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."fin_eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_bar" ADD CONSTRAINT "fin_bar_entrega_comprovante_id_fin_comprovantes_id_fk" FOREIGN KEY ("entrega_comprovante_id") REFERENCES "public"."fin_comprovantes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_bar_assinaturas" ADD CONSTRAINT "fin_bar_assinaturas_bar_id_fin_bar_id_fk" FOREIGN KEY ("bar_id") REFERENCES "public"."fin_bar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_bar_itens" ADD CONSTRAINT "fin_bar_itens_bar_id_fin_bar_id_fk" FOREIGN KEY ("bar_id") REFERENCES "public"."fin_bar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_bar_perdas" ADD CONSTRAINT "fin_bar_perdas_bar_id_fin_bar_id_fk" FOREIGN KEY ("bar_id") REFERENCES "public"."fin_bar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_bar_perdas" ADD CONSTRAINT "fin_bar_perdas_item_id_fin_bar_itens_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."fin_bar_itens"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_bar_registros" ADD CONSTRAINT "fin_bar_registros_bar_id_fin_bar_id_fk" FOREIGN KEY ("bar_id") REFERENCES "public"."fin_bar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "fin_bar_evento" ON "fin_bar" USING btree ("evento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fin_bar_assinaturas_token" ON "fin_bar_assinaturas" USING btree ("token");--> statement-breakpoint
CREATE INDEX "fin_bar_assinaturas_bar" ON "fin_bar_assinaturas" USING btree ("bar_id");--> statement-breakpoint
CREATE INDEX "fin_bar_itens_bar" ON "fin_bar_itens" USING btree ("bar_id");--> statement-breakpoint
CREATE INDEX "fin_bar_perdas_bar" ON "fin_bar_perdas" USING btree ("bar_id");--> statement-breakpoint
CREATE INDEX "fin_bar_registros_bar" ON "fin_bar_registros" USING btree ("bar_id");