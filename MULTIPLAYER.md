# Multiplayer — auditoria de viabilidade (spike do update 0.6)

Objetivo: registrar o que falta para um multiplayer futuro. **Nenhum modo
multiplayer jogável neste ciclo**, por decisão de escopo.

## O que já ajuda

- Simulação com PRNG próprio e sementeado (`mulberry32(seed)` em `world.js`).
- Sistemas registrados por fase (`frame/hour/day`) em `core.js`.
- Estado serializável em `G` (saves já fazem ida e volta idêntica).

## Bloqueadores

1. **Visual consome o PRNG da simulação** em pontos de render (ex.: partículas
   com `rnd()` em `render.js`, faíscas em `art_units.js`). Lockstep exige
   visual 100% com gerador separado — auditar arquivo por arquivo.
2. **Ponto flutuante**: somas em ordem diferente divergem entre máquinas.
   Lockstep estrito precisa de ordem de iteração fixa e aritmética cuidada.
3. **Entrada humana não é um log de comandos**: ordens nascem de cliques com
   estado de UI (seleção, câmera, modais). Precisa de camada de comandos.
4. **Sem relógio lógico comum**: o frame usa tempo real da máquina; duelo de
   rede precisa de ticks fixos de simulação independentes do render.
5. **Estado grande**: saves de cidades grandes têm dezenas de MB serializados;
   snapshot inicial para um cliente novo é pesado.

## Caminho sugerido (se um dia for feito)

1. Separar `sim` de `view` (visual nunca chama o PRNG da simulação).
2. Comandos como dados: toda ação do jogador vira `{tick, tipo, dados}`.
3. Lockstep com atraso de entrada (2–4 ticks) e checksum por tick.
4. Teste de determinismo: mesma seed + mesmos comandos = mesmo hash de estado.

## i18n (nota do ciclo)

O inglês cobre menus, trilho, barra superior e botões (`js/i18n.js`).
Prosa autoral (logs, ajuda longa, eventos) segue em português até uma
passada completa de extração de strings — trabalho de um ciclo próprio.
