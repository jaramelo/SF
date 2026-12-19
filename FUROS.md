# Soberania de Ferro — Furos de lógica e de game design (entrevista de 28/11/2026)

60 problemas encontrados na versão 0.6 e a decisão para cada um. A versão de polimento é a **0.65**; a 1.0 (inglês, instalador, itch.io) fica para depois.

## Decisões

| # | Furo | Decisão |
|---|------|---------|
| 1 | Caminhões andam em tempo real com relógio comprimido | **Caminhões em tempo de jogo** (entregas levam horas coerentes) |
| 2 | Batalha regional por fórmula × combate tático na cidade | **Batalha tática regional** (mapa tático fora da cidade) |
| 3 | Obras leves e munição de torres/antiaérea "teleportam" do estoque | **Transporte físico**: caminhão, ou carregado a mão / em carros pequenos por trabalhadores e população |
| 4 | Dívida com piso de −800₴ (gasto infinito) | **Falência real**: juros, salários atrasados, greves, credores, colapso |
| 5 | Carros dependem de diesel, mas não consomem | **Carros consomem combustível** |
| 6 | Carro não amplia o alcance do emprego | **Carro amplia o alcance**; engarrafamento reduz |
| 7 | Prédios das zonas usam material do Estado | **Mercado privado**: compram material (Estado vende) |
| 8 | Trocar de regime é quase grátis | **Só por crise**: eleição, golpe, revolução, autogolpe ou constituinte |
| 9 | Dica de smog manda plantar verde, mas parque não filtra | **Parques (e florestas) absorvem poluição** |
| 10 | Enchente ignora relevo; dique protege um círculo | **Relevo + dique em linha contínua** |
| 11 | Moradias ocupadas por igual | **Escolha por qualidade**: bairros melhores lotam primeiro |
| 12 | Moral, satisfação, aprovação e lealdade confundem | **Explicar melhor**: painel com o que afeta cada um |
| 13 | Smog e desastres só matam operários | **Mortes proporcionais por classe** |
| 14 | Personagem some no meio da história | **Fim narrado** (emigrou, morreu, preso) |
| 15 | "57% ociosos" junto com "Sem trabalhadores" | **Alerta explica a causa** (desempregados longe) |
| 16 | Sem-teto comem de graça do armazém | **Sopa dos pobres**: só comem com cantina/assistência |
| 17 | Autogolpe sem requisito | **Pode falhar** conforme a força dos blocos |
| 18 | Pesquisa eleitoral volátil; campanha fraca | **Memória do eleitor + campanha mais forte** |
| 19 | Golpe decidido por 30 s no Palácio | **Pontos-chave**: rádio, quartéis e Palácio |
| 20 | Exigências impossíveis | **Negociar** prazo ou trocar por concessão |
| 21 | Fogo amigo sem aviso | **Manter e avisar** (raio e alerta de tropas amigas) |
| 22 | Jato rápido demais | **Velocidade na escala do jogo** |
| 23 | Inimigo em fuga atravessa 8 km | **Somem ao sair da vista** |
| 24 | Tempo tático em qualquer escaramuça | **Só com combate real** (tiro ou inimigo avistado) |
| 25 | Soldados × mercenários | **Está coerente** |
| 26 | Hegemonia sem final | **Epílogo e pontuação**, sandbox opcional depois |
| 27 | Campanha acaba no dia 81 | **Capítulos novos + metas dinâmicas** |
| 28 | Derrota rara fora da política | **Várias derrotas**: fome, êxodo, falência, queda do Palácio |
| 29 | Rotatória decorativa | **Cruzamento tem custo**; rotatórias e viadutos aliviam |
| 30 | Ônibus ignoram o trânsito | **Ônibus atrasam**; faixa exclusiva na avenida |
| 31 | Prédios só alinhados à grade | **Prioridade alta** para prédios em ângulo |
| 32 | Evolução de zona sem mudança | **Obra com despejo** temporário |
| 33 | Comércio instantâneo | **Caravana física** até a alfândega (pode ser emboscada) |
| 34 | Preços fixos | **Oferta e procura** |
| 35 | Fábricas sem quebras | **Peças e quebras**: manutenção consome material |
| 36 | Neve só nas estradas de terra | **Limpa-neve** nas ruas |
| 37 | Árvore de pesquisa curta | **Árvore maior e mais lenta**, dependente de cientistas |
| 38 | Tripulação sem treino | **Escola de blindados**; tripulação novata atira pior |
| 39 | Gangues separadas do crime | **Unificar** gangues, crime, polícia e prisões |
| 40 | Facções sem rosto | **Líderes com personalidade** |
| 41 | Um único save | **Vários slots + autosave** |
| 42 | Sem dificuldade | **Níveis + regras** (desastres, ataques, política) |
| 43 | Dica aparece uma vez só | **Histórico de dicas + repetição** se o problema voltar |
| 44 | Interface com informação demais | **Desbloqueio gradual** de menus e camadas |
| 45 | Microrrayon fixo | **Modelos/densidade + prévia editável** |
| 46 | Serviços sem capacidade | **Capacidade real** com fila |
| 47 | Sem pirâmide etária | **Pirâmide etária**: natalidade, envelhecimento, aposentados |
| 48 | Energia sem limite de linha | **Manter** |
| 49 | Terremoto puro azar | **Prevenção (reforço estrutural) e resgate (Defesa Civil)** |
| 50 | Acidente sem segurança do trabalho | **Lei de segurança do trabalho** |
| 51 | Polícia não combate gangues | **Polícia combate** gangues e revoltas |
| 52 | Cerco regional abstrato | **Batalha tática** (igual à 2) |
| 53 | Prisioneiros sem destino | **Trabalho forçado** (com custo moral e diplomático) |
| 54 | Religião rasa | **Lei religiosa**: laico, tolerância, religião oficial, ateísmo de Estado |
| 55 | Sem fronteira física | **Postos de fronteira** nas estradas |
| 56 | Moradores sem lazer | **Rotina completa**: lazer, compras e culto, afetando o humor |
| 57 | Ano de 80 dias | **Ano mais longo** (estações de 30–40 dias) |
| 58 | Ditadura fácil demais | **Custos ocultos**: medo, fuga de cérebros, sabotagem, corrupção |
| 59 | Exploits | **Fechar todos** |
| 60 | Prioridade | **Furos de lógica**, **clareza e interface**, **grandes projetos** |

