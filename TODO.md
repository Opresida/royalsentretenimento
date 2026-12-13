# TODO

## Pendente
- [ ] 12/12/2026 · **Gerador de cortesias dos sócios** em commit LOCAL na `main` (não publicado): publicar com o ok do Humberto (o build roda a migration `0015_cortesia_gerador` no Neon). Depois do deploy: painel › Eventos › Varandinha 13/12 › Cortesias dos sócios › criar "Gerador do sócio" para Renan (teto 100) e Ricardo (teto 100) e mandar a cada um SÓ o link dele. Conferir no ar gerando 1 cortesia, lendo na /portaria de teste e cancelando.
- [ ] 03/12/2026 · **Bar consignado por evento** pronto em commit LOCAL (não publicado): publicar com o ok do Humberto (push na `main` roda a migration 0011 no Neon de produção). Testado no banco de PREVIEW (`royals_preview`), onde também foram aplicadas as migrations 0006–0010 que faltavam. Conferir no ar com um evento de teste e apagar depois.
- [ ] Bar consignado: confirmar que a caixa contato@royalsentretenimento.com recebe os códigos do Ricardo (o SMTP sai da caixa da Umbler com `TICKETS_EMAIL=1`); com o envio desligado o código não sai em produção.
- [ ] Bar consignado: importar XLSX direto (hoje pede salvar como CSV); conferir com o Humberto se o pedido precisa de prazo de pagamento ao fornecedor (não inventado: o documento só traz as regras da consignação).
- [x] 26/11/2026 · **Financeiro Royals NO AR** (STARK): banco `royals` no projeto Neon da BrandSquad (credenciais em `~/.claude/secrets/royals-financeiro.env`), `DATABASE_URL` + `FIN_SESSAO_SEGREDO` na Vercel (produção), testado no ar e zerado; convite de primeiro acesso do admin `humberto` enviado.
- [ ] Financeiro: domínio próprio (os links dos sócios usam o host atual; trocar de domínio = reenviar links). Comprovantes ficam no banco (base64): se crescer muito, mudar para R2 privado.
- [x] Publicado em 16/10/2026 com o ok do Humberto: GitHub `Opresida/royalsentretenimento` (branch `main`) + Vercel `opresidas-projects/royalsentretenimento` → https://royalsentretenimento.vercel.app (push na `main` publica sozinho). OG novo (remotion-studio `Royals-OG`)
- [ ] Domínio próprio e e-mail de contato da Royals (hoje o contato é só o Instagram)
- [x] Regras do programa de promoters e quem recebe os cadastros → formulário aberto na /promoters (fase 5) e política de privacidade atualizada (01/12/2026, aguardando publicar)
- [ ] Revisão jurídica de `/privacidade` e `/termos`
- [ ] Arquivo original do logo (AI/PDF/SVG) para substituir a vetorização a partir do JPEG
- [ ] Fotos em alta resolução dos eventos (o acervo hoje é só o que está no Instagram)
- [ ] Confirmar se "Realeza de rua" pode virar assinatura pública (hoje não aparece como slogan)
- [ ] Confirmar o "10+ anos" (legenda de 2020 sugere início em 2018)
- [ ] Telefones de camarote do Baile das Bruxas, se a Royals quiser no site
- [ ] Estender os fundos em loop / revelações às outras seções da home, se o Humberto aprovar o padrão
- [ ] Painel /admin (2ª etapa)
- [ ] Aba Vídeos: decidir curadoria (anúncios fora da biblioteca?) e trocar as 14 abas por fileiras por evento
- [x] Hero no celular (16/10, refeito): o bloco separado saiu; vídeo 9:16 novo ATRÁS do topo (conteúdo no alto, metade de baixo livre), logo do evento menor e bloco enxuto. Próximos eventos: montar a versão celular no remotion-studio e preencher `videoCelular`
- [x] Abertura com a logo (home, 2,4 s), spinner da coroa e uma transição de página por rota, da biblioteca de motion (16/10)
- [x] Vitrines da home (16/10): um item por evento (`umPorEvento`), capas padronizadas, grade sempre fechada (`fileirasCheias`)
- [x] 15/11: novo deploy com o Baile das Bruxas no acervo; topo da home virou o casting (LUCCO + BERTOLOSSI) e a barra do celular diz "Nos encontramos novamente em dezembro"
- [ ] Rodar `pnpm instagram` para trazer os posts do Baile das Bruxas (13/11) ao acervo
- [ ] Quando o evento de dezembro tiver data e link de ingresso: entrada em `eventos.ts` (o topo e a barra voltam a ser do evento sozinhos); trocar `AVISO_SEM_EVENTO` (src/lib/site.ts) se o recado mudar
- [ ] Artista novo no casting: entrar no vídeo do topo (remotion-studio `src/royals/HeroArtistas.tsx`) e subir com nova versão (-v2) em `HERO_CASTING`

