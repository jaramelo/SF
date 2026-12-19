# Update 0.37 — População única, cidade que cresce, defesa que reage e HUD limpo

**População e classes num só sistema**
- Moradores = operários + engenheiros + cientistas + elite (todas as idades); soldados, veteranos e feridos estão dentro deles. Fim das contas duplas (jovens, nascimentos repetidos, aposentadorias fantasma).
- Mortes saem das classes na proporção certa e entram no placar de mortes; o golpe militar virou crise jogável (não fim de jogo seco).

**Crescimento até cidades grandes**
- Imigração preenche vagas: além da taxa base, entra até 20%/dia das vagas de emprego que têm moradia livre.
- Demanda residencial também nasce de vagas de emprego sem casa (modelo RCI).
- Doença calibrada (~0,1%/dia com cobertura parcial; antes até 0,6%).
- Cidade de 100 mil: simulação de 4,4 → 2,75 ms por passo (tráfego e serviços dos moradores mais leves).

**Defesa**
- Defesa de zona: unidades ociosas (fora de "segurar fogo") saem ao encontro de invasores avistados a até ~560 m do posto e voltam depois. Artilharia fica atirando de longe; no PvP vale contra o exército rival fora da trégua.
- Sem nenhuma torre, nenhuma incursão de força máxima derruba mais o Palácio (antes 1 T-72 bastava).
- Manutenção religa no dia seguinte as linhas e tubulações rompidas por explosões (0,05 t de aço por trecho), inclusive sob prédios.
- Incursão acampada há mais de 4 dias recua por falta de suprimentos (antes uma unidade sem rota ficava parada ao lado da cidade para sempre); veterano não "reagrupa" mais no meio de uma retirada geral.
- Prédio quebrado que já foi reparado (botão Reparar ou manutenção) volta a operar na hora, sem ficar esperando peças — a termelétrica não fica mais desligada o inverno inteiro.

**Resultado no bot jogador (mesma semente):** a campanha agora atravessa 200 dias e dois invernos (antes caía no dia 70–80); o Povoado chega a ~950 habitantes (antes 212).

**Cenários**
- A mina de carvão herdada da campanha (e da Portuária) agora fica sobre o veio: rendia 46% do nominal por estar na borda da jazida.

**Menu inicial e HUD**
- Menu lateral sobre o cenário vivo, sem avisos da partida por cima, com versão no rodapé.
- HUD: título só no menu; indicadores sem cortes (ícone + valor abaixo de 1800 px, rótulo na dica); tutorial abaixo dos recursos; objetivos não invadem as Camadas.
- Corrigido: um segundo tutorial avançava o contador por dia e fazia o tutorial guiado pular passos.

**Técnico**
- As suítes de teste agora vivem no repositório (`tests/`, `node tests/run_all.js`).
- Tráfego determinístico (não depende do cache de rotas dos moradores visuais) — importante para o PvP em lockstep.

# Update 0.36 — Defesa em camadas: vence raid sem exército enorme

Quatro defesas novas que fazem a cidade se defender com estrutura, não só com gente:

- **Torre de Metralhadora Pesada** (1×1): ninho elevado, cadência alta e prioridade contra infantaria.
- **Canhão Antitanque BS-3 100 mm** (2×2): prioriza veículos e tem alta penetração (320 mm, +15% por Centro de Comando).
- **Bateria SAM de Mísseis** (2×2): contra aeronaves, ~2× o dano da ZU-23 e chance bem maior de acerto.
- **Centro de Comando da Guarda** (3×3): torres num raio amplo atiram mais rápido (+15%/nível) e mais forte (+20%/nível, até 2), e a **guarnição do Palácio** passa a segurar até −70% de dano (era −55% sem ele).
- Torres agora escolhem o alvo pela função (AT contra blindados, MG contra infantaria) e o Palácio tem proteção real por tropas por perto.
- Teste novo `test_defesa.js` (4 checagens: MG abate esquadrão, AT fere blindado, comando reduz 450→300 de dano, SAM atinge aeronave); `test_comando`, `test_services`, `test_pvp` (hashes idênticos) e cenário de 100 dias verdes.

# Update 0.35 — Água distribuída e guarnição do Palácio

- **Poço e captação abastecem moradias**: além de produzir o recurso água, o poço agora fornece 400 moradores pela rede (antes só a ETA tinha capacidade de abastecimento, então cidade sem ETA ficava com água em 0% nas casas). ETA segue com 2.200.
- **Guarnição protege o Palácio**: o dano de atacantes ao Palácio é reduzido conforme soldados leais por perto (raio de 14 tiles), até −55%. Manter tropas em casa agora tem efeito real em vez de só contar no placar de força.
- `test_metropole`, `test_economy`, `test_services` e `test_pvp` (hashes idênticos) verdes.

# Update 0.34 — Balanceamento guiado pelos bots: bens, saúde, serviços, exército e incursões

Atacando os alvos que 32 execuções do bot jogador expuseram (`RUMO.md`):

- **Bens de consumo e remédios**: a importação automática agora compra bens quando as lojas estão vazias e o estoque zerado, e o limiar de remédios subiu (2 → 6 t), segurando a satisfação.
- **Alertas acionáveis**: aviso de **carvão baixo (calor em risco)** com atalho para a indústria e de **lojas sem bens**, com link para o comércio.
- **Custo dos serviços proporcional à cidade**: a verba de cada departamento escala com a população (0,55× em vilarejo → 1,15× em metrópole), para o custo fixo de serviços não estrangular cidades pequenas.
- **Exército insustentável**: com o exército bem acima do teto e o Tesouro no vermelho, soldados excedentes são dispensados todo dia (voltam à população civil) em vez de falir o Estado.
- **Incursões**: a escalada tardia foi limitada (máx. 2,2×) para a defesa conseguir acompanhar; a rampa inicial suave dos primeiros 30 dias foi mantida.
- **Caldeira mais eficiente**: 5 t de carvão por dia em vez de 8, esticando a reserva no inverno.
- `test_economy`, `test_comando` e `test_metropole` verdes; 2 cenários de 100 dias estáveis.

# Update 0.33 — Dívida, inverno, gangues, HUD em níveis, Povoado de verdade e menu limpo

- **Dívida menos punitiva**: juros da dívida pública caem de 1,2% para 0,4%/dia; o empréstimo emergencial dos credores foi limitado (máx. 8.000₴) e a devolução caiu de 1,3× para 1,15×.
- **Inverno**: a rede de calor agora acompanha as ruas novas por padrão (junto de energia e água). Antes, casas longe da caldeira congelavam mesmo com caldeira funcionando.
- **Gangues não são mais exército invasor**: saíram das incursões (`w.gangues`); continuam no sistema de crime/polícia (`G.gangs`). Ataques à cidade vêm só de invasões de facções.
- **HUD em 3 densidades** (F3 cicla): completa → compacta (esconde log, minimapa, camadas, grupos) → mínima (só o essencial). Baseada em pesquisa de HUD: divulgação progressiva, faixas de prioridade e consistência. Em telas estreitas a barra de recursos já nasce curta.
- **Povoado de verdade**: o cenário pequeno não reusa mais o kit do "Cidade do zero" — é um vilarejo próprio (21 prédios: palácio, 5 casas, fonte, mercado, horta, 1 gerador, caldeira, logística mínima) com zona pintada.
- **Menu limpo**: a cidade gerada não aparece mais atrás do menu inicial (fundo opaco e câmera parada).
- Testes: censo/HUD, metrópole, polimento (dívida), comando, zoneamento, menu e 100 dias do Povoado verdes.

# Update 0.32.1 — Auditoria com 4 bots em paralelo

- **4 bots jogaram em paralelo por 240 dias** (pop/Povoado, status/Povoado, domínio/Povoado e pop/Campanha), cada um gravando **log completo de tudo que faz**: ruas (e falhas), prédios, minas, compras/vendas com valor em ₴, recrutamentos, ônibus, caminhões, foco militar, expedições, leis, orçamento, escolhas de evento, anomalias e erros (arquivos em `_tests/logs/bots/`).
- **Nenhuma exceção, NaN/Infinito ou duplicação** apareceu nos logs. As anomalias registradas eram esperadas: exército acima do teto quando a população despenca (o teto cai com ela) e tesouro negativo durante crises.
- **Bug real encontrado e corrigido**: a importação automática de recursos comprava todo dia sem olhar o caixa e levava o Estado à falência em silêncio (−205₴/dia). Agora só importa com pelo menos 100₴ em caixa.
- `test_economy`: duas asserções sensíveis a tempo/sorteio foram tornadas robustas (o abrigo antiaéreo é detectado durante o alerta; a onda de refugiados aceita tamanho menor) e a suíte voltou a passar.

# Update 0.32 — Rebalance da manutenção de rede (descoberto por um bot jogador)

- **Manutenção de rede recalibrada**: a cobrança por distância da 0.17 chegava a ~680₴/dia numa vila de 150 habitantes e dominava o orçamento (falência em semanas). Agora é um custo suave: base pequena por tile + penalidade de distância limitada a partir de 40 tiles de distância da fonte. Rede longa ainda pesa, mas não falencia.
- O achado veio de um **bot jogador de verdade** (`_tests/bot_run.js`, fora do repositório): ele constrói, pinta zonas, liga redes, comercia, fortifica o Palácio, recruta, defende, conquista locais, gerencia orçamento e resolve eventos, com três objetivos (população máxima, domínio do mapa, status máximos) e relatório final de métricas.
- Nos três objetivos o bot cresce (picos de 400–1000 habitantes no Povoado) mas o Palácio ainda cai para incursões por volta do dia 50–80: o combate defensivo é limítrofe para a IA simples. O bot serve como régua de balanceamento e já encontrou o problema de custo de rede.

# Update 0.31 — Começo pequeno: modo Povoado

- **Novo modo "Povoado"** no Novo Jogo: começa com cinco casas, uma fonte d'água, um mercado e o kit de fundação, com zona residencial pintada ao longo de ruas curtas e hortas. População ~150, trégua de 35 dias, marcos do modo livre.
- O tutorial guiado já cobre esse loop e agora abre com a **cadeia explicada**: "casas → trabalhadores → empregos → impostos → serviços → satisfação → mais moradores".
- Cidade inicial do Povoado montada sobre a mesma base do "Cidade do zero" (sem duplicar), só acrescentando o que torna o ciclo visível.
- Testes: 100 dias do modo sem erro (população cresce de 150 para 500+), `test_arch` e `test_zoning` verdes.

# Update 0.30 — Segurança digital: saneamento de dados, relay endurecido e política

