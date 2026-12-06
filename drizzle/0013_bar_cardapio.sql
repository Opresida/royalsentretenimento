CREATE TABLE "fin_bar_cardapio" (
	"id" serial PRIMARY KEY NOT NULL,
	"bar_id" integer NOT NULL,
	"nome" text NOT NULL,
	"tipo" text NOT NULL,
	"preco" numeric(16, 4) NOT NULL,
	"qtd_vendida" integer,
	"ordem" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fin_bar_cardapio_comp" (
	"id" serial PRIMARY KEY NOT NULL,
	"cardapio_id" integer NOT NULL,
	"item_ids" jsonb NOT NULL,
	"qtd" numeric(16, 4) NOT NULL,
	"dose_ml" integer
);
--> statement-breakpoint
ALTER TABLE "fin_bar_cardapio" ADD CONSTRAINT "fin_bar_cardapio_bar_id_fin_bar_id_fk" FOREIGN KEY ("bar_id") REFERENCES "public"."fin_bar"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_bar_cardapio_comp" ADD CONSTRAINT "fin_bar_cardapio_comp_cardapio_id_fin_bar_cardapio_id_fk" FOREIGN KEY ("cardapio_id") REFERENCES "public"."fin_bar_cardapio"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fin_bar_cardapio_bar" ON "fin_bar_cardapio" USING btree ("bar_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fin_bar_cardapio_nome" ON "fin_bar_cardapio" USING btree ("bar_id","nome");--> statement-breakpoint
CREATE INDEX "fin_bar_cardapio_comp_produto" ON "fin_bar_cardapio_comp" USING btree ("cardapio_id");