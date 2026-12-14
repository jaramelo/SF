# SOBERANIA DE FERRO — Documento de Contexto Completo

> Texto para dar contexto a outro ambiente de IA. Descreve o jogo, o estado atual, a arquitetura, os sistemas, as convenções e o que ainda falta. Escrito em 27/11/2026.

---

## 1. Identidade

**Nome:** Soberania de Ferro — A Era das Cidades-Estado
**Gênero:** city-builder pós-colapso + RTS tático + oficina de veículos blindados, single-player, sem multiplayer.
**Plataforma:** desktop Windows (Tauri 2 + Rust + WebView2). Também roda no navegador para desenvolvimento.
**Idioma:** todo o jogo, textos, logs, UI e documentação em **português do Brasil**.
**Pitch:** após o colapso, uma cidade-estado industrial precisa sobreviver ao inverno, produzir aço, reconstruir moradia, administrar facções e blocos de poder, e defender-se de saqueadores e exércitos vizinhos com uma oficina própria de blindados.
**Referências declaradas:** Workers & Resources: Soviet Republic, Citystate, RimWorld, Armored Core.
**Tom visual:** “realismo documental sujo” — concreto, ferrugem, neve, fumaça, iluminação industrial, UI densa de terminal estatal. Arte 2.5D procedural (sem assets externos obrigatórios).
**Princípio de design:** simulação hardcore, sandbox + campanha, consequências emergentes, sem fantasia e sem multiplayer.

---

## 2. Estado atual (versão jogável 0.75 — cidade, trilha sonora em faixas e resposta visual/de combate; ver NOVIDADES.md, RUMO.md e FUROS.md)

- Versão jogável fechada, com campanha e modo livre “Cidade do zero”.
- **Executável:** `D:\P2P-Project\goblink\jogos\soberania-de-ferro\release\SoberaniaDeFerro\SoberaniaDeFerro.exe` (7,8 MB, build de 29/11/2026).
- Pasta de distribuição: `release\SoberaniaDeFerro\` com `SoberaniaDeFerro.exe`, `LEIA-ME.txt`, `NOVIDADES.txt`, `mods\` e `saves\`.
- **18 suítes de teste** passam: arch, rail, region, politics, research, native, streets, zoning, agents, services, economy, comando, metropole, poder, polimento, bloco_c, 07, cidade (e o `sim_bot`).
- Testado no navegador: WebGL ligado, zero erros de console, save/load com ida e volta idêntica, save compactado em ~265 KB.
- Não é repositório git; nada foi commitado.
- O jogo abre com a tela **“Novo jogo”**, oferecendo campanha ou cidade do zero.

---

## 3. Como rodar, testar e construir

### Executar o jogo
```
D:\P2P-Project\goblink\jogos\soberania-de-ferro\release\SoberaniaDeFerro\SoberaniaDeFerro.exe
```

### Rodar no navegador (desenvolvimento)
```
cd D:\P2P-Project\goblink\jogos\soberania-de-ferro
python -m http.server 8791 --bind 127.0.0.1
```
Abrir `http://127.0.0.1:8791/index.html`. Evitar a porta 8765 se houver outro projeto usando.

### Recompilar dados (obrigatório após editar `data/*.json`)
```
node tools/build-data.js
```
Gera `js/data.bundle.js` (29 tabelas) e copia o frontend para `desktop/dist`.

### Recompilar o executável
```
node tools/build-desktop.js
```
Faz `build-data`, `cargo build --release` em `desktop/src-tauri` e copia o exe para `release/SoberaniaDeFerro/`. O primeiro build leva ~17 min; os seguintes ~1 min (neste ambiente chegou a 5 min). Se o disco C: estiver cheio, o linker falha com `LNK1108`; redirecionar `TEMP`/`TMP` para o D: resolve.

