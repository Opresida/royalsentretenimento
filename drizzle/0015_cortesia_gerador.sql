DROP INDEX "tk_pedidos_cortesia_email";--> statement-breakpoint
ALTER TABLE "tk_cortesia_links" ADD COLUMN "modo" text DEFAULT 'link' NOT NULL;--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD COLUMN "cortesia_para" text;--> statement-breakpoint
CREATE UNIQUE INDEX "tk_pedidos_cortesia_email" ON "tk_pedidos" USING btree ("evento_id","email") WHERE cortesia_link_id is not null and status = 'cortesia' and email <> '';