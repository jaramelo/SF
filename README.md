# Soberania de Ferro — A Era das Cidades-Estado

City-builder pós-colapso + RTS tático + oficina de blindados, em português, single-player.

## Jogar pelo navegador (link)

Com o GitHub Pages ativo neste repositório, o jogo abre direto pelo link publicado, sem instalar nada:

```
https://<usuario>.github.io/<repositorio>/
```

É a mesma build web do repositório (`index.html` + `js/`). Saves ficam no `localStorage` do navegador.

### Rodar localmente sem servidor de produção

```powershell
python -m http.server 8791 --bind 127.0.0.1
# abrir http://127.0.0.1:8791/
```

### Arquivo HTML único (opcional)

```powershell
node tools/build-single.js   # gera single/index.html com tudo embutido
```

## Build desktop (Windows)

```powershell
node tools/build-data.js      # recompila os dados (após editar data/*.json)
node tools/build-desktop.js   # executável Tauri em release/SoberaniaDeFerro/
node tools/build-desktop.js --dev   # cópia web atualizada em release/Dev/, sem cargo
```

## Estrutura

- `data/*.json` — conteúdo do jogo (prédios, armas, facções, pesquisa...).
- `js/` — simulação, render WebGL2, interface e sistemas.
- `mods/` — mods JSON mesclados na compilação dos dados.
- `tools/` — builds de dados, desktop e arquivo único.

Documentação completa do projeto: `CONTEXTO_IA.md` e `ARQUITETURA.md`.