## Concluído
- [x] 15/11/2026 · (NO AR, commit 1bb5fd0) Topo do casting (sem evento à venda): vídeo em loop com LUCCO + BERTOLOSSI (16:9 com as duas janelas à direita; 9:16 alternando em tela cheia), "Nossos artistas", régua dos dois e botões Conhecer/Contratar. Conferido em 1920×1080, 2560×1080, 1440×900, 1280×720, 1024×768, 768×1024, 844×390, 390×844 e 360×740. Barra fixa do celular sem evento: "Agenda Royals · Nos encontramos novamente em dezembro" + Seguir (Instagram).
- [x] 16/10/2026 · Home, caixa de Contato: foto da influencer de imprensa à direita, atrás dos botões (mesmo encaixe da caixa dos Promoters, classe `chamada--contato`). Foto recortada em `public/pessoas/contato-640|1100.webp`; original em `.acervo/influencer/contato-imprensa-original.png`. Conferida em 390, 1024 e 1440 px.
- [x] 16/10/2026 · Capa padronizada para os 112 vídeos (quadro escolhido + tratamento do brandbook) e molde único (tipo · evento · ano · duração) na home, em /melhores-momentos e nas galerias dos eventos; sorteios de comentários fora da biblioteca
- [x] 16/10/2026 · Varredura de responsividade (320/360/390/768 px, 12 rotas): títulos, botões e caixas de chamada corrigidos; brilho do fundo dos indicadores suavizado
- [x] 16/10/2026 · Indicadores com fundo "Brilho" (F2) e números que contam; Manifesto com fundo "Diagonais" (F1), frase "Conquistada na pista" e pilares numerados; textos reescritos
- [x] 16/10/2026 · Topo do Baile no desktop com o vídeo do Chefin em 16:9 (reeditado com a metade esquerda livre), degradê lateral; vertical continua no celular
- [x] 16/10/2026 · Spinner da marca (`Carregando`): troca de página, vídeo do topo e visualizador da galeria
- [x] 15/10/2026 · Estrutura Next.js 16 com o design system da Royals (tokens + componentes portados)
- [x] 15/10/2026 · Sincronização do Instagram pela API oficial → R2 `royals-acervo`
- [x] 15/10/2026 · 14 eventos levantados das legendas (2019–2026)
- [x] 15/10/2026 · Todas as páginas do sitemap do brandbook

## Casting · DJ LUCCO (/artistas/lucco)
- [x] 29/10/2026 · Página do artista: logo vetorizada e animada, abertura, spinner, player (SET SUNRISE + 5 trechos ao vivo com espectro), vídeos, formatos, rider, fotos, pedido de data, OG próprio, sitemap
- [x] 31/10/2026 · Número oficial da Royals (79) 98116-9231 em `WHATSAPP_BOOKING` e `BOOKING_CONTATOS` (substitui Renan/Ricardo)
- [x] 31/10/2026 · WhatsApp de booking da Royals em `WHATSAPP_BOOKING`: Renan (92) 98140-4577 (+ Ricardo (47) 99687-7069 em `BOOKING_CONTATOS`)
- [x] 29/10/2026 · Publicado com o ok do Humberto (commit c568b7a): https://royalsentretenimento.vercel.app/artistas/lucco, ainda sem o WhatsApp da Royals (pedido vai pelo direct)
- [ ] Os 3 nomes que faltam no line-up da SUN HYPE On Board (29.11) e o camarim real do artista
- [ ] Domínio próprio: incluir na regra de CORS do R2 `royals-acervo` (senão os trechos tocam sem o espectro)
- [x] 03/11/2026 · Página geral /artistas (casting Royals Entretenimento + Royals Records): portas com o vídeo de topo de cada artista, a gravadora (texto do release), um bloco por artista na cor dele (números, trechos ao vivo, vídeo-case de 1 min da BrandSquad, palcos, parcerias, fotos, página completa e WhatsApp) e contratação escolhendo o artista. "Artistas" entrou no menu. Dados em `src/data/casting.ts`; vídeos-case no R2 via `scripts/casting-midia.mjs`; OG em `pecas/og-casting`
- [x] 03/11/2026 · /artistas publicada com o ok do Humberto (tsc + eslint limpos, mídias e links conferidos)

