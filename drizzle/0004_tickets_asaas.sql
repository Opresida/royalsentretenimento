CREATE TABLE "tk_eventos" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"capacidade" integer NOT NULL,
	"ocupado" integer DEFAULT 0 NOT NULL,
	"fin_evento_id" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tk_pedidos" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo" text NOT NULL,
	"evento_id" integer NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"itens" jsonb NOT NULL,
	"pessoas" integer NOT NULL,
	"modalidade" text NOT NULL,
	"metodo" text NOT NULL,
	"total" integer NOT NULL,
	"valor_cobrado" integer NOT NULL,
	"valor_na_porta" integer DEFAULT 0 NOT NULL,
	"valor_liquido" integer,
	"saldo_recebido_em" timestamp with time zone,
	"nome" text NOT NULL,
	"cpf" text NOT NULL,
	"email" text NOT NULL,
	"telefone" text NOT NULL,
	"asaas_cliente_id" text,
	"asaas_pagamento_id" text,
	"asaas_status" text,
	"invoice_url" text,
	"pix_payload" text,
	"pix_imagem" text,
	"expira_em" timestamp with time zone NOT NULL,
	"verificado_em" timestamp with time zone,
	"pago_em" timestamp with time zone,
	"email_enviado_em" timestamp with time zone,
	"aceite_em" timestamp with time zone NOT NULL,
	"ip" text,
	"alerta" text,
	"teste" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tk_webhook_eventos" (
	"id" serial PRIMARY KEY NOT NULL,
	"asaas_evento_id" text NOT NULL,
	"tipo" text NOT NULL,
	"pagamento_id" text,
	"pedido_id" integer,
	"payload" jsonb,
	"recebido_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fin_lancamentos" ADD COLUMN "origem_chave" text;--> statement-breakpoint
ALTER TABLE "tk_pedidos" ADD CONSTRAINT "tk_pedidos_evento_id_tk_eventos_id_fk" FOREIGN KEY ("evento_id") REFERENCES "public"."tk_eventos"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tk_eventos_slug" ON "tk_eventos" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "tk_pedidos_codigo" ON "tk_pedidos" USING btree ("codigo");--> statement-breakpoint
CREATE INDEX "tk_pedidos_evento" ON "tk_pedidos" USING btree ("evento_id","status");--> statement-breakpoint
CREATE INDEX "tk_pedidos_pagamento" ON "tk_pedidos" USING btree ("asaas_pagamento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tk_webhook_evento_id" ON "tk_webhook_eventos" USING btree ("asaas_evento_id");--> statement-breakpoint
CREATE UNIQUE INDEX "fin_lanc_origem_chave" ON "fin_lancamentos" USING btree ("origem_chave");