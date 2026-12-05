CREATE TABLE "tk_cortesia_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"evento_id" integer NOT NULL,
	"socio" text NOT NULL,
	"token" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"limite" integer,
	"usados" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "cortesia_link_id" integer;--> statement-breakpoint
ALTER TABLE "tk_cortesia_links" ADD CONSTRAINT "tk_cortesia_links_evento_id_tk_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."tk_eventos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tk_cortesia_links_token" ON "tk_cortesia_links" USING btree ("token");--> statement-breakpoint
CREATE INDEX "tk_cortesia_links_evento" ON "tk_cortesia_links" USING btree ("evento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tk_pedidos_cortesia_email" ON "tk_pedidos" USING btree ("evento_id","email") WHERE cortesia_link_id is not null and status = 'cortesia';