@AGENTS.md

# Como trabalhar neste projeto
- Ler README, CONTEXT, ARCHITECTURE, TODO e este arquivo ao começar; atualizar os cinco antes de encerrar.
- Porta **3500**. Nunca rodar `pnpm build` com o `pnpm dev` no ar.
- Regras da marca em CONTEXT.md: nada inventado (evento, data, artista, número, link). Novo evento = entrada em `src/data/eventos.ts` com o que está escrito nas legendas ou no site oficial do evento.
- `src/data/instagram.json` é gerado: atualizar só com `pnpm instagram`. O token da Meta e as chaves da Cloudflare ficam em `~/.claude/secrets/` e nunca entram no repo, em log ou em resposta.
- Visual: só o design system da Royals (tokens em `src/styles/tokens`, componentes em `globals.css`). Nada do visual do Baile das Bruxas, do O.C.U.L.T.O ou da BrandSquad. Exceção decidida pelo Humberto: páginas de artista (`/artistas/<nome>`) usam a identidade do artista (ver CONTEXT, casting).
- Playwright local: `localhost:3500` (no 127.0.0.2 o dev do Next não hidrata).
- Conferência visual: Playwright em 1440 e 390 px. Atenção: o navegador do Playwright abre o localhost com zoom de 75% (pedir largura × 0,75 e conferir `innerWidth`).
- Publicação (push na `main` → Vercel) só com o ok do Humberto.
- Área interna em `/painel` (Financeiro em `/painel/financeiro`; `/financeiro` redireciona). Toda página e Server Action do painel chama `exigirAdmin()` no topo: o layout NÃO protege. Rotas novas livres (sem admin) precisam entrar no `LIVRES` de `src/proxy.ts`.
- **Área do promoter** (`/painel/promoters/*`, menos `/gestao`): sessão PRÓPRIA (`royals_pr`, caminho `/painel/promoters`), nunca a do admin. Toda página e Server Action dela chama `exigirPromoter()` no topo e lê os dados a partir do promoter DA SESSÃO (nunca de um id vindo da URL ou do formulário). Comprador sempre abreviado ("Ana P."); CPF, e-mail, telefone e Pix só no admin. Convidado free = pedido `cortesia` (`convidado_de`): fica fora de venda, receita, ranking e comissão.
- **Comissão (fase 3):** a regra vale a gravada no PEDIDO (`tk_pedidos.regras_comissao`, na mesma instrução da reserva); toda conta de comissão passa por `lib/promoters/comissoes.ts` (painel do promoter, aba Promoters e fechamento dão o mesmo número). Mudar a comissão do produto só vale para vendas novas. Fechamento só depois da data do evento; mudança depois do fechamento vira ALERTA (`pr_alertas`), nunca recálculo. Pix só na aba Promoters do admin.
- **Bônus (fase 4):** toda conta do bônus passa por `lib/promoters/bonus.ts` (valor vendido em pedido PAGO, sem teste e sem convidado, pago dentro do período/evento; empate = quem chegou primeiro ao valor). Encerrado = resultado CONGELADO (nunca recalcula). O mural do promoter só recebe o que `muralPara` devolve (nome abreviado, posição, valor vendido): nunca comissão ou contato. Custo de prêmio = `fin_lancamentos.origem 'bonus'`, automático e não editável.
- **/promoters (fase 5):** sem valor de comissão, prazo ou número inventado e SEM marca/logo do clube de descontos (sem contrato). O cadastro vira pedido (`pr_pedidos_cadastro`); só o admin aprova (gestão › Pedidos de cadastro).
- Evento à venda novo = cadastro no `/painel/eventos` (banco), não mais `src/data/tickets.ts` (ficou de reserva). Scripts e o dev NÃO abrem o PGlite ao mesmo tempo: derrube o dev antes de rodar `scripts/teste-estoque.ts`.
- Topo da home: é do próximo evento com ingresso; sem evento, é o casting (`HERO_CASTING`, vídeo `Royals-Hero-Artistas-*` do remotion-studio) e a barra do celular mostra `AVISO_SEM_EVENTO`. Evento que passou só sai do topo com um novo deploy (o site é estático).
