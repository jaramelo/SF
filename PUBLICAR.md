# Publicar Soberania de Ferro (itch.io, GitHub, GameJolt)

Pacote pronto para divulgar e receber feedback. Eu não posso publicar por você:
essas plataformas exigem conta e decisões suas. Abaixo vai tudo pronto para colar.

## 1. itch.io (principal)

**Página**: https://itch.io/game/new

- **Title**: Soberania de Ferro
- **Project URL**: `soberania-de-ferro`
- **Classification**: Game
- **Kind of project**: HTML
- **Pricing**: “No payment required” (ou “Name your own price”)
- **Release status**: Prototype / In development

**Short description / tagline (até ~170 caracteres)**
> City-builder pós-colapso + RTS tático: governe uma Cidade-Estado de ferro, alimente seu povo, pesquise, entrincheire-se e defenda o Palácio.

**Descrição longa (cole no campo Description; itch aceita HTML básico)**

```html
<p><strong>Soberania de Ferro</strong> é um city-builder pós-colapso com combate tático em tempo real e uma oficina de blindados, em português.</p>
<p>O mundo que você conhece acabou: as três superpotências colapsaram e o poder virou uma colcha de retalhos de senhores da guerra. Você governa uma Cidade-Estado de ferro.</p>
<h3>O que você faz</h3>
<ul>
<li><b>Construa e alimente</b> uma cidade de verdade: 156 tipos de prédio, 44 recursos, cadeias produtivas, redes de energia, calor e água.</li>
<li><b>Defenda o Palácio</b> de incursões, cerco, golpe e revolução.</li>
<li><b>Comande</b> infantaria, blindados, artilharia, aviação e drones em batalhas táticas.</li>
<li><b>Decida</b> leis, impostos, regimes, eleições e a doutrina do seu Estado.</li>
<li><b>Expanda</b> pelo mapa regional: conquiste nós, faça vassalos, negocie tributos.</li>
<li><b>Pesquise</b> da economia de subsistência ao programa nuclear.</li>
<li><b>Duelo PvP</b>: duas cidades no mesmo mapa, em lockstep.</li>
</ul>
<h3>Modos</h3>
<p>Campanha, Cidade do zero, Portuária, Deserto e PvP.</p>
<h3>Estado</h3>
<p>Protótipo experimental em desenvolvimento ativo, feito em ciclos de atualização. Feedbacks, bugs e ideias são muito bem-vindos.</p>
<p><b>Jogue no navegador</b> ou baixe o executável para Windows.</p>
```

- **Tags**: city builder, strategy, real-time strategy, post-apocalyptic, management, political sim, base building, singleplayer, multiplayer, portuguese
- **Genre**: Strategy
- **Platforms**: HTML5, Windows
- **Input**: Keyboard + Mouse
- **Uploads**:
  1. HTML5: zip com `index.html` + `js/` (o `data.bundle.js` já está compilado; não precisa de `data/`). Marque “This file will be played in the browser”.
  2. Windows: `release/SoberaniaDeFerro/SoberaniaDeFerro.exe` (ou o zip da pasta).
- **Capa**: 630×500 (`cover.png`). **Banner**: 1215×582, opcional mas recomendado.
- **Screenshots**: 2–4 capturas 16:9 (HUD, cidade, combate, mapa regional).

## 2. GitHub (já pronto)

- **Jogue**: https://jaramelo.github.io/SF/ (GitHub Pages do repositório)
- **README**: link jogável, controles, feedback e builds.
- **Issues**: https://github.com/jaramelo/SF/issues com templates de **Bug** e **Feedback** (`.github/ISSUE_TEMPLATE/`).
- **Relato in-game**: F8 gera título, corpo e link de issue preenchido.

## 3. GameJolt

**Página**: https://gamejolt.com/dashboard/games → “Add game”

- **Title**: Soberania de Ferro
- **Description**: a mesma da itch (curta no topo, longa no corpo).
- **Platform**: Web + Windows
- **Tags**: strategy, city builder, rts, post-apocalyptic
- **Thumbnail**: 512×512 · **Capa**: 1200×600
- Suba o `.exe` e o zip HTML5 (GameJolt aceita build web via zip ou link externo).

## 4. IndieDB (opcional)

https://www.indiedb.com/ → “Submit your game”. Mesmo texto, categoria Strategy, engine “Custom / HTML5”, sem custo.

## 5. Onde divulgar para receber feedback

1. itch.io (página e devlog)
2. GitHub (README + Issues)
3. GameJolt / IndieDB
4. Reddit: r/BaseBuildingGames, r/tycoon, r/WebGames, r/playmygame, r/IndieDev, r/gamedevbrasil
5. Hacker News: “Show HN: Soberania de Ferro – city-builder pós-colapso no navegador”
6. Discord de city builders/Paradox-like e devs brasileiros
7. Bluesky/X com #ScreenshotSaturday

## Onde os feedbacks chegam

O jogo não tem servidor: o relato (F8) só chega até você por um destes caminhos:

1. **GitHub Issues** (principal): https://github.com/jaramelo/SF/issues — o botão "Abrir issue no GitHub" do jogo já leva o texto preenchido; o jogador precisa concluir o envio.
2. **E-mail**: preencha `RELATO_EMAIL` em `js/relato.js` para habilitar o botão "Enviar por e-mail" (abre o cliente de e-mail do jogador com o relato pronto).
3. **Discord / Reddit / grupos**: o jogador usa "Copiar relatório" e cola onde você estiver presente.
4. **Guardar neste dispositivo**: fica só no navegador dele (não chega a você) — serve para não perder o texto antes de enviar.

Dica: publique um convite de Discord no README e na página do itch.io para centralizar o feedback informal.

## Checklist de feedback

- [ ] Link jogável na primeira linha do post
- [ ] 2–3 GIFs curtos (HUD, combate, mapa regional)
- [ ] Perguntas específicas: “o tutorial ensina?”, “o comércio é descobrível?”, “a HUD cabe na sua tela?”
- [ ] Canal de relato: Issues do GitHub + F8 no jogo
- [ ] Responder cada feedback em até alguns dias
- [ ] Considerar build em inglês para o público internacional (i18n parcial existe)

## Antes de publicar

```powershell
node tools/build-data.js
node tools/build-single.js      # opcional: arquivo único
node tools/build-desktop.js     # exe atualizado
```
