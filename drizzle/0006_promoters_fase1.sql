CREATE TABLE "pr_pedidos_cadastro" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"whatsapp" text,
	"email" text,
	"instagram" text,
	"cidade" text,
	"mensagem" text,
	"status" text DEFAULT 'novo' NOT NULL,
	"promoter_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pr_promoters" (
	"id" serial PRIMARY KEY NOT NULL,
	"tipo" text NOT NULL,
	"nome" text NOT NULL,
	"whatsapp" text,
	"email" text,
	"pix" text,
	"codigo" text NOT NULL,
	"recrutador_id" integer,
	"status" text DEFAULT 'ativo' NOT NULL,
	"senha_hash" text,
	"convite" text,
	"convite_expira" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pr_trocas_equipe" (
	"id" serial PRIMARY KEY NOT NULL,
	"promoter_id" integer NOT NULL,
	"de_recrutador_id" integer,
	"para_recrutador_id" integer,
	"admin_id" integer,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tk_lotes" (
	"id" serial PRIMARY KEY NOT NULL,
	"produto_id" integer NOT NULL,
	"nome" text NOT NULL,
	"preco" integer NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"vira_em" timestamp with time zone,
	"quantidade" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tk_produtos" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"setor_id" integer NOT NULL,
	"codigo" text NOT NULL,
	"nome" text NOT NULL,
	"pessoas" integer DEFAULT 1 NOT NULL,
	"acompanha" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"vantagens" text,
	"reserva50" boolean DEFAULT false NOT NULL,
	"max_por_pedido" integer DEFAULT 10 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"com_influencer_tipo" text,
	"com_influencer_valor" integer,
	"com_recrutador_tipo" text,
	"com_recrutador_valor" integer,
	"com_equipe_tipo" text,
	"com_equipe_valor" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tk_setores" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"nome" text NOT NULL,
	"capacidade" integer,
	"cor" text,
	"ordem" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "cadastrado" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "nome" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "data" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "hora" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "local" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "endereco" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "cidade" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "recorrencia" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "lineup" jsonb;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "reserva_minutos" integer DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "vendas_abertas" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "serie_financeiro" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "cor" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "sobre_cor" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "hero" jsonb;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "og" text;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "combo_no_qr" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "programa_promoters" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "setor_convidados_id" integer;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "contadores" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "atualizado_em" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "promoter_id" integer;--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "recrutador_id" integer;--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "promoter_codigo" text;--> statement-breakpoint
ALTER TABLE "pr_trocas_equipe" ADD CONSTRAINT "pr_trocas_equipe_promoter_id_pr_promoters_id_fk" FOREIGN KEY ("promoter_id") REFERENCES "public"."pr_promoters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tk_lotes" ADD CONSTRAINT "tk_lotes_produto_id_tk_produtos_id_fk" FOREIGN KEY ("produto_id") REFERENCES "public"."tk_produtos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tk_produtos" ADD CONSTRAINT "tk_produtos_evento_id_tk_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."tk_eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tk_produtos" ADD CONSTRAINT "tk_produtos_setor_id_tk_setores_id_fk" FOREIGN KEY ("setor_id") REFERENCES "public"."tk_setores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tk_setores" ADD CONSTRAINT "tk_setores_evento_id_tk_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."tk_eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pr_promoters_codigo" ON "pr_promoters" USING btree ("codigo");--> statement-breakpoint
CREATE UNIQUE INDEX "pr_promoters_convite" ON "pr_promoters" USING btree ("convite");--> statement-breakpoint
CREATE INDEX "pr_promoters_recrutador" ON "pr_promoters" USING btree ("recrutador_id");--> statement-breakpoint
CREATE INDEX "pr_trocas_promoter" ON "pr_trocas_equipe" USING btree ("promoter_id");--> statement-breakpoint
CREATE INDEX "tk_lotes_produto" ON "tk_lotes" USING btree ("produto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tk_produtos_evento_codigo" ON "tk_produtos" USING btree ("evento_id","codigo");--> statement-breakpoint
CREATE INDEX "tk_produtos_setor" ON "tk_produtos" USING btree ("setor_id");--> statement-breakpoint
CREATE INDEX "tk_setores_evento" ON "tk_setores" USING btree ("evento_id");--> statement-breakpoint
CREATE INDEX "tk_pedidos_promoter" ON "tk_pedidos" USING btree ("promoter_id");