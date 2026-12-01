CREATE TABLE "pr_avisos" (
	"id" serial PRIMARY KEY NOT NULL,
	"promoter_id" integer NOT NULL,
	"pedido_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"texto" text NOT NULL,
	"lido_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pr_convidados" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"promoter_id" integer NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"vaga" integer NOT NULL,
	"status" text DEFAULT 'aguardando' NOT NULL,
	"pedido_id" integer,
	"decidido_em" timestamp with time zone,
	"decidido_por" integer,
	"email_enviado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pr_promoters" ADD COLUMN "redefinir_hash" text;--> statement-breakpoint
ALTER TABLE "pr_promoters" ADD COLUMN "redefinir_expira" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pr_promoters" ADD COLUMN "convite_equipe" text;--> statement-breakpoint
ALTER TABLE "pr_promoters" ADD COLUMN "origem" text;--> statement-breakpoint
ALTER TABLE "pr_promoters" ADD COLUMN "origem_recrutador_id" integer;--> statement-breakpoint
ALTER TABLE "tk_eventos" ADD COLUMN "convidados_limite" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "convidado_de" integer;--> statement-breakpoint
ALTER TABLE "pr_avisos" ADD CONSTRAINT "pr_avisos_promoter_id_pr_promoters_id_fk" FOREIGN KEY ("promoter_id") REFERENCES "public"."pr_promoters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_convidados" ADD CONSTRAINT "pr_convidados_evento_id_tk_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."tk_eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_convidados" ADD CONSTRAINT "pr_convidados_promoter_id_pr_promoters_id_fk" FOREIGN KEY ("promoter_id") REFERENCES "public"."pr_promoters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pr_avisos_unico" ON "pr_avisos" USING btree ("promoter_id","pedido_id","tipo");--> statement-breakpoint
CREATE INDEX "pr_avisos_promoter" ON "pr_avisos" USING btree ("promoter_id");--> statement-breakpoint
CREATE INDEX "pr_convidados_evento" ON "pr_convidados" USING btree ("evento_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "pr_convidados_vaga" ON "pr_convidados" USING btree ("evento_id","promoter_id","vaga") WHERE status in ('aguardando', 'aprovado');--> statement-breakpoint
CREATE UNIQUE INDEX "pr_convidados_email" ON "pr_convidados" USING btree ("evento_id","email") WHERE status in ('aguardando', 'aprovado');--> statement-breakpoint
CREATE UNIQUE INDEX "pr_promoters_convite_equipe" ON "pr_promoters" USING btree ("convite_equipe");--> statement-breakpoint
CREATE UNIQUE INDEX "pr_promoters_redefinir" ON "pr_promoters" USING btree ("redefinir_hash");