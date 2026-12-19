# Auditoria — documentação × código (18/12/2026)

Referência: todos os `.md` + bom senso de game design. Lidos: polimento, profundidade, profundidade2, cidade2, poder, politics, metropole, batalha, mp, mp-server, main (save/load), lib.rs. Não lidos a fundo: combat, world, ui, oficina, regional.

## FUROS.md — status real

**Feito:** 4, 6, 10, 11, 12, 14, 15, 16, 17 (o FUROS diz que falta, mas existe em `poder.js`), 21, 22, 24, 28, 29, 30, 35, 36, 37, 38, 40, 42, 44, 45, 46, 47, 49, 50, 53, 54, 58.

**Raso (existe, mas não cumpre a decisão):**

| # | Decisão | O que o código faz |
|---|---|---|
| 2/52 | Batalha tática regional | Luta num canto do mapa da própria cidade (`batalha.js`) |
| 3 | Transporte físico | Carregadores tiravam do estoque global, sem viagem (`polimento.js`) |
| 5 | Carros consomem combustível | Venda de diesel ao setor privado (`metropole.js`) |
| 7 | Mercado privado compra material | Estado recebia 90% do preço sem ninguém pagar: dinheiro do nada (`polimento.js`) |
| 9 | Parques absorvem poluição | Só a célula central e 4 vizinhas (`metropole.js`) |
| 13 | Mortes por classe | A elite nunca morria; contava mortos inexistentes (`metropole.js`) |
| 32 | Obra com despejo temporário | `G.evicted` era somado e nunca lido (`profundidade.js`) |
| 51 | Polícia combate gangues | 2 policiais do nada por delegacia, sem custo nem limite (`profundidade2.js`) |

**Revisto após conferir:** 33 e 55 estão corretos. A alfândega só pode ficar a até 8 tiles da borda (`world.js:384`); a viagem da caravana é fora do mapa (abstrata por natureza), e a carga entra fisicamente pela alfândega.

**Ausente (o FUROS admite):** 18 memória do eleitor, 19 golpe por pontos-chave, 20 negociar exigências, 26 epílogo/pontuação, 27 capítulos, 34 oferta e procura, 57 ano mais longo.

**Não verificado a fundo:** 1, 23, 31, 41, 43, 59.

## Mal implementado (transversal)

1. **Golpe por atalho de texto:** `politicsDay` chamava `gameOver` e um gancho em `poder.js` comparava o texto da mensagem para virar golpe jogável. Durante outra crise (`G.coup` ativo), o jogo acabava na hora.
2. **~75 funções reescritas em cadeia por outros módulos** (`truckSpeed` e `transferNode` 3×; `earthquake`, `setLaw`, `loadFromString`, `tryPlace`, `demolish` 2×). A ordem dos `<script>` decide o comportamento.
3. **`G.testFast` desliga sistemas inteiros nos testes:** epidemias, ruínas, derrotas, desastres e drama político ficam sem teste.
4. **Código morto com comentário enganoso:** `gangPressure()` nunca é chamado; `G._regimeOk` nunca é ligado.
5. **Textos que prometem o que não existe:** a revolução diz "negocie"; na enchente, os "desabrigados" continuam em casa.
6. **Docs e versão contraditórios:** o `CONTEXTO_IA.md` (0.75, "sem multiplayer", "não é git") estava velho; o relato enviava a versão 0.29.
7. **Inglês só na interface:** `i18n.js` traduz cerca de 60 rótulos; logs, eventos e ajuda continuam em português.

## Auditoria de código (mesmo dia)

1. **PvP:** comandos do mesmo tick eram aplicados em ordem diferente em cada cliente (dessincronia).
2. **PvP:** comandos do jogador 2 usavam a cidade do jogador 1 (ogiva, tesouro, privatizar sem conferir o dono).
3. **PvP:** o adversário podia falsificar `owner` e comandar as tropas do outro.
4. **Load com falha** deixava o jogo meio carregado.
5. **Relay:** mensagens de até 64 MB por conexão (custo de memória).
6. **Lista de saves** gravada antes dos dados.
7. **"Partida em pausa"** no PvP não pausava.
8. **Mod ativo** aplicado duas vezes no desktop.
9. **Testes fora do repositório** (`../_tests`).
10. **`tools/data.legacy.js`** morto.

## Ordem de correção escolhida

1. Golpe duplo · 2. Dinheiro do nada no mercado privado · 3. Mortes por classe e despejo · 4. Docs e versão · 5. Furos rasos 3, 33, 51 e 55.

## Correções aplicadas (18/12/2026)

