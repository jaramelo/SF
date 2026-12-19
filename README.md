# Soberania de Ferro — A Era das Cidades-Estado

City-builder pós-colapso + RTS tático + oficina de blindados, em português.
Governe uma Cidade-Estado de ferro depois do colapso das três superpotências:
construa, alimente, pesquise, entrincheire-se e defenda o Palácio.

## Jogar agora

**https://jaramelo.github.io/SF/** — abre direto no navegador, sem instalar nada (saves no `localStorage`).

- **Modos**: Campanha (O Inverno de Karaganda), Cidade do zero, Povoado (começo pequeno), Portuária, Deserto e PvP (duas cidades no mesmo mapa).
- **No ar desde**: 20+ atualizações documentadas em `NOVIDADES.md` (combate, nuclear, warlordismo, economia, pops, HUD).
- **Desktop**: `release/SoberaniaDeFerro/SoberaniaDeFerro.exe` (Windows, Tauri) ou gerado com `node tools/build-desktop.js`.

## Relatar bug ou mandar feedback

- **Dentro do jogo**: tecla **F8** (ou o botão 🐞 no topo / no menu inicial) → copiar, baixar `.txt`, guardar no navegador ou abrir uma issue já preenchida.
- **GitHub Issues** (onde o feedback chega): https://github.com/jaramelo/SF/issues (templates de Bug e Feedback).
- O relatório automático inclui versão, modo, dia, seed, população, tesouro e os últimos 20 eventos. Nada é enviado sozinho: sem servidor, o jogador conclui a issue ou manda o texto.
- Configurando `RELATO_EMAIL` em `js/relato.js`, o jogo também oferece "Enviar por e-mail" com o relato pronto.

## Controles rápidos

- Mouse: construir, selecionar e comandar; **Ctrl** livre, **Shift** fila de destinos, **Alt** patrulha, clique direito move/ataca, **H** parar, **Q** recuar.
- **1–5** velocidades (8x/16x) · **Espaço** pausa · **F1** ajuda · **F3** HUD compacta · **F8** relato.
- Menus: **I** Painel · **E** Orçamento · **Y** Moradores · **L** Serviços · **P** Sociologia · **G** Governo · **K** Gabinete · **U** Pesquisa · **O** Oficina · **T** Comércio · **M** Militar · **R** Região.

## Rodar localmente

```powershell
python -m http.server 8791 --bind 127.0.0.1
# abrir http://127.0.0.1:8791/
```

## Builds

```powershell
node tools/build-data.js       # recompila data/*.json em js/data.bundle.js
node tools/build-single.js     # arquivo único single/index.html
node tools/build-desktop.js    # exe Tauri em release/SoberaniaDeFerro/
```

## Testes

```powershell
node tests/run_all.js              # todas as suítes (headless, ~15 min)
node tests/test_zoning.js .        # uma suíte
```

## Estrutura

- `data/*.json` — conteúdo do jogo (prédios, armas, facções, pesquisa, leis...).
- `js/` — simulação, render WebGL2, interface e sistemas.
- `mods/` — mods JSON mesclados na compilação dos dados.
- `tools/` — build e servidor de relay multiplayer.

## Documentação

`NOVIDADES.md` (histórico de versões) · `ARQUITETURA.md` (módulos) · `AUDITORIA.md` (status real × docs) · `MULTIPLAYER.md` · `PUBLICAR.md` (como publicar no itch.io/GameJolt).
