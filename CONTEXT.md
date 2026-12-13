# CONTEXT · decisões e regras

## Quem é o cliente
Royals Entretenimento, produtora de eventos de trap e funk em Manaus (cliente da BrandSquad, atendido pelo Humberto). Marca-mãe com **marca endossada**: cada evento tem logo, cores e brandbook próprios; a Royals assina ("Uma produção ROYALS").

## Fontes
- Design system e brandbook aprovados: `D:\CLIENTES BRANDSQUADS\Royals Entretenimento\Royals Entretenimento - Material Proprio` (`readme.md` = regras; `brandbook/Royals Proposta 01.dc.html` = sitemap e wireframe da home).
- Instagram @royalsentretenimento (275 posts, desde jan/2019), lido pela API oficial da Meta.

## Decisões do Humberto (15/10/2026)
- Site público agora; **painel /admin na 2ª etapa** (o conteúdo fica em arquivos que eu atualizo).
- **Promoters:** página pronta, cadastro "em breve" até a Royals definir regras e quem recebe. (01/12/2026: virou a página do programa com o "Quero ser promoter", fase 5 abaixo.)
- **Indicadores:** mostrar "10+ anos" e "100 mil+ ingressos" (ele confirmou). Observação: uma legenda de 30/09/2020 diz "a dois anos atrás começamos um sonho", o que aponta para início em 2018; avisado a ele.
- Hospedagem: GitHub `Opresida/royalsentretenimento` + Vercel (conta opresida, projeto `royalsentretenimento`), no ar em https://royalsentretenimento.vercel.app desde 16/10/2026; domínio próprio depois.

## Regras da marca (readme do design system)
- Nunca inventar eventos, artistas, datas, números, links ou depoimentos. Dados de evento só se estiverem nas legendas do Instagram ou no site oficial do evento.
- Preto domina (~70%), ouro só em destaque (~10%), marfim no texto. Degradê de ouro só no logo e em títulos de destaque.
- Archivo variável: display 800, largura 125, caixa alta; rótulos 600 com entreletra 0,3–0,35em.
- Cantos retos, hierarquia por fios (2 px ouro no topo de seções), sem sombra fora de overlays, sem blur.
- Motion: entrada expo out, revelação por máscara de baixo para cima, 60–80 ms entre itens; `prefers-reduced-motion` vira esmaecimento.
- O logo nunca é digitado em fonte: sempre os SVGs de `public/marca/`.
- No máximo um ponto de exclamação por página; sem emoji.
- Telefones de camarote do Baile das Bruxas NÃO confirmados para site (ver `D:\dev\bailedasbruxas`): não publicar.

## Varandinha (19/10/2026)
- Evento recorrente, **realização Royals + Cúpulla** (a Cúpulla é sócia da Royals no evento e dona do local). 1ª edição em Manaus: domingo 01/11/2026, a partir das 16h, na Cúpulla (Av. João Valério, 209 · Nossa Sra. das Graças). Slogan: "A Varandinha mais charmosa da cidade". Instagram oficial @_varandiinha.
- Sem atrações nem link de ingresso ainda (Humberto, 19/10): página com "Ingressos em breve". Topo da home continua no Baile das Bruxas (escolha dele).
- Fotos da página: edições de 2024 (perfil do evento), sempre rotuladas "Edições anteriores".

## Parceria para produtores (26/10/2026)
- Oferta para o evento de OUTRO produtor: Royals Entretenimento (organização + influenciadores) + BrandSquad (todo o marketing) + Royals Tickets (bilheteria com split pela Pagar.me).
- Planos definidos pelo Humberto: R$ 5.000 de entrada + 40% da bilheteria e do bar; R$ 10.000 + 30%; ou sob medida. Empate entre os dois em R$ 50 mil de bilheteria + bar.
- Recebimento: Pix na hora (regra da Pagar.me: liquida no saldo assim que o comprador paga); cartão antecipado, cai no dia seguinte ao evento, com o custo da antecipação saindo da parte do produtor (decisão dele). Sem antecipação, a Pagar.me paga cartão em 29 dias corridos + 2 úteis.
- A dor das "ticketeiras que seguram até 15 dias" é dele; nunca citar ticketeira pelo nome.
- Página /produtores publicada para captar ANTES de o checkout do Royals Tickets estar ligado de verdade (escolha dele).
- Leads: /api/produtores (deste site) repassa para o /api/leads da BrandSquad (isca PRODUTOR, source site_form). Servidor para servidor: não precisa de LEADS_ALLOWED_ORIGINS.
- Roteiro da VSL (YouTube e Reels, jornada do herói) em `D:\CLIENTES BRANDSQUADS\Royals Entretenimento\Parceria Produtor\ROTEIRO-VSL.md`; quem narra é alguém da Royals (decisão dele). Motion no remotion-studio (`src/royals/vsl/VslProdutores.tsx`, 4 min 15 s).
- /produtores é página de VSL (pedido dele, 26/10/2026): primeiro só o vídeo (MP4 e capa no R2 `royals-acervo/vsl/`); o resto da página e o rodapé abrem 2 s antes do fim. Sem barra de avanço: uma linha de ouro percorre o contorno do vídeo no tempo dele. Quem já chegou ao fim abre a página inteira (localStorage `vsl-produtores-livre`); o vídeo continua de onde parou (`vsl-produtores-t`). Lógica em `src/app/produtores/Vsl.tsx`.