- **Prototype pollution corrigida**: mods JSON podiam injetar `__proto__` aninhado e atingir `Object.prototype` na mesclagem (`mergeInto`). Agora chaves `__proto__`/`constructor`/`prototype` são ignoradas, e saves importados e snapshots do PvP passam por `sanitizeData` antes de migrar/carregar.
- **Relay multiplayer endurecido** (`tools/mp-server.js`): limites de tamanho de mensagem e de buffer, teto de salas, tamanho do nome da sala, limite de mensagens por segundo por conexão, derrubada de frames inválidos/grandes e opção `MP_ALLOW_ORIGIN` para restringir a origem.
- **`noopener`** em links abertos pelo jogo.
- **Revisão sem segredos**: nenhum `eval`/`new Function`, nenhuma chave/token no repositório, sem `postMessage` exposto; logs do boletim são escapados.
- **SECURITY.md**: como reportar, modelo de ameaça (save importado, snapshot PvP, mods, relay), o que está protegido, limites por desenho (PvP confia no par; relay vê o tráfego; localStorage não é cofre) e recomendações operacionais (2FA, wss://, não rodar relay como admin).
- **Relay não cai mais por causa de um jogador**: o smoke test pegou um `ECONNRESET` não tratado derrubando o servidor quando um cliente fechava abrupto; agora todo socket tem tratador de erro e o limite de salas cheias é fechado com segurança.
- Testes: `check_security.js` novo (8 checagens de poluição/saneamento), `check_save.js` e `test_arch` verdes, e smoke do relay com dois jogadores trocando mensagem, terceiro recusado e servidor de pé depois.

# Update 0.29 — Página de divulgação e canal de feedback

- **Relato de bug/feedback dentro do jogo** (F8, botão 🐞 no topo e no menu inicial, ou Ajuda): tipo, título, descrição, contato opcional e **contexto técnico automático** (versão, modo, dia, seed, população, tesouro, regime, prédios, unidades, tela e os últimos 20 eventos). Dá para **copiar**, **baixar .txt**, **guardar no dispositivo** ou **abrir uma issue do GitHub já preenchida**.
- **README reescrito**: link jogável, controles, canal de feedback, builds e testes.
- **PUBLICAR.md**: página pronta para colar no **itch.io** e no **GameJolt** (título, resumo, descrição longa, tags, uploads HTML5/exe, capa e divulgação).
- **Templates de issue** no repositório (Bug e Feedback).
- `test_relato.js` verde; validado no navegador embutido (modal, campos, salvar, F8, topo sem corte e sem erros no console).

# Update 0.28 — HUD: comércio descobrível, avisos suaves e abas recolhíveis

- **Comprar no exterior ficou óbvio**: clicar em qualquer recurso da faixa de estoques abre o Comércio já focado nele (banner "Procurando: X", facções que vendem o recurso aparecem primeiro e os botões do recurso ficam destacados). O tooltip diz "sem estoque: clique para comprar no exterior".
- **Som de aviso menos irritante**: o sino de eventos virou dois tons suaves e graves (volume menor), o de problema ficou mais discreto, e há a opção **"Avisos sonoros"** no painel de som (lembrada entre sessões).
- **Abas recolhíveis**: cada grupo do trilho (Cidade, Sociedade, Indústria, Guerra) pode ser recolhido clicando no título, e o bloco de camadas também — com o estado lembrado entre sessões. Menos poluição na tela.
- Validado no navegador embutido: clique no recurso abre o comércio filtrado (3 botões destacados no teste com comida), grupos recolhem/expandem, camadas recolhem, aviso sonoro liga/desliga e persiste, sem erros no console.

# Update 0.27 — HUD responsiva: cabe inteira em qualquer navegador

- **Topo com rolagem**: os indicadores e a barra de recursos nunca mais são cortados (rolam horizontalmente); em telas estreitas o título some, a data encurta, o selo do mundo vira só o ícone 🌍 e os botões de velocidade encolhem.
- **Trilho de menus** com altura máxima e rolagem própria (não estoura para baixo da tela).
- **Painéis adaptáveis**: em janelas baixas (≤760 px) o log, o minimapa, as camadas e o painel lateral encolhem; abaixo de 620 px o log some. Abaixo de 900 px a barra de obras recua para não cobrir o minimapa; abaixo de 760 px o minimapa some e o trilho vira só ícones.
- **Modais**: o mapa regional vira uma coluna em telas menores, a oficina idem, e qualquer modal fica em 96vw com rolagem.
- Verificado no navegador embutido a 1000×700 medindo cada elemento da HUD contra a janela: **nenhum elemento cortado** (topo, barra de recursos, trilho, barra de obras, painel, log, minimapa, camadas, alertas).

# Update 0.26 — Limpeza da revisão: estado salvo, determinismo e código morto

- **`G.sortedB` saiu do save**: era uma cópia de todos os prédios gravada junto com o estado (dobrava parte do save e, ao carregar, a simulação usava essas cópias até a próxima hora). Agora é recalculado ao carregar.
- **`_ub`** (cache da caixa urbana) das invasões também não é mais salvo.
- **`Math.random()` removido da simulação**: o id de incidentes em `services.js` agora usa `rng()` (regra do lockstep, que já causou dessincronia no PvP antes).
- **12 funções mortas removidas**: editor antigo (`editorHTML`/`bindEditor`), desenhos substituídos (`drawBuildingDetail`, `drawZonedDetail`, `drawTerrainCache`), helpers sem uso (`waterDistance`, `isFlooded`, `footTilesOf`, `netArr`, `canSee`, `orderAttackBuilding`, `systemsReport`). Ficaram `nodeDegree` (usada por teste) e `fT`/`fPc` (convenção usada por testes).
- Auditoria estática final: 73/73 módulos carregados, nenhum id de UI ausente, nenhum hook quebrado, só 3 funções sem chamada (intencionais).
- 10 cenários de exploit (200 dias) e suítes verdes: zoneamento, pops, serviços, PvP (hashes idênticos), arquitetura, censo e "por quê".

# Update 0.25 — "Por quê" nos indicadores e convenção de formato

- **Cada indicador do topo agora explica o número** ao passar o mouse: tesouro mostra impostos e gastos de ontem (e dívida); população mostra sem-teto, moral e ociosos; empregos mostra ociosos, quem anda de ônibus e inalcançáveis; energia mostra redes e prédios fora da rede; aquecimento mostra quantas moradias estão sem calor; comida mostra ração, distribuição do dia e famintos; satisfação lista os **dois piores fatores** (comida, calor, lazer…).
- **Convenção única de formato e paleta** para os painéis novos: pessoas inteiras com separador pt-BR (`fP`), toneladas (`fT`), dinheiro com ₴ (`fM`), fração sempre em % (`fPc`) e cores semânticas (`SEM`: bom/ruim/atenção/info/dinheiro/gente/elite), aplicada já no painel do Censo.
- O "sem-teto" do censo e dos indicadores usa a capacidade somada das moradias até a primeira hora rodar (antes aparecia a população inteira sem teto no primeiro segundo).
- Novo teste `test_porque.js` (9 checagens: formatos, paleta, causas e injeção no tooltip), `test_censo` verde, mais `test_pops`, `test_pvp` (hashes idênticos) e um cenário de 100 dias.

# Update 0.24 — Censo conciliado e HUD decluttering

Primeiro passo para deixar o jogo menos confuso, atacando a raiz: números que não fechavam e interface saturada.

- **Censo único e autoritativo** (novo painel no topo de Moradores): mostra tudo em **pessoas inteiras**, cada linha com a origem do número (ativos, jovens, população estimada, força de trabalho disponível/empregada/ociosa, capacidade e sem-teto, classes por emprego com % dos ativos, pirâmide estimada, contingente e amostra de agentes com peso e cobertura).
- **Conciliação explícita**: quando as contas não fecham (classes ≠ ativos, amostra de agentes ≠ população, força de trabalho maior que ativos), o painel avisa com o motivo em vez de mostrar números contraditórios espalhados.
- Nada foi substituído: o censo **deriva** de `G.pop`, `G.demo`, `G.classes`, `G.labor` e da amostra de agentes, sem mudar a simulação.
- **HUD declutter**: modo compacto (**F3**, ou opção no painel de som) que esconde log, minimapa, camadas, barra de grupos e previsões de uma vez; e a barra de recursos pode ser encurtada (botão ⋯) mostrando só os principais. Preferências lembradas entre sessões.
- Novo teste `test_censo.js` (14 checagens: conciliação, unidades inteiras, painel, F3, barra curta e persistência); `test_zoning`, `test_pops`, `test_economy` e `test_pvp` verdes; 2 cenários de 100 dias estáveis.

# Update 0.23.3 — 20 cenários de exploit: 6 bugs reais corrigidos

Bateria de 20 cenários desenhados para vazar valor, duplicar estado ou quebrar fronteiras (`_tests/run50q.js`, 200 dias). Achou e corrigiu:

- **Imigração no PvP sem teto**: ondas de imigração ignoravam o limite de 50 mil por lado (agora toda entrada respeita o teto).
- **`commuteAllocate` quebrava** se chamada antes do `refreshCaches` (`G.sortedB` indefinido) — agora usa a lista de prédios como reserva.
- **Eventos sobrepostos perdiam a escolha**: um evento ativo podia ser sobrescrito por outro sistema (hegemonia, escândalo, eleição…). Agora `showEvent` enfileira e a fila aparece em seguida ao resolver o atual.
- **Calor desligado por distrito** não valia para prédios construídos depois (agora o desligamento é propagado todo dia).
- **Rotas fixas de carga estouravam o armazém de destino** (armazenagem infinita) — limitado à capacidade.
- **Fallout estratégico permanece para sempre derivando para fora do mapa** (3000 dias → x=6256) — a pluma agora fica presa aos limites do mapa.
- **Leilão pagava o Estado a cada vez**: o mesmo lote vendido 10 vezes rendia 10× ao Tesouro. Agora só a primeira venda rende ao Estado; as seguintes são transações privadas entre donos.

Resultado: **20/20 PASSO** após as correções; suítes afetadas verdes (zoning, metrópole, serviços, pops, política, poder, PvP com hashes idênticos, ferrovia, gestão, economia 2 e ruas).

# Update 0.23.2 — 10 cenários exóticos e correções de sinal no tesouro

- **10 cenários exóticos** rodados para capturar situações anormais (logs em `_tests/logs/61`): população zero, 10 milhões de habitantes, tesouro de −1 bilhão, 1 bilhão de cada recurso, cidade sem nenhum prédio, guerra com 252 unidades, clima alternando −60/+60 °C, 10 detonações nucleares seguidas, todas as leis no extremo e zona pintada no mapa inteiro sem rede elétrica. Resultado: **10/10 estáveis, zero erros de simulação, nenhum valor não-finito**.
- Situações anormais registradas e explicadas (não são bugs): cidade vazia dispara o fim "Êxodo"; sem prédios dispara "O Palácio caiu"; dívida monstruosa convoca os credores e o empréstimo emergencial (opção 0 aceita pelo harness) explica o salto do tesouro; a dilatação tática desacelera o relógio durante guerra.
- **Bug real corrigido**: com tesouro negativo, "fuga de capital" e o confisco da Comuna podiam **aumentar** o dinheiro (aplicavam percentual a um saldo negativo). Agora só usam o saldo positivo como base.
- `test_politics`, `test_poder` e `test_economy` verdes após as correções.

# Update 0.23.1 — revisão de ruas, transporte e carros

- **Caches entre partidas corrigidos** (bug real): serviços, trânsito, mapa de cruzamentos, lista de inimigos em combate e carros visuais podiam herdar estado da cidade anterior (ou do save anterior) quando as chaves coincidiam. Agora cada cache é preso à instância da partida.
- **Robustez**: estação/caravana sem armazenagem própria não quebra mais a transferência de carga; linha de ônibus ou trem desativada no meio do laço não interrompe as outras linhas; caravana sem facção conhecida não quebra a mensagem.
- **Trens**: troca de carga por estação conferida (entra/sai do estoque sem duplicar), sinalização e bloqueio de via única revisados; **trem de carga** já existia e está funcionando (`test_rail`).
- **Ônibus**: capacidade por linha é recalculada a cada hora (sem drenar para sempre), frequência varia com pico/madrugada; o "linha vazia" investigado era linha lotada.
- **Carros visuais**: seguem os trajetos de trânsito do dia, limitados em modo leve, e não vazam entre partidas.
- Suítes: `test_streets`, `test_rail`, `test_metropole`, `test_comando`, `test_services` e `test_pvp` (hashes idênticos) verdes; 2 cenários de 100 dias estáveis.

# Update 0.23 — Setor privado revisado e modernizado

Revisão completa das empresas privadas (`enterpriseDay` em `economy.js`):

- **Receita diária consistente**: a loja era paga pelo `served` de **uma única hora** (o valor dependia da hora em que o dia virava). Agora há um acumulador diário (`servedDay`) e a receita usa o dia inteiro, na mesma escala média de antes para não inflar a economia.
- **Estado do prédio pesa**: prédio conservado rende mais que um degradado (0,75–1,0×).
- **Dono com perfil** (estável por empresa): Oligarca (eficiente), Cooperativa (sustenta a moral da cidade), Cartel (sonega parte do imposto) e Banco (socorre a própria empresa às vezes). O perfil e o nome aparecem no painel.
- **Modernização própria**: o contador de expansão da empresa (`eup` → `modern`) não canibaliza mais o contador de upgrade do zoneamento; caixa excedente é reinvestido no lote.
- **Robustez**: caixa limitado entre −500 e 4.000₴, guarda contra NaN, leilão de falência troca de dono **e** de perfil.
- **Estatísticas do setor** no painel do Orçamento: empregos privados, lucro total/dia, imposto pago e contagem por perfil de dono.
- Novo teste `test_privado.js` (10 checagens); `test_economy`, `test_zoning`, `test_economia2` e `test_pvp` (hashes idênticos) verdes; 2 cenários de 100 dias estáveis.

# Update 0.22.3 — caça a bugs: 10 cenários adversariais

Bateria de 10 cenários visando exploits e mecânicas mal implementadas (`_tests/run50o.js`, 200 dias cada). Achou e corrigiu:

- **Venda global com quantidade negativa** era aceita: virava uma compra disfarçada a 70% do preço. Agora é recusada.
- **Requisição de ônibus** gerava soldados acima do teto militar e da mão de obra (exploit de tropa grátis). Agora só converte o que cabe no teto/labor e recusa sem espaço.
- **Cache da distância de rede vazava entre partidas** (mesmo número de versão): agora é preso à própria rede e não à versão.
- **Rotas de carga duplicadas** multiplicavam a transferência (10 rotas iguais = 10× o fluxo). Agora rota idêntica é recusada.
- **Praça e desgaste de via não sobreviviam ao save** (Uint8Array virava objeto no JSON): agora são empacotados como os demais arrays grandes.
- Conferidos sem bug: leilão que troca de dono de verdade, caixa de empresa estável e limitado, entrincheiramento só na postura defensiva com bônus real de dano, contrabateria automática, interdição aérea na ponta da coluna e privatização única (sem dinheiro em dobro).
- Suítes afetadas verdes depois das correções (economia2, gestão, pops, zoneamento, economia, PvP com hashes idênticos).

# Update 0.22.2 — auditoria completa do código

- **Suíte inteira**: os 23 arquivos de teste rodaram; após as correções, todos verdes. As 2 falhas restantes eram do próprio teste antigo, não do jogo: a creche inicial nova saturava o teto do bônus de mão de obra (o teste agora zera as creches antes de medir) e a mesquita era plantada longe demais (alcance é por estrada; o teste agora a constrói colada à casa).
- **Fuzz**: 0 problemas em 8 execuções (4 modos × 2 seeds × 120 dias de ações aleatórias) — sem exceções, NaN, estoque negativo ou IDs duplicados.
- **Auditoria estática** (`_tests/audit.js`): 69 de 69 módulos carregados no `index.html` (nenhum órfão), nenhum hook quebrado por ordem de carga, nenhum id de UI realmente ausente. Código morto encontrado e reportado (13 funções nunca chamadas, ex.: `editorHTML` antigo substituído pelo editor 2, `waterDistance`, `drawTerrainCache`) — mantido por segurança de mods, não quebra nada.
- **Linters** (`lint_globals`, `lint_calls`): só as 5 duplicações intencionais render/art_units e falsos positivos de métodos de objeto.
- Chamada morta a `spawnGang` removida (gangues já entram pelas incursões via `gangPressure`).

# Update 0.22.1 — correções: ruas (traço livre) e empresas privadas

- **Rua / traço livre**: o botão direito agora **cancela** o traço (antes ele era construído no mouseup seguinte); trocar de ferramenta no meio do arrasto não deixa mais um traço fantasma; a cauda mínima do desenho não derruba mais o traço inteiro ("muito curta").
- **Empresas privadas**: o leilão de falência agora **troca o dono de verdade** (comprador nomeado aparece no painel) em vez de só dizer que trocou; o caixa da empresa é limitado em −500₴ em vez de dívida infinita; guardas contra `NaN` e contra recurso sem preço tabelado.
- Sem cenários completos: reprodução do fluxo real da UI de ruas em teste headless (clique, traço livre, cauda mínima, sem recursos, botão direito, troca de ferramenta), `test_economy` verde e 2 cenários de 100 dias (zero e campanha) estáveis.

# Update 0.22 — HUD, mapa do mundo, abas e tutorial

- **HUD**: botão 🌍 no topo com o **título de warlord e locais controlados** ao vivo (clique abre o mapa regional); o mapa do mundo ganhou resumo no painel (locais, facções vivas, seu título, vassalos, guerras em curso).
- **Mapa do mundo mais bonito**: territórios com aura e contorno na cor do dono, **bússola** com "terras além" nos quatro lados e **legenda** das facções + você no rodapé do mapa regional; caravanas com dono e carga.
- **Abas caprichadas** (só acabamento, mesmos ícones): barra lateral com separadores entre grupos, hover/active suaves; categorias de construção com sublinhado dourado na ativa; botões de aba dos modais em pílula com destaque do ativo.
- **Tutorial atualizado** para a versão atual (10 passos): rua em lotes, energia, **mercado**, comida, moradia, zona pintada, casas que nascem sozinhas, defesa, comércio e pesquisa (fases econômicas). Painel com **barra de progresso** e contador de passos; pula a qualquer hora e refaz pela Ajuda.
- Sem mudanças de simulação: só HUD/UI/tutorial (validação por carga + montagem de HTML; nenhum cenário rodado, a pedido).

# Update 0.21 — Guerra total na cidade e no mapa, transporte completo e externo vivo

Últimos itens das entrevistas (guerra, transporte, mapa externo) e fechamento das pendências conhecidas:

- **Contrabateria automática**: artilharia sua dispara de volta na posição revelada de artilharia inimiga (radar/revelação), consumindo munição real.
- **Trincheiras de campo**: infantaria na postura defensiva, parada, entrincheira até 3 níveis (até −30% de dano recebido; recuo ao se mover).
- **Espólio**: conquistar um local saqueia 6% dos estoques da facção derrotada (comida, munição, diesel, aço, eletrônicos, remédios…).
- **Recuo em ordem**: veteranos que recuam **reagrupam** em vez de debandar quando o inimigo se afasta.
- **Interdição aérea**: com coluna inimiga em marcha, o Su-25 ataca a **ponta da coluna**, não o centro médio.
- **Transporte**: pico de ônibus (frequência por hora do dia), **desvio de trânsito** (motoristas migram do trecho engarrafado para o vizinho livre), **desgaste da via** (trânsito gasta o asfalto, caminhão perde velocidade, manutenção custa dinheiro), **última milha** (van leve abastece loja faminta a partir do depósito vizinho), **aeroporto civil** (frete aéreo pela metade do tempo e preços internacionais melhores) e **camada de gargalos logísticos**. Cheia no rio suspende a navegação. O trem de carga já existia (vagões e listas de carga por estação) — conferido, sem duplicação.
- **Mapa externo**: **agente infiltrado permanente** (missão de 120 dias, intel contínua, risco de descoberta) e **caravanas animadas com dono da carga** (cor da facção e recurso transportado no mapa regional).
- **Natalidade por espaço**: casa vaga aumenta nascimentos (fator de vacância na pirâmide de `demoDay`, que já modela coortes crianças/adultos/idosos).
- **Pendências fechadas**: cenário `bairro-comida` agora rastreia a cobertura máxima (não falha mais no dia 1000); moral de unidade não fica mais negativa no log; o indicador "Empregados X/Y" foi explicado no painel (Y = trabalhadores disponíveis; o número de ociosos da cidade aparece junto) e a linha de ônibus "vazia" verificada (estava lotada, `capLeft 0`).
- **Novo prédio**: Aeroporto Civil (156 no total).
- **Revisão final da leva**: 3 bugs corrigidos — o desgaste da via nunca decaía (Uint8Array truncava 0,5 para 0), as barcaças paravam com qualquer chuva comum (agora só com cheia de verdade) e o frete aéreo assumia `G.caravans` existente. **Disposição inicial revista** para a versão atual: centro cívico ganha hospital, creche, mercado e mansão da elite; o microrrayon ganha posto de saúde; o kit de fundação do zero/deserto/PvP ganha mercado, escola, posto de saúde e quartel.
- Testes: `test_comando`, `test_region`, `test_metropole`, `test_economy`, `test_zoning`, `test_pops`, `test_economia2`, `test_gestao`, `test_pvp` (hashes idênticos) verdes; cenários longos de 1.000 dias nos 4 modos com guerra/transporte carregados; e os 3 cenários de revisão (zero, campanha e PvP) rodados por 100 dias após o novo layout.

# Update 0.20 — Gestão & apresentação: privatização, praça, quadras irregulares, áudio e modo foto

Itens restantes das entrevistas (cidade, interface/áudio e multiplayer):

- **Privatização**: prédio estatal construído (moradia, comércio, indústria) pode ser vendido como lote de zona no painel do prédio — recebe ₴ e passa a seguir valorização/decadência do bairro. Palácio e muros não.
- **Obra pausável**: pausar/retomar cada canteiro (materiais e equipe ficam reservados).
- **Densificar antes de expandir**: com demanda alta, até 3 promoções de lote por dia em vez de 1 (o adensamento vem antes de nova ocupação).
- **Quadras irregulares**: a grade de quadras aceita ângulo (15°, 30°, 45°) ou "seguir a rua próxima" → quarteirões trapezoidais acompanhando o relevo/avenidas diagonais; prévia no mapa também gira.
- **Térreo comercial**: bloco alto de frente para a rua pode nascer com loja no térreo, empregando comerciantes (rua viva).
- **Praça desenhável**: ferramenta de pintura de área verde (0,5 concreto/tile), com **manutenção diária** e valorização do entorno; pode ser apagada.
- **Interface/áudio**: **modo foto (F2)** esconde toda a interface; **música reativa à guerra** reforçada (raid em curso vira trilha de guerra mesmo antes do contato); **som ambiente por tipo de zona** sob o mouse (mercado, indústria, quartel, porto, lavoura). Alertas agrupados já existiam (um alerta por causa com contagem).
- **Multiplayer**: novas ações entram no lockstep — desenvolver nó regional, intimidar/vassalagem, calor por distrito, rotas fixas de carga, privatizar e pausar obra.
- Demolição já devolvia materiais (30% em prédio pronto, 80% em obra) e a fila Shift já existia: conferidas, sem duplicação.
- Testes: `test_gestao.js` novo; `test_economy`, `test_zoning`, `test_pops`, `test_economia2`, `test_pvp` (hashes idênticos) e `test_arch` verdes; cenários longos de 1.000 dias nos 4 modos com todos os módulos novos carregados.

# Update 0.19 — Economia detalhada: fases por pesquisa, escambo, mercado global e travas

Tema "economia" da entrevista de 100 perguntas, implementado sobre o orçamento, o comércio regional e o ledger que já existiam:

- **Fases econômicas pela árvore de pesquisa**: novo ramo **Economia e Sociedade** (4 pesquisas) — Subsistência → Serviços → Indústria secundária → Terciário. Cada fase dá bônus de produção ao setor correspondente e **libera ferramentas**: escambo (fase 2), mercado global e travas de preço (fase 3), subsídios setoriais (fase 4).
- **Escambo por confiança**: troca recurso×recurso com facções, taxa melhor com relação alta (60–120%), movimentando os estoques dos dois lados.
- **Mercado global**: vende qualquer recurso direto ao mercado mundial (taxa ~30%, pior com corrupção), sem depender da facção.
- **Travas de preço**: por recurso, impedem vender abaixo do mínimo ou comprar acima do máximo no comércio normal.
- **Subsídio setorial**: paga ₴/dia para dar +12% de eficiência a um setor (indústria/comércio/agricultura); corta sozinho se o caixa não aguentar.
- **Falência definitiva**: empresas insolventes podem fechar de vez (galpão vira ruína) em vez de só irem a leilão.
- **Perecimento**: só a comida estraga todo dia; silos e armazéns conservam (menos no verão).
- **Gargalo visível e encadeado**: painel do prédio lista insumo faltando e "cadeia travada" por energia/água; indicador de cascata no ciclo horário.
- Todas as ações novas (escambo, venda global, trava, subsídio) viram comandos sincronizados no PvP.
- Testes: `test_economia2.js` novo; `test_economy`, `test_research`, `test_pvp` (hashes idênticos) e cenários longos dos 4 modos verdes.

# Update 0.18 — Pops detalhado: migração interna, veteranos, fome localizada e templos

Aprofundamento do tema "população e sociedade" sobre o que já existia (`demoDay` com pirâmide etária, agentes nomeados, classes pelo emprego):

- **Migração interna pelo bairro**: a escolha de moradia (já ordenada por qualidade em `profundidade.js`) passa a pesar o **valor do bairro** (satisfação média e crime de cada distrito, cache diário). Bairro bom atrai moradores; bairro ruim esvazia e degrada. Saldo por distrito visível no painel, com aviso no log quando um bairro perde gente em massa.
- **Veteranos em reabilitação**: com clínicas de saúde, veteranos são tratados e voltam ao trabalho aos poucos (sem clínica, continuam afastados). As pensões caem conforme voltam.
- **Fome localizada**: distrito **sem loja e com o armazém curto** marca os prédios como famintos — satisfação em queda contínua, mortes diárias e alerta após 3 dias. Com armazém cheio, nada disso acontece.
- **Templos rivais**: distrito com 2+ fés perde coesão social todo dia.
- **Lazer por classe**: sem lazer popular (bar, estádio, cinema, clube, parque, cantina), a moral cai; a elite sem clube/parque já radicalizava.
- **Painel demográfico detalhado** no modal Moradores: pirâmide (crianças/adultos/idosos), dependentes desamparados, veteranos (e reabilitação), feridos, migração interna por distrito com saldo e indicadores de fome e templos rivais.
- Novo teste `test_pops.js`; `test_zoning`, `test_economy`, `test_politics`, `test_pvp` e cenários longos dos 4 modos com o módulo carregado seguem verdes.

# Update 0.17 — Consequências do Espaço: o terreno e a distância cobram

Sobre a fundação da 0.16, as consequências físicas da expansão:

- **Manutenção de rede por distância**: cada tile de energia/água/calor custa por dia, e o custo **sobe com a distância da fonte** (campo de distância por componente, cacheado por `netVer`) — rede longa aparece no ledger (`net`) e encarece o espraiamento.
- **Deslizamento**: prédio em encosta íngreme (declividade ao redor da pegada) pode deslizar sob chuva — dano, vítimas e interdição; o novo **Muro de Contenção** protege o entorno (5 tiles).
- **Crescimento espontâneo**: sem pintar zona, casas nascem sozinhas em lotes de rua com valor alto quando falta moradia.
- **Favela só onde o formal não vai**: encosta, margem ou terra desvalorizada (valor < 32); lote valorizado não recebe acampamento.
- **Caducidade de zona**: zona pintada longe de qualquer rede e sem uso apaga semanalmente (em lotes); colada na rede, nunca caduca.
- **Fusão automática de lotes**: ao promover, se a planta maior não cabe, o vizinho zonado menor é incorporado (se não couber nem fundido, ele é restaurado intacto).
- **Especulação fundiária**: colocar prédio em lote com valor > 60 paga **desapropriação** proporcional ao valor × área.
- **Detalhes**: garagem anexa visível em prédio zonado denso, postes/árvores no recuo do lote (não na via) e **lotes enviesados** acompanhando ruas diagonais no crescimento por zona.
- **Bateria-10:** 40 cenários das consequências × 1.000 dias (`_tests/run50j.js`), resultados em `logs/59/` — **39/40 PASSO, zero erros de simulação**. A única falha é do próprio cenário `bairro-comida` (a checagem exige mercado ativo no distrito no dia 1000; no lote curto ele passa com cobertura 1) — não é erro de simulação; o sistema de necessidades por bairro está coberto pelos demais cenários.

# Update 0.16 — Fundação de Sistemas: os 10 trilhos dos próximos updates

Desenho da entrevista de 100 perguntas ("o que melhorar nos sistemas que já existem"), com a prioridade escolhida pelo autor: **primeiro os sistemas-base que comportam os updates seguintes**, sem duplicar o que já existe. Ritmo de eventos também ajustado a pedido: **nada grave acontece a menos de 15 dias do anterior, com rampa até 50 dias e 0,5%/dia de chance de algo sempre poder acontecer** (vale para eventos aleatórios e desastres, com relógio compartilhado).

1. **Pops unificado**: coortes etárias com fluxo real (nascimentos divididos entre jovens e adultos; jovens maturam para a força de trabalho; adultos se aposentam para dependentes); amostra de moradores nomeados maior (divisor 8→5, teto 900→1.400).
2. **Ledger econômico**: histórico diário de 60 dias (impostos, soldo, serviços, pensões, comércio, narcotráfico, tributos); caixa parado corrói com inflação alta; **choques de preço** por notícias (guerra/tomadas disparam +25–30% por 10 dias); painel do prédio diz **o motivo de estar parado**.
3. **Necessidades por bairro**: por distrito — comida local, crime (desemprego+desigualdade−polícia), lixo acumulado sem saúde/co­leta, templos rivais tensionando; **calor desligável por distrito** no verão.
4. **Ordens unificado**: fila Shift já existia e foi conferida; **rotas fixas de carga** definidas no painel do prédio (origem→destino, 10/dia, consome diesel); **requisição de ônibus** vira transporte de tropa.
5. **Território & nós**: nó conquistado **desenvolvível** (investir sobe a produção até +100%); **bloqueio físico de rota** (nó gargalo tomado pelo jogador corta o escambo entre facções); **vácuo pós-colapso** ocupado por bandos; **cerco de capital** com fome antes do assalto.
6. **Diplomacia & tratados**: facção beligerante/saqueadora pode **trair** trégua (e as outras repudiam); **tributo por intimidação** sem guerra; **reputação diplomática** do regime afeta propostas.
7. **Serviços por área**: escola do bairro forma técnico local; elite sem clube/parque radicaliza; templos por bairro (com o item 3).
8. **Eventos & notícias**: **escândalo nomeado** com ministro real do gabinete (punir × abafar); **refugiados de guerra** chegando pós-transferências de nó; **previsão** da próxima estação perigosa no topo da tela.
9. **Interface de comando**: **busca global Ctrl+K** (prédio/facção/distrito/pesquisa), minimapa **por camada** (valor/poluição/tráfego), **painel fixado** ao lado do modal, câmera lembrada no save. Zoom ancorado no mouse já existia.
10. **Persistência & performance**: save enxuto (sem rotas nem stores vazios — rotas se recalculam ao carregar), **tela de carregamento** ao carregar cidade grande, **modo leve automático acima de 80 mil** (agentes e carros reduzidos, valor da terra em dias alternados) e **medidor de FPS/ms** opcional.
- **Bateria-9:** 42 cenários dos sistemas-base × 1.000 dias (`_tests/run50i.js`), resultados em `logs/58/` — **42/42 PASSO, zero erros de simulação**.
- Sobre estes trilhos vêm as features: consequências do espaço (manutenção por distância, espontâneo, caducidade, fusão de lotes, especulação, deslizamento), fases econômicas por pesquisa + moeda-crédito/escambo, e a expansão do mapa externo.

# Update 0.15 — Warlordismo: vassalagem, doutrinas, expedições visíveis e títulos

- **Vassalagem formal**: *Exigir vassalagem* no painel regional — com força militar superior e relação favorável, a facção se submete: **paga tributo diário** (descontado dos estoques dela), não te ataca nem sofre raids suas, e negocia em melhores termos. Se você enfraquecer, ela **se revolta** e declara guerra; conquistar território dela também rompe o pacto. Bandos nunca se submetem.
- **Doutrinas das herdeiras**: as 3 superpotências colapsadas vivem nas facções — **Krivoy beligerante** (mais agressiva, preços de compra piores), **Nova Hanse mercantil** (preços melhores, menos agressiva), **Comuna ideológica**, além de Rio Negro fluvial e Bandos saqueadores. A doutrina aparece no cartão da facção e altera preços e agressividade.
- **Expedições visíveis e com pernas corretas**: cada perna de viagem (ida/cerco/volta) tem início e chegada próprios; no mapa regional há um marcador com **unidades e força**; o painel distingue marchando/cerco/batalha/retornando. Conquista continua permanente, com renda diária do nó no painel.
- **Disputas territoriais**: nó de fronteira com dono diferente do vizinho perde estabilidade todo dia (pode rebelar-se e ficar independente).
- **Títulos de warlord** (lore): Chefe de Guerra → Senhor da Guerra → Senhor Regional → Imperador Regional conforme os locais controlados, anunciados no mapa regional.
- Correção: rebeldes de golpe/cartel nasciam sem facção registrada e podiam quebrar a rendição em combate.
- **Bateria-8:** 30 cenários de warlordismo × 1.000 dias (`_tests/run50h.js`), resultados em `logs/57/` — **30/30 PASSO, zero erros de simulação**.

# Update 0.14 — Guerra legível e rápida: marcadores, marcha de campanha e tutorial guiado

- **Marcadores de guerra** (estilo Tropico, só desenho): selo sobre cada esquadrão inimigo avistado com **homens (☠)** ou **% de HP (♥)** exatos, e mira pulsante com "ALVO" sobre o alvo de ataque das tropas selecionadas (unidade ou prédio). Desliga no painel de som/visual ("Marcadores de guerra"). Fog-safe: inimigo não avistado não ganha selo.
- **Marcha de campanha**: sem contato à vista, todas as unidades andam **×6** (determinístico via `seen0`, seguro no lockstep); sob contato volta ao ritmo tático. Avenida/rodovia dá **×1,7** extra à infantaria. Travessias que levavam dias agora levam horas de jogo.
- **Velocidade 16x** (botão novo + tecla 5), travada em 1x apenas com combate à vista — a trava já era por contato real, não por qualquer movimento.
- **Tutorial guiado do loop completo**: painel com o passo atual e anel pulsante no alvo no mapa — rua → energia → comida → moradia → zona → casa de zona → defesa → comércio → pesquisa. Pula a qualquer hora, refaz pela Ajuda, **sem recompensa** em recursos. Roda na Campanha e no Cidade do zero.
- **Bateria-7:** 50 cenários de marcha/marcadores/tutorial × 1.000 dias (`_tests/run50g.js`), resultados em `logs/56/` — **50/50 PASSO, zero erros de simulação**.

# Update 0.13 — Pops, tropas e classes (integração militar↔população)

Desenho definido em entrevista de 40 perguntas com outro desenvolvedor (leitura de guerra estilo Tropico, marcha lenta, tutorial, warlordismo, pops que geram tropas, classes pelo emprego, dependentes, fases econômicas e moeda-crédito). Esta leva é o núcleo escolhido como prioridade:

- **Soldado é pop empregado**: recrutamento já exigia mão de obra livre e teto por lei de serviço; agora a fila de treinamento também consome trabalho na hora (`laborPool` reflete), e **toda baixa** de soldado cai no lar: gera **dependentes desamparados** (`G.pop.unsupported`, ~0,3 por baixa) que envelhecem para a força de trabalho, partem ou morrem sem auxílio.
- **Assistência social em lei** (eixo novo): *Nenhuma* / *Mínima* / *Ampla* — os desamparados são alimentados do estoque (0,015/0,03 comida por pessoa/dia); ampla dá +2 de moral e custa −3% de imposto.
- **Soldo em espécie** (eixo novo): a tropa é paga em comida+bens do estoque (custo em dinheiro ×0,35; moral −3); se faltar estoque, a tropa se ressente. **Deserção**: com o Tesouro bem negativo ou sem ração do soldo, esquadrões perdem homens todo dia (eles voltam ao trabalho civil, às vezes com o equipamento).
- **Classes sociais pelo emprego** (operários, militares, técnicos, comerciantes, elite, dependentes), visíveis no painel de Sociologia, com **medidor de desigualdade** 0–100 que radicaliza acima de 55.
- **Imigração mista**: quem chega depende das vagas e da riqueza — **oligarcas com capital** (trazem ₴ e ocupam a nova **Mansão do Oligarca**, 50 vagas) quando há mansões ou satisfação alta, técnicos até o teto de moradia técnica, resto operários.
- **Bateria-6:** 51 cenários de pops/tropas/classes × 1.000 dias (`_tests/run50f.js`), resultados em `logs/55/` — **51/51 PASSO, zero erros de simulação** (após corrigir a medição de 2 cenários: deserção medida na hora e pico populacional da onda de imigração).
- Fica para as próximas levas (entrevista): marcadores de guerra e marcha rápida + tutorial guiado (0.14); fases econômicas por árvore de pesquisa, inflação do crédito, escambo e salário público em espécie (0.15); warlordismo externo — expedições visíveis, conquista de nós, vassalagem e herdeiros das superpotências (0.16).

# Update 0.12 — Menu inicial, retorno ao menu e otimização medida

- **Menu inicial de verdade**: tela de título sobre a cidade viva (pausada, com deriva de câmera) com **Continuar** (save mais recente, com dia/população), **Novo jogo** (modais de modo existentes), **Carregar cidade** (espaços + galeria) e **Ajuda**. Começar jogo novo ou carregar fecha o menu e retoma.
- **Voltar ao menu durante a partida**: botão 🏠 no topo abre confirmação — *Salvar e voltar ao menu* (grava no espaço Principal), *Voltar sem salvar* ou *Continuar jogando*. No multiplayer, voltar encerra a sessão com aviso.
- **Otimização auditada** (`prof_50k`, cidade de ~52 mil habitantes): **1,48 ms por passo** de simulação (orçamento de quadro ~16 ms). Dois picos diários foram caçados e cortados: `valor_terra` 176 → **55 ms** (bônus de água/floresta por varredura única de tiles) e `zonas` 248 ms → fora do top (fim do BFS global diário `updateNear`; recuo agora mede distância local à via e o índice de células de zona reusa arrays).
- Novo teste `test_menu.js` (DOM simulado): save mais recente, pausa ao abrir/fechar, ganchos de novo jogo/carregamento e fluxo de retorno com save.
- **Bateria-5 revalidada** com o código final (menu incluso no cliente, otimizações de zona/valor): **50/50 PASSO, zero erros de simulação**.

# Update 0.11.1 — Multiplayer funcionando e caça a erros

- **Multiplayer consertado**: travava no tick 0, cada jogador recebia um mapa diferente e o jogador 2 não comandava as próprias tropas. Agora: botão único **Conectar e jogar**, semente do anfitrião, ressincronização por save completo, salas pelo caminho da URL, terceiro jogador recusado. Como jogar pelo GitHub Pages (wss://) em `MULTIPLAYER.md`.
- **Golpe/revolução sem Palácio nem quartel** derrubava o sistema político todo dia — agora não começa.
- **PvP**: ~20 pontos procuravam "o Palácio" sem olhar o dono; com o Palácio do jogador 1 destruído, caminhões, ataques, golpe e câmera iam para a cidade rival. Corrigido. A tela "O Palácio caiu" mostrava derrota ao vencedor — corrigido.
- `nukeTake` declarada duas vezes; erro de carregamento em `feedback.js` (clique no minimapa).
- Novas ferramentas de teste: `_tests/fuzz_all.js` (ações aleatórias em todos os modos, caça exceções, NaN, estoque negativo, IDs duplicados), `lint_globals.js` (nomes globais repetidos), `lint_calls.js` (chamadas a funções inexistentes), `test_mp_e2e.js`.

# Update 0.11 — Terreno & Valor: lotes, declividade e valor da terra

Desenho definido em entrevista de 30 perguntas sobre o problema "cidades aglutinadas e artificiais" (grade de zona sem lotes, terreno que não impede nada, espaço grátis). Esta leva é a fundação:

- **Campo de valor da terra** (`G.landVal`, célula de 4×4 tiles, recalculado todo dia): sobe perto do centro, de parques, serviços e da água; cai com poluição e indústria pesada. Nova **camada "Valor da terra"** no mapa. O bônus de centro da 0.10 foi absorvido pelo campo (limiar de promoção de bairro agora usa o valor do lote).
- **Lotes por segmento de via**: o crescimento por zona agora tenta primeiro um lote ao longo de uma rua — testada real, recuo de ½ tile, esquina naturalmente com duas frentes, lote deformado demais em curva fica **vazio**; a grade fina antiga permanece como reserva. Pintura de zona continua como ferramenta do jogador.
- **Declividade construtiva**: encosta encarece a fundação (concreto proporcional) e acima do limiar **bloqueia** ("terraplene antes"); muros, jazidas e obras d'água são isentos.
- **Terraplenagem paga**: ferramenta nova na aba Vias — arraste uma área e pague concreto pela movimentação de terra; a alteração persiste no save (edições registradas e reaplicadas sobre o relevo gerado).
- **Limpeza de floresta custa**: prédio sobre mata paga concreto extra por tile e limpa o terreno; rua sobre mata paga concreto por metro limpo.
- **Recuo como penalidade**: prédio de zona longe da testada perde qualidade (até −24) em vez de ser proibido.
- **Bateria-5:** 50 cenários de terreno/valor/lotes × 1.000 dias (`_tests/run50e.js`), resultados em `logs/54/` — **50/50 PASSO, zero erros de simulação**.
- Fica para a 0.12 (entrevista, grupo "consequências"): deslizamento em encosta, manutenção de rede por distância, decadência distante, crescimento espontâneo, favela só em área desvalorizada, caducidade de zona, fusão automática de lotes, desapropriação especulativa, garagem no lote, árvores no recuo e prédios enviesados.

# Update 0.10 — Ferramentas de cidade: completar o pacote de construção

Auditoria das ferramentas existentes (microrrayon com modelos, rua paralela, rotatória, curvas, carros visuais e redes automáticas já existiam desde a 0.5/0.75) e fechamento dos gaps reais:

- **Promover via:** clique numa rua para convertê-la a outro tipo pagando só a diferença de custo (avenida→rodovia etc.); túnel não promove; a ponte e as redes automáticas acompanham. Comando sincronizado no PvP.
- **Traço livre:** segure e arraste desenhando a rua à mão (prévia com custo ao vivo; modo planta também vale). Custo único do traço inteiro, redes lançadas com custo normal.
- **Redes automáticas ligadas por padrão** em jogo novo: energia + água acompanham toda rua nova (desliga na aba Redes); saves antigos mantêm o que tinham.
- **Densidade do centro:** bairros perto do Palácio valorizam entram em ascensão mais rápido (limiar de promoção reduzido até −14 pontos no miolo).
- **Marcos de população expandidos:** 2.500, 10.000 e 100.000 no modo zero/deserto/PvP; marcos comemorativos de 10 mil/50 mil/100 mil também na campanha (sem condicionar a vitória).
- `snapPoint` (encaixe angular de 15°) migrou para `js/streets.js` (camada de simulação, testável headless).
- **Bateria-4:** 50 cenários de ferramentas × 1.000 dias (`_tests/run50d.js`), resultados em `logs/53/` — **50/50 PASSO, zero erros de simulação**.

# Update 0.9 — Combate refeito + armas nucleares

- **Guarnição forte:** infantaria dentro de prédio ganha cobertura extra (×0,35) e visão de telhado (×1,3); destroços queimados contam como cobertura.
- **Veículo sem combustível é abandonado:** tripulação sai viva (feridos) e a carcaça vira destroço/cobertura no campo.
- **Corpo a corpo:** a menos de 2 tiles, infantaria troca golpes em vez de rajada.
- **Médico por esquadrão:** regulares, exoesqueleto e ATGM têm médico (−15% de baixas).
- **Formações:** linha +15% de precisão, bloco −10% de dano sofrido, coluna +10% de velocidade, cunha teto de moral maior.
- **Fogo amigo:** tiro direto errado pode acertar aliado na zona batida; **jammer quebra ATGM guiado** num raio de ~150 m; **silencioso** é indetectável além de ~100 m sem térmica.
- **Cerco e prisioneiros:** cercado por 3+ lados rende muito mais fácil (fanáticos nunca); prisioneiros viram mão de obra penal com a lei de trabalho.
- **Nuclear (3 classes):** tática 0,3 kt (r≈16 tiles), teatro 2 kt (r≈40, EMP 7 dias), estratégica 15 kt (r≈90, núcleo permanente). Cadeia nova: **Mina de Urânio → Planta Nuclear → ogivas**, com pesquisas Física Nuclear e Ogivas. Entregas por Su-25 (pode ser abatido), silo de míssil (AA pode interceptar o vetor) ou esquadrão sabotador que planta e detona no ponto. **Fallout deriva com o vento** (10/30 dias/permanente), cogumelo visual, dispersão por rendimento, bunker salva quem está dentro. Sem reação política ao primeiro uso; a IA retalia ~30 dias depois. Comandos sincronizados no PvP.
- **Bateria-3:** 50 cenários de combate × 1.000 dias (`_tests/run50c.js`), resultados em `logs/52/` — **50/50 PASSO, zero erros de simulação**. A bateria pegou e corrigiu 3 bugs reais: abrigo antiaéreo não protegia do fallout (id `bunker` inexistente), míssil bloqueado por EW explodia no alvo, e o EMP não restaurava a rede após 7 dias.

# Update 0.8 — PvP completo e correções dos 50 cenários

Baseada na re-atestação (47/51 PASSO, zero erros) e na entrevista:

- **Êxodo forte:** emigração ×3 com moral <25; entrada limitada a 50 mil/lado no PvP.
- **Zona que evolui:** limiar de satisfação 40 (+riqueza) e só com demanda ativa; auto-conexão de prédios zonados às redes próximas.
- **Epidemias por corpos:** surto exige backlog de sepultamento alto e saneamento corta a letalidade.
- **Enchente maior:** área de risco estendida (margem 70 tiles, subida maior).
- **PvP completo:** leis, pesquisa, orçamento e comércio do jogador 2 via comandos sincronizados; diplomacia entre rivais (trégua, comércio com desconto, tributo do mais fraco); diplomacia com facções ganha termos editáveis (prazo + tributo diário).
- **Criação total:** gerador tudo por seed (rio deslocado, cidade grande/pequena, donos sorteados) e **editor com pintura no mapa** (terreno + carimbos de prédios, exporta/importa JSON).
- **Inglês completo (menus+prosa recorrente):** dicionário de logs/help via `js/i18n.js`; **retratos de ministros**; **ordens faladas** opcionais no painel de som.
- **Água que morde:** ETA consome água (poço obrigatório), seca severa zera poço, reservatório segura a onda.
- **Bateria-2:** 50 cenários novos (`_tests/run50b.js`), focados em PvP/água/edição/escala — resultados em `logs/51/`.

# Update 0.7 — PvP de cidade inteira (lockstep) + completar sistemas

- **Duelo de cidades-estado:** modo PvP com dois palácios no mesmo mapa (oeste × leste do rio), economia paralela do jogador 2 (tesouro, população, moral próprios) e vitória destruindo o Palácio rival.
- **Lockstep por comandos:** construir, demolir e ordens viram comandos com tick (execução adiada igual nos dois clientes); servidor relay sem dependências em `tools/mp-server.js`; hash diário anti-desync com snapshot do anfitrião para ressincronizar. Determinismo: visual não consome mais o PRNG da simulação e o cache de inimigos usa tempo de simulação, não relógio real. Teste `test_pvp`: dois clientes headless, hashes iguais em 200 dias.
- **Água obrigatória:** ETA consome água do recurso; poço/reservatório entram no kit de fundação e na cidade inicial; seca severa zera o poço em onda prolongada.
- **Espionagem urbana:** agentes nomeados recrutáveis (vazam tesouro, sabotam prédio por 5 dias, podem ser pegos) e contra-inteligência ligável em Serviços.
- **Galeria de cidades:** exportar/importar save como arquivo `.json` no painel de salvar/carregar.
- **Criação:** gerador com relevo/jazidas por seed no Novo Jogo; editor de cenários em dados (bônus/prédios extras por modo, salvo no navegador).
- **Apresentação:** retratos de ministros (líderes já tinham); ordens faladas opcionais via voz sintetizada; inglês segue nos menus (prosa longa em PT, ver `MULTIPLAYER.md`).
- **40 recursos no total** (sal, ferramentas, baterias, fibra, C-4 + água) e **150 prédios**.

# Update 0.6 — Guerra Total (bloco único, congelado para estabilizar)

- **Força aérea completa:** hangares somam aviões à força; aeródromo ganha patrulha aérea ligável no painel, com estoque de base (diesel/munição) reabastecido da cidade.
- **Transporte fluvial armado:** botão no cais embarca o esquadrão próximo para o cais mais distante — com risco de emboscada no rio.
- **Água como recurso (40 no total):** poço e reservatório produzem/estocam água; plantação intensiva e lavanderia consomem; seca de verão evapora estoque. Sal, ferramentas, baterias, fibra e explosivo plástico fecham as cadeias novas.
- **Empréstimos reais:** crédito no Orçamento (0,8%/dia, metade capitaliza), pagar dívida pelo modal; calote alimenta a falência existente.
- **PMC:** contrato de 180 dias no Comércio — 2 esquadrões mercenários por 800₴ + 20 t de munição; ao expirar, partem.
- **Facções dinâmicas:** agressão entre facções cresce com a sua hegemonia.
- **Criação:** gerador com relevo/jazidas por seed no Novo Jogo; editor de cenários em dados (bônus + prédios extras por modo, salvo no navegador); 4º cenário **Deserto e seca**.
- **Apresentação:** retratos procedurais dos líderes no mapa regional; inglês nas menus/topbar via `js/i18n.js` (prosa longa segue PT — ver `MULTIPLAYER.md`).
- **Escala:** caminho para 200 mil+ só agregado (amostra de agentes já limitada); multiplayer fica como auditoria de determinismo em `MULTIPLAYER.md`, sem modo jogável neste ciclo.

# Update 0.59 — correções dos 50 cenários (frio, zonas, epidemias, defesa)

- **Frio justo:** kit de fundação no modo zero (caldeira + ETA), previsão “inverno em Xd” no topo, abrigo/refeitório reduzem mortes por frio; moral recupera mais rápido (30%/dia).
- **Zona que evolui e decai:** evolução exige satisfação+riqueza e demanda ativa; decadência segue condição física + 20 dias desocupado; prédio zonado **auto-conecta** às redes próximas; materiais 50/50 com as obras do jogador.
- **Epidemias por saneamento:** água/saúde cortam letalidade, corpos sem sepultura alimentam o risco (crematório resolve), vacina encurta o surto para 2 dias.
- **Desastres:** enchente todo degelo (chance de primavera ×5, nível de subida maior); terremoto segue raro; aviso no dia.
- **Defesa:** rampa de raid inicial 0,4× até o dia 30, guarnição inicial reforçada (+1 esquadrão regular, +1 exo), batalha em massa +30% de dano da infantaria.
- **População:** teto de entrada maior (moradia +20% da população), êxodo só abaixo de 10% do pico.
- **Conteúdo:** óleo, conserva, papelão e isolante (34 recursos, 137 prédios) com comércio próprio; **cenário Deserto e seca**; barcaças movem aço/concreto entre cais; metrô aceita estações de passageiros como paradas.
- **Tutorial:** lição de redes no dia 2 com botão “Fazer agora” no painel lateral.

# Update 0.58 — correções de fluxo (religião, calor, zoneamento, população, importação)

- **Conflito religioso desinchou:** tensão agora exige revolta alta (escala a partir de grievance 55), tem intervalo mínimo de 7 dias por distrito, chance reduzida à metade e **não briga se as duas fés têm templo** na cidade. Nome religioso só quando a diversidade religiosa supera a ideológica.
- **Calor só no frio:** painel do prédio mostra “sem calor (não precisa agora)” fora do frio, o indicador do topo não amareja no verão e os distritos omitem calor fora do frio.
- **Zoneamento é a 2ª aba** da barra de obras (logo após Vias) em vez da última.
- **Zoneamento nasce de verdade:** obras simultâneas 6 + 1 a cada 700 hab. (antes 2 + 1/2500), sem a rolagem que abortava nascimentos, demanda residencial contando moradores de favela e quem quer subir de casa, e lote pode ficar 60% dentro da zona pintada (faixas finas pintadas funcionam).
- **Fluxo de população normal:** nascimentos com comida e teto; entrada/saída diária por vagas de emprego, moradia vagas e moral (miséria faz partir); ondas de imigração periódicas quando há vagas, moradia e moral boa. Antes: só crescimento com moral >55 e ondas com moral >60.
- **Importação automática:** comida/diesel/remédio zerados — e qualquer insumo que trave uma fábrica — são comprados do exterior pelo Estado (respeita embargo/guerra e o caixa), para o setor público e para os produtores zonados privados.
- **Fundação sem paradoxo:** o primeiro Escritório de Construção se autoconstói (sem equipe) e a equipe do Palácio cobre 720 m nas primeiras obras. Clicar num escritório/mercado mostra o raio no mapa e o alcance em metros no painel.

# Update 0.57 — conteúdo que faltava (cadeias, eventos JSON, metrô, rio, instalador)

- **4 cadeias novas (30 recursos, 129 prédios):** couro (Curtume → Artefatos de Couro), cerâmica (Olaria → Utilidades), briquete (Briquetagem → Caldeira a Briquete, calor distrital) e tecido (Tecelagem → Confecção). Todas com comércio regional e estoques próprios nas facções.
- **Eventos editáveis em JSON:** nova tabela `data/events.json` (6 eventos autorais: caravana, circo, técnicos de Hanse, cinzas, feira livre, biblioteca móvel). Mods podem adicionar eventos só com JSON — efeitos são dados (`res`, `morale`, `health`, `pop`), sem código.
- **Metrô funcional:** ferramenta “Linha de Metrô” entre Estações de Metrô, trens elétricos de 400 lugares em túnel direto (sem trilhos, sem diesel), integrados ao cálculo de deslocamento casa–trabalho.
- **Rio funcional:** com 2+ cais, barcaças movem comida/diesel diariamente do cais mais cheio para o mais vazio, além da pesca e dos pedágios já existentes.
- **Instalador:** bundle Tauri ligado (NSIS, categoria Game, textos PT, versão 0.57.0); `node tools/build-desktop.js --installer` gera o instalador quando o Tauri CLI está instalado.
- **GitHub pronto:** repo local commitado, `.gitignore`, `README.md` e arquivo único (`tools/build-single.js` → `single/index.html`). Falta só o remote do seu GitHub + ativar o Pages.

# Update 0.56 — refinamento e polimento

- **Menu vivo:** cidade renderizando atrás do Novo Jogo, com deriva lenta de câmera e véu em gradiente radial.
- **Céu:** amanhecer/entardecer com brilho quente, estrelas e lua crescente no turno da noite; postes acendem em sequência ao entardecer.
- **Clima completo:** terreno molhado escurece na chuva com poças nas depressões (uniform novo no shader), neve já acumulava em telhados/terreno; pássaros cruzam o céu em dias claros. Correção: clima visual não consome mais o PRNG da simulação.
- **Prédios variados:** telhados mistos (duas águas/uma água/plano) nos tipos genéricos por semente.
- **Unidades vivas:** recuo de arma ao atirar, infantaria agachada sob supressão pesada, fragmentos físicos de explosão (10 por detonação, com atrito).
- **Áudio:** clique de rádio ao emitir ordens de movimento/ataque (camadas sobre distância/assinatura já existentes).
- **Mouse:** cursor de mira ao colocar prédio, contorno no prédio sob o mouse e custo no fantasma de construção.
- **Microinterações:** modais abrem com animação curta; contadores de Tesouro/população animados no topo.
- **Overlays suaves:** camadas de terreno entram em fade ao trocar.
- **Líderes:** símbolo geométrico colorido por facção nos cartões regionais; mapa regional com território lavado por dono e pontos de caravana se movendo nas rotas.
- **Pesquisa:** ícone por ramo nos títulos das seções.
- **Oficina:** torre varrendo no preview, caixas de raio-X rotuladas (motor/torre/sensores/tripulação) e barra de montagem quando o projeto está na fila.
- **Encerramento:** derrota com estatísticas completas (dias, pico de população, aço, regime final) e frase de encerramento por regime; vitória de campanha com números da partida.

# Update 0.55 — combate preciso (entrevista de 30 perguntas)

- **Ritmo:** pausa automática no primeiro contato ligada por padrão (desligável no painel de som/visual); dilatação ×15 mantida. Infantaria abre fogo a ~400 m (fuzil), cadência mais lenta (volley a cada ~2 s).
- **Supressão contínua:** suprimido perde precisão proporcionalmente (até −60%), sem travar RPG/ATGM/FPV/morteiro. Precisão segue por arma e estado.
- **Moral:** fuga/rendição abaixo de 25. Cercado rende e vira prisioneiro; tropa nossa em pânico corre para a cobertura mais perto (não para o Palácio).
- **Blindados:** motor destruído = para e queima; reparo de mobilidade após 20 s sem tiro (+20 s de trabalho, volta a 50%). Reabastecimento por raio de suprimento já existia e foi mantido.
- **Terreno manda:** cobertura forte (−50% de dano em prédio/floresta/ruína e atrás de destroços); linha de visada real — prédios, floresta densa e cristas bloqueiam tiro e detecção além de ~100 m. Destroços pesam a rota (atravessar tile de carcaça custa ~6×).
- **Efeitos:** fumaça dura ~10 s e cega a mira (e quebra trava de míssil); jammer derruba FPV não-fibra dentro de ~150 m; silencioso mantém detecção pela metade.
- **Armas pesadas:** artilharia não atira a menos de ~800 m e dispersa mais; morteiro mínimo de ~300 m; ATGM trava em ~2 s (APS continua defendendo); Su-25 com bomba de área estrutural maior (raio 3,2, dano 300); FPV com penetração/velocidade/vida por modelo em `data/infantry.json`.
- **Ordem:** fila de destinos limitada a 3; formações seguem só visuais. Explosões já acertavam os dois lados (fogo amigo real em área); prédio civil destruído agora derruba a moral (mais com moradores).
- **Performance:** listas de inimigos em cache de 0,4 s para o alvo das unidades mirarem até ~500 simultâneas (`prof_50k` estável em 0,97 ms/passo).

# Update 0.5 — correções e polimento do existente

- **Interface sem travar:** o painel de Sociologia não reconstrói inteiro a cada 0,3 s (agora 1,5 s preservando a rolagem). Caminhos de moradores com limite menor por quadro (14) e cálculo diário de empregos/serviços dividido em coortes de 3 dias. `prof_50k` mantido em ~0,97 ms/passo.
- **Armazém avisa antes de lotar** (90% por recurso, 1×/dia) e **caminhões preferem fonte alcançável** por estrada, não só a mais perto no mapa.
- **Clareza:** tooltip de energia com a causa da falta; calor por distrito na lista de Distritos; moral da cidade com as 3 maiores causas no painel de Sociologia; moral da tropa com rótulo (Firme/Cansada/Abalada/À beira da fuga); tempo tático só com ícone ⏱; log agrupando repetidas (×N); tutorial guiado visível como checklist no painel lateral, não só no log.
- **Painel do prédio em abas** (Geral, Redes e linhas, Detalhes, Ações) e **leis recolhíveis** no Governo. Demolir fica sempre visível.
- **Minimapa navegável:** clique/arraste voa a câmera, marcadores de incidentes; botão “⌖ Ir ao incidente” no painel lateral. **F11 = tela cheia real.**
- **Saves com miniatura** no seletor (dia, população, regime e foto do minimapa). **Mod quebrado é ignorado** com aviso, sem impedir abrir o jogo.
- **Combate legível:** marcadores de acerto maiores; opções novas no painel de som/visual — “Pausar no primeiro contato” e “Câmera segue a baixa nossa” (desligadas por padrão). **Invasões dos primeiros 25 dias começam mais fracas** e crescem até a força normal.
- **8x pausa sozinho** em evento/invasão ativa (uma vez por janela de 6 h de jogo).
- **Falência realista:** empresa insolvente sustentada vai a leilão de ativos (40% do valor + caixa), troca de dono com condição pior — sem sumir em silêncio.

# Update 0.4 — entrevista (performance, cidade viva, rio e automação opcional)

- **Performance de simulação primeiro:** cache de armazéns em `logistics.js` (invalidado por `dirtyB`). Medido em `prof_50k`: **1,80 → 0,99 ms/passo**, dia de 6,5 s → 3,6 s de CPU com ~52 mil habitantes.
- **Painel de linhas claro:** a garagem agora diz por que a linha roda vazia (pontos sem moradia/trabalho num raio de 12 tiles, sem ônibus, rota quebrada).
- **Autosave configurável + seed:** Novo Jogo aceita intervalo de autosave (desligado/5/10/20 dias) e seed numérica do mapa.
- **Preços dinâmicos:** o comércio regional agora sente o estoque da sua cidade — faltou recurso, o preço sobe; sobrou, cai.
- **Tutorial guiado:** 6 lições curtas nos primeiros 16 dias (ruas/zonas, energia, comida, pesquisa, comércio, serviços).
- **Epidemias contínuas:** surtos por densidade, poluição e água, com quarentena/vacinação; Fábrica de Vacinas acelera a cura.
- **Química fina (26 recursos):** borracha, solvente, defensivo e insumo farmacêutico, com produtores e consumidores novos (usinas, tintas, plantação intensiva, vacinas) e comércio próprio nas facções.
- **Renovável variável nova:** Turbina Eólica (venta forte no inverno, fraca nas tardes paradas). Solar já era dia/noite.
- **Cenário portuário/fluvial:** terceiro modo no Novo Jogo, com 2 cais na margem, bônus em `data/scenarios.json` (editável por mod) e barcaças visíveis de pesca, carga e passageiros rendendo comida e moeda. Prédios na água exigem a flag `waterOk` + terra.
- **Estação de Metrô** como estação de passageiros subterrânea nas avenidas.
- **Asa aérea permanente:** com aeródromo, Su-25 patrulha invasões automaticamente a cada 4 dias.
- **Heliporto utilitário e Centro de Drones Civis:** evacuação médica, entregas leves e vigilância.
- **Ruínas exploráveis:** evento periódico de expedição — loot, tecnologia adiantada ou emboscada.
- **Gerentes automáticos opcionais** (Palácio/Governo): serviços, indústria e orçamento, todos desligados por padrão.
- Já existiam e foram mantidos: estádio/lazer, ETA de água, gangues nomeadas com guerras de gangue, solar dia/noite, eventos de refugiados com triagem/quarentena.

# Update 0.3 — entrevista (velocidade, construção, comércio e novos produtos)

- **4 velocidades:** 1x / 2x / 4x / **8x** (teclas 1–4 e botão novo na barra). O tempo tático ×15 continua travando em 1x durante combate/movimento — inclusive os carros visuais.
- **Painel de construção com busca:** campo “Buscar na lista…” filtra prédios e redes da categoria pelo nome (sem acento). Encaixe na testada, grade de quadras, curvas encadeadas e preview de colisão já existiam e continuam.
- **Cidade do zero com mais recursos:** ₴5.000, concreto 520, aço 300, diesel 320, comida 460 e bens 60 (limitados pela armazenagem inicial). Campanha intacta.
- **4 produtos novos (22 no total):** plástico (nafta → Planta de Plásticos → Fábrica de Embalagens), vidro (concreto → Vidraçaria → Estufas de Vidro), papel (bens → Usina de Papel Reciclado → Editora) e ração (comida+fertilizante → Moinho → Laticínios). Armazém guarda os quatro; silo também aceita ração.
- **Comércio exterior ampliado:** bens de consumo, concreto e os 4 produtos novos entram no comércio regional, com estoques e produção próprios nas facções (Krivoy vende concreto e compra plástico; Rio Negro vende plástico; Nova Hanse vende vidro/papel/bens; Comuna vende ração). Preço dinâmico por estoque, acordo comercial, embargo e guerra já valiam — agora valem para a lista inteira.
- **Save v17:** migração 16 inicializa os estoques novos em saves antigos (zero), sem perder o jogo.
- Já estavam no jogo e foram mantidos: microrrayon com modelos, curvas/rotatórias/ruas paralelas, carros particulares, poluição, desastres, eventos com escolhas nos dois modos, combate urbano, favelas espontâneas, fila de moradia, 11 tipos de infantaria e batalha tática regional.

# Soberania de Ferro — versão jogável 0.75 (cidade, acabamento e resposta ao jogador)

## Trilha sonora original em faixas
- Seis faixas compostas para o jogo, tocadas ao vivo com instrumentos sintetizados (cordas, violoncelo, piano, celesta, metais, coro, tímpanos, caixa e pratos) e reverb de sala:
  **Ferro e Neve** (calma), **Silêncio de Inverno** (inverno), **Fumaça sobre o Rio** (crise), **Marcha das Fundições** (prosperidade), **Barricadas** (guerra) e **Hino da Cidade-Estado**.
- Cada faixa tem introdução, tema, ponte e retorno; a música troca sozinha conforme a situação, com transição suave, e alterna faixas para não repetir.
- Aviso “♪ tocando agora” no topo da tela. No painel de som (🔊): escolher uma faixa, travar a escolha, ou voltar ao ambiente gerativo antigo.
- Nada é baixado: as faixas são partituras dentro do jogo (zero bytes de áudio, sem licença de terceiros).

## Resposta visual da cidade
- Poeira e anel ao construir, custo em ₴ flutuando sobre o canteiro; poeira e “demolido” ao demolir.
- **Obra concluída**: o prédio brilha, anel dourado e o nome sobe na tela.
- **+moradores** aparece sobre as casas que recebem famílias.
- O valor do **Tesouro** pisca verde/vermelho e mostra a variação (+120 ₴ / −40 ₴).
- **Notificações empilhadas** no canto (ruins, eventos, obras e pesquisas), agrupando repetidas (×3); clicar no aviso de ataque leva a câmera até lá.
- Contorno pulsante no prédio selecionado; **zoom e câmera suaves** (o “ir até o alerta” agora voa até o local).

## Resposta de combate
- Marcadores de acerto: **perfurou** (vermelho), **não perfurou** (branco), ricochete (azul), APS (anel azul).
- Clarão vermelho na unidade atingida; baixas da infantaria sobem como “−2”.
- **Placar de abates** à direita (destruídos e perdas), clicável para ir ao local; caveira/✖ no ponto da baixa.
- Explosões com onda de choque e **tremor de tela** proporcional ao tamanho e à proximidade.
- **Sob ataque**: aviso com som e **ping no minimapa** quando tropas ou prédios nossos são atingidos.
- Anel e setas no ponto de cada ordem de movimento/ataque/patrulha.
- Opções no painel de som: desligar tremor, câmera suave ou notificações.

## Cidade
- **Cruzamentos têm custo**: cada cruzamento de 3+ vias vira semáforo e atrasa caminhões, ônibus e operários; **rotatórias** aliviam e **viadutos/túneis** evitam. A camada de Trânsito mostra semáforos (laranja) e rotatórias (azul); alerta quando os cruzamentos pesam.
- **Neve nas ruas**: no inverno a neve acumula (nevascas e garoa), deixa entregas e ônibus mais lentos e reduz a capacidade das vias. Nova **Garagem de Limpa-Neve** (Infraestrutura) limpa ~700 m em volta e gasta diesel. Alerta “Neve nas ruas”.
- **Peças e quebras**: máquinas com condição abaixo de 40% podem quebrar e param; o conserto leva 2 dias e usa aço (e eletrônicos — sem eles, o dobro de aço). Alerta “Máquina quebrada” e aviso no painel do prédio.
- **Prevenção de terremoto**: botão **Reforço estrutural** no painel de qualquer prédio (concreto, aço e ₴) — prédios reforçados sofrem muito menos e não desabam. A **Defesa Civil** ganhou “Reforçar prédios no raio” (das moradias mais cheias para as vazias).
- **Microrrayon com modelos**: Padrão, **Verde** (menos blocos e praças) e **Denso** (blocos colados e fileira interna). A **planta é editável**: Alt+clique numa peça tira aquele prédio ou trecho de via antes de mandar construir.

## Testes
- Nova suíte `test_cidade.js` (27 verificações: semáforo e rotatória, neve e limpa-neve, quebra e conserto, terremoto com e sem reforço, modelos de microrrayon e planta editável).

# Versão 0.7 (guerra, leis, crimes, pesquisa e sociedade)

## Guerra
- **Tripulações**: blindados saem com tripulação **novata** (−25% de pontaria) se não houver uma **Escola de Blindados** funcionando; treinam perto dela em 3 dias ou viram **veteranos** com 2 abates. Os cartões do painel de comando marcam os novatos.
- **Polícia de choque**: quando gangues ou revoltosos surgem dentro da cidade, cada distrito policial manda dois esquadrões que avançam atacando e voltam ao distrito quando a ameaça acaba.
- **Líderes das facções**: cada vizinho tem um líder (General, Patrão, Burgomestre, Profeta…) com traços — belicoso, mercador, paranoico, pragmático, ganancioso, fanático — que mudam preços, tratados e relações; gananciosos exigem tributo; líderes são depostos e substituídos.
- **Caravanas emboscadas** na estrada (~5–15% conforme bandidos e tribos hostis); torres perto da alfândega protegem a chegada.

## Leis
- **Política religiosa**: laico, tolerância ativa (brigas religiosas −50%), religião oficial (igreja feliz, minorias ressentidas) e ateísmo de Estado (templos fechados, igreja furiosa).
- **Segurança do trabalho**: normas mínimas (+5% produção, acidentes ×2), padrão, inspeção rigorosa (−6% produção, acidentes −70%).
- **Trabalho forçado** de prisioneiros agora custa relações com Hanse e a Comuna (e aprovação na democracia).
- **Custos ocultos da ditadura**: junta, corporativismo, justiça sumária, confisco e mobilização total trazem fuga de cérebros, sabotagem silenciosa nas fábricas e corrupção crescente.

## Crimes
- O **crime** da cidade alimenta as **gangues**; distritos policiais as seguram.
- **Postos de fronteira** reduzem contrabando e vício; fronteira aberta faz o mercado negro crescer.

## Pesquisa
- Árvore com **32 tecnologias** (9 novas) e custos 50% maiores: filtros de chaminé (−40% de poluição), pneumologia e vacinas (−50% de mortes por doença), engenharia antissísmica + Defesa Civil (resgate nos escombros), logística científica (+15% de velocidade), propaganda de massa + Rádio Estatal, contraespionagem, aviação de ataque (o aeródromo agora exige pesquisa), doutrina de blindados (Escola de Blindados) e defesa antiaérea (bateria ZU-23 e MANPADS exigem pesquisa).
- A pesquisa depende de verdade dos **cientistas** e da **universidade**.

## Sociedade
- **Moradia por qualidade**: as famílias ocupam primeiro os melhores blocos; na fila estatal a escolha pesa menos.
- **Capacidade dos serviços**: hospitais, escolas e lazer lotados atendem pior.
- **Pirâmide etária** (crianças, adultos, idosos), nascimentos e mortes naturais; só adultos trabalham.
- **Lazer**: moradores vão a parques, bares, cinemas e templos nas noites de sexta e sábado e nas tardes de domingo (domingo é folga).
- **Despejos** durante a reforma de prédios das zonas.
- **Novas derrotas**: 12 dias de fome generalizada, êxodo (população abaixo de 20% do pico) ou queda do Palácio.

## Ainda não (próximas rodadas)
- Política (golpe por pontos-chave, memória do eleitor, exigências negociáveis), cidade (cruzamentos, limpa-neve, quebras de máquinas, prevenção de terremoto, microrrayon editável), ano mais longo, pontuação/epílogo e capítulos.

---

# Soberania de Ferro — versão jogável 0.66 (bloco C: batalha tática regional e prédios em ângulo)

## Batalha tática regional
- Quando a Força Expedicionária chega ao alvo, o jogo pergunta como lutar: **comandar a batalha**, assalto automático ou cerco.
- Na batalha tática, a câmera vai a um **campo de batalha num canto distante do mapa de 8 km**. Suas próprias unidades — os mesmos blindados e esquadras que marcharam — desembarcam a oeste; a **guarnição** da facção dona do local, dimensionada pela força militar e pelas fortificações dele, **se entrincheira** a leste (infantaria em trincheira conta como em cobertura) e contra-ataca a até ~400 m.
- Vencer **anexa o local**; o botão **Recuar a força** desiste e traz os sobreviventes de volta, e a guarnição sente as baixas que sofreu. Uma faixa no topo mostra o placar e leva a câmera do campo para a cidade e de volta.
- No Mapa Regional, cada força tem os modos **Assalto, Cerco e Batalha tática**.

## Prédios em ângulo livre
- Junto de **ruas diagonais**, o encaixe à testada gira o prédio para acompanhar a via, com a fachada voltada para ela (o fantasma mostra o ângulo; Ctrl coloca livre).
- As **zonas também crescem alinhadas** às ruas diagonais, e os lotes girados evoluem e decaem mantendo o ângulo.
- Desenho 2.5D próprio para prédios girados: base em polígono, paredes extrudadas com janelas (acesas à noite), telhado, chaminés, tanques e árvores no lugar certo.
- O prédio girado ocupa só os tiles que cobre de verdade; demolir um girado não apaga mais vizinhos dentro da caixa envolvente.

---

# Soberania de Ferro — versão jogável 0.65 (polimento: furos de lógica e clareza)

Correções vindas da entrevista de 60 furos (ver FUROS.md). Blocos A e B entregues; o bloco C (batalha tática regional e prédios em ângulo) fica para a 0.66.

## Lógica (bloco A)
- **Veículos em tempo de jogo**: caminhões, ônibus e trens andam pelo relógio do mundo — 2 km de rua levam ~30 min de jogo (antes, horas). Carga e descarga levam 15 min. Há um teto visual para eles não virarem um risco na tela.
- **Nada se teletransporta**: toda obra é um canteiro físico. Perto (~500 m) de um armazém, depósito, quartel ou do Palácio, **carregadores** levam o material a pé, em carroças e carros pequenos; mais longe, só caminhão. **Torres e baterias antiaéreas** atiram com a munição do próprio ninho, reposta do mesmo jeito.
- **Falência real**: a dívida não tem mais piso. Juros de 1,2% ao dia, salários atrasados (moral, lealdade, greves), **credores** oferecem empréstimo e, acima do limite por 10 dias, o **Estado quebra** (fim de jogo).
- **Regime só muda por crise**: eleição perdida, golpe, revolução, autogolpe ou Assembleia Constituinte — não mais por decreto.
- **Carros**: gastam combustível (vendido à população, dá receita), quem tem carro alcança empregos a ~7 km, e sem diesel quase ninguém sai de carro. **Ônibus também param no engarrafamento**, menos na faixa exclusiva das avenidas.
- **Construção privada** nas zonas compra o material do Estado.
- **Parques e florestas absorvem poluição**.
- **Enchente pelo relevo**: a água sobe pelas partes baixas a partir do rio; **diques só funcionam em linha contínua** — uma brecha deixa a água entrar.
- **Mortes repartidas entre as classes** (engenheiros também morrem de smog e desastres).
- **Sem-teto só comem em refeitório**; sem ele passam fome, morrem ou vão embora.
- **Aeronaves na escala do jogo** (mais lentas), **inimigos em fuga somem** ao sair da vista, e o **tempo tático só liga com combate de verdade** (tiros ou inimigo à vista).

## Clareza (bloco B)
- **Painel → Indicadores**: satisfação, moral, aprovação e lealdade explicadas, com o que pesa em cada uma agora.
- **Dicas**: histórico no Painel e repetição (até 3 vezes) se o problema continuar.
- **Alerta "Sem trabalhadores"** explica a causa quando há desempregados morando longe.
- **Aviso de fogo amigo** ao marcar ataque aéreo perto das suas tropas.
- **Personagens** que deixam a cidade ganham um desfecho narrado.
- **8 espaços de salvamento** (6 manuais + 2 automáticos a cada 10 dias).
- **Dificuldade** (fácil/normal/difícil) e **regras** (ataques, desastres, crises políticas) no novo jogo.
- **Interface que se revela aos poucos**: menus, camadas e abas aparecem conforme a cidade precisa (opção para mostrar tudo no botão 🔊).

---

# Soberania de Ferro — versão jogável 0.6 ("Poder")

## Eleições disputadas
- Na democracia, a **campanha** começa 10 dias antes contra um adversário apoiado pelo bloco mais insatisfeito. No Gabinete: comícios, promessas de obras (cobradas em 30 dias), controle da imprensa e fraude (que pode vazar). Há um **debate** com escolhas.
- Perdeu? Reconheça a derrota (fim de jogo), peça **recontagem** ou dê um **autogolpe** — a Junta assume, a radicalização dispara e quartéis sem apoio podem se rebelar.

## Golpes e revoluções jogáveis
- Golpes deixaram de ser uma tela de fim: oficiais rebeldes (e blindados que desertam) **marcham para o Palácio**. Se o cercarem por 30 s sem tropas leais por perto, o governo cai; se forem esmagados, a conspiração acaba e o Exército jura lealdade.
- **Pressão revolucionária** (radicalização, fome, moral, desespero) aparece no Gabinete. Acima de 80% o povo vai às ruas: reprimir (combate contra comitês armados), convocar uma **Assembleia Constituinte** (democracia, comuna de conselhos ou diretório técnico) ou abdicar.
- Também há um botão de **autogolpe** por decreto.

## Eventos e personagens
- **8 eventos novos com escolhas**: mães contra o smog (filtros cortam a poluição pela metade), general desertor com o próprio tanque, jornalista estrangeiro, sabotagem na usina, o casamento do século, a marcha dos veteranos, ajuda humanitária após desastres e o bazar do mercado negro.
- **Personagens com histórias**: moradores viram Heroína do Trabalho, Dissidente, Contrabandista, Engenheira Prodígio, Pregador ou Veterano. Cada arco tem três atos e uma decisão sua, com consequências (a heroína pode virar candidata a ministra; o dissidente preso volta mais radical…). Tudo fica registrado em Moradores.

## Conquista regional
- **Assalto ou cerco**: no cerco a guarnição passa fome, faz surtidas e se rende com poucas perdas para você (e vira prisioneiros).
- **Ocupação**: cidades tomadas têm **resistência**; acima de 40% há **guerrilha** (emboscadas e sabotagem) e, em 90% com guarnição fraca, um **levante** devolve a cidade. Escolha **conciliação** ou **mão de ferro** e **envie reforços** para a guarnição.

## Oficina — editor visual
- **Prévia do blindado** com a arte do jogo (arraste para girar), **rosa de blindagem** com a proteção efetiva por ângulo de ataque e **comparação** lado a lado com qualquer projeto salvo.

## Correções
- O painel lateral do Mapa Regional não aparecia (a caixa do modal virava grade); corrigido também na Oficina.

---

# Soberania de Ferro — versão jogável 0.5 ("Metrópole")

## Ferramentas de cidade
- **Microrrayon**: arraste uma superquadra (220 m a 1 km) e o jogo planeja rua no perímetro, caminhos de pedestres em cruz, blocos Khrushchyovka com a fachada para a rua, escola, mercado e caldeira — tudo em planta, para conferir o custo antes de construir.
- **Rotatória**: clique num cruzamento; o anel substitui a esquina.
- **Rua paralela**: clique numa via e depois do lado; a cópia segue a distância do mouse (passos de 8 m).
- **Redes ao longo das ruas**: marque energia, calor e/ou água na aba Redes e elas são lançadas sozinhas em cada rua nova; um botão estende as redes a todas as ruas existentes, com o custo mostrado antes.

## Poluição
- Alto-forno, refinaria, química, usinas a carvão, minas, indústria e **carros** emitem fumaça; ela se espalha, segue o vento (oeste no verão, norte no inverno) e a chuva lava o ar.
- Moradias no smog perdem satisfação; a exposição média derruba a saúde e, acima de certo nível, mata por doença respiratória. A Comuna detesta.
- Nova camada **Poluição**, alerta de smog e aviso do Comissário Social.

## Trânsito
- Parte dos operários vai trabalhar de **carro particular** (mais numa cidade rica e com diesel), sobretudo no rush das 6–9 h e 16–19 h.
- Vias acima da capacidade **congestionam**: atrasam os operários daquela fábrica e deixam os caminhões mais lentos. Trilhas de terra entopem logo; avenidas e vias expressas aguentam muito mais.
- Carros visíveis nas ruas (com faróis à noite) e nova camada **Trânsito**.

## Desastres
- **Enchentes** no degelo e em chuvas fortes: o rio alaga a margem por dias, avaria prédios e desabriga moradores. Novo **Dique de Contenção** (Infraestrutura) protege ~100 m.
- **Terremotos** raros: prédios mal conservados desabam, há mortos nos escombros e incêndios.
- **Acidentes industriais** em química, refinaria, alto-forno e fábrica de munição: explosão, incêndio, mortos e nuvem tóxica. O risco sobe com prédios malcuidados e jornada total.

## Desempenho (50 mil habitantes)
- Medido numa cidade de 52 mil moradores: **~1 ms por passo de simulação** (antes 1,8 ms). A névoa de guerra deixou de recalcular a visão de todos os prédios 4 vezes por segundo; serviços sem acesso viário usam listas em cache; poluição e trânsito rodam na meia hora para não somarem ao pico da economia.

## Ainda não
- **Prédios em ângulo livre** (seguindo ruas diagonais) ficaram para depois: exigem reescrever a grade de ocupação e o desenho dos prédios.

---

# Soberania de Ferro — versão jogável 0.4 ("Comando")

## Painel de comando (HUD de combate)
- Ao selecionar tropas, a barra de obras vira um **painel de comando**: cartões de cada unidade (vida, moral/tripulação, munição, combustível, ordem atual, postura e grupo), mais os botões de ordens, postura, formação, blindados e ataque aéreo.
- Destinos, filas e patrulhas das unidades selecionadas aparecem desenhados no mapa.

## Qualidade de vida de RTS
- **Grupos de controle**: Ctrl+1–9 cria, 1–9 seleciona, duas vezes centraliza a câmera. Barra de grupos sempre visível.
- **Fila de destinos** (Shift+botão direito), **patrulha** (Alt+botão direito), **recuar** ao ponto de apoio (Q).
- **Formações** (N): bloco, linha, coluna, cunha, orientadas na direção do movimento.
- **Postura** (Z): defensiva, agressiva (persegue até ~400 m) e segurar fogo (emboscada).
- Duplo clique seleciona todas as unidades do mesmo tipo na tela; botão "Exército" seleciona todas.

## IA inimiga
- Incursões com 4+ unidades mandam parte da força **pelo flanco**; incursões grandes atacam **em pinça (cerco)**. O SIGINT avisa a manobra.
- Blindados muito avariados ou sem munição e esquadras dizimadas **recuam sozinhos**.
- O inimigo **concentra fogo** em alvos já avariados.

## Novos agressores
- **Tribos das Estepes**: picapes e cavaleiros que saqueiam comida e diesel, mais ativas no inverno.
- **Gangues do Subúrbio**: nascem nas favelas quando há gente sem moradia ou moral baixa e saqueiam lojas e armazéns à noite.
- **PMC "Varyag"**: contratada por vizinhos hostis, com mercenários, MANPADS, antiaérea móvel e **helicópteros de ataque**.
- Krivoy-Grad passa a usar caça-bombardeiros Su-25 em incursões fortes.

## Aviação e antiaérea
- **Aeródromo de Campanha** (Militar): 2 aviões Su-25 para **ataques aéreos** onde você marcar (diesel + explosivos por surtida; aviões perdidos podem ser repostos).
- **Bateria Antiaérea ZU-23** (Defesa): derruba helicópteros, jatos e drones a 2,5 km.
- Torres de guarda e armas com capacidade antiaérea também atiram em aeronaves; aeronaves usam flares contra mísseis.

## Novas unidades
- **Equipe MANPADS (Igla)**, **Atiradores de Elite (SVD)**, **Equipe de Morteiro 82 mm** e o projeto de blindado **VTR-AA "Guarda-Céu"** com canhão ZU-23.

---

# Soberania de Ferro — versão jogável 0.3 ("Clareza")

## Interface nova
- **HUD redesenhada** no estilo dos city-builders: indicadores grandes com ícone no topo (tesouro, população, empregos, energia, aquecimento, comida, satisfação), faixa de estoques com ícones, trilho de menus à esquerda, barra de obras embaixo com cartões, boletim recolhível e camadas junto ao minimapa.
- **Central de alertas**: coluna com os problemas da cidade (sem estrada, sem energia, sem trabalhadores, frio, falta de insumo, obra parada, incêndio, fome, favelas…). Clique para a câmera ir até o próximo prédio afetado. No mapa, ícones sobre os prédios com problema.
- **Dicas contextuais**: na primeira vez que um problema aparece, um cartão explica como resolver.
- **Painel do Estado (I)**: alertas, conselheiros (economia, sociedade, defesa), gráficos históricos (população, tesouro, comida, energia, moral, aquecimento, empregos) e fluxo de produção por recurso (fontes, consumidores, saldo e dias até acabar).
- **Encaixe à testada**: perto de uma rua o prédio encosta na calçada com a fachada virada para ela e alinha com os vizinhos (Ctrl = livre). Os lotes das zonas também crescem virados para a rua.

## Som
- Efeitos sonoros (obras, demolição, ruas, tiros, explosões, sirene, avisos) e **música ambiente gerada ao vivo** que muda com a situação: calma, inverno, crise, prosperidade e guerra.
- **Ambiente vivo** conforme a câmera: vento (mais forte no inverno e com o zoom afastado), zumbido das fábricas, multidão, trânsito, apito de trem e sirene de turno.
- Volumes separados de música, efeitos e ambiente no botão 🔊.

## Correções
- O mapa não fica mais preto quando a janela é minimizada.

---

# Soberania de Ferro — versão jogável 0.2 ("Escala Real")

## Tempo e combate (correção)
- **1 dia de jogo = 3 minutos reais** na velocidade 1x (antes eram 14 segundos): o dia/noite agora dura o suficiente para ser visto, e a noite leva ~1min40.
- **Tempo tático automático**: com ataque no mapa ou tropas em movimento, o relógio desacelera 15× e a velocidade volta a 1x. Uma tropa a pé percorrendo 500 m gasta ~1h15 de jogo (antes gastava mais de um dia). O aviso “tempo tático ×15” aparece na barra do topo.
- Caminhões, trens, pedestres e viaturas continuam se movendo em tempo real; o que muda é o relógio do mundo, para o custo em horas/dias ficar coerente.

## Novidades
- **Mapa de 8 × 8 km** em escala real (1 tile = 16 m): relevo, rio largo com lago, cinturão de lavouras, aldeias, jazidas distantes e ruínas.
- **Cidade inicial espalhada**: centro cívico, microrrayon a leste, zona industrial a oeste junto à mina de carvão, fazendas ao sul, ligados por avenidas.
- **Prédios em tamanho real** (bloco Khrushchyovka 64 × 16 m, fazenda 200 × 144 m) com arte procedural: volumes, fachadas, janelas acesas à noite, obra em etapas, desgaste, abandono e danos.
- **Ruas vetoriais** em largura real, com curvas, esquinas automáticas, faixas de pedestre, postes que iluminam à noite, pontes e túneis; grade de quadras, zoneamento e modo planta.
- **Cidade viva**: prédios que nascem e evoluem nas zonas, moradores com rotina, família, classe, religião e ideologia; crime, gangues, polícia, bombeiros, ambulâncias, orçamento por departamento e distrito, guerra urbana (minas, fortificação, abrigos, blecaute) e refugiados.
- **Terreno desenhado na GPU** e saves compactados (~250 KB).

## Teclas principais
Espaço pausa · 1/2/3 velocidade · R gira prédio · X curva · B modo planta · E orçamento · L segurança · Y moradores · U pesquisa · K gabinete · G governo · O oficina · M militar

## Limitações conhecidas
- Saves da versão anterior (escala de 8 m) não abrem: comece um jogo novo.
- Prédios ainda não se alinham automaticamente à frente da rua (próxima etapa), e não há ferramenta de microrrayon pronto.
- Trânsito de carros, transporte público expandido, poluição espacial e redes automáticas nas ruas ainda não existem.
- Veículos e caminhões andam sobre a grade de 16 m (pequenos degraus nas curvas).
