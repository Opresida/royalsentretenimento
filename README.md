# Royals Entretenimento · site institucional

Site da produtora-mãe dos eventos (O.C.U.L.T.O, Baile das Bruxas e o acervo desde 2019). Next.js 16 + React 19, sem banco: o conteúdo vem de `src/data/eventos.ts` e do acervo do Instagram (`src/data/instagram.json`), com a mídia no Cloudflare R2.

## Rodar
```bash
pnpm install
pnpm dev            # http://localhost:3500
pnpm typecheck && pnpm lint
pnpm build          # derrube o dev antes (o build derruba o next dev)
```

## Atualizar o acervo do Instagram
```bash
pnpm instagram      # = node scripts/instagram-sync.mjs  (só baixa e sobe o que é novo)
```
Lê @royalsentretenimento pela API oficial da Meta (token em `~/.claude/secrets/meta.env`, fora do repo), converte a mídia (webp 600/1600, vídeo 720p) e sobe para o bucket público R2 `royals-acervo` (`https://pub-46e61d386ffa419b95ae09d732d774af.r2.dev`). Depois: commit do `src/data/instagram.json` e push.

## Rotas
- `/painel` (uso interno, login do admin): Visão geral, Financeiro (`/painel/financeiro`; o `/financeiro` antigo redireciona), Eventos (`/painel/eventos`: setores, produtos, lotes e comissão), Promoters (`/painel/promoters/gestao`, com a fila da lista free +2 e os pedidos de cadastro da página pública), Bônus (`/painel/bonus`: desafios entre as equipes, vencedores, prêmio entregue e custo no Financeiro) e Portaria. **Área do promoter** (fase 2, login próprio, separado do admin): `/painel/promoters` (influencer e recrutador: link, comissão, vendas, ranking, equipe, convidados), `/painel/promoters/entrar`, `/esqueci`, `/redefinir/<token>`, `/cadastro/<token>` (link de convite do recrutador), `/painel/promoters/bonus` (mural do bônus, fase 4). `/socio/<link>`: sócio do evento, só leitura. Ver ARCHITECTURE › Financeiro Royals e › Programa de promoters. **Bar consignado (03/12/2026):** aba Bar em `/painel/financeiro/eventos/<id>?aba=bar` (pedido + potencial, tabela do fornecedor em CSV/PDF com IA, pedido timbrado, conferência da entrega e devolução no celular em `.../bar/entrega` e `.../bar/devolucao`, relatório em `.../bar/relatorio`); `/pedido-bar/<link>` = página pública do pedido para a Royals assinar e o fornecedor confirmar (código por e-mail). **Fase 3:** aba Promoters em `/painel/financeiro/eventos/<id>?aba=promoters` (resultado por recrutador, top 3, Pix, CSV em `.../promoters-csv`, fechar/reabrir comissões, marcar como pago).
| Rota | O quê |
|---|---|
| `/` | Home no wireframe do brandbook (hero do próximo evento — sem evento à venda, o casting LUCCO + BERTOLOSSI em loop —, agenda, indicadores, manifesto, acervo, vídeos, promoters, Instagram, contato) |
| `/eventos` · `/eventos/[slug]` | Próximos eventos (o slug de um evento que já passou redireciona para o acervo) |
| `/relembre-momentos` · `/relembre-momentos/[slug]` | Linha do tempo e galeria de cada edição |
| `/melhores-momentos` | Vídeos, com filtro por evento |
| `/promoters` | Programa de promoters ROYALS CLUB (fase 5): como funciona, papéis, benefícios, regras e o "Quero ser promoter" (`POST /api/promoters/cadastro` → pedido para a Royals aprovar na gestão). OG própria |
| `/obrigado` | Confirmação genérica (sem link no site) |
| `/sobre` · `/contato` · `/privacidade` · `/termos` | Institucional e legal |
| `/artistas/lucco` | Página do artista DJ LUCCO (casting Royals): player com o SET SUNRISE + trechos ao vivo, vídeos, formatos, rider, fotos e pedido de data. Visual próprio do artista, sem o menu da Royals. Mídia: `node scripts/lucco-midia.mjs`; logo: `python scripts/lucco-logo.py` |
| `/artistas/bertolossi` | Página do DJ BERTOLOSSI (casting Royals, contratação no Amazonas): a versão viva do presskit v2, direção "noite no morro" (lambe-lambe e pixo). Player com 4 faixas do SoundCloud + 5 trechos ao vivo, parcerias, hits, palcos, vídeos, rider, fotos e "fechar data" no WhatsApp da Royals. Mídia: `node scripts/bertolossi-midia.mjs` (`--videos=a,b`, `--so-capas`); logo: `python scripts/bertolossi-logo.py` |
| `/varandinha/checkout` · `/varandinha/pedido/<código>` | **Royals Tickets** (venda real pelo Asaas, Pix e cartão, reserva de 50%): checkout limpo do evento e página do pedido (Pix na tela, confirmação com o código). `/varandinha` leva ao checkout. Eventos à venda cadastrados em `/painel/eventos` (banco; `src/data/tickets.ts` ficou só de reserva). Link do promoter: qualquer página do evento com `?p=CODIGO`. Webhook `POST /api/tickets/asaas`. Ver ARCHITECTURE › Royals Tickets |
| `/portaria` | Leitor de QR da porta (Royals Tickets), senha da equipe. Ver ARCHITECTURE › QR, portaria e setores |
| `/cortesia/<token>` · `/cortesia/gerar/<token>` · `/ingresso/<token>` | Cortesias dos sócios (fora do menu, `noindex`): link do convidado (nominal, preenche nome e e-mail), **gerador do sócio** (12/12/2026: o sócio gera o QR não nominal e manda no WhatsApp) e a página do ingresso cortesia que o convidado abre (QR que vale na portaria; `/ingresso/<token>/qr` = PNG). Criados no painel, aba Cortesias dos sócios do evento. Ver ARCHITECTURE › Gerador de cortesias |
| `/cadastro-artista/lucco` · `/cadastro-artista/bertolossi` · `/logos` | Links diretos, fora do menu e sem indexação (cadastro do artista; kit de logos) |