## Casting · página do DJ LUCCO (29/10/2026)
- Pedido do Humberto: landing page do artista para contratantes, a partir do presskit v6 (`D:\CLIENTES BRANDSQUADS\Royals Entretenimento\DJ LUCCO\Presskit`), como rota do site: **/artistas/lucco** (o próximo artista vira /artistas/<nome>).
- **Exceção de visual, decidida por ele:** página imersiva com a identidade do ARTISTA (a do presskit: café #120C08, champanhe #D9B98A, Cormorant Garamond + Space Grotesk), sem o menu, o rodapé e a barra de ingressos da Royals. A Royals assina no selo "apresenta" do topo e no rodapé (Royals, Royals Records, BrandSquad).
- Contato de contratação = **número da Royals** (escolha dele). O número ainda não foi passado: enquanto `WHATSAPP_BOOKING` (src/lib/site.ts) for null, o formulário copia a mensagem e abre o direct do Instagram da Royals. Publicada em 29/10/2026 sem o número, a pedido dele (o pedido vai pelo direct até o número chegar).
- Músicas: o SoundCloud dele tem 1 set (SET SUNRISE, 61 min) → player com o set (widget oficial do SoundCloud) + 5 trechos ao vivo tirados dos vídeos do Drive dele. Os trechos têm músicas de outros produtores tocadas no set (como nos vídeos que ele posta); avisado.
- Conteúdo só do presskit/cadastro. O que ele não respondeu fica genérico (camarim padrão) ou fora (os 3 nomes do line-up de 29.11). Sem preço ("Valores sob consulta").

## WhatsApp de booking da Royals (31/10/2026)
- **Atualizado 31/10/2026: número OFICIAL da Royals = (79) 98116-9231** (`5579981169231`). Substitui Renan/Ricardo em `WHATSAPP_BOOKING` e `BOOKING_CONTATOS` (agora um contato só, "Royals Entretenimento").
- (histórico) - Passado pelo Humberto: **Renan Correa (92) 98140-4577** (principal, o número de Manaus) e **Ricardo Garrido (47) 99687-7069**. `WHATSAPP_BOOKING` + `BOOKING_CONTATOS` em src/lib/site.ts. Os formulários "contratar" das páginas de artista abrem o WhatsApp do Renan com a mensagem pronta.
- Regra do Humberto: todo material de artista (cadastro, presskit, página, artes, vídeo) leva as **três marcas: Royals Entretenimento, Royals Records e BrandSquad**.

## Casting · página geral /artistas (03/11/2026)
- Porta de entrada do casting, no visual da marca-mãe (preto/ouro, Archivo), com cada artista numa "janela" na cor dele. Fica no menu do site ("Artistas").
- Conteúdo só dos dados de cada artista (`src/data/artistas`) e do release de imprensa da Royals Records (01/11). Artista novo = item a mais em `CASTING` (`src/data/casting.ts`) + o vídeo-case dele em `scripts/casting-midia.mjs`.
- O formulário é o mesmo `FormContratar`, com `escolheArtista` (as opções são os artistas).

## Casting · DJ BERTOLOSSI (30/10/2026)
- Segundo artista do casting: DJ e produtor de funk carioca, cria do Morro do Martins (São Gonçalo-RJ), "Hitmaker". Mesma estrutura do LUCCO: cadastro → presskit → /artistas/bertolossi → artes.
- Decisões do Humberto: mostrar o artista **como ele é** (sem esconder o catálogo); **a Royals agencia o Bertolossi só no Amazonas**; visual funk, favela, povão, com cor de cinema e copy do jeito que o povo fala (não o café/champanhe do LUCCO).
- 31/10: cadastro respondido pelo Marcos Paulo (produtor dele) + complemento do Humberto; presskit v2 aprovado (`D:\CLIENTES BRANDSQUADS\Royals Entretenimento\DJ BERTOLOSSI\Presskit`, texto com fonte de cada fato em `copy-v2.txt`). Contato no material = **só a Royals**.
- Copy: voz "produtor pra produtor" (a Royals falando com dono de casa, como num áudio de WhatsApp), cada frase com um fato. Proibido frase com cara de IA (antítese "não X, é Y", slogan sem fato, pergunta de anúncio). O que o cliente passa como contexto (ex.: aniversário sem atração, lotado) não vira texto. O pixo é a voz da rua em toda a hierarquia.
- /artistas/bertolossi (31/10): a versão viva do presskit v2. Player com as 4 faixas do SoundCloud escolhidas pelo Humberto (Sequência das Antigas 2, Audio Visual Set 2025, Sequência das Antigas 003, 10 Minutos 2026) + trechos ao vivo. Ensaio digital (IA, rosto conferido) identificado como "ensaio digital" na galeria.
- /cadastro-artista/bertolossi: o escritório dele confirma o que levantamos em fonte pública (Spotify, SoundCloud, matéria do O São Gonçalo) e manda os links de todas as plataformas e as fotos ao vivo (só há fotos de estúdio).
- 31/10: o Marcos Paulo (produtor dele) respondeu o cadastro. As respostas mostraram um defeito do FormularioArtista: opção com vírgula no texto ("Sim, todos oficiais") nunca acendia e cada clique somava a resposta de novo. Corrigido: as opções marcadas são separadas por " · ", nunca por vírgula. Regra: ao criar um cadastro novo, testar no navegador que cada opção acende e apaga antes de publicar.

## Topo sem evento à venda (15/11/2026)
- O Baile das Bruxas (Chefin, 13/11) passou e ainda não há a data de dezembro. Pedido do Humberto: no lugar do topo do Chefin, o topo dos artistas da Royals, em loop, um pouco do DJ LUCCO e um pouco do DJ BERTOLOSSI; na barra fixa do celular, temporariamente, "Nos encontramos novamente em dezembro".
- O topo e a barra voltam a ser do evento sozinhos quando o próximo evento com ingresso entrar em `eventos.ts`.
- No vídeo só entram trechos com o artista aparecendo de rosto (na praia aberta e na pista cheia do LUCCO o rosto fica escondido: fora). Nenhuma logo de marca de terceiros em destaque (o painel do sol do LUCCO tem a logo de uma cerveja: fora).

## Royals Tickets · venda pelo site com o Asaas (28/11/2026)
- **P1 resolvida:** o Humberto escolheu o **Asaas** (28/11). A conta hoje é de PESSOA FÍSICA e é compartilhada com outro sistema (webhook "DGFlow" para um Supabase): tudo nosso leva `externalReference` "RT-…" e o webhook ignora o resto. Ele vai trocar a conta para o CNPJ da Royals até terça (02/12); abrir a venda antes disso foi decisão dele. Enquanto for PF, a fatura e o comprovante do Asaas mostram o nome e o CPF do titular da conta.
- **Pedido dele, palavra por palavra:** "Vamos terminar a integração da ASAAS, a página de checkout, e o acompanhamento na aba financeira da Royals dentro do evento, na parte da ticketeira. No checkout, teremos a opção de reserva por 50% do valor. O valor do ingresso vai ser 50 reais. Reserva de mesa: para 4 pessoas + primeira sessão de narguilé inclusa, 350 reais. Cabem 400 pessoas na casa. Vamos fazer raiz/evento/checkout, pra ficar clean. E pode criar todos os webhooks que eu ajusto aqui. Vamos criar um hero próprio para computador e celular."
- **Varandinha na Nexus House** (R. Monsenhor Coutinho, 246 – Centro, Manaus): estreia domingo 06/12/2026 a partir das 17h, depois todo domingo. Sertanejo: Jyou Guerra e Ricardo Mendes (peso igual); After: DJ Deshawn e DJ Meireles. O site vende a edição de 06/12.
- **Produtos:** ingresso individual R$ 50 (1 pessoa) e mesa para 4 + 1ª sessão de narguilé R$ 350 (conta 4 na lotação). Lotação 400. **Sem taxa de serviço.** 50% vale para os DOIS produtos por padrão (flag `reserva50` por produto; perguntado se é só para mesa). O resto dos 50% é pago na entrada com o código do pedido.
- Limites técnicos por pedido (anti-compra em massa, Decreto 13.108/2026): 10 ingressos e 3 mesas; um pedido aguardando pagamento por CPF. Ajustáveis em `src/data/tickets.ts`. Venda aberta até o fim do dia do evento (Manaus).
- Cartão só à vista, na página do Asaas (com a marca da Royals Tickets, configurada pela coordenação em 28/11). Ingresso com QR é a fase 2; hoje vale o código do pedido (verificável) + documento com foto.
- E-mail de confirmação pela caixa contato@royalsentretenimento.com (Umbler SMTP), não pelo Brevo (lista de IPs).
- Pedido com nome começando por "TESTE" é marcado como teste e fica fora do Financeiro.
- No Financeiro de produção, a série Varandinha tem a edição 1 com data 06/11/2026 (provável digitação de 06/12). A venda liga sozinha quando existir uma edição da série com data 06/12/2026; senão, botão "Ligar a este evento" na aba Ingressos.

## Royals Tickets · portaria e setores (29/11/2026)
- QR + leitor na porta aprovados ("sim, vamos desenvolver isso, vai ficar massa"). Setores: o evento tem PISTA (ingresso R$ 50) e MESA (4 pessoas + narguilé, R$ 350): "saber se a pessoa é MESA ou PISTA… deixar isso mais claro". Preços e regras não mudaram.
- Portaria só online (decisão técnica: a garantia contra entrada dupla está no banco). Mesa entra por pessoa (1/4, 2/4…) ou "Entrar todos".

## Cortesias dos sócios · gerador de QR (12/12/2026)
- Pedido do Humberto (12/12, 21h36): "gerar um link que gera QR CODE de cortesia exclusivo, no nome do Renan e Ricardo, sem ser nominal, eles vão somente gerar a cortesia e o QR code e enviar para um contato no whatsapp". Para a Varandinha 13/12.
- Decisão do dono: teto de **100 cortesias para o Renan e 100 para o Ricardo, por evento**, configurável no painel.
- A cortesia gerada sai como "Cortesia <sócio>", vale 1 pessoa no setor dos convidados, é creditada ao sócio (quadro Cortesias do Financeiro) e nunca é venda, receita ou comissão. "Para quem" é só anotação do sócio.
- QR de verdade só nasce pela aplicação em produção (segredo da Vercel). Nada de script gerando cortesia contra produção.

## Programa de promoters · ROYALS CLUB · sistema, fase 1 (01/12/2026)
- Pedido do Humberto (Telegram 6406) e decisões 6417–6423 (memória `project_royals_programa_promoters`): 2 papéis (recrutador e influencer), só 2 níveis; link exclusivo rastreado (vale o ÚLTIMO link, 7 dias); valores POR EVENTO e por produto; o extra do recrutador sobre a equipe é PAGO POR CIMA pela Royals (R$ ou %, as duas opções no cadastro); ganha só por ingresso pago (reembolso cancela); lotes por data e/ou quantidade ("o que vier primeiro"); combo só informativo, com o "combo retirado no QR" pronto para ligar; cada evento tem a própria estrutura de venda (setores com nome livre: Pista, Front, Backstage, Camarote…).
- Correção do Humberto (01/12): o SETOR DOS CONVIDADOS free +2 é definido POR EVENTO (vale para todos os promoters daquele evento), não por influencer.
- Fase 1 entregue na branch `promoters-fase1` (não publicada): /painel com menu (o Financeiro foi para /painel/financeiro), eventos pelo painel, comissão por produto (só cadastro), gestão de promoters com convite, link `?p=` gravando promoter e recrutador no pedido. A Varandinha foi copiada para o banco com os mesmos ids, preços e setores (migration 0007).
- Fora da fase 1: painéis do promoter, ranking, fechamento de comissão, aba Promoters do Financeiro, lista free +2, bônus e a página pública /promoters.
- Regras confirmadas no E2E (01/12): lote que fechou por quantidade não reabre; cartão só a partir de R$ 5,00 (Asaas); na portaria, ingresso só vale no dia do evento (e na madrugada seguinte).
- Nada inventado: nenhum evento, preço ou comissão real foi cadastrado; os valores de comissão ficam vazios até o admin preencher.

## Programa de promoters · ROYALS CLUB · sistema, fase 2 (01/12/2026)
- Escopo pedido: login do promoter (o mesmo login abre o painel de influencer ou de recrutador), painéis das telas 04–06 do storyboard, link de convite do recrutador, lista FREE +2 com aprovação e e-mail com QR, aviso de reembolso. Fora: aba Promoters do Financeiro, fechamento/pagamento de comissões, bônus/mural e a página pública /promoters.
- Regras aplicadas (CONCEITO FECHADO, 6423): comissão só sobre pedido PAGO; reserva de 50% conta cheia quando paga; reembolsado, cancelado e contestado (chargeback) saem da conta; ranking e posição da equipe pelo VALOR vendido (R$); o extra do recrutador é por cima; o recrutador também traz influencers pelo próprio link (entram direto na equipe, ativos) e o admin vê a origem e pode pausar/desligar; o setor dos convidados free é do EVENTO.
- Decisões técnicas que o Humberto deve saber:
  - A comissão é calculada com os valores ATUAIS do cadastro do produto. Mudar a comissão no meio da venda muda o "a receber" de todo o evento (o fechamento com valores congelados é da fase 3).
  - Contestação no cartão (chargeback) tira a venda da comissão e avisa o promoter, como o reembolso.
  - O convidado free NÃO ocupa a lotação de venda (não tira ingresso do checkout). Na portaria ele conta no placar de quem é esperado. Se a Royals quiser que o convidado ocupe lugar do setor, é uma mudança pequena.
  - Limite de convidados por promoter é por evento (padrão 2; 0 fecha a lista). Horário limite da lista ainda não existe (ficou com eles).
  - "Esqueci a senha" depende do e-mail do cadastro e do SMTP ligado (`TICKETS_EMAIL=1`). Sem e-mail no cadastro, a pessoa pede um novo convite à Royals.
  - O promoter vê a posição da equipe entre as equipes, sem os números das outras; o influencer vê a posição dele na equipe e quanto falta (R$) para quem está logo acima.

## Programa de promoters · ROYALS CLUB · sistema, fase 3 (01/12/2026)
- Escopo pedido: comissão congelada no pedido (com backfill dos antigos), aba Promoters no Financeiro de cada evento (tela 10 do storyboard), fechamento das comissões (lança UM custo no evento) e registro do pagamento. Fora: bônus e mural (fase 4) e a página pública /promoters (fase 5).
- Regras aplicadas: conta só pedido PAGO; reserva de 50% conta cheia quando paga; reembolsado, contestado, cancelado, aguardando, teste e convidado free ficam fora (a aba diz quantos de cada). Ranking e top 3 pelo VALOR (R$). Fechar só a partir do dia seguinte à data do evento. Depois de fechado, nada recalcula: reembolso, contestação ou pagamento atrasado viram alerta "ajustar R$ Y" para o admin resolver. Reabrir pede confirmação e só vale sem pagamento marcado e com a edição aberta no Financeiro. Pagamento = só registro (data + comprovante opcional), sem Pix automático.
- Decisões técnicas que o Humberto deve saber:
  - "Receita via promoters" = o que entrou (online + saldo da porta já recebido); "Vendido" = valor cheio dos pedidos. "Custo por venda" = comissões ÷ itens vendidos.
  - O custo "Comissões de promoters" entra "a pagar" e vira "pago" sozinho quando todos recebem; não é editável à mão (para mudar, reabrir na aba Promoters).
  - Com as comissões fechadas, "Desligar" a venda da edição (aba Ingressos) fica bloqueado: o custo está nela.
  - O promoter vê "Fechado: R$ X" com "pago em dd/mm" ou "aguardando pagamento" (só o dele). No evento fechado o painel dele não mostra mais "quanto ganho" (a regra de hoje pode não ser a das vendas dele).
  - Pagamento fica registrado mesmo com a edição já fechada com os sócios (só o status; o valor do custo não muda).

## Programa de promoters · ROYALS CLUB · sistema, fases 4 e 5 (01/12/2026)
- Escopo pedido: fase 4 = bônus e mural (telas 07 e 11 do storyboard); fase 5 = página pública /promoters (tela 01) com o "Quero ser promoter".
- **Critério oficial do bônus:** VALOR VENDIDO (R$, valor cheio do pedido) em pedidos PAGOS e não reembolsados, com a hora do PAGAMENTO dentro do período do desafio e no evento dele (ou em todos os eventos, se o desafio for "só o período"). Teste e convidado free não contam (mesmos filtros do ranking e da comissão). Equipe = recrutador + influencers dele, pelo recrutador gravado no pedido.
- **Quem ganha** (caixas combináveis, prêmio em texto livre + valor em dinheiro opcional): recrutador da equipe que mais vender; influencer top 1 da equipe campeã; top 1 geral (qualquer promoter, pelo próprio link; quem não tem equipe também entra); meta da equipe em R$ (toda equipe que bater ganha; o prêmio fica com o recrutador).
- **Empate:** fica na frente quem chegou primeiro ao valor (a última venda que completou o total foi paga antes). A tela mostra o texto do desempate com os horários.
- **Encerramento:** no fim do prazo o desafio encerra SOZINHO (sem cron: quem abre o mural ou o admin do bônus dispara) com as vendas até o prazo; o botão "Encerrar" encerra antes, com as vendas até aquele momento. Encerrado = placar e vencedores congelados (venda paga ou reembolso depois não mudam). Rascunho é editável; publicado não (para mudar, cancelar e criar outro). Cancelar tira do mural e não aponta vencedor.
- **Prêmio entregue:** o admin marca por vencedor. Prêmio com valor em dinheiro pode ir para o Financeiro ("Lançar no Financeiro"): UM custo automático e não editável, na edição ligada ao evento do desafio; desafio "só o período" vai para o caixa da Royals. Desfazer a entrega tira o custo (se a edição estiver aberta).
- **Mural** (aba Bônus do painel do promoter, para todos): desafios no ar e agendados, prêmios, prazo, placar das equipes (posição + valor vendido), top 1 de cada equipe, top 1 geral, a equipe dele destacada e o histórico com os vencedores. Só nomes abreviados ("Léo C."); nunca comissão, contato ou nome completo.
- **Página /promoters:** hero com o cartão Royals Club (a arte de lançamento v2 tem os logos dos parceiros do clube de descontos, sem contrato: NÃO usada); como funciona, os 2 papéis, benefícios (free + 2 com aprovação, comissão definida por evento SEM valor escrito, bônus da equipe campeã, "clube de descontos em breve" sem marca), regras decididas (só pedido pago; reembolso sai e o promoter é avisado; último link, 7 dias; pagamento depois do evento; ranking e bônus pelo valor vendido; a Royals aprova cadastros e convidados). OG exclusiva e canonical `https://royalsentretenimento.com/promoters`.
- **Cadastro:** nome, WhatsApp, e-mail, Instagram (opcional), cidade, "influencer ou recrutador" e aceite da política (LGPD, data gravada). Vira um PEDIDO na gestão (aba "Pedidos de cadastro"); ninguém entra sozinho. Aprovar = escolhe papel, código do link e equipe → cria o promoter com o link de convite (mandar pelo WhatsApp); recusar fica registrado. A política de privacidade ganhou a seção do programa.

## Financeiro · bar consignado (03/12/2026)
- Pedido (Telegram 6973/6975/6980): aba do bar em cada evento com custo da tabela do fornecedor e nosso preço → potencial; pedido da Royals ao fornecedor em papel timbrado com assinatura validada; conferência da entrega (pedido → entregue → devolvido) com quem conferiu, data/hora e foto da nota; perda/quebra/cortesia em linha separada; fechamento do bar entrando no fechamento do evento com a mesma divisão dos sócios. Storyboard v1 aprovado em 03/12.
- Respostas do Humberto (Telegram 7242/7244): tabela do fornecedor em **PDF e CSV** (digitar continua); assina pela Royals **Ricardo Garrido** (código no e-mail **contato@royalsentretenimento.com**, configurável) e o **fornecedor confirma** pelo link com código no e-mail dele; **quem confere** entrega/devolução = sócio da Royals (Humberto, Ricardo, Renan), escolhido na tela e registrado; **perda/quebra/cortesia é custo** pago ao fornecedor e nunca vira receita.
- O documento não traz prazo de pagamento nem multa (nada inventado): só as regras da consignação que ele definiu.

## Financeiro Royals (25–26/11/2026)
- Pedido: financeiro digital da Royals (caixa da produtora) e de cada evento, com sócios investidores diferentes por evento; convite do sócio por link com OG do evento; acompanhamento em tempo real; comprovante opcional em cada lançamento; responsivo de verdade no celular e no computador.
- Decisões do Humberto (26/11): divisão do lucro pela **% combinada** com cada sócio; **só a Royals lança**; **ele escolhe quais comprovantes** o sócio vê; a Royals cobra **taxa de produção, mas opcional** por evento; rota **/financeiro** já com admin.
- Storyboard aprovado: `D:\CLIENTES BRANDSQUADS\Royals Entretenimento\Financeiro Royals\storyboard\`.