| # | O que mudou | Arquivo | Teste |
|---|---|---|---|
| 1 | `politicsDay` chama `startCoup` direto; o gancho por texto foi removido | `politics.js`, `poder.js` | `test_poder`: conspiração acumulada vira golpe jogável |
| 2 | A obra privada paga com o caixa das empresas das zonas (rateio); sem caixa, não cria dinheiro | `polimento.js` | `test_polimento`: sem caixa = sem dinheiro; caixa → Estado |
| 3a | `killPop`: a elite também morre; devolve só os mortos reais | `metropole.js` | `test_metropole` (3 casos) |
| 3b | Despejo: a obra já tira a capacidade de moradia (os moradores voltam ao fim); `G.evicted` morto foi removido | `profundidade.js` | — |
| 4 | `CONTEXTO_IA.md` apagado (parado na 0.21–0.75 e contraditório); README aponta para ARQUITETURA e AUDITORIA; relato envia 0.36; FUROS deixa de listar o 17 como pendente | docs, `relato.js` | — |
| 5a | Carregadores só levam o que está fisicamente no armazém, depósito ou Palácio mais próximo que tenha o material | `polimento.js` | `test_polimento`: sem estoque perto, não teleporta |
| 5b | Polícia: só delegacias a até ~1,3 km respondem; 1–2 esquadrões conforme a equipe; não repete enquanto os policiais ainda estão na rua | `profundidade2.js` | `test_07` |

**Efeito no jogo:** obras leves longe de um armazém abastecido agora dependem de caminhão. Antes, os carregadores tiravam do estoque da cidade inteira.

## População e classes unificadas (18/12/2026)

**Antes:**
- **Nascimentos em dobro:** `world.js` fazia 0,12%/dia (metade ia para `P.youth`, fora da população) e `demoDay` fazia outro tanto.
- **Gente sumindo e brotando:**
  - A "aposentadoria" apagava 0,12%/dia.
  - Os dependentes eram 42% de gente fantasma.
  - Deserção, desmobilização e reabilitação de veteranos somavam pessoas que já estavam nos commoners.
  - Os desamparados que "cresciam" viravam gente nova.
- **Mortes:** muitas mexiam direto em `commoners`, sem estatística. A elite nunca morria.

**Agora — uma regra só:**
- **Estoques:** os moradores são `commoners + engineers + scientists + elite` (`totalPop`), de todas as idades.
- **Idades:** só em `G.demo`. Em `demoDay` ficam os únicos nascimentos (com condição de comida), o envelhecimento e as mortes naturais.
- **Subgrupos** (soldados, veteranos, feridos, desamparados) moram dentro dos commoners e nunca somam gente.
- **Derivados:** dependentes = (crianças + idosos) × moradores. Operários = commoners × `demo.a` − militares − comerciantes.
- **Saídas:** `killPop(n)` (morte, entra na estatística) e `removePop(n)` (partida). As duas repartem entre as classes.
- **Save 18:** `youth` antigo → commoners.

**Teste:** `test_censo` (população conservada em deserção, reabilitação e desamparados; dependentes; migração).

**Balanço:** nos primeiros 20 dias, a simulação passiva de 80 dias cresce igual à anterior (1.406 × 1.396 no dia 10).

**Ainda separado:** a população do jogador 2 no PvP (`sistemas04.js`, `G.p1`) tem os nascimentos próprios.

## Crescimento até 100 mil (19/12/2026)

**Diagnóstico** (bot jogador, campanha e Povoado, mesma semente):
- **Teto estrutural:** a imigração era só ~0,2% da população por dia. Sair de 1.330 para 100 mil levaria ~2.000 dias de jogo (~100 h reais).
- **Ovo e galinha:** a demanda residencial nascia só dos sem-teto; vaga de emprego não puxava moradia.
- **Doença:** mortes por doença de até 0,6%/dia matavam a moral. A campanha começa com 40–60% de água e 13–20% de saúde.

**Mudanças:**
- **Imigração** = a porcentagem de antes + 20%/dia das vagas casadas (moradia livre com emprego), × atratividade (`world.js`, `jobVacancies`, `famPerJob`).
- **Demanda residencial** recebe as vagas de emprego sem moradia (modelo RCI, `zoning.js`).
- **Doença:** ~0,1%/dia com cobertura pela metade; ~0,3%/dia no colapso.
- **Tráfego:** no máximo 8 rotas novas por hora (o resto vem do cache). Cidade de 100 mil: de 4,4 para 2,75 ms por passo; `trafficHour` de 145 para 49 ms por hora.

