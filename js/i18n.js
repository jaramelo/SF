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
function applyI18N() {
  if (sdfLang !== 'en') return;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const t = node.nodeValue.trim();
    if (t && I18N_EN[t]) node.nodeValue = node.nodeValue.replace(t, I18N_EN[t]);
  }
}
window.addEventListener('load', () => {
  const pop = document.getElementById('soundPop'); if (!pop) return;
  const row = document.createElement('div');
  row.innerHTML = `<h4>Language / Idioma</h4><button id="langToggle">${sdfLang === 'en' ? 'Switch to Português' : 'Switch to English'}</button><div class="small dim">English covers menus and chrome; authored prose stays PT for now.</div>`;
  pop.appendChild(row);
  row.querySelector('#langToggle').onclick = () => { try { localStorage.setItem('sdf_lang', sdfLang === 'en' ? 'pt' : 'en'); } catch (e) { } location.reload(); };
  applyI18N();
  const up = window.updateUI;
  if (typeof up === 'function') { let t = 0; window.updateUI = function (dt) { const r = up.apply(this, arguments); t -= dt || 0; if (t <= 0) { t = 1; applyI18N(); } return r; }; }
});