## Estado
Bar consignado por evento (03/12/2026): commit LOCAL na `main`, não publicado. Para publicar: rodar a migration `0011_bar_consignado` (o build roda sozinho no push) e, se quiser outro signatário, `BAR_ASSINA_ROYALS_NOME`/`BAR_ASSINA_ROYALS_EMAIL` na Vercel (padrão Ricardo Garrido / contato@royalsentretenimento.com). Ver ARCHITECTURE › Bar consignado.
Royals Tickets no ar desde 29/11/2026 (Varandinha 06/12, Asaas de produção). Teste de lotação: `DATABASE_URL=<banco de teste> pnpm exec tsx scripts/teste-estoque.ts` (sem `DATABASE_URL`, roda no PGlite local com o dev DERRUBADO; inclui setor e lote).
Programa de promoters: fases 1, 2 e 3 no ar (main, 7f4ac17). **Fases 4 e 5** (01/12/2026: bônus e mural; página pública /promoters com cadastro) na branch `promoters-fase4-5`, AINDA NÃO PUBLICADAS (precisam da migration 0010 em produção, com o ok do Humberto). A fase 3 (comissão congelada, aba Promoters, fechamento e pagamento) foi publicada em 01/12/2026 com a migration 0009. Teste da porta: `pnpm exec tsx scripts/teste-portaria.ts` (dev derrubado; cenário F = convidado free).
No ar desde 16/10/2026: **https://royalsentretenimento.vercel.app**. Código em GitHub `Opresida/royalsentretenimento` (branch `main`); projeto Vercel `opresidas-projects/royalsentretenimento`, conectado ao GitHub: todo push na `main` publica sozinho. Endereço oficial em `src/lib/site.ts` (`SITE_URL`, ou a variável `NEXT_PUBLIC_SITE_URL`).
