'use strict';
// English UI layer: translates chrome text nodes (rail, top bar, menus)
// via an exact-match dictionary. Long authored prose (logs, help, events)
// stays in Portuguese in this cycle — see MULTIPLAYER.md roadmap note.
const I18N_EN = {
  'Painel': 'Panel', 'Orçamento': 'Budget', 'Moradores': 'Residents', 'Serviços': 'Services',
  'Sociologia': 'Sociology', 'Governo': 'Government', 'Gabinete': 'Cabinet', 'Pesquisa': 'Research',
  'Oficina': 'Workshop', 'Comércio': 'Trade', 'Militar': 'Military', 'Região': 'Region',
  'Tesouro': 'Treasury', 'População': 'Population', 'Empregos': 'Jobs', 'Energia MW': 'Power MW',
  'Aquecimento': 'Heating', 'Satisfação': 'Satisfaction', 'Moral': 'Morale', 'Lealdade': 'Loyalty',
  'Corrupção': 'Corruption', 'Soldados': 'Soldiers', 'Salvar': 'Save', 'Carregar': 'Load',
  'Novo jogo': 'New game', 'Começar campanha': 'Start campaign', 'Começar do zero': 'Start from zero',
  'Começar no porto': 'Start at the port', 'Começar no deserto': 'Start in the desert',
  'Dificuldade e regras': 'Difficulty and rules', 'Salvar e carregar': 'Save and load',
  'Espaço': 'Slot', 'Partida': 'Game', 'Salvo em': 'Saved at', 'Campanha': 'Campaign',
  'Cidade do zero': 'From zero', 'Portuária': 'Port city', 'Deserto': 'Desert',
  'Manual de Campo': 'Field Manual', 'Interface': 'Interface', 'Atalhos': 'Shortcuts',
  'Combate': 'Combat', 'Tempo:': 'Time:', 'Grupos:': 'Groups:', 'Postura (Z):': 'Stance (Z):',
  'Formação (N):': 'Formation (N):', 'Prioridade:': 'Priority:', 'Integridade': 'Integrity',
  'Eficiência': 'Efficiency', 'Operários': 'Workers', 'Engenheiros': 'Engineers', 'Manutenção': 'Condition',
  'Raio de ação': 'Action radius', 'Alcance de atendimento': 'Service range', 'Demolir': 'Demolish',
  'Recrutar': 'Recruit', 'Linhas': 'Lines', 'Sem ônibus: use + para pôr veículo na linha.': 'No bus: use + to add a vehicle.',
  'Fabricar em série': 'Manufacture', 'Salvar projeto': 'Save design', 'Carregar': 'Load',
  'Som': 'Sound', 'Música': 'Music', 'Efeitos': 'Effects', 'Ambiente': 'Ambience', 'Silenciar tudo': 'Mute all',
  'Boletim do Estado': 'State Bulletin', 'Camadas': 'Layers', 'Calor': 'Heat', 'Suprim.': 'Supply',
  'Ônibus': 'Bus', 'Logíst.': 'Logistics', 'Redes': 'Networks',
};
let sdfLang = 'pt';
try { sdfLang = localStorage.getItem('sdf_lang') || 'pt'; } catch (e) { }
const LOG_PATTERNS = [ // [regex, replacement] for recurring log lines
  [/(\d+) sobreviventes das terras devastadas foram aceitos nos portões\./g, '$1 survivors from the wastelands were let in.'],
  [/Fome: (\d+) mortos\./g, 'Starvation: $1 dead.'],
  [/Frio de (-?\d+) °C: (\d+) pessoas morreram congeladas[^.]*/g, 'Cold at $1 °C: $2 froze to death.'],
  [/Disenteria e infecções: (\d+) mortos[^.]*/g, 'Dysentery and infection: $1 dead.'],
  [/Um engenheiro qualificado imigrou para a cidade\./g, 'A skilled engineer immigrated to the city.'],
  [/Fuga de cérebros: (\d+) engenheiro\(s\) fugiram[^.]*/g, 'Brain drain: $1 engineer(s) fled.'],
  [/(\d+) famílias chegaram em busca de trabalho e moradia\./g, '$1 families arrived looking for work and housing.'],
  [/(\d+) moradores partiram para cidades rivais\./g, '$1 residents left for rival cities.'],
  [/Onda de imigração: (\d+) recém-chegados/g, 'Immigration wave: $1 newcomers'],
  [/Obra concluída: ([^.]+)\./g, 'Construction complete: $1.'],
  [/ESTOQUE ESGOTADO: ([^.]+)\./g, 'STOCK DEPLETED: $1.'],
  [/Importação automática: ([^.]+) comprado de ([^.]+)\./g, 'Automatic import: $1 bought from $2.'],
  [/ENCHENTE: o rio subiu[^.]*\./g, 'FLOOD: the river rose over the lowlands.'],
  [/TERREMOTO de magnitude ([\d.]+)[^.]*\./g, 'EARTHQUAKE magnitude $1.'],
  [/Ataque à cidade!/g, 'Attack on the city!'],
];
const HELP_PREFIX = { // first words of each help <li> -> English summary
  'Topo:': 'Top bar: treasury, population, jobs, power, heating, food and satisfaction; the thin bar shows proportions — yellow means attention, red means trouble.',
  'Faixa de estoques:': 'Stock strip: every resource with an icon; faded means empty, red means nearly out.',
  'Trilho à esquerda:': 'Left rail: management menus with shortcut keys; the Panel (I) gathers alerts, advisors, history charts and production flow.',
  'Alertas:': 'Alerts: the column by the rail lists problems; click to fly the camera to the affected building.',
  'Barra de obras': 'Build bar: click a tab to open cards; near a street buildings snap to the frontage; Ctrl places freely, Shift repeats, Esc closes.',
  'Salvar/Carregar:': 'Save/Load: 6 manual and 2 automatic slots; autosave interval chosen at New Game.',
  'Tempo:': 'Time: 1 day = 3 real minutes at 1x; in combat the clock dilates (tactical time) so distance costs hours, not days.',
  'Construir:': 'Building: near a road the building snaps to the frontage; Ctrl places freely; R rotates; Shift keeps the tool.',
  'Grupos:': 'Groups: Ctrl+1-9 creates, 1-9 selects, twice centers.',
  'Ordens:': 'Orders: right-click moves; Ctrl+right attack-moves; Shift+right queues destinations; Alt+right patrols; H stops; Q retreats.',
  'Redes:': 'Networks: power, heat and water are physical grids; connect buildings to a source via substations and pipes.',
  'Necessidades:': 'Needs: each home rates food, goods, health, school, leisure, heat and water; the average drives morale.',
  'Poluição:': 'Pollution: industry and cars dirty the air; homes in smog lose satisfaction and health.',
  'Desastres:': 'Disasters: floods at thaw, rare earthquakes and industrial accidents; dikes and maintenance reduce risk.',
};
function applyI18N() {
  if (sdfLang !== 'en') return;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const t = node.nodeValue.trim();
    if (t && I18N_EN[t]) node.nodeValue = node.nodeValue.replace(t, I18N_EN[t]);
  }
  document.querySelectorAll('#log .l').forEach(el => { let t = el.textContent; for (const [re, rep] of LOG_PATTERNS) t = t.replace(re, rep); if (t !== el.textContent) el.textContent = t; });
  document.querySelectorAll('#modalBody li').forEach(li => {
    if (li.dataset.enDone) return;
    const t = li.textContent.trim();
    for (const p in HELP_PREFIX) if (t.startsWith(p)) { li.textContent = HELP_PREFIX[p]; li.dataset.enDone = '1'; break; }
  });
}
if (typeof window !== 'undefined') window.addEventListener('load', () => {
  const pop = document.getElementById('soundPop'); if (!pop) return;
  const row = document.createElement('div');
  row.innerHTML = `<h4>Language / Idioma</h4><button id="langToggle">${sdfLang === 'en' ? 'Switch to Português' : 'Switch to English'}</button><div class="small dim">English covers menus and chrome; authored prose stays PT for now.</div>`;
  pop.appendChild(row);
  row.querySelector('#langToggle').onclick = () => { try { localStorage.setItem('sdf_lang', sdfLang === 'en' ? 'pt' : 'en'); } catch (e) { } location.reload(); };
  applyI18N();
  const up = window.updateUI;
  if (typeof up === 'function') { let t = 0; window.updateUI = function (dt) { const r = up.apply(this, arguments); t -= dt || 0; if (t <= 0) { t = 1; applyI18N(); } return r; }; }
});
