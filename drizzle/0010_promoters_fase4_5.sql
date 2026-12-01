CREATE TABLE "pr_desafio_vencedores" (
	"id" serial PRIMARY KEY NOT NULL,
	"desafio_id" integer NOT NULL,
	"categoria" text NOT NULL,
	"promoter_id" integer NOT NULL,
	"nome" text NOT NULL,
	"equipe_id" integer,
	"valor" bigint DEFAULT 0 NOT NULL,
	"premio" text NOT NULL,
	"dinheiro" bigint,
	"desempate" text,
	"entregue_em" timestamp with time zone,
	"entregue_por" integer,
	"lancamento_chave" text,
	"fin_evento_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pr_desafios" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"evento_id" integer,
	"inicio" timestamp with time zone NOT NULL,
	"fim" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"categorias" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"resultado" jsonb,
	"fim_efetivo" timestamp with time zone,
	"publicado_em" timestamp with time zone,
	"encerrado_em" timestamp with time zone,
	"encerrado_por" integer,
	"cancelado_em" timestamp with time zone,
	"cancelado_por" integer,
	"criado_por" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pr_pedidos_cadastro" ADD COLUMN "tipo_desejado" text;--> statement-breakpoint
ALTER TABLE "pr_pedidos_cadastro" ADD COLUMN "consentimento_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pr_pedidos_cadastro" ADD COLUMN "decidido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pr_pedidos_cadastro" ADD COLUMN "decidido_por" integer;--> statement-breakpoint
ALTER TABLE "pr_desafio_vencedores" ADD CONSTRAINT "pr_desafio_vencedores_desafio_id_pr_desafios_id_fk" FOREIGN KEY ("desafio_id") REFERENCES "public"."pr_desafios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pr_desafio_vencedores_unico" ON "pr_desafio_vencedores" USING btree ("desafio_id","categoria","promoter_id");--> statement-breakpoint
CREATE INDEX "pr_desafio_vencedores_desafio" ON "pr_desafio_vencedores" USING btree ("desafio_id");--> statement-breakpoint
CREATE INDEX "pr_desafios_status" ON "pr_desafios" USING btree ("status");