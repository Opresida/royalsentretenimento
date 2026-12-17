CREATE TABLE "fin_lancamento_pagamentos" (
	"id" serial PRIMARY KEY NOT NULL,
	"lancamento_id" integer NOT NULL,
	"valor" bigint NOT NULL,
	"data" text NOT NULL,
	"descricao" text NOT NULL,
	"comprovante_id" integer,
	"criado_por" integer,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fin_lancamento_pagamentos" ADD CONSTRAINT "fin_lancamento_pagamentos_lancamento_id_fin_lancamentos_id_fk" FOREIGN KEY ("lancamento_id") REFERENCES "public"."fin_lancamentos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fin_lancamento_pagamentos" ADD CONSTRAINT "fin_lancamento_pagamentos_comprovante_id_fin_comprovantes_id_fk" FOREIGN KEY ("comprovante_id") REFERENCES "public"."fin_comprovantes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fin_lanc_pag_lancamento" ON "fin_lancamento_pagamentos" USING btree ("lancamento_id");