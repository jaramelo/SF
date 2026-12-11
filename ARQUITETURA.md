# Soberania de Ferro — Arquitetura

## Estrutura

```
index.html            interface + ordem de carga dos scripts
data/*.json           CONTEÚDO do jogo (prédios, recursos, leis, chassis, armas, facções, projetos...)
mods/<nome>/          mods: mod.json + JSON parciais mesclados sobre data/
tools/build-data.js   compila data/ + mods/ em js/data.bundle.js (valida referências)
js/data.bundle.js     GERADO — não editar à mão
js/data.js            constantes do motor (escala, terreno, custos de movimento) + aliases das tabelas
js/core.js            registro de sistemas + versionamento/migração de saves
js/engineering.js     física da Oficina (projetos de veículos)
js/world.js           mapa, economia, sociedade, leis, eventos, comércio   → sistemas 'economia' (hora) e 'sociedade' (dia)
js/combat.js          unidades, balística, IA, ataques                     → sistema 'combate' (frame)
js/logistics.js       armazéns, estradas, caminhões, esteiras             → sistema 'logistica' (frame)
js/transport.js       deslocamento casa→trabalho, ônibus                 → sistema 'transporte' (frame)
js/networks.js        redes de energia/calor/água (camadas de tiles + componentes) → sistema 'redes' (hora)
js/needs.js          lojas, satisfação por moradia, educação          → 'necessidades' (hora), 'educacao' (dia)
js/rail.js           trilhos, estações, trens (sinais por bloco), alfândega/caravanas → 'ferrovia' (frame), 'fronteira' (hora)
js/regional.js       mapa regional: economias das facções, escambo entre IAs, guerras, diplomacia,
                     espionagem, Forças Expedicionárias, hegemonia     → 'regiao' (dia)
data/regional.json   locais, produção, rotas da região (moddável)
js/politics.js       blocos de poder, exigências, gabinete, intrigas      → 'politica' (dia)
data/blocs.json      blocos: leis que apoiam/odeiam, exigências e consequências (moddável)
js/research.js       árvore de pesquisa, bloqueios, engenharia reversa  → 'pesquisa' (dia)
data/research.json   ramos e tecnologias: custo, requisitos, o que liberam, efeitos (moddável)
js/streets.js        ruas vetoriais (grafo G.streets: nós + segmentos com curvas), grade fina 4 m (FG, não salva),
                     rasterização → G.road (8 m, consumida por logística/combate), zonas (G.zone), plantas (G.plans),
                     grade de quadras, demolição em área, prédios em meia-posição (b.px/b.py) e rotação (b.rot)
js/zoning.js         crescimento urbano → 'zonas' (dia): demanda R/C/I/A, lotes com quintal, autoconstrução
                     (b.selfBuild, materiais do estoque), evolução/decadência pela escada data/roads.json zones[].ladder,
                     distritos (G.districts + G.dgrid 8 m). Prédios de zona: tipos z_* em buildings.json (cat null).
js/agents.js         moradores amostrados (G.agents, 1 agente ≈ pop/8): família, idade, profissão, classe, origem,
                     religião, ideologia, vício, bloco; fila de moradia (lei 'moradia'), empregos, rotina visível
                     ('moradores', quadro — NÃO usa rng), crime, drogas, protestos/motins, brigas, manutenção
                     habitacional ('moradores_dia', dia). Dados: data/society.json. Tela: Y.
js/services.js       serviços e segurança: cobertura por TEMPO pela malha viária (reachField = Dijkstra multi-origem,
                     svcReach substitui raios em needs.js), polícia/presídio/gangues/polícia secreta ('servicos', dia),
                     incêndios + bombeiros + ambulâncias ('emergencias', hora — recebe DIAS, converte p/ horas),
                     viaturas visíveis ('viaturas', quadro), reparos, sepultamento, abrigos/refeitórios, templos por fé.
                     Dados: data/services.json. Tela: L. Mapa de cobertura: G.overlay = 'cov:<tipo>'.
js/economy.js        orçamento: impostos por classe (fator sobre a arrecadação do trabalho) e por setor (só empresas
                     privadas das zonas), verba por departamento e distrito (budgetHour multiplica b.eff após a
                     economia, ordem 11), empresas com caixa/lucro/falência ('empresas', dia). Dados: data/economy.json.
                     deptCostDay() substitui o antigo gasto fixo de serviços. Tela: E.
js/urbanwar.js       guerra urbana: fortificar prédios (fortMul nas 4 fórmulas de cobertura do combat.js), campos minados
                     (G.mines), casamata, abrigo antiaéreo + sirenes (G.alert), blecaute (G.blackout: luzes, dispersão
                     da artilharia inimiga à noite, −15% produção noturna), ondas de refugiados (G.refugeePolicy).
js/citytools.js      ferramentas de cidade: entrada do mouse, menu de vias/zonas, desenho das vias e prévias
data/roads.json      tipos de via (largura, custo, raster 1–5), ponte/túnel, zonas, tamanhos de quadra
                     G.road: 1 terra · 2 rua · 3 avenida · 4 via expressa (sem acesso) · 5 pedestres (sem caminhão)
js/art.js            arte procedural dos prédios: genArt(b) → volumes (box/cyl/chim/cool/dome/yard/tree/pile/props) por
                     tipo + semente do id (cache ART); drawArtBuilding: sombras, fachadas, telhados, obra em etapas,
                     desgaste, abandono, desabamento, janelas acesas, fumaça; LOD por zoom (<9, <18, ≥18).
js/art_units.js      substitui o desenho antigo de veículos militares (camuflagem, esteiras animadas, faróis), infantaria
                     (bonecos), caminhões/ônibus por modelo, moradores animados; drawPost (vinheta + granulação).
                     Visual só usa Math.random/rng2 — nunca rng() da simulação.
Terreno: cache em 2 camadas (render.js): chão (buildGround, ~1 s, só quando terreno/estação mudam) + ruas por cima.
ESCALA REAL (save v16): 1 tile = 16 m, mapa 500 × 500 = 8 × 8 km. Grade fina (FG) = 8 m. Prédios têm
                     dimensões reais em metros (buildings.json: "m": [larg, prof]; w/h = m/16). Alcances de serviço em
                     tiles de 16 m (data/services.json), raios de caminhada/ponto/subestação ajustados.
                     genMap: relevo (G.height, regenerado do seed ao carregar), rio largo + lago, cinturão de lavouras
                     (T.FIELD), aldeias decorativas (G.decor), jazidas distantes. buildStartCity: centro cívico,
                     microrrayon a leste, zona industrial a oeste, fazendas ao sul.
                     Terreno desenhado por SHADER (gl.js: programa 'terr' com texturas R8 de tipo e altura); ruas
                     vetoriais desenhadas ao vivo; minimapa/fallback 2D usam 1 px/tile (buildMiniTerrain).
                     Saves da escala de 8 m são recusados (migração 14).
TEMPO: 1 dia de jogo = 180 s reais a 1x (DAY_SEC). Com ataque no mapa ou tropa com ordem, o relógio
                     entra em TEMPO TÁTICO (TACTICAL_DILATION = 15) e a velocidade efetiva fica em 1x: as unidades
                     andam em tempo real (kmhToTps) e o custo em dias/horas fica coerente. G.testFast (só testes)
                     usa dia de 12 s e desliga a dilatação; G.daySec sobrepõe DAY_SEC em simulações.
js/gl.js             WebGL2: camadas glUnder (terreno) e glOver (fumaça, partículas, explosões, névoa, noite, luzes);
                     canvas #hud por cima (fantasma de construção, seleção, HUD). ?nogl força Canvas 2D.
js/render.js         Canvas 2.5D
js/ui.js / main.js    interface, entrada, loop, salvar/carregar
```

