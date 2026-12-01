CREATE TABLE "pr_alertas" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"fechamento_id" integer NOT NULL,
	"pedido_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"valor" bigint DEFAULT 0 NOT NULL,
	"texto" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"resolvido_em" timestamp with time zone,
	"resolvido_por" integer
);
--> statement-breakpoint
CREATE TABLE "pr_fechamento_itens" (
	"id" serial PRIMARY KEY NOT NULL,
	"fechamento_id" integer NOT NULL,
	"promoter_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"nome" text NOT NULL,
	"equipe_id" integer,
	"pedidos" integer DEFAULT 0 NOT NULL,
	"itens" integer DEFAULT 0 NOT NULL,
	"vendido" bigint DEFAULT 0 NOT NULL,
	"comissao_propria" bigint DEFAULT 0 NOT NULL,
	"comissao_equipe" bigint DEFAULT 0 NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"detalhe" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pago_em" text,
	"pago_registrado_em" timestamp with time zone,
	"pago_por" integer,
	"comprovante_id" integer
);
--> statement-breakpoint
CREATE TABLE "pr_fechamentos" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"fin_evento_id" integer,
	"status" text DEFAULT 'fechado' NOT NULL,
	"total" bigint DEFAULT 0 NOT NULL,
	"lancamento_chave" text,
	"fechado_por" integer,
	"fechado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"reaberto_por" integer,
	"reaberto_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "regras_comissao" jsonb;--> statement-breakpoint
ALTER TABLE "pr_fechamento_itens" ADD CONSTRAINT "pr_fechamento_itens_fechamento_id_pr_fechamentos_id_fk" FOREIGN KEY ("fechamento_id") REFERENCES "public"."pr_fechamentos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_fechamentos" ADD CONSTRAINT "pr_fechamentos_evento_id_tk_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."tk_eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pr_alertas_unico" ON "pr_alertas" USING btree ("fechamento_id","pedido_id","tipo");--> statement-breakpoint
CREATE INDEX "pr_alertas_evento" ON "pr_alertas" USING btree ("evento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pr_fechamento_itens_unico" ON "pr_fechamento_itens" USING btree ("fechamento_id","promoter_id");--> statement-breakpoint
CREATE INDEX "pr_fechamento_itens_promoter" ON "pr_fechamento_itens" USING btree ("promoter_id");--> statement-breakpoint
CREATE INDEX "pr_fechamentos_evento" ON "pr_fechamentos" USING btree ("evento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pr_fechamentos_ativo" ON "pr_fechamentos" USING btree ("evento_id") WHERE status = 'fechado';--> statement-breakpoint
-- Backfill (idempotente: só pedidos com promoter e SEM regras gravadas): congela nos pedidos antigos os valores de
-- comissão ATUAIS de cada produto do evento. Rodar de novo não muda nada. O código faz o mesmo antes de ler
-- (congelarRegrasFaltantes), para os pedidos criados pelo código antigo durante o deploy.
UPDATE "tk_pedidos" p SET "regras_comissao" = r.regras
FROM (
  SELECT pr.evento_id, jsonb_object_agg(pr.codigo, jsonb_build_object(
    'influencer', jsonb_build_object('tipo', pr.com_influencer_tipo, 'valor', pr.com_influencer_valor),
    'recrutador', jsonb_build_object('tipo', pr.com_recrutador_tipo, 'valor', pr.com_recrutador_valor),
    'equipe', jsonb_build_object('tipo', pr.com_equipe_tipo, 'valor', pr.com_equipe_valor))) AS regras
  FROM "tk_produtos" pr GROUP BY pr.evento_id
) r
WHERE r.evento_id = p.evento_id AND p.regras_comissao IS NULL AND (p.promoter_id IS NOT NULL OR p.recrutador_id IS NOT NULL);
