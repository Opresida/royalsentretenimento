-- Programa de promoters, fase 1: a Varandinha (que já vende em produção) passa do catálogo no código
-- (src/data/tickets.ts) para as tabelas novas, com os MESMOS ids de produto ("ingresso" e "mesa4"), preços,
-- lotação, reserva de 50% e setores PISTA/MESA. Idempotente: só cria setor/produto/lote se ainda não existem.
-- Os pedidos que já existem continuam ligados à mesma linha de tk_eventos (o id não muda).
INSERT INTO "tk_eventos" ("slug", "capacidade") VALUES ('varandinha', 400) ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
UPDATE "tk_eventos" SET
  "cadastrado" = true,
  "nome" = 'Varandinha',
  "data" = '2026-12-06',
  "hora" = '17:00',
  "local" = 'Nexus House',
  "endereco" = 'R. Monsenhor Coutinho, 246 – Centro',
  "cidade" = 'Manaus',
  "recorrencia" = 'Todo domingo na Nexus House',
  "lineup" = '[{"grupo":"Sertanejo","nomes":["Jyou Guerra","Ricardo Mendes"]},{"grupo":"After","nomes":["DJ Deshawn","DJ Meireles"]}]'::jsonb,
  "capacidade" = 400,
  "reserva_minutos" = 15,
  "vendas_abertas" = true,
  "serie_financeiro" = 'Varandinha',
  "cor" = '#E58A4C',
  "sobre_cor" = '#1A0F07',
  "hero" = '{"desktop":"/eventos/varandinha/checkout/hero-desktop-2400.webp","desktopPequeno":"/eventos/varandinha/checkout/hero-desktop-1440.webp","celular":"/eventos/varandinha/checkout/hero-celular-1080.webp","celularPequeno":"/eventos/varandinha/checkout/hero-celular-720.webp","alt":"Varandinha, todo domingo na Nexus House. Domingo, 06 de dezembro: Ricardo Mendes e Jyou Guerra no sertanejo; after com DJ Deshawn e DJ Meireles."}'::jsonb,
  "og" = '/eventos/varandinha/checkout/og.jpg',
  "atualizado_em" = now()
WHERE "slug" = 'varandinha' AND "cadastrado" = false;
--> statement-breakpoint
INSERT INTO "tk_setores" ("evento_id", "nome", "capacidade", "cor", "ordem")
SELECT e."id", 'PISTA', NULL, '#F28C28', 1 FROM "tk_eventos" e
WHERE e."slug" = 'varandinha' AND NOT EXISTS (SELECT 1 FROM "tk_setores" s WHERE s."evento_id" = e."id" AND s."nome" = 'PISTA');
--> statement-breakpoint
INSERT INTO "tk_setores" ("evento_id", "nome", "capacidade", "cor", "ordem")
SELECT e."id", 'MESA', NULL, '#1F4FA3', 2 FROM "tk_eventos" e
WHERE e."slug" = 'varandinha' AND NOT EXISTS (SELECT 1 FROM "tk_setores" s WHERE s."evento_id" = e."id" AND s."nome" = 'MESA');
--> statement-breakpoint
INSERT INTO "tk_produtos" ("evento_id", "setor_id", "codigo", "nome", "pessoas", "acompanha", "vantagens", "reserva50", "max_por_pedido", "ordem")
SELECT e."id", s."id", 'ingresso', 'Pista · ingresso individual', 1, '[]'::jsonb, 'Entrada para 1 pessoa, área da pista', true, 10, 1
FROM "tk_eventos" e JOIN "tk_setores" s ON s."evento_id" = e."id" AND s."nome" = 'PISTA'
WHERE e."slug" = 'varandinha' ON CONFLICT ("evento_id", "codigo") DO NOTHING;
--> statement-breakpoint
INSERT INTO "tk_produtos" ("evento_id", "setor_id", "codigo", "nome", "pessoas", "acompanha", "vantagens", "reserva50", "max_por_pedido", "ordem")
SELECT e."id", s."id", 'mesa4', 'Mesa para 4 pessoas', 4, '[]'::jsonb, 'Mesa para 4 pessoas + 1ª sessão de narguilé inclusa', true, 3, 2
FROM "tk_eventos" e JOIN "tk_setores" s ON s."evento_id" = e."id" AND s."nome" = 'MESA'
WHERE e."slug" = 'varandinha' ON CONFLICT ("evento_id", "codigo") DO NOTHING;
--> statement-breakpoint
INSERT INTO "tk_lotes" ("produto_id", "nome", "preco", "ordem")
SELECT p."id", 'Lote único', 5000, 1 FROM "tk_produtos" p JOIN "tk_eventos" e ON e."id" = p."evento_id"
WHERE e."slug" = 'varandinha' AND p."codigo" = 'ingresso' AND NOT EXISTS (SELECT 1 FROM "tk_lotes" l WHERE l."produto_id" = p."id");
--> statement-breakpoint
INSERT INTO "tk_lotes" ("produto_id", "nome", "preco", "ordem")
SELECT p."id", 'Lote único', 35000, 1 FROM "tk_produtos" p JOIN "tk_eventos" e ON e."id" = p."evento_id"
WHERE e."slug" = 'varandinha' AND p."codigo" = 'mesa4' AND NOT EXISTS (SELECT 1 FROM "tk_lotes" l WHERE l."produto_id" = p."id");
--> statement-breakpoint
-- contadores por setor (pessoas) e por lote (unidades) a partir dos pedidos que ocupam lugar (pendente, pago, chargeback)
UPDATE "tk_eventos" e SET "contadores" = coalesce((
  SELECT jsonb_object_agg(x.k, x.n) FROM (
    SELECT 's' || p."setor_id" AS k, sum((i->>'pessoas')::int) AS n
    FROM "tk_pedidos" pe CROSS JOIN LATERAL jsonb_array_elements(pe."itens") i
    JOIN "tk_produtos" p ON p."evento_id" = pe."evento_id" AND p."codigo" = i->>'produto'
    WHERE pe."evento_id" = e."id" AND pe."status" IN ('pendente', 'pago', 'chargeback')
    GROUP BY p."setor_id"
    UNION ALL
    SELECT 'l' || l."id", sum((i->>'qtd')::int)
    FROM "tk_pedidos" pe CROSS JOIN LATERAL jsonb_array_elements(pe."itens") i
    JOIN "tk_produtos" p ON p."evento_id" = pe."evento_id" AND p."codigo" = i->>'produto'
    JOIN "tk_lotes" l ON l."produto_id" = p."id" AND l."ordem" = 1
    WHERE pe."evento_id" = e."id" AND pe."status" IN ('pendente', 'pago', 'chargeback')
    GROUP BY l."id"
  ) x
), '{}'::jsonb)
WHERE e."slug" = 'varandinha';