### Testes
Pasta: `D:\P2P-Project\goblink\jogos\_tests\`
```
node test_arch.js ..\soberania-de-ferro
node test_rail.js ..\soberania-de-ferro
node test_region.js ..\soberania-de-ferro
node test_politics.js ..\soberania-de-ferro
node test_research.js ..\soberania-de-ferro
node test_native.js ..\soberania-de-ferro
node test_streets.js ..\soberania-de-ferro
node test_zoning.js ..\soberania-de-ferro
node test_agents.js ..\soberania-de-ferro
node test_services.js ..\soberania-de-ferro
node test_economy.js ..\soberania-de-ferro
node test_comando.js ..\soberania-de-ferro
node test_metropole.js ..\soberania-de-ferro
node test_poder.js ..\soberania-de-ferro
node test_polimento.js ..\soberania-de-ferro
node test_bloco_c.js ..\soberania-de-ferro
node test_07.js ..\soberania-de-ferro
node test_cidade.js ..\soberania-de-ferro
```
Ferramentas auxiliares: `sim_bot.js` (jogo passivo por N dias), `bal_start.js` (equilíbrio por cenário), `dbg_time.js`, `dbg_raid.js`, `prof_scale.js`.

Os testes carregam os módulos via `vm` com uma lista explícita e ordenada de arquivos. **Ao criar um módulo novo, incluí-lo na lista de todos os testes.** A ordem usada é: `data.bundle.js`, `data.js`, `core.js`, `engineering.js`, `world.js`, `combat.js`, `logistics.js`, `transport.js`, `networks.js`, `needs.js`, `rail.js`, `regional.js`, `politics.js`, `research.js`, `streets.js`, `zoning.js`, `agents.js`, `services.js`, `economy.js`, `urbanwar.js`, `metropole.js`, `terreno.js` (0.11), `classes.js` (0.13), `pops.js` (0.18, depois de `profundidade.js`), `ferramentas2.js` (0.10), `menu.js` (0.12, só UI), `markers.js`/`tutorial.js` (0.14, só UI), `poder.js`, `polimento.js`, `batalha.js`, `angulo.js`, `profundidade.js`, `profundidade2.js`, `cidade2.js`. (`test_cidade.js` lê a lista do `test_07.js` e o corpo de `test_cidade.body.js`.)

---

## 4. Cenários iniciais

### 4.1 Campanha — “O Inverno de Karaganda”
- 60 dias até o inverno de −30 °C.
- População inicial: **1.330**.
- Cidade inicial espalhada: centro cívico, microrrayon a leste, zona industrial a oeste junto à mina de carvão, fazendas ao sul, ligados por avenidas.
- Estoque inicial: comida, carvão, minério, concreto, aço, diesel, explosivos, munição, eletrônicos, remédios.
- Frota inicial de caminhões e uma linha de ônibus (bairro operário ↔ mina).
- Objetivos:
  1. Sobreviver ao primeiro inverno (chegar ao Dia 81) com ≥ 1.000 habitantes.
  2. Reativar o alto-forno: produzir 150 t de aço.
  3. Projetar e fabricar um blindado na Oficina Estadual.
  4. Repelir 3 ataques à Cidade-Estado.
- Ao completar todos, o jogo continua em sandbox.

### 4.2 Cidade do zero (modo livre)
- Mapa aberto de 8 × 8 km com apenas: Palácio, escritório de obras, distribuição, armazém, pátio, silo, tanque, dois geradores a diesel, subestação e um acampamento de favelas.
- **320 colonos**, dinheiro e materiais de fundação, **35 dias de trégua** antes dos saqueadores.
- Sem objetivos de campanha; no lugar deles, marcos:
  - moradia para 500 pessoas;
  - 1.000 habitantes;
  - ligar uma termelétrica;
  - 5.000 habitantes;
  - 20.000 habitantes;
  - 50.000 habitantes.
- É o modo para testar planejamento urbano e crescimento sem o relógio do inverno.

---

## 5. Escala, tempo e simulação

### Escala real
- **1 tile = 16 m** (`TILE_M = 16`).
- Mapa **500 × 500 tiles = 8 × 8 km** (`MAP_W = MAP_H = 500`).
- Grade fina de **8 m** (`FINE = 2`) para ruas e detalhes.
- Prédios com dimensões reais em metros (`buildings.json`, campo `"m": [largura, profundidade]`); `w/h` derivados em tiles.
- Exemplos: bloco Khrushchyovka 64 × 16 m; fazenda 200 × 144 m.
- Alcances de serviço definidos em km/metros e convertidos com `RANGE_SCALE = 0.24`.
- Velocidades táticas convertidas de km/h com `SPEED_SCALE = 0.7`.
- Relevo (`G.height`), rio largo + lago, cinturão de lavouras (`T.FIELD`), aldeias decorativas (`G.decor`), jazidas distantes e ruínas.

### Tempo (correção recente)
- **1 dia de jogo = 180 s reais a 1x** (`DAY_SEC = 180`). Antes eram 14 s.
- 20 dias por estação (`SEASON_DAYS = 20`), ano de 80 dias.
- 1 hora de jogo = 7,5 s reais a 1x. A noite (18h–7h) dura ~98 s reais.
- Velocidades: 1x, 2x, 4x e 8x (teclas 1/2/3/4).
- **Tempo tático automático** (`TACTICAL_DILATION = 15`): quando há ataque no mapa (`G.raids` com `spawned && !done`) **ou** alguma unidade com alvo/deslocamento, o relógio do mundo desacelera 15× e a velocidade efetiva é limitada a 1x. Um aviso “tempo tático ×15” aparece na barra superior.
  - Motivo: as unidades se movem em tempo real (tiles/s), mas o relógio é comprimido. Sem isso, 500 m a pé custavam dias de jogo.
  - Resultado medido: 500 m a pé = ~1h15 de jogo; um ataque completo de teste = ~5h de jogo em 9,5 min reais.
- Caminhões, trens, pedestres e viaturas continuam se movendo em tempo real; o que muda é o relógio do mundo.
- `G.testFast = true` (somente testes) usa dia de 12 s e desliga a dilatação; `G.daySec` pode sobrepor `DAY_SEC` em simulações de equilíbrio.

### Loop de simulação
- `simTick(dt)` avança `G.time` em dias, acumula horas e dispara as fases `hour` e `day`.
- `runSystems('frame', dt)` roda os sistemas de movimento/combate a cada passo.
- `SYSTEMS` é um registro ordenado por `phase` (`frame`, `hour`, `day`) e `order`; cada sistema guarda seu tempo médio em `ms`.
- O passo máximo de frame é 0,05 s; velocidades maiores subdividem o passo.

---

## 6. Controles principais

- **WASD/setas:** mover câmera.
- **Roda do mouse / + / −:** zoom (do mapa inteiro até a rua).
- **Home:** centralizar no Palácio.
- **Shift:** rolar mais rápido; mouse na borda da tela também rola.
- **Espaço:** pausa.
- **1 / 2 / 3 / 4:** velocidade 1x / 2x / 4x / 8x.
- **F1:** ajuda.
- **Botão esquerdo:** selecionar / arrastar caixa.
- **Botão direito:** mover unidade; em inimigo, atacar; **Ctrl + direito:** avançar atacando.
- **C:** comando direto; **F:** fumaça; **V:** modo silencioso; **J:** jammer; **H:** parar; **Esc:** cancelar.
- **R:** gira o prédio durante a colocação; fora da colocação, abre o **Mapa Regional**.
- **X:** curvas de rua; **B:** modo planta (obras só no papel); **E:** orçamento; **L:** segurança e serviços; **Y:** moradores; **U:** pesquisa; **K:** gabinete; **G:** governo; **O:** oficina; **M:** militar; **T:** comércio; **P:** sociologia.

---

## 7. Sistemas de cidade

### 7.1 Terreno e ruas
- Terreno desenhado por **shader WebGL2** (texturas R8 de tipo e altura), com rio, lago, colinas, campos, floresta, neve e estações.
- Ruas **vetoriais** com 5 tipos (trilha/estrada vicinal, rua, avenida, rodovia, etc.), larguras reais, curvas, esquinas automáticas, calçadas, faixas de pedestre, postes que iluminam à noite, pontes e túneis.
- Ferramentas: rua reta, rua em curva (X), grade de quadras, upgrade de tipo, demolição por área, modo planta.
- Zoneamento pintado (residencial, comércio, indústria etc.), distritos e demanda.
- Prédios crescem nas zonas, evoluem e decaem; autoconstrução em lotes com acesso viário.
- Rotação de prédio com R.
- **Encaixe à testada:** perto de uma via (até ~25° da horizontal/vertical) o prédio encosta na calçada, vira a fachada para a rua e fecha a fachada com o vizinho se a folga for pequena (`streetSnap` em `citytools.js`). **Ctrl** coloca livre. Os lotes que crescem por zona também viram a frente para a via e avançam até a calçada (`frontToRoad`/`slideToFront` em `zoning.js`).
- Microrrayon existe no cenário inicial, mas **ainda não há ferramenta pronta de microrrayon** (roadmap).

### 7.2 Prédios e construção
- **156 tipos de prédio** em `data/buildings.json` (0.9: Mina de Urânio, Planta Nuclear, Silo de Mísseis; 0.13: Mansão do Oligarca; 0.17: Muro de Contenção; 0.21: Aeroporto Civil).
- Arte procedural em `js/art.js`: volumes, fachadas, janelas, telhados, chaminés, andaimes de obra, desgaste, abandono e danos.
- Construção em etapas, com custo em materiais, mão de obra e tempo; modo planta permite planejar sem construir.
- Prédios precisam de acesso viário; o Escritório de Distribuição despacha a frota.
- Redes: energia, calor e água, com subestações, tubulações e componentes conectados. Consumidores podem ligar via subestação num raio (`SUB_R`).
- Minas, poços, fazendas, alto-forno, coqueria, refinaria, termelétrica, geradores a diesel, solar, oficina, quartel, presídio, hospital, escola, igreja, bunker, abrigos antiaéreos, sirenes etc.

### 7.3 Logística
- Caminhões (basc, tanque, baú), garagens, pátios, armazéns, silos, tanques e escritórios de distribuição.
- Rotas por estrada com Dijkstra; combustível, capacidade e viagens de ida/volta.
- Estradas de terra pioram na chuva/neve; comboios recuam de zonas de perigo.
- Ferrovia: estações de carga e passageiros, trens, via simples/dupla, sinalização, caravanas regionais.
- Transporte público: linhas de ônibus e trens de passageiros; capacidade por dia; trabalhadores usam transporte para commutes longos.
- **Ainda não há trânsito visual de carros particulares** (roadmap).

### 7.4 Serviços e segurança
- Cobertura por **tempo de viagem pela malha viária** (`reachField`, Dijkstra multi-origem), não por raio em linha reta.
- Bombeiros, ambulâncias, polícia, presídios, reparos, sepultamentos, abrigos, igrejas, fé, assistência social.
- Incêndios, propagação para vizinhos, equipes de resposta, mortes na rua se ninguém chega.
- Crime, gangues, drogas, prisões, polícia secreta (modo infiltração/terror), corrupção.
- Serviços têm eficiência ligada a verba, equipe, energia e acesso.

### 7.5 População e sociedade
- Moradores **nomeados** (amostragem) com família, classe, religião, ideologia, idade, humor, rotina e casa/trabalho.
- Rotina diária: acordar, trabalhar, voltar, dormir; caminhada/ônibus/trem; à noite quase todos em casa.
- Leis: regime, jornada, penal, substâncias, serviço, fiscal, moeda e moradia (8 eixos).
- Prostituição, drogas, brigas, protestos, radicalização, emigração, refugiados.
- Habitação: favelas surgem quando falta moradia; leis de moradia alteram capacidade e satisfação.
- População agregada + personagens nomeados; o GDD prevê 50–150 mil habitantes no futuro.

### 7.6 Economia e orçamento
- **44 recursos econômicos implementados:** dinheiro, comida, carvão, minério de ferro, petróleo cru, concreto, aço, RHA (aço laminado), ligas, diesel, nafta, explosivos, fertilizante, munição, eletrônicos, remédios, narcóticos, bens de consumo, plástico, vidro, papel, ração animal, borracha sintética, solvente, defensivo agrícola, insumo farmacêutico, couro, cerâmica, briquete, tecido, óleo vegetal, conserva, papelão, isolante térmico, água potável, sal, ferramentas, baterias, fibra óptica, explosivo plástico, urânio e as 3 ogivas (tática/teatro/estratégica).
- Cadeias: minério → aço; carvão → coque → alto-forno; petróleo → diesel/nafta; química → fertilizante/explosivos; eletrônica; farmácia; agricultura.
- O GDD previa 40+ produtos; a expansão da cadeia é roadmap.
- Orçamento por classe/setor/departamento/distrito; impostos, subsídios, pensões, custeio de ruas, serviços e empresas.
- Empresas privadas com caixa próprio; impostos altos reduzem produção; o Estado pode fortificar, minerar e construir bunker.
- Comércio com facções, embargo, contrabando sem alfândega, caravanas regionais.
- Guerra urbana: minas, fortificação, blecaute, abrigos antiaéreos, sirenes, refugiados.

### 7.7 Política
- **6 blocos de poder:** sindicatos, militares, igreja, oligarcas, tecnocratas e cartel.
- Blocos ganham poder conforme a realidade da cidade; fazem exigências com prazo; ignoradas causam greve, conspiração, sermões, fuga de capital ou emigração.
- Ministros nomeados alteram impostos, corrupção, treino e produção conforme competência e traços; podem desviar verbas ou conspirar.
- Regimes: democracia, junta, corporativo, comuna, tecnocracia; cada um abre caminhos e patologias de Estado (narcoestado, ditadura, cleptocracia etc.).
- Eleições, aprovação, lealdade, corrupção, moral e radicalização.

### 7.8 Pesquisa e oficina
- **23 tecnologias** em 5 ramos: metal, armas, eletro, química e civil.
- Instituto gera pontos; cientistas multiplicam por eficiência; engenharia reversa de equipamento capturado.
- Tecnologias liberam chassi, canhão, blindagem, mísseis, drones, caminhantes, automação, hidroponia etc.
- Oficina Estadual: **7 blueprints** iniciais; montagem de veículos com chassi, motor, blindagem, torre, arma, módulos e sensores. Custos em aço, RHA, ligas, eletrônicos e munição.
- Veículos e infantaria têm arte procedural própria (`art_units.js`).

---

## 8. Combate

- Unidades terrestres: infantaria (milícia, regulares, ATGM, exoesqueleto, operadores FPV, penal, mercenários), veículos (technicals, tanques, quadrúpedes, artilharia), drones, mísseis e aeronaves.
- **Blindagem efetiva = espessura ÷ cos(ângulo)**; acima de ~70° projéteis cinéticos ricocheteiam. Laterais e traseira são finas; flanquear importa.
- Componentes de veículo (mobilidade, motor, torre, arma, sensores) podem ser danificados; tripulação pode reparar mobilidade após alguns segundos sem ser atingida.
- Moral, supressão, pânico, rendição, fugas, destroços e salvamento de aço.
- Combate em tempo real com pausa; ordem de movimento, ataque, avançar atacando, comando direto, fumaça, modo silencioso, jammer.
- Ataques (raids) surgem **~560 m (35 tiles) fora da área urbanizada**, numa frente larga, e não na borda dos 8 km. Bandos preferem a noite.
- **Tempo tático** garante que o custo em horas/dias seja coerente (ver seção 5).
- Guerra urbana: minas, fortificação, blecaute, abrigos, sirenes, refugiados.
- Aviso SIGINT antecipa composição e direção do ataque quando há cobertura de inteligência.

---

## 9. Mapa regional, facções e diplomacia

- Mapa regional separado da cidade, com locais, estradas, guarnições, estabilidade e produção.
- **5 facções:**
  - Junta de Aço de Krivoy-Grad (norte) — tanques pesados, T-72, Obj-640, artilharia.
  - Confederação Livre de Rio Negro (leste) — technicals, ATGM, operadores FPV, sicários.
  - Protetorado Portuário de Nova Hanse (oeste) — eletrônica, oficina, fundição.
  - Comuna do Novo Amanhecer (sul) — fanáticos, caminhantes agrícolas, química.
  - Bandos de Ferro da Rodovia 9 (borda variável) — saqueadores.
- Economia real das facções: fome reduz exércitos e aumenta ataques; estoques, produção, relações, tributos.
- Diplomacia: comércio, não agressão, aliança, paz, embargo, tributo, guerra.
- Espionagem: agentes, reconhecimento, sabotagem, missões com duração em dias.
- Expedições: selecionar unidades na cidade, enviar Força Expedicionária, consumir diesel/munição/comida por dia, conquistar locais; sobreviventes voltam.
- Locais anexados enviam produção por caravana.
- **Controle de 60% da região = hegemonia.**

---

## 10. Conteúdo, dados e mods

- Conteúdo em `data/*.json` — **29 tabelas**: armorTypes, blocs, blueprints, buildCategories, buildings, chassis, economy, enemyBlueprints, engines, events, factions, infantry, lawDefaults, laws, modules, networks, regional, research, resourceBar, resources, roads, scenarios, seasons, sensors, services, society, stabilizers, turrets, weapons.
- `tools/build-data.js` compila tudo em `js/data.bundle.js`; os aliases de `data.js` (B, RES, LAWS, etc.) apontam para `DATA`.
- Mods em JSON na pasta `mods\` do executável; `applyRuntimeMods` mescla em `DATA` antes do jogo começar, com `$append` para listas e `load_order`.
- Não há editor visual; mods são arquivos JSON com `meta` e `tables`.
- Salvar: `SAVE_VERSION = 17`. Arrays tipados do mapa são compactados com RLE no save (mapa de 250 mil tiles); ida e volta idêntica testada. Saves da escala antiga de 8 m são recusados pela migração 14. Saves nativos vão para `saves\`; no navegador, `localStorage`.
- `G` guarda o estado: terreno, ruas, bgrid, explorado, visível, altura, redes, ferrovia, minas, zonas, distritos, prédios, unidades, caminhões, ônibus, trens, agentes, serviços, facções, região, política, pesquisa, economia, guerra urbana etc.

---

## 11. Arquitetura técnica

- **Sem framework:** JavaScript puro + Canvas 2D + WebGL2, carregado por `<script>` na ordem definida em `index.html`.
- `js/gl.js`: camadas WebGL2 — terreno (shader com texturas R8 de tipo/altura), fumaça, partículas, explosões, névoa, noite, luzes. Fallback `?nogl` usa Canvas 2D.
- `js/render.js`: render 2.5D, câmera, zoom 3–96, minimapa, desenho de prédios/unidades/ruas; terreno via GPU; minimapa/fallback 1 px/tile.
- `js/art.js` / `js/art_units.js`: arte procedural de prédios, veículos, caminhões, ônibus, agentes; pós-processamento (vignette, grão).
- `js/world.js`: geração do mapa, cidade inicial, construção, economia horária/diária, eventos, objetivos, `simTick`.
- `js/streets.js` / `js/citytools.js`: grafo viário vetorial, rasterização, curvas, zonas, plantas, ferramentas de mouse.
- `js/zoning.js`, `js/agents.js`, `js/services.js`, `js/economy.js`, `js/urbanwar.js`: crescimento, moradores, serviços/segurança, orçamento/empresas, guerra urbana.
- `js/combat.js`: unidades, IA, tiro, blindagem, moral, raids, tempo tático (`combatActive`).
- `js/logistics.js`, `js/transport.js`, `js/networks.js`, `js/needs.js`, `js/rail.js`: caminhões, ônibus/trens, energia/calor/água, necessidades, ferrovia.
- `js/regional.js`, `js/politics.js`, `js/research.js`: mapa regional, blocos/ministros, tecnologia.
- `js/core.js`: registro de sistemas, ponte nativa Tauri, mods em runtime, versionamento/migração de save, RLE.
- `js/main.js`: loop, input, câmera, salvar/carregar, boot.
- `js/ui.js`: HUD v2 (indicadores com ícones no topo, faixa de estoques, trilho de menus à esquerda, barra de obras embaixo com gaveta de cartões, boletim recolhível, camadas junto ao minimapa), modais, ajuda, eventos.
- `js/painel.js`: Painel do Estado (tecla I): central de alertas clicáveis + ícones sobre os prédios, dicas contextuais (`G.tipsSeen`, uma vez por tipo), histórico diário (`G.stats`, sistema `estatisticas` na fase day), gráficos, fluxo de produção e conselheiros. Carregado depois de `main.js`; embrulha `renderModal`, `render` e `updateUI`. Não entra nos testes.
- `js/metropole.js` (simulação, entra nos testes depois de `urbanwar.js`): poluição (`G.poll`, grade 125×125 de 64 m, salva com RLE), desastres (enchente com `G.floods`, terremoto, acidente industrial; desligados com `G.testFast` salvo `G.allowDisasters`), trânsito (`TRAF` por tile, `G._tPaths`, `b.traffPen`; embrulha `truckSpeed` e `commuteAllocate`), redes ao longo das ruas (`G.autoNets`, embrulha `addStreet`), `buildRoundabout`, `buildParallel`, `planMicrorrayon`. `js/cidade_ui.js`: ferramentas, camadas Poluição/Trânsito, carros visuais, enchentes. Testes: `_tests/test_metropole.js` (13ª suíte) e `_tests/prof_50k.js` (perfil com 50 mil habitantes).
- `js/poder.js` (simulação, depois de `metropole.js` nos testes): eleições (`G.election`, `electionTick` chamado pelo balanço diário), golpe/revolução jogáveis (`G.coup`, `startCoup`, `startRevolution`, `coupFrame`; facções `golpistas`/`revolucionarios`), pressão revolucionária `G.revolt`, 8 eventos novos (desligados com `G.testFast` salvo `G.allowDrama`), personagens (`G.notables`, arcos em `ARCS`), cerco/ocupação/reforços (`cercoDay`, `G.region.occ`, `occupationDay`). `js/poder_ui.js`: Gabinete, personagens, ocupação e editor visual da Oficina. Teste: `_tests/test_poder.js` (14ª suíte).
- `js/polimento.js` (simulação, depois de `poder.js` nos testes): carregadores (`porterHour`), falência (`debtDay`, `G.loan`), trava do regime (embrulha `setLaw`), venda de material às obras privadas, fome dos sem-teto, dificuldade/regras (`G.rules`, `applyRules`). Veículos civis em tempo de jogo em `logistics.js` (`civTps`, `CIV_CAP`, `gameHoursToRealSec`). `js/clareza.js`: indicadores explicados, histórico de dicas, saves em vários espaços + automático, desbloqueio gradual. Teste: `_tests/test_polimento.js` (15ª suíte).
- `js/batalha.js` (simulação): batalha tática regional (`G.battle`, `startRegionalBattle`, `endRegionalBattle`, `retreatBattle`; campo num canto do mapa via `battlefieldBox`; defensores com `raid.defend` e `u.dug`). `js/angulo.js` (simulação): prédios girados (`b.ang`, `cx`, `cy`, `W`, `H`, `tiles`; `rotFootprint`, `canPlaceAngled`, `placeAngled`, `angledSnapFor`; zonas em ruas diagonais). `js/bloco_c_ui.js`: desenho 2.5D girado, encaixe em ruas diagonais e faixa da batalha. Teste: `_tests/test_bloco_c.js` (16ª suíte).
- `js/profundidade.js` (simulação): leis religião/segurança (`relConflictMult`, `accidentMult`), trabalho forçado e custos da ditadura (`authIndex`), líderes das facções (`G.leaders`, `leader`, `hasTrait`), moradia por qualidade (`housingFill`), capacidade de serviços (`svcCapFactor`), pirâmide etária (`G.demo`), lazer (`a.leis`), derrotas (`defeatsDay`, desligadas em testes salvo `G.allowDefeats`). `js/profundidade2.js` (simulação): tripulações (`u.novice`), polícia de choque (`dispatchPolice`), emboscadas de caravana, crime/fronteira (`gangPressure`, `borderDay`), efeitos das tecnologias novas e `researchRate`. `js/profundidade_ui.js`: líderes, pirâmide, novatos. Teste: `_tests/test_07.js` (17ª suíte).
- `js/comando.js`: HUD de combate (painel de comando, grupos, postura, formação, ataque aéreo) e desenho de destinos/aeronaves. A lógica de ordens, IA de flanco/cerco, novos agressores (tribos, gangues, PMC) e a aviação (`G.aircraft`, `G.air`, `updateAir`, `antiAir`, `playerAirStrike`) ficam em `combat.js`. Teste: `_tests/test_comando.js` (12ª suíte).
- `js/audio.js`: efeitos, música por humor (calma/inverno/crise/prosperidade/guerra) e ambiente vivo conforme a câmera, tudo procedural (Web Audio), sem arquivos de som. Carregado depois de `main.js`; embrulha `log`, `uiAlert`, `tryPlace`, `demolish`, `addStreet`, `fxTracer` e `spawnBoom` para tocar sons. Volume salvo em `localStorage` (`sdf_audio`). Não entra nos testes.
- `js/trilha.js` (0.75): trilha sonora em faixas compostas (`TRACKS`: tom, andamento, acordes por compasso, melodias em graus da escala, seções e repetição) e instrumentos sintetizados (`INSTR`) com reverb de convolução. Substitui `musicTick` quando o modo é “faixas”; `MOOD_TRACKS` liga o humor (`currentMood`) às faixas; `trilhaCheck(id, s)` renderiza offline para conferir picos/NaN. Preferências em `localStorage` (`sdf_trilha`). Não entra nos testes.
- `js/feedback.js` (0.75): camada visual só de interface (`FB.vfx`, nunca salva, usa `Math.random`): poeira, anéis, textos flutuantes, brilho de obra pronta, +moradores, variação do Tesouro, notificações empilhadas (`fbToast`), placar de abates (`fbFeed`), marcadores de acerto (embrulha `armorHit`, `infCasualties`, `killUnit`, `spawnBoom`), tremor de tela, pings de ataque no minimapa, câmera/zoom suaves (embrulha `zoomAt` e `focusAlert`). Opções em `sdf_feedback`.
- `js/cidade2.js` (0.75, simulação): cruzamentos (`xingMap`: 1 semáforo, 2 rotatória; `G.roundabouts`), neve nas ruas (`G.snowSt` em células de 10 tiles, `snowDay`/`snowHour`, prédio `plow`), quebras (`breakdownDay`, `b.broken` guarda a prioridade), reforço estrutural (`reinforceBuilding`, `reinforceArea`, `b.reinforced`), modelos de microrrayon (`MICRO_MODELS`, `G.microModel`) e `removePlanAt`. Embrulha `truckSpeed`, `congestion`, `trafficHour`, `buildRoundabout`, `earthquake` e `planMicrorrayon`.
- `js/cidade2_ui.js` (0.75): alertas (máquina quebrada, neve, cruzamentos), botões de reforço no painel do prédio, semáforos na camada de trânsito, manto de neve, painel de modelo do microrrayon e Alt+clique na planta.
- **Tauri 2** em `desktop/src-tauri` (workspace Rust próprio); `desktop/dist` recebe o frontend; bridge `window.__TAURI__` para saves/mods no disco.
- Performance: simulação ~0,12–0,7 ms/tick medida; frame cheio em mapa inteiro ~14 ms; um Web Worker foi cogitado, mas engavetado (simulação barata; reavaliar com centenas de unidades).
- **Regra:** código visual nunca chama `rng()` (PRNG da simulação); usar `Math.random`/`rng2` para não dessincronizar a simulação.
- Depois de editar JSON, rodar `node tools/build-data.js`. Depois de criar módulo JS, incluir na lista dos testes e no `index.html`.

---

## 12. Equilíbrio atual (simulações passivas, 40 dias)

| | Campanha | Cidade do zero |
|---|---|---|
| População | ~1.900 | ~600 (de 320) |
| Dinheiro | ~₴1.000 | ~₴2.300 |
| Comida | pode chegar a 0 se o jogador não construir fazendas | ~375 t |
| Desemprego | ~74% | variável |
| Moral | ~51 | cai a 0 sem obras/serviços |
| Queda da cidade | não | não |

A campanha é estável na economia, mas a comida aperta por volta do dia 40 se o jogador não expandir fazendas/importar. O modo “cidade do zero” sem ação do jogador cresce em favelas e perde moral — pressão deliberada para construir. Esses números são de bot passivo, não de jogador ativo.

---

## 13. Limitações conhecidas e roadmap

### Ainda não existe
- Transporte público expandido (mais linhas, estações, integração) — metrô e ônibus existem desde a 0.57, expansão pendente.
- Campanha com mais de um cenário e mais narrativa ramificada.
- Ícone definitivo do executável (bundle NSIS ligado na 0.57).

### Roadmap imediato
1. ~~**Consequências do terreno**~~ (feito na 0.17 sobre a fundação da 0.16): deslizamento em encosta (+Muro de Contenção), manutenção de rede por distância, crescimento espontâneo, favela só em área desvalorizada, caducidade de zona, fusão automática de lotes, desapropriação especulativa, garagem no lote, árvores no recuo, prédios enviesados.
2. **Fases econômicas por árvore de pesquisa** + inflação do crédito do warlord + escambo + salário público em espécie (entrevista da 0.13, Q31–34). *(Ledger, choques de preço e inflação do caixa já existem desde a 0.16.)*
3. **Warlordismo externo** — ~~expedições visíveis, conquista permanente, vassalagem/tributo, doutrinas~~ (feito na 0.15); resta desenvolver nós além do nível de investimento e o restante das disputas da entrevista de 100 perguntas (tema 6).
4. Complexos industriais como marcos.
5. Verificar a linha de ônibus inicial que às vezes roda vazia e o indicador “Empregados 12/146”.
6. Performance: 50 mil medida em `prof_50k` (~1,5 ms/passo sem contenção); modo leve automático acima de 80 mil desde a 0.16; próximo teto é 100–150 mil agregado.

### Observações de teste
- Saves antigos da escala de 8 m não abrem; começar jogo novo.
- Capturas da janela do executável falham neste ambiente; validar visualmente no jogo.
- Testes usam coordenadas fixas da cidade antiga em alguns casos; adaptar se o posicionamento falhar.
- `test_region` é o mais lento (~5 min no mapa 8×8 km).
- C: deste ambiente está quase cheio; builds podem precisar de TEMP no D:.

---

## 14. Convenções para continuar o desenvolvimento

1. **Português** em UI, logs, comentários e nomes de conteúdo.
2. Manter o estilo “hardcore/documental”: sem magia, sem multiplayer, consequências visíveis.
3. Simulação determinística: sistemas de simulação usam `rng()`; visual usa `Math.random`/`rng2`.
4. Registrar sistemas com `registerSystem({name, phase, order, fn})`; fases `frame`, `hour`, `day`.
5. Conteúdo novo vai em `data/*.json` + `build-data`; não editar `data.bundle.js` à mão.
6. Respeitar a escala: 1 tile = 16 m; distâncias em metros nos dados; converter com `mToTiles`/`kmhToTps`.
7. Tempo: `DAY_SEC = 180`, `TACTICAL_DILATION = 15`; qualquer novo movimento em tempo real deve considerar `realSecToDays`/`realSecToHours`.
8. Salvar: incrementar `SAVE_VERSION` e escrever migração ao mudar o formato; arrays grandes usam `packTA`/`unpackTA`.
9. Testes: rodar as 18 suítes e o `sim_bot` antes de fechar versão; incluir módulos novos nas listas.
10. Build: `node tools/build-data.js` e `node tools/build-desktop.js`; conferir o exe em `release\SoberaniaDeFerro\`.

---

## 15. Resumo em uma frase

**Soberania de Ferro** é um city-builder/RTS pós-colapso em português, com mapa real de 8 × 8 km, economia industrial, população viva, política e guerra, onde o jogador reconstrói uma cidade-estado, sobrevive ao inverno e fabrica seus próprios blindados — agora com um relógio coerente: 3 minutos por dia e tempo tático automático durante combates.