## Fluxo de dados

1. Edite `data/*.json` ou crie um mod.
2. Rode `node tools/build-data.js` (falha com mensagem se um prédio referenciar recurso/categoria inexistente).
3. Abra `index.html` (funciona via `file://`, sem servidor).

## Mods

`mods/<nome>/mod.json`:
```json
{ "name": "Meu Mod", "version": "1.0", "load_order": 100, "enabled": true }
```
Cada `<tabela>.json` na pasta é mesclado sobre `data/<tabela>.json`:
- objetos: **merge profundo** (só os campos informados mudam);
- `null` remove uma chave (`{ "favela": null }`);
- arrays são substituídos, exceto com `{ "$append": [ ... ] }`;
- mods com `load_order` maior carregam depois (vencem conflitos).

Veja `mods/exemplo/` (desativado por padrão).

## Sistemas

```js
registerSystem({ name: 'meu_sistema', phase: 'frame' | 'hour' | 'day', order: 50, fn: dt => { ... } });
```
`main.js` chama `simTick` (tempo + fases hour/day) e `runSystems('frame', dt)`.
`systemsReport()` no console mostra o custo médio de cada sistema em ms.

## Saves

`SAVE_VERSION` em `core.js`. Ao mudar o formato do estado:
1. incremente `SAVE_VERSION`;
2. adicione `MIGRATIONS[versão_antiga] = d => { ...; return d; }`.
Saves antigos são migrados em cadeia; saves de versão futura são recusados.

## Testes (`jogos/_tests/`)

- `test_arch.js`  — mods, migração de save, registro de sistemas.
- `sim_bot.js`    — partida longa com um bot construtor (economia + logística + transporte).
- `sim_soberania.js` — simulação passiva com ataques e eventos.
- `test_region.js` — diplomacia, embargo, espionagem, conquista por expedição, economia regional.
- `test_rail.js`  — trem de carga, trem de passageiros, alfândega/caravana, migração v5→v6.

```
node _tests/test_arch.js soberania-de-ferro
node _tests/sim_bot.js soberania-de-ferro 120 99
```

## Executável desktop (Tauri 2)

```
node tools/build-desktop.js          # release (~17 min na 1ª vez, depois ~1 min)
node tools/build-desktop.js --debug  # compila mais rápido, sem otimização
```
Gera `release/SoberaniaDeFerro/` com `SoberaniaDeFerro.exe` (~7 MB), `mods/`, `saves/` e `LEIA-ME.txt`.
Requer o WebView2 (já presente no Windows 10/11 atualizado).

- `desktop/src-tauri/` — casca Rust (projeto independente do workspace do Goblink).
  Comandos: `save_game`, `load_game`, `list_saves`, `list_mods`, `game_dir`.
- No executável, `NATIVE` (core.js) existe: salvar/carregar vai para `saves/principal.json`
  e os mods de `mods/` ao lado do .exe são mesclados ao abrir (`applyRuntimeMods`,
  mesmas regras do build). No navegador, tudo continua via localStorage e data.bundle.js.
- `desktop/dist/` e `desktop/src-tauri/target/` são gerados (podem ser apagados).
- Ícone: provisório (copiado do Goblink) em `desktop/src-tauri/icons/`.

## Próximos passos de arquitetura

- Eventos em JSON com uma linguagem de efeitos (hoje são funções em `world.js`).
- Simulação em Web Worker (exige separar o estado da renderização).
- Empacotamento desktop (Electron/Tauri) com mods lidos do disco em tempo de execução.
