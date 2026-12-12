# Multiplayer — Duelo PvP (lockstep)

## Como jogar
1. Um dos jogadores roda o servidor de retransmissão (Node 18+, sem dependências):
   `node tools/mp-server.js` (porta 7777; salas pelo caminho: `ws://host:7777/minha-sala`).
2. Os dois abrem o jogo, clicam em **MP**, põem o **mesmo endereço** e clicam **Conectar e jogar**.
   O primeiro a entrar é o jogador 1 (oeste do rio); quando o segundo entra o duelo começa
   sozinho nos dois, com a mesma semente. Um terceiro na mesma sala é recusado.
3. Endereço também pode vir na URL: `index.html?mp=wss://exemplo/minha-sala` (fica lembrado).

### Pelo site no GitHub Pages (HTTPS)
Página HTTPS só conecta em `wss://`. Exponha o servidor por um túnel HTTPS e use o endereço dele,
por exemplo com Cloudflare Tunnel: `cloudflared tunnel --url http://localhost:7777` → use
`wss://<nome>.trycloudflare.com/minha-sala`. Em rede local, abra o jogo por `http://` (ou o .exe)
e use `ws://IP-do-servidor:7777/minha-sala`.

## Como funciona
- Comandos (construir, demolir, ordens, leis, pesquisa, comércio, orçamento, vias, nucleares) viram
  `{tick, owner, …}` e rodam no tick + 3 nos dois clientes; passos fixos de 0,1 s.
- Um cliente só avança o tick t depois de receber o batimento do outro com tick ≥ t − 2
  (garante que todos os comandos do adversário para t já chegaram; nunca trava no início).
- Hash do estado a cada 600 ticks; se divergir, o anfitrião manda o save completo (com o estado
  do gerador aleatório) e os dois recarregam o mesmo estado.
- Jogador 2: seleciona e comanda só as próprias tropas, câmera no próprio Palácio, só demole o que é
  dele e paga comércio/vias com o próprio tesouro. Materiais de obra ainda saem do estoque comum.
- Testes: `_tests/test_pvp.js` (200 dias determinísticos) e `_tests/test_mp_e2e.js` (servidor real,
  WebSockets reais: semente, avanço, comandos cruzados, ressincronização, sala cheia, queda).

## Limites conhecidos
- Só velocidade 1x durante o duelo; uma aba em segundo plano pausa o próprio jogador (e o outro espera).
- Névoa de guerra do jogador 2 ainda usa a exploração comum do mapa.

---

# Auditoria original (spike do update 0.6)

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