## Plano da 0.65 (polimento)

### Bloco A — Furos de lógica (primeiro) — ✅ entregue na 0.65
Caminhões em tempo de jogo (1), transporte físico de munição e obras leves (3), falência real (4), carros consomem combustível e ampliam o alcance (5, 6), mercado privado nas zonas (7), regime só muda por crise (8), parques absorvem poluição (9), enchente pelo relevo e dique em linha (10), mortes por classe (13), sem-teto e sopa dos pobres (16), jato na escala do jogo (22), inimigos somem ao fugir (23), tempo tático só com combate real (24), ônibus no trânsito (30), exploits (59).

### Bloco B — Clareza e interface — ✅ entregue na 0.65
Painel explicando os 4 indicadores (12), alerta de desemprego com causa (15), fim narrado dos personagens (14), aviso de fogo amigo (21), vários saves + autosave (41), dificuldade e regras (42), histórico e repetição de dicas (43), desbloqueio gradual da interface (44).

### Bloco C — Grandes projetos — ✅ entregue na 0.66
Batalha tática regional (2, 52) e prédios em ângulo livre (31).

### Depois (profundidade, 0.7+) — 0.7 entregou guerra, leis, crimes, pesquisa e sociedade (itens 11, 32, 37, 38, 39/51, 40, 46, 47, 50, 53, 54, 55, 56, 58 e as derrotas do 28; caravanas emboscadas do 33). A 0.75 entregou os itens de cidade 29, 35, 36, 45 e 49. Faltam: 18–20, 26, 27, 34, 57 (o 17 já existe: autogolpe sem apoio militar vira golpe — ver AUDITORIA.md)
Ocupação por qualidade (11), autogolpe que falha (17), memória do eleitor (18), pontos-chave do golpe (19), negociar exigências (20), epílogo e pontuação (26), capítulos e metas (27), mais derrotas (28), custo de cruzamentos (29), despejo na evolução (32), caravana física e oferta/procura (33, 34), peças e quebras (35), limpa-neve (36), pesquisa maior (37), tripulações (38), crime unificado e polícia armada (39, 51), líderes de facções (40), microrrayon editável (45), capacidade de serviços (46), pirâmide etária (47), prevenção de terremoto (49), lei de segurança (50), trabalho forçado (53), lei religiosa (54), postos de fronteira (55), rotina de lazer (56), ano mais longo (57), custos da ditadura (58).