**Resultado:**
- **Povoado:** sobrevive 200 dias, chega a 619 habitantes (pico 641). Antes morria no dia 83, com pico de 212.
- **Campanha:** ainda cai no dia 70, mas por defesa (o Palácio é destruído) e por carvão no inverno. Esses ficam para as próximas etapas.

**Pendente de desempenho a 100 mil:** picos de 100–270 ms (`commuteAllocate` ~65 ms/h; `moradores_dia` ~470 ms/dia).

## Defesa viável (19/12/2026)

**Diagnóstico** (cerco simulado, força máxima s=2,2, cidade inicial da campanha, sem ordens do jogador):
- A guarnição nunca reagia: na postura padrão a unidade só atirava no que já estava no alcance. 1 T-72 + 1 quadrúpede + 1 pelotão destruíam o Palácio = fim de jogo.
- Nas partidas do bot, as incursões eram todas repelidas; a campanha cai por moral 0 (motins e revolução), carvão no inverno e mortes.

**Mudança:** defesa de zona (`combat.js`, `GUARD_R = 35`): unidade ociosa, fora de "segurar fogo", vai ao encontro de invasores avistados a até 35 tiles do seu posto e volta depois.

**Resultado sem torres:** nenhuma facção termina o jogo. Krivoy deixa o Palácio em 91%; bandos, tribos, Rio Negro, comuna e Hanse são repelidos; a PMC fica contida.

## Menu e HUD (19/12/2026)

- **Bug:** havia dois tutoriais com o mesmo contador `G.tutStep`. A lista por dia (`TUT04`, `sistemas04.js`) avançava sozinha e fazia o tutorial central pular passos. Ela foi removida.
- **Menu:** o cenário aparece ao fundo e o HUD e os avisos da partida ficam escondidos (`body.menu-open`). Ganhou layout lateral e a versão no rodapé; "Continuar" sem save some; o botão de feedback ficou no mesmo estilo dos outros.
- **HUD:** o título do jogo sai da barra (fica só no menu). Abaixo de 1800 px, os indicadores mostram só ícone e valor (o rótulo fica na dica), sem barra de rolagem. O tutorial fica abaixo da barra de recursos e o painel de objetivos para acima das Camadas.

## Fechamento da 0.37 (19/12/2026)

Itens da revisão pré-lançamento:

- **Tráfego determinístico:** as rotas ficam no par O-D, não no cache de `roadPath` que os moradores visuais enchem. Os caches de tráfego não vão mais ao save. Teste em `test_metropole`.
- **Defesa de zona:**
  - artilharia (tiro indireto) não sai do lugar;
  - no PvP, fora da trégua, reage também ao exército rival;
  - o texto da postura "defensiva" explica o raio.
  - Testes em `test_defesa`.
- **Campanha morria no 1º inverno (dia 70–80).** Três causas:
  1. A mina herdada estava na borda da jazida (10% sobre carvão → 46% do nominal). O `place` dos cenários agora escolhe o lugar com mais jazida.
  2. Explosões rompiam a tubulação para sempre (só uma linha no log). Agora a manutenção religa no dia seguinte, longe de inimigos, inclusive sob prédios construídos depois.
  3. A cobertura de calor é de ~45% porque o bot não estende canos. É limitação do bot; o jogador estende.
  - Resultado: o bot passa o 1º inverno e volta a crescer (1.400 hab. no dia 130). O 2º inverno ainda dói, pela cobertura de calor.
- **Desempenho a 100 mil:** busca de loja/escola uma vez por moradia (não por morador), e `secretFx` uma vez por dia.
- **Testes no repositório:** `tests/` + `node tests/run_all.js`. Os 31 passam.
- **Interface:**
  - conferida em 1366×768, 1600×900 e 1920×1080;
  - barra de indicadores com `safe center`, sem cortar o 1º indicador;
  - modal de Novo jogo e painel MP funcionam com o menu novo.

**Achado, não corrigido** (entra na etapa de cenários): o `place` dos cenários não sai do laço externo ao achar lugar. Cada prédio inicial vai para o último anel livre do raio, não para o mais próximo do ponto planejado.

**Validação de escala:** cidade sintética de 50 mil por 12 dias, sem erros nem NaN. Nenhuma partida real passou de ~1.600 habitantes.
- **Mais duas causas da queda da campanha:**
  - Uma incursão com unidade sem rota nunca terminava (uma unidade parada a 14 tiles da cidade). Agora a incursão recua após 4 dias.
  - O botão Reparar subia a condição mas não tirava a marca de "quebrado". A termelétrica ficava desligada o inverno todo esperando peças. Corrigido no botão e na rotina diária.
- **Resultado final no bot:** a campanha passa os 200 dias (dois invernos) e o Povoado tem pico de 951.
