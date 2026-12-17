# Soberania de Ferro — Rumo definido (entrevista de 27/11/2026)

## Respostas

| # | Tema | Resposta |
|---|------|----------|
| 1 | Coração do jogo | Equilíbrio de tudo (cidade, sobrevivência, guerra, política) |
| 2 | Próxima grande entrega | **Polimento** (HUD, tutorial, clareza) |
| 3 | Lançamento | Itch.io (gratuito ou pague quanto quiser) |
| 4 | Duração da partida | 5–10 horas |
| 5 | Dificuldade | Exigente, mas justo (estilo Frostpunk) |
| 6 | Ritmo (3 min/dia, tático ×15) | Está bom |
| 7 | Ataques | Vários tipos de agressor conforme o contexto: outras cidades-estado, tribos, gangues, PMCs etc. |
| 8 | HUD nova | Ótima, seguir |
| 9 | Ícones | Monocromáticos |
| 10 | Tutorial | Dicas contextuais (quando algo dá errado) |
| 11 | Painéis que faltam | Gráficos históricos, fluxo de produção, alertas clicáveis, conselheiros |
| 12 | Escala da interface | Está boa |
| 13 | Cadeias de produção | Como agora (18 recursos) |
| 14 | Construção | Microrrayon, ferramentas de rua, redes automáticas, prédios em ângulo |
| 15 | Trânsito | Carros particulares e congestionamento real |
| 16 | Poluição | Sim, com efeito em saúde e satisfação |
| 17 | Desastres | Mais desastres físicos (enchentes, terremotos, acidentes industriais/nucleares) |
| 18 | Moradores nomeados | Peso médio (alguns viram personagens com histórias) |
| 19 | Eventos com escolhas | Mais e variados |
| 20 | Política | Aprofundar (eleições, golpes, revoluções jogáveis) |
| 21 | Combate | **HUD própria de combate + qualidade de vida de RTS**, mais unidades/armas, IA mais esperta, batalhas fora da cidade, aviação e antiaérea |
| 22 | Oficina | Editor visual rico |
| 23 | Mapa regional | Conquista detalhada (cercos, ocupação, guerrilha) |
| 24 | Arte | Refinar o 2.5D procedural atual |
| 25 | Música | Variações por situação (inverno, guerra, prosperidade, crise) |
| 26 | Efeitos sonoros | Ambiente vivo (vento, fábricas, trens, multidão conforme o zoom) |
| 27 | População-alvo | 50 mil |
| 28 | Mods | JSON basta |
| 29 | Idiomas | Português + inglês |
| 30 | Entregas | Versões grandes, com tudo testado e exe pronto |

## Roadmap proposto (versões grandes)

### 0.3 — "Clareza" (polimento; resposta 2) — ✅ entregue em 27/11/2026
- Dicas contextuais: detectar problemas (sem estrada, sem energia, sem trabalhadores, fome, frio) e explicar na hora.
- Central de alertas clicáveis: clicar leva a câmera até o prédio com problema.
- Gráficos históricos (população, dinheiro, comida, energia, moral).
- Painel de fluxo de produção (fontes e consumidores de cada recurso).
- Conselheiros (economia, social, militar) com recomendações.
- Música que varia com a situação e ambiente sonoro vivo conforme o zoom.
- Ajuda F1 atualizada para a HUD nova.

### 0.4 — "Comando" (combate; resposta 21) — ✅ entregue em 27/11/2026
- HUD de combate: cartões das unidades selecionadas, saúde/moral/munição, botões de ordem.
- Qualidade de vida de RTS: grupos de controle (Ctrl+1–9), formações, waypoints com Shift, patrulha, postura (agressiva/defensiva/segurar fogo), ordem de recuo, seleção por tipo (duplo clique).
- IA inimiga com flanqueio, cerco e recuo.
- Agressores variados conforme o contexto (resposta 7): cidades-estado, tribos, gangues, PMCs.
- Aviação e defesa antiaérea; mais unidades e armas.

### 0.5 — "Metrópole" (cidade; respostas 14–17, 27) — ✅ entregue em 28/11/2026 (exceto prédios em ângulo livre, adiado)
- Ferramenta de microrrayon, ruas paralelas e rotatórias, prédios em ângulo livre.
- Redes de utilidades lançadas ao longo das ruas.
- Carros particulares com congestionamento.
- Poluição com efeito em saúde e satisfação; desastres físicos.
- Otimização para 50 mil habitantes.

### 0.6 — "Poder" (sociedade/região; respostas 18–23) — ✅ entregue em 28/11/2026
- Política aprofundada: eleições, golpes, revoluções.
- Mais eventos com escolhas; moradores-personagem com histórias.
- Conquista regional detalhada: batalhas fora da cidade, cercos, ocupação, guerrilha.
- Editor visual rico da oficina.

### 1.0 — Lançamento no itch.io
- Tradução para inglês, ícone e instalador, página no itch.io.

## Alvos de balanceamento vindos dos bots (0.32)

32 execu��es completas do bot jogador (5 t�ticas � modos Povoado/Campanha, 300 dias). Nenhuma venceu o alvo estrito; marco de 1.000 habitantes alcan�ado v�rias vezes (picos 1.486�1.721). Em comum nas melhores: satisfa��o final acima da mediana e calor alto. O que mata todas, por ordem:

1. **Bens de consumo** zerados no fim (0�17%) � cadeia de bens e distribui��o �s lojas.
2. **Sa�de** (0�15%) � medicamentos e postos/hospital escalando com a popula��o.
3. **�gua** (9�34%) � po�os/ETA/rede escalando.
4. **Calor/carv�o** � mina e reserva antes do inverno, com alerta antecipado.
5. **Servi�os acima da arrecada��o** � custo dos servi�os vs. imposto em cidade pequena.
6. **Ex�rcito acima do teto** quando a popula��o cai (custo insustent�vel).
7. **Incurs�es** escalando mais r�pido que a defesa do Pal�cio.

An�lise detalhada: jogos/_tests/logs/bots/ANALISE.md (fora do reposit�rio).
