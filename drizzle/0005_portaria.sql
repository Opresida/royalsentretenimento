CREATE TABLE "tk_entradas" (
	"id" serial PRIMARY KEY NOT NULL,
	"pedido_id" integer NOT NULL,
	"tipo" text DEFAULT 'entrada' NOT NULL,
	"pessoas" integer DEFAULT 0 NOT NULL,
	"dispositivo" text,
	"em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "entraram" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_entradas" ADD CONSTRAINT "tk_entradas_pedido_id_tk_pedidos_id_fk" FOREIGN KEY ("pedido_id") REFERENCES "public"."tk_pedidos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tk_entradas_pedido" ON "tk_entradas" USING btree ("pedido_id");--> statement-breakpoint
CREATE INDEX "tk_entradas_em" ON "tk_entradas" USING btree ("em");