## Casting · DJ BERTOLOSSI
- [x] 30/10/2026 · Cadastro /cadastro-artista/bertolossi (8 grupos, 36 perguntas; links de todas as plataformas e fotos ao vivo), OG próprio, publicado com o ok do Humberto
- [x] 30/10/2026 · Direção visual "noite no morro" aprovada
- [x] 31/10/2026 · Cadastro respondido; presskit v2 aprovado
- [x] 31/10/2026 · Página /artistas/bertolossi (logo vetorizada com spray, abertura a cada carregamento, player 4 faixas SoundCloud + 5 trechos, parcerias, hits, história, palcos, 7 vídeos, rider, galeria, fechar data no WhatsApp, OG, sitemap). Formulário de contratação virou `src/components/artistas/FormContratar.tsx` (o LUCCO usa o mesmo)
- [ ] Publicar /artistas/bertolossi (aguardando ok do Humberto)
- [ ] Artes/carrosséis e vídeo-case do Bertolossi

## Contratos e papel timbrado
- [x] 31/10/2026 · Gerador /contratos (link direto, noindex, fora do menu e do sitemap): escolhe o artista, preenche evento, contratante (PJ/PF), valores e logística, prévia ao vivo no papel timbrado e "Baixar PDF" (impressão A4 com cabeçalho/rodapé repetidos e nº de página). Nada vai a servidor; rascunho no localStorage. `?exemplo=1&artista=<slug>` preenche dados fictícios
- [x] 31/10/2026 · Dados da empresa em `EMPRESA` (src/lib/site.ts), do cadastro público do CNPJ 48.017.851/0001-73
- [x] 31/10/2026 · Papel timbrado (PDF + Word, genérico e por artista) em `D:\CLIENTES BRANDSQUADS\Royals Entretenimento\Papel Timbrado`
- [x] 31/10/2026 · /contratos publicado com o ok do Humberto
- [x] 31/10/2026 · Leitura por IA no /contratos (bloco 0): PDF, foto ou texto colado → `/api/contratos/ler` preenche contratante, evento e cachê (só campo vazio). Revezamento no esquema do HCARE (`src/lib/iaRouter.ts`: Gemini grátis → Pollinations). CNPJ achado → razão social e endereço do cadastro público (BrasilAPI, CNPJ.ws). Senha da equipe em `CONTRATOS_SENHA`
- [x] 31/10/2026 · Variáveis da leitura por IA cadastradas na Vercel (produção) e testadas no ar; OG próprio da /contratos (`pecas/og-contratos/og.html`)
- [ ] Revisão do texto do contrato pelo advogado da Royals
- [ ] Conta / chave Pix da Royals para deixar fixa no contrato (hoje é campo do formulário)
- [ ] Na Receita o nome fantasia é "Royals Soluções Financeiras" e o CNAE não tem agenciamento artístico: ver com o contador

## Parceria para produtores (/produtores)
- [x] 26/10/2026 · Página de captura com 10 seções, simulador e formulário; privacidade atualizada; sitemap
- [x] 26/10/2026 · VSL no ar: página em formato de VSL (vídeo primeiro, resto abre 2 s antes do fim, linha de ouro no contorno)
- [ ] VSL versão Reels (9:16) para divulgar a página
- [ ] Imagem de compartilhamento (OG) própria da /produtores
- [ ] Link para /produtores no rodapé ou no menu, se o Humberto quiser
- [ ] Confirmar com a Royals: quem custeia atração e estrutura em cada modelo (a página não fala disso)

## Royals Tickets
- [x] 29/11/2026 · Venda real da Varandinha 06/12 com o Asaas: /varandinha/checkout, Pix e cartão, reserva de 50%, lotação 400 atômica, webhook, e-mail, aba Ingressos no Financeiro, topo próprio e OG. Ver ARCHITECTURE › Royals Tickets
- [ ] Humberto: 50% para os dois produtos ou só para a mesa? (hoje os dois; é a flag `reserva50`)
- [ ] Humberto: corrigir a data da edição 1 da série Varandinha no Financeiro (06/11 → 06/12) ou tocar "Ligar a este evento" na aba Ingressos
- [ ] Trocar a conta do Asaas para o CNPJ da Royals (até 02/12): nova chave de API → `ASAAS_API_KEY` na Vercel; recriar o webhook "Royals Tickets · Pagamentos" na conta nova (mesmo token ou novo, atualizando `ASAAS_WEBHOOK_TOKEN`); conferir a chave Pix ativa e a marca da página de pagamento
- [ ] Ligar o checkout no site (agenda, home, barra de ingressos) quando o Humberto quiser; hoje só pelo link direto e pelo sitemap
- [ ] /produtores ainda fala em "split da Pagar.me" e prazos da Pagar.me: atualizar com o Humberto (o Asaas tem prazos diferentes)
- [ ] Sandbox do Asaas: a chave Pix ficou "aguardando ativação" (Pix não testado no sandbox; testado na produção sem pagar)
- [x] 29/11/2026 · QR do ingresso (página do pedido + e-mail), portaria /portaria (vários celulares, entrada atômica, mesa por pessoa, saldo dos 50%), setores PISTA/MESA em tudo, portaria no Financeiro
- [ ] Testar a câmera da /portaria num iPhone (Safari) e num Android (Chrome) de verdade antes de 06/12
- [x] 12/12/2026 · Gerador de cortesias do sócio (`/cortesia/gerar/<token>`, QR não nominal + WhatsApp, página `/ingresso/<token>`, teto, cancelar, painel)
- [ ] Portaria offline (lista no aparelho) só se a internet da Nexus for ruim: hoje é só online, de propósito
- [x] 01/12/2026 · Próximas edições da Varandinha: viram cadastro no /painel/eventos (fase 1 dos promoters)
- [ ] Revisão jurídica dos termos de compra (/termos#compra e #arrependimento)
- [x] Checkout em prévia: /eventos/baile-das-bruxas/checkout (16/10), banner nos 3 tamanhos
- [ ] Confirmar com a produção: lotes, meia-entrada, taxa de serviço (hoje 10% do modelo), parcelamento e classificação
- [ ] Pagar.me: chaves (sandbox → produção), cobrança Pix/cartão no servidor, webhook, banco de pedidos/estoque por lote, reserva de 10 min, e-mail com ingresso (QR Code)
- [ ] Abrir a venda: vendasAbertas = true, botões do site apontando para o checkout, tirar o noindex

## Programa de promoters (ROYALS CLUB)
- [x] 01/12/2026 · Fases 4 e 5 na branch `promoters-fase4-5` (commits locais, NÃO publicadas): /painel/bonus (criar, publicar, encerrar, cancelar desafio; vencedores congelados com desempate; prêmio entregue; custo automático no Financeiro), mural na aba Bônus do painel do promoter, página pública /promoters com o "Quero ser promoter" (pedido → aprovar/recusar na gestão), OG própria, política de privacidade com a seção do programa. Migration 0010 (só adiciona). E2E em 1440/390, prints em `Programa de Promoters\fase4-5-prints\`
- [ ] Humberto: ok para publicar as fases 4 e 5 (push na `main` aplica a 0010 no Neon `royals`). A /promoters passa a receber cadastros de verdade: alguém da Royals precisa olhar a aba "Pedidos de cadastro"
- [ ] Humberto: textos da /promoters (hero "Leve a galera. Ganhe com a noite." veio do storyboard) e se quer o "Clube de descontos · Em breve" na página enquanto o contrato não fecha
- [ ] Humberto: aviso para a Royals quando chega pedido de cadastro (hoje só aparece na gestão; e-mail/Telegram é opcional)
- [ ] Bônus: prêmio por evento SEM edição ligada no Financeiro não lança (pede para ligar); desafio "só o período" lança no caixa da Royals
- [ ] Home: a caixa "Promoters" ainda diz "O programa de promoters da Royals está chegando" (não mexida nesta fase; trocar quando publicar)
- [x] 01/12/2026 · Fase 3 na branch `promoters-fase3` (commit local, NÃO publicada): comissão congelada no pedido (`regras_comissao` + backfill), aba Promoters no Financeiro do evento (cartões, ranking por recrutador, top 3, detalhe com Pix, CSV), fechar/reabrir comissões (custo "Comissões de promoters" no evento), alertas pós-fechamento, marcar como pago com comprovante, painel do promoter "fechado/pago". Migration 0009 (só adiciona + backfill idempotente). E2E 81 checagens em 1440/390, prints em `Programa de Promoters\fase3-prints\`
- [ ] Humberto: ok para publicar a fase 3 (push na `main` aplica a 0009 no Neon `royals`, com o backfill das regras nos pedidos que já têm promoter). Antes, se quiser: preview com `royals_preview`
- [ ] Depois de publicar: abrir a aba Promoters da edição da Varandinha 06/12 e conferir (o fechamento só abre a partir de 07/12)
- [ ] Humberto: prazo de pagamento das comissões (hoje só o registro, sem prazo na tela)
- [x] Fase 4: bônus e mural · Fase 5: página pública /promoters (01/12/2026, branch `promoters-fase4-5`)
- [x] 01/12/2026 · Fase 2 na branch `promoters-fase2` (commits locais, NÃO publicada): login do promoter com sessão própria, esqueci a senha (link de uso único, 1 hora), painel do influencer e do recrutador, link de convite do recrutador, lista free +2 (fila no admin, e-mail com QR, portaria "Convidado de…"), aviso de reembolso/contestação. Migration 0008 (só adiciona). E2E em 1440/390 com prints em `Programa de Promoters\fase2-prints\`
- [x] Fase 2 publicada em 01/12/2026 (0008 aplicada no Neon `royals`)
- [ ] Depois de publicar: ligar `TICKETS_EMAIL=1` se ainda não estiver (e-mail do convidado e do "esqueci a senha"); conferir que cada promoter tem e-mail no cadastro
- [ ] Humberto: o convidado free deve ocupar a lotação do setor? (hoje não ocupa: não tira ingresso da venda)
- [ ] Humberto: horário limite da lista free +2 (hoje só o número por promoter, por evento)
- [x] Fase 3: aba Promoters no Financeiro, fechamento das comissões com os valores congelados e pagamento (ver acima). Bônus e mural (fase 4) e página pública /promoters (fase 5) continuam pendentes
- [ ] Testar o pagamento de cartão no sandbox à mão (o reCAPTCHA do Asaas bloqueia o teste automatizado; o pagamento foi simulado pelo webhook)
- [x] 01/12/2026 · Fase 1 na branch `promoters-fase1` (commit local, NÃO publicada): /painel com menu, Financeiro em /painel/financeiro (redireciona do antigo), /painel/eventos (setores, produtos, lotes, comissão, duplicar), gestão de promoters + convite, `?p=CODIGO` gravando promoter e recrutador no pedido, Varandinha no banco (0007)
- [ ] Humberto: ok para publicar a fase 1 (push na `main` roda `scripts/migrate.ts`, que aplica as migrations 0006 e 0007 no Neon `royals` antes do build). Testar antes no `royals_preview` (deploy de preview)
- [ ] Depois de publicar: entrar no /painel/eventos e conferir a Varandinha (mesmos produtos/preços) e o resumo de vendidos; ligar o programa de promoters só nos eventos que o Humberto pedir e preencher as comissões
- [ ] Próximas edições da Varandinha: criar pelo /painel/eventos com "Duplicar de outro evento" (não mais em `src/data/tickets.ts`)
- [ ] Fase 2: painel do influencer e do recrutador (login com a senha do convite), ranking e mural; fase 3: aba Promoters no Financeiro + fechamento de comissões; lista free +2 com e-mail/QR; bônus; página pública /promoters com regras e "Quero ser promoter" (pedidos de cadastro já têm tabela)
- [x] 01/12/2026 · E2E completo da fase 1 (login, eventos, promoters, checkout e venda no sandbox, portaria, Varandinha, Financeiro): 4 correções commitadas na branch (formulário que apagava no erro, lote que reabria, mínimo de R$ 5 no cartão, portaria aceitando ingresso de outra data)
- [ ] Portaria: hoje o ingresso de outra data aparece como "OUTRO EVENTO". Se a Royals quiser abrir a porta antes da meia-noite do dia anterior ou ter várias portas de eventos diferentes no mesmo dia, criar a escolha do evento na /portaria
- [ ] "Combo retirado no QR" na portaria (hoje só o campo do evento)
- [ ] O título das páginas do /painel no mesmo segmento do layout não pega o modelo "· Painel Royals" (detalhe de metadata, sem efeito no uso)
- [ ] Lint: erros antigos de `<a>` interno em /produtores e /termos (o de /privacidade foi corrigido na fase 5)

## Varandinha (19/10/2026)
- [ ] Link oficial de ingressos (trocar `ingressosEmBreve` por `ingressos` + `ingressosOnde` em eventos.ts).
- [ ] Atrações/line-up quando forem anunciadas (`atracoes`).
- [ ] Depois de 01/11: a página vai para /relembre-momentos no próximo build; avaliar se a Varandinha (recorrente) ganha a próxima edição.
