'use strict';
// =====================================================================
// INTERFACE — "Sala de Guerra & Planilha Estatal" (GDD §13.2)
// =====================================================================

const UI = { placing: null, mouseTile: null, dragLine: null, boxStart: null, boxEnd: null, cat: 'hab', modal: null, bp: null, logDirty: true, contractor: false };
const $ = id => document.getElementById(id);
const fmt = (v, d) => (v === undefined || v === null || isNaN(v)) ? '—' : (Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'k' : v.toFixed(d === undefined ? 0 : d));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function costStr(cost) {
  return Object.keys(cost).filter(k => cost[k] > 0).map(k => {
    const ok = (G.res[k] || 0) >= cost[k];
    return `<span class="${ok ? '' : 'bad'}">${k === 'money' ? fmt(cost[k]) + '₴' : cost[k].toFixed(cost[k] < 10 ? 1 : 0) + ' ' + RES[k].short}</span>`;
  }).join(' · ');
}
function ioStr(o) { return o ? Object.keys(o).map(k => `${o[k]} ${RES[k].short}`).join(', ') : '—'; }

// ---------- Inicialização ----------
function initUI() {
  // categorias de construção
  const cats = $('cats');
  cats.innerHTML = catList().map(c => `<button data-cat="${c.id}" title="${esc(c.name)}"><i>${CAT_ICON[c.id] || '▦'}</i>${esc(c.short || c.name)}</button>`).join('');
  cats.onclick = e => { const bt = e.target.closest('[data-cat]'); if (!bt) return; const c = bt.dataset.cat; setBuildOpen(!(UI.buildOpen && UI.cat === c), c); };
  $('log').onclick = e => { if (e.target.closest('.lh')) { UI.logMin = !UI.logMin; UI.logDirty = true; updateLog(); } };
  document.querySelectorAll('#stats').forEach(el => el.onclick = e => { const p = e.target.closest('[data-open]'); if (p) openModal(p.dataset.open); });
  renderBuildList();
  $('btnGov').onclick = () => openModal('gov');
  $('btnSoc').onclick = () => openModal('soc');
  $('btnShop').onclick = () => openModal('shop');
  $('btnMil').onclick = () => openModal('mil');
  $('btnTrade').onclick = () => openModal('trade');
  $('btnHelp').onclick = () => openModal('help');
  $('btnRegion').onclick = () => openModal('region');
  $('btnPol').onclick = () => openModal('politica');
  $('btnRes').onclick = () => openModal('pesquisa');
  $('btnPop').onclick = () => openModal('moradores');
  $('btnSeg').onclick = () => openModal('seguranca');
  $('btnEco').onclick = () => openModal('economia');
  $('btnSave').onclick = () => { saveGame(); };
  $('btnLoad').onclick = () => { loadGame(); };
  $('btnHeat').onclick = () => { G.overlay = G.overlay === 'heat' ? null : 'heat'; };
  $('btnSupply').onclick = () => { G.overlay = G.overlay === 'supply' ? null : 'supply'; };
  $('btnSat').onclick = () => { G.overlay = G.overlay === 'sat' ? null : 'sat'; };
  $('btnNets').onclick = () => { G.overlay = G.overlay === 'nets' ? null : 'nets'; };
  $('btnBus').onclick = () => { G.overlay = G.overlay === 'bus' ? null : 'bus'; };
  $('btnLog').onclick = () => { G.overlay = G.overlay === 'log' ? null : 'log'; };
  document.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { const s = +b.dataset.speed; if (s === 0) G.paused = !G.paused; else { G.speed = s; G.paused = false; } });
  $('modalClose').onclick = closeModal;
  $('side').onmouseenter = () => UI.sideHover = true; $('side').onmouseleave = () => UI.sideHover = false;
  $('buildList').onmouseenter = () => UI.buildHover = true; $('buildList').onmouseleave = () => UI.buildHover = false;
  $('mini').onmousedown = e => { const r = e.target.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width * MAP_W, y = (e.clientY - r.top) / r.height * MAP_H; cam.x = x - cv.width / cam.z / 2; cam.y = y - cv.height / cam.z / 2; };
}

// ---------- Barra de obras (abas embaixo + gaveta) ----------
const CAT_ICON = { log: '🚚', redes: '🔌', hab: '🏢', infra: '🏗', energia: '⚡', agro: '🌾', ind: '🏭', quim: '⚗', serv: '🏥', seg: '🚓', mil: '🎖', def: '🛡', zona: '🗺', tools: '🛠' };
const CAT_SHORT = { log: 'Vias', energia: 'Energia', infra: 'Infra', zona: 'Zonas', tools: 'Ferram.', quim: 'Química', serv: 'Serviços', seg: 'Segurança', def: 'Defesa', hab: 'Moradia' };
const CAT_HINT = {
  log: 'Ruas, trilhos, garagens e armazéns. Todo prédio precisa de acesso viário.', redes: 'Arraste para lançar energia, calor e água.', hab: 'Moradia para os trabalhadores. Falta de casa gera favelas.',
  infra: 'Obras, distribuição e estoques: sem eles nada é construído.', energia: 'Geração e aquecimento. O inverno chega a −30 °C.', agro: 'Comida para a cidade.', ind: 'Mineração, aço e manufatura.', quim: 'Combustível, explosivos e fertilizante.',
  serv: 'Saúde, educação e fé aumentam a satisfação.', seg: 'Polícia, bombeiros e prisões.', mil: 'Quartéis e oficinas de guerra.', def: 'Muralhas, bunkers e defesas.',
  zona: 'Pinte zonas junto às ruas; a cidade cresce sozinha conforme a demanda.', tools: 'Demolir, linhas de ônibus/trem, esteiras e minas.',
};
function catList() { const l = BUILD_CATS.map(c => ({ id: c.id, name: c.name, short: CAT_SHORT[c.id] })); l.splice(1, 0, { id: 'zona', name: 'Zoneamento', short: 'Zonas' }); l.push({ id: 'tools', name: 'Ferramentas', short: 'Ferram.' }); return l; }
function setBuildOpen(open, cat) {
  if (cat) UI.cat = cat; UI.buildOpen = open;
  $('buildbar').classList.toggle('open', !!open);
  renderBuildList();
}
function renderBuildList() {
  document.querySelectorAll('#cats button').forEach(b => b.classList.toggle('on', !!UI.buildOpen && b.dataset.cat === UI.cat));
  const cat = catList().find(c => c.id === UI.cat);
  const head = $('buildHead');
  if (head) { head.innerHTML = `<h3>${CAT_ICON[UI.cat] ? `<span class="emo">${CAT_ICON[UI.cat]}</span> ` : ''}${esc(cat ? cat.name : '')}</h3><input id="buildSearch" type="search" placeholder="Buscar na lista…" value="${esc(UI.buildQuery || '')}" style="width:130px" title="Filtra os itens desta categoria pelo nome"><span class="dim">${CAT_HINT[UI.cat] || ''}${UI.placing && B[UI.placing] ? ' · <b class="warn">Perto da rua o prédio encaixa sozinho · Ctrl = livre · Shift = vários</b>' : ''}</span><button class="ico" data-close="1" title="Fechar (Esc)">✕</button>`; head.querySelector('[data-close]').onclick = () => { UI.placing = null; setBuildOpen(false); }; const bs = head.querySelector('#buildSearch'); if (bs) bs.oninput = () => { UI.buildQuery = bs.value; renderBuildList(); const nb = head.querySelector('#buildSearch'); if (nb) { nb.focus(); nb.setSelectionRange(nb.value.length, nb.value.length); } }; }
  const list = $('buildList');
  if (UI.cat === 'tools') {
    list.innerHTML = `
      <div class="bitem" data-tool="clear"><b>Limpar Escombros</b><small>5₴ · recicla concreto, aço e às vezes eletrônicos (mineração urbana)</small></div>
      <div class="bitem" data-tool="fortify"><b>Fortificar prédio</b><small>Clique num prédio: sacos de areia e seteiras. Tropas ao lado tomam ~45% menos dano; +50% de resistência</small></div>
      <div class="bitem" data-tool="mines"><b>Campo minado</b><small>Arraste: 0,3 t de explosivos por tile. Só o inimigo detona; você vê as suas minas</small></div>
      <div class="bitem" data-tool="demolishArea"><b>Demolir em área</b><small>Arraste um retângulo: prédios, vias e plantas inteiramente dentro dele</small></div>
      <div class="bitem" data-tool="demolish"><b>Demolir</b><small>Devolve 30% dos materiais · também remove estradas</small></div>
      <div class="bitem" data-tool="line"><b>Linha de Ônibus</b><small>Clique nos pontos em ordem; clique de novo no primeiro para fechar. Exige uma Garagem. Esc cancela.</small></div>
      <div class="bitem" data-tool="railline"><b>Linha Ferroviária</b><small>Clique nas Estações em ordem e feche na primeira. Carga ou passageiros (não misture).</small></div>
      <div class="bitem" data-tool="metrolinha"><b>Linha de Metrô</b><small>Clique nas Estações de Metrô em ordem e feche na primeira. Túnel direto, trens elétricos de 400 lugares.</small></div>
      <div class="bitem" data-tool="link"><b>Esteira / Duto</b><small>Clique no edifício de origem e depois no destino (máx. ${LINK_MAX} tiles, 0,6 t aço/tile, ${LINK_RATE} t/dia). Sem caminhões nem diesel.</small></div>
      <label class="chk"><input type="checkbox" id="chkContractor" ${UI.contractor ? 'checked' : ''}> Contratar empreiteira nômade (paga em moeda, 2× mais rápido, desvio de material)</label>`;
    list.querySelectorAll('[data-tool]').forEach(el => el.onclick = () => { UI.placing = el.dataset.tool; UI.linkFrom = null; UI.lineDraft = (el.dataset.tool === 'line' || el.dataset.tool === 'railline' || el.dataset.tool === 'metrolinha') ? [] : null; if (el.dataset.tool === 'line') log('Linha: clique nos Pontos de Ônibus em ordem e feche no primeiro.', 'event'); if (el.dataset.tool === 'link') log('Esteira: clique no edifício de ORIGEM.', 'event'); });
    $('chkContractor').onchange = e => { UI.contractor = e.target.checked; renderBuildList(); };
    list.insertAdjacentHTML('beforeend', planBarHTML()); bindCityList(list);
    return;
  }
  if (UI.cat === 'zona') { list.innerHTML = demandHTML() + zoneListHTML() + districtListHTML(); bindCityList(list); bindDistrictList(list); return; }
  const normQ = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const q = normQ(UI.buildQuery);
  const items = Object.keys(B).filter(k => B[k].cat === UI.cat && !B[k].road && (!q || normQ(B[k].name).includes(q)));
  const railItem = UI.cat === 'log' ? `<div class="bitem ${UI.placing === 'rail' ? 'on' : ''}" data-b="rail"><b>Trilho Ferroviário</b><small>${costStr(RAIL_COST)} por tile (×3 sobre o rio) · arraste</small><small class="dim">Cruza estradas. Estações precisam encostar no trilho.</small></div>` : '';
  const netItems = UI.cat === 'redes' ? Object.keys(NETWORKS).filter(n => !q || normQ(NETWORKS[n].name).includes(q)).map(n => `<div class="bitem ${UI.placing === 'net:' + n ? 'on' : ''}" data-b="net:${n}" title="${esc(NETWORKS[n].desc)}"><b style="color:${NETWORKS[n].color}">${NETWORKS[n].name}</b><small>${costStr(NETWORKS[n].cost)} por tile · arraste</small><small class="dim">${esc(NETWORKS[n].desc)}</small></div>`).join('') : '';
  list.innerHTML = (UI.cat === 'log' ? streetListHTML() : '') + railItem + netItems + items.map(k => {
    const d = B[k];
    const c = scaledCost(k, UI.contractor);
    const meta = [];
    if (d.workers) meta.push(`${d.workers} op.`); if (d.eng) meta.push(`${d.eng} eng.`); if (d.power) meta.push(`${d.power} MW`); if (d.gen) meta.push(`+${d.gen} MW`);
    if (d.housing) meta.push(`moradia ${d.housing}`);
    if (d.in) meta.push('in: ' + ioStr(d.in)); if (d.out) meta.push('out: ' + ioStr(d.out));
    const phys = isPhysical(k, UI.contractor);
    return `<div class="bitem ${UI.placing === k ? 'on' : ''}" data-b="${k}" title="${esc(d.desc || '')}"><b>${isUnlocked('buildings', k) ? '' : '🔒 '}${d.name}</b><small>${isUnlocked('buildings', k) ? '' : '<span class="bad">Requer: ' + lockTech('buildings', k).name + '</span> · '}${costStr(c)}${d.days ? ' · ' + d.days + ' d' : ''}${phys ? ' · <span class="dim">entregue por caminhão</span>' : ''}</small><small class="dim">${meta.join(' · ')}</small></div>`;
  }).join('');
  list.querySelectorAll('[data-b]').forEach(el => el.onclick = () => { UI.placing = UI.placing === el.dataset.b ? null : el.dataset.b; renderBuildList(); });
  bindCityList(list);
}

// ---------- Barra superior ----------
function updateTop() {
  const p = G.pop, s = G.soc;
  const pth = statePathology();
  const temp = getTemp();
  const tac = tacticalActive() ? ` · <span title="Tempo tático ×${TACTICAL_DILATION} (combate/movimento)">⏱</span>` : '';
  $('date').innerHTML = `${dateStr()}<br><span class="dim">${season().name} · ${temp.toFixed(0)} °C${G.rain ? (seasonIdx() === 3 ? ' · nevasca' : ' · chuva/lama') : ''}${isNight() ? ' · noite' : ''}${(() => { const si = seasonIdx(); if (si === 3) return ''; const dw = (3 - si) * 20 - (Math.floor(G.time) % 20); return dw <= 20 ? ` · ❄ inverno em ${dw}d` : ''; })()}${tac}</span>`;
  const st2 = (lab, v, bad, tip) => `<span class="${bad ? 'bad' : ''}" title="${esc(tip)}">${lab} <b>${v}</b></span>`;
  $('state').innerHTML = st2('Moral', G.soc.morale.toFixed(0), G.soc.morale < 35, 'Moral da população') + st2('Lealdade', G.soc.loyalty.toFixed(0), G.soc.loyalty < 40, 'Lealdade ao regime') + st2('Corrupção', G.soc.corruption.toFixed(0) + '%', G.soc.corruption > 45, 'Corrupção do aparato estatal')
    + st2('Soldados', `${soldierCount()}/${soldierCap()}`, false, 'Soldados / capacidade dos quartéis') + `<span title="Patologia de Estado / regime"><span style="color:${pth.color}">■</span> <b>${pth.name}</b></span>`;
  const pw = G.power;
  const fr = G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio;
  const foodDays = G.res.food / Math.max(0.01, totalPop() * 0.0012 * G.ration);
  // indicadores principais: ícone + valor grande + legenda; barra fina = proporção; vermelho = problema
  const sat = G.satAvg || 0, jobs = G.labor.total ? G.labor.used / G.labor.total : 1;
  UI._dm = UI._dm === undefined ? G.res.money : UI._dm + (G.res.money - UI._dm) * 0.35;
  UI._dp = UI._dp === undefined ? totalPop() : UI._dp + (totalPop() - UI._dp) * 0.35;
  const pill = (icon, val, label, tip, cls, frac, open) => `<div class="pill ${cls || ''}" title="${esc(tip)}"${open ? ` data-open="${open}"` : ''}><i>${icon}</i><div class="pv"><b>${val}</b><small>${label}</small></div>${frac !== undefined ? `<div class="pb"><span style="width:${clamp(frac, 0, 1) * 100}%;background:${cls === 'bad' ? '#d9533b' : cls === 'warn' ? '#d9b23b' : '#8fbf6a'}"></span></div>` : ''}</div>`;
  const lv = (v, bad, warn) => v < bad ? 'bad' : v < warn ? 'warn' : '';
  $('stats').innerHTML = [
    pill('💰', fmt(Math.round(UI._dm)) + ' ₴', 'Tesouro', 'Dinheiro do Estado. Clique: orçamento (E).', G.res.money < 0 ? 'bad' : G.res.money < 200 ? 'warn' : '', undefined, 'economia'),
    pill('👥', fmt(Math.round(UI._dp)), 'População', `População total, ${fmt(p.engineers)} engenheiros. Clique: moradores (Y).`, '', undefined, 'moradores'),
    pill('⚒', `${fmt(G.labor.used)}/${fmt(G.labor.total)}`, 'Empregos', `Trabalhadores empregados / disponíveis. Ociosos: ${fmt(G.labor.idle)} · de ônibus: ${fmt(G.labor.bus || 0)}.`, G.labor.idle > G.labor.total * 0.5 ? 'warn' : '', jobs),
    pill('⚡', `${pw.gen.toFixed(0)}/${pw.demand.toFixed(0)}`, 'Energia MW', `Geração / consumo em MW.${pw.ratio < 0.98 ? ` Causa: ${pw.gen < pw.demand ? 'geração menor que o consumo' : 'rede sobrecarregada'} (${Math.round(pw.ratio * 100)}% atendido).` : ' Rede equilibrada.'}${pw.grids > 1 ? ` ${pw.grids} redes separadas.` : ''}${pw.unconnected ? ` ${pw.unconnected} prédios sem rede!` : ''}`, pw.ratio < 0.98 || pw.unconnected ? 'bad' : '', pw.demand ? pw.gen / pw.demand : 1),
    pill('🔥', `${(G.heatCov * 100).toFixed(0)}%`, 'Aquecimento', 'Moradias com aquecimento. Abaixo de 90% no frio as pessoas adoecem e morrem.', G.heatCov < 0.9 && temp < 5 ? 'bad' : G.heatCov < 0.9 && temp < 10 ? 'warn' : '', G.heatCov),
    pill('🍞', `${fmt(G.res.food)} t`, `Comida · ${foodDays.toFixed(0)} d`, `Estoque de comida e quantos dias dura no consumo atual.`, fr < 1 || foodDays < 5 ? 'bad' : foodDays < 15 ? 'warn' : '', clamp(foodDays / 30, 0, 1)),
    pill('🙂', G.satAvg === undefined ? '—' : sat.toFixed(0), 'Satisfação', `Satisfação média das moradias (calculada a cada dia). Moral do povo: ${s.morale.toFixed(0)}. Clique: sociologia (P).`, G.satAvg === undefined ? '' : lv(Math.min(sat, s.morale + 5), 35, 50), G.satAvg === undefined ? undefined : sat / 100, 'soc'),
  ].join('');
  // estoques: ícone + valor; esmaecido se zerado, vermelho se acabando
  const RICON = { food: '🍞', coal: '⛏', iron: '🪨', crude: '🛢', concrete: '🧱', steel: '🔩', rha: '🛡', ligas: '⚙', diesel: '⛽', nafta: '🧪', explosives: '💥', fertilizer: '🌱', ammo: '🎯', electronics: '📟', medicine: '💊', narcotics: '🌿', goods: '📦' };
  $('res').innerHTML = RES_BAR.map(k => { const v = G.res[k] || 0; return `<div class="rs ${v <= 0.05 ? 'zero' : v < 10 ? 'low' : ''}" title="${esc(RES[k].name)}: ${v.toFixed(1)} t"><i>${RICON[k] || '▪'}</i><b>${fmt(v, v < 10 ? 1 : 0)}</b><span class="dim">${RES[k].short}</span></div>`; }).join('');
  document.querySelectorAll('[data-speed]').forEach(b => b.classList.toggle('on', (+b.dataset.speed === 0 && G.paused) || (+b.dataset.speed === G.speed && !G.paused)));
  $('btnHeat').classList.toggle('on', G.overlay === 'heat'); $('btnSupply').classList.toggle('on', G.overlay === 'supply'); $('btnLog').classList.toggle('on', G.overlay === 'log'); $('btnBus').classList.toggle('on', G.overlay === 'bus'); $('btnNets').classList.toggle('on', G.overlay === 'nets'); $('btnSat').classList.toggle('on', G.overlay === 'sat');
  // alerta de ataque
  const warned = G.raids.filter(r => (r.warned && !r.spawned) || r.spawned);
  $('raidBar').innerHTML = warned.map(r => r.spawned ? `<span class="bad">⚠ COMBATE: ${FACTIONS[r.faction].short} (${r.units.length} unidades)${r.retreat ? ' — recuando' : ''}</span>` : `<span class="warn">SIGINT: ${FACTIONS[r.faction].short} em ~${Math.max(0, r.day - G.time).toFixed(1)} d (${r.edge})</span>`).join(' ');
}

// ---------- Log ----------
function uiLogChanged() { UI.logDirty = true; }
function updateLog() {
  if (!UI.logDirty) return; UI.logDirty = false;
  $('log').classList.toggle('min', !!UI.logMin);
  $('log').innerHTML = `<div class="lh" title="Clique para recolher/expandir"><span>📰 Boletim do Estado</span><span>${UI.logMin ? '▲' : '▼'}</span></div><div class="lb">` + (() => { const out = []; for (const l of G.log.slice(0, 24)) { const last = out[out.length - 1]; if (last && last.msg === l.msg && last.type === l.type) last.n++; else out.push({ t: l.t, msg: l.msg, type: l.type, n: 1 }); if (out.length >= 6) break; } return out.map(l => `<div class="l ${l.type}"><span class="dim">D${Math.floor(l.t) + 1}</span> ${esc(l.msg)}${l.n > 1 ? ` <span class="dim">(×${l.n})</span>` : ''}</div>`).join(''); })() + '</div>';
}

// ---------- Painel lateral de seleção ----------
function updateSide() {
  const el = $('side');
  const sel = (G.sel || []).map(uById).filter(Boolean);
  if (sel.length) { el.innerHTML = sel.length === 1 ? unitPanel(sel[0]) : multiPanel(sel); bindSide(); return; }
  if (G.selB && G.buildings.includes(G.selB)) { el.innerHTML = buildingPanel(G.selB); bindSide(); return; }
  el.innerHTML = (G.mode === 'zero' || G.mode === 'deserto' || G.mode === 'pvp' ? `<h3>Marcos — Cidade do zero</h3>` : G.mode === 'porto' ? `<h3>Objetivos — Cidade-Estado Portuária</h3>` : `<h3>Objetivos — “O Inverno de Karaganda”</h3>`) + objectivesFor().map(o => `<div class="obj ${G.objectivesDone[o.id] ? 'done' : ''}">${G.objectivesDone[o.id] ? '✔' : '○'} ${o.text}</div>`).join('') +
    (typeof TUT04 !== 'undefined' ? `<h4>📘 Tutorial guiado</h4>` + TUT04.map((t, i) => `<div class="obj ${(G.tutStep || 0) > i ? 'done' : ''}">${(G.tutStep || 0) > i ? '✔' : (G.tutStep || 0) === i ? '▶' : '○'} ${esc(t[1])}${(G.tutStep || 0) === i ? ` <button data-tutgo="${i}">Fazer agora ▸</button>` : ''}</div>`).join('') : '') +
    `<button data-goto="incident" style="margin:4px 0">⌖ Ir ao incidente</button>` +
    `<p class="dim small">Selecione edifícios ou unidades. Botão direito move; Ctrl+direito = avançar atacando; clique direito num inimigo = atacar. C = comando direto.</p>` + queuesHTML();
  bindSide();
}
function queuesHTML() {
  let h = '';
  if (G.prodQueue.length) h += `<h4>Linha de montagem</h4>` + G.prodQueue.map((q, i) => `<div class="q">${i === 0 ? '▶' : '·'} ${esc(q.bp.name)} <span class="dim">${(q.progress * 100).toFixed(0)}%${q.waitCrew ? ' — aguardando tripulação' : ''}</span></div>`).join('');
  if (G.trainQueue.length) h += `<h4>Treinamento</h4>` + G.trainQueue.map((q, i) => `<div class="q">${i === 0 ? '▶' : '·'} ${INF[q.type].name} <span class="dim">${(q.progress * 100).toFixed(0)}%</span></div>`).join('');
  return h;
}

function buildingPanel(b) {
  const d = B[b.type];
  const bt = UI.bTab || 'geral'; const pane = n => bt === n ? '' : ' style="display:none"';
  let h = `<h3>${d.name}</h3><p class="dim small">${esc(d.desc || '')}</p><div class="row">${[['geral', 'Geral'], ['redes', 'Redes e linhas'], ['detalhes', 'Detalhes'], ['acoes', 'Ações']].map(([k, n]) => `<button data-btab="${k}" class="${bt === k ? 'on' : ''}">${n}</button>`).join('')}</div><div data-pane="geral"${pane('geral')}>`;
  if (!b.built) {
    h += `<div class="kv"><span>Progresso da obra</span><b>${(b.progress * 100).toFixed(0)}% ${b.contractor ? '(empreiteira)' : ''}</b></div>${bar(b.progress * 100)}`;
    if (b.need) {
      const mf = siteMatFrac(b);
      h += `<h4>Materiais no canteiro (${(mf * 100).toFixed(0)}%)</h4>` + storeRows(b, Object.keys(b.need), k => b.need[k]);
      h += accessTile(b) >= 0 ? '<div class="small good">✔ Acesso viário</div>' : '<div class="small bad">✖ Sem acesso viário: caminhões não chegam.</div><button data-act="connect">Construir estrada de terra até a malha</button>';
      if (b.noCrew) h += '<div class="small bad">Nenhum Escritório de Construção livre no raio (30 tiles). A obra está parada.</div>';
      if (b.waitMat) h += '<div class="small warn">Aguardando materiais. Verifique estoque nos armazéns e caminhões disponíveis.</div>';
      const shortage = Object.keys(b.need).filter(k => (b.store[k] || 0) + (b.inc[k] || 0) < b.need[k] - 0.3 && G.res[k] < 1);
      if (shortage.length) h += `<div class="small bad">Sem estoque nos armazéns: ${shortage.map(k => RES[k].name).join(', ')}</div>`;
    }
    h += `<button data-act="demolish">Cancelar obra (materiais entregues voltam ao armazém)</button>`;
    return h;
  }
  h += `<div class="kv"><span>Integridade</span><b>${fmt(b.hp)}/${fmt(b.maxHp)}</b></div>`;
  if (d.radius) h += `<div class="kv"><span>Raio de ação</span><b>${d.radius * TILE_M} m</b></div>`;
  if (d.shop) h += `<div class="kv"><span>Alcance de atendimento</span><b>~${Math.round(SHOP_R * TILE_M)} m</b></div>`;
  if (d.workers || d.gen || d.out || d.modes) {
    h += `<div class="kv"><span>Eficiência</span><b>${(b.eff * 100).toFixed(0)}%</b></div>`;
    if (d.workers) h += `<div class="kv"><span>Operários</span><b>${Math.round(b.staff * d.workers)}/${d.workers}</b></div>`;
    if (d.eng) h += `<div class="kv"><span>Engenheiros</span><b>${Math.round(b.engStaff * d.eng)}/${d.eng}</b></div>`;
    h += `<div class="kv"><span>Manutenção</span><b class="${b.condition < 50 ? 'bad' : ''}">${b.condition.toFixed(0)}%</b></div>`;
    if (d.workers) h += `<div class="kv"><span>Chegam a pé / de ônibus</span><b>${Math.round(b.walkers || 0)} / ${Math.round(b.riders || 0)}</b></div>`;
    if (b.commute < 0.97) h += `<div class="warn small">Viagens longas (crie uma linha de ônibus): −${((1 - b.commute) * 100).toFixed(0)}% de produtividade.</div>`;
    if (b.unreach) h += '<div class="bad small">Nenhuma moradia a até 40 tiles nem linha de ônibus que chegue aqui. Construa blocos perto ou um ponto + linha.</div>';
    if (b.starved) h += `<div class="bad small">Faltam insumos${b.lack ? ': ' + RES[b.lack].name : ''}!</div>`;
    if (d.deposit !== undefined) h += `<div class="kv"><span>Cobertura da jazida</span><b>${(b.deposit * 100).toFixed(0)}%</b></div>`;
    if (d.in) h += `<div class="kv"><span>Consome/dia</span><b>${ioStr(d.in)}</b></div>`;
    const out = d.modes ? d.modes[b.mode].out : d.out;
    if (out) h += `<div class="kv"><span>Produz/dia</span><b>${ioStr(out)}</b></div>`;
    if (d.gen) h += `<div class="kv"><span>Gera</span><b>${(d.gen * b.eff).toFixed(1)} / ${d.gen} MW</b></div>`;
    if (d.power) h += `<div class="kv"><span>Consumo</span><b>${d.power} MW</b></div>`;
    h += `<div class="row">Prioridade: ${['Desligar', 'Baixa', 'Normal', 'Alta'].map((n, i) => `<button data-prio="${i}" class="${b.priority === i ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    if (d.modes) h += `<div class="row">${Object.keys(d.modes).map(m => `<button data-mode="${m}" class="${b.mode === m ? 'on' : ''}">${d.modes[m].name}</button>`).join('')}</div>`;
    if (d.furnace) h += `<p class="small warn">Desligue o alto-forno antes de cortar a energia (desligamento controlado).</p>`;
    h += `<button data-act="repair">Reparo emergencial (10 t aço → +30%)</button>`;
  }
  h += `</div><div data-pane="redes"${pane('redes')}>`;
  h += netsPanel(b);
  h += logisticsPanel(b);
  if (b.type === 'garagem') {
    const ls = G.lines.filter(l => l.garage === b.id);
    h += '<h4>Linhas</h4>' + (ls.length ? ls.map(l => { const g = lineGeom(l); const nb = G.buses.filter(x => x.line === l.id).length; const served = l.stops.map(bById).filter(Boolean).filter(s => G.buildings.some(t => t.built && (B[t.type].housing || B[t.type].workers) && dist(bcx(t), bcy(t), bcx(s), bcy(s)) <= 12)).length; const hint = !g.ok ? 'Rota quebrada: ligue os pontos por ruas.' : nb === 0 ? 'Sem ônibus: use + para pôr veículo na linha.' : (l.load || 0) < 1 ? `Sem passageiros: só ${served}/${l.stops.length} pontos ficam perto de moradia ou trabalho (12 tiles).` : `${served}/${l.stops.length} pontos atendidos.`; return `<div class="kv"><span style="color:${l.color}">■ ${l.name}</span><b>${nb} ônibus · ${Math.round(l.load || 0)}/${Math.round(lineCapacity(l))} pass. ${g.ok ? '' : '<span class="bad">ROTA QUEBRADA</span>'} <button data-bus="${l.id}">+</button><button data-unbus="${l.id}">−</button><button data-delline="${l.id}">✕</button></b></div><div class="small dim">${hint}</div>`; }).join('') : '<div class="small dim">Nenhuma linha. Use Ferramentas → Linha de Ônibus.</div>');
    h += '<div class="small dim">Ônibus: 8 t aço + 200₴. Capacidade cai com percursos longos.</div>';
  }
  h += `</div><div data-pane="detalhes"${pane('detalhes')}>`;
  if (d.housing && b.needs) {
    h += `<h4>Necessidades — satisfação ${Math.round(b.sat || 0)}</h4>` + Object.keys(NEED_W).map(k => { const v = b.needs[k] || 0; return `<div class="kv"><span>${NEED_NAME[k]} <span class="dim">(peso ${NEED_W[k]})</span></span><b class="${v < 0.5 ? 'bad' : ''}">${Math.round(v * 100)}%</b></div>`; }).join('');
  }
  if (d.cargoStation || d.passenger) h += stationPanel(b);
  if (d.border) h += `<div class="small dim">Caravanas a caminho: ${(G.caravans || []).filter(c => c.post === b.id).length}</div>`;
  if (d.shop) h += `<div class="kv"><span>Moradores atendidos</span><b>${Math.round(b.served || 0)}</b></div>`;
  if (d.school) h += `<div class="kv"><span>Alunos (moradores cobertos)</span><b>${Math.round(b.served || 0)}</b></div><div class="small dim">Cobertura escolar da cidade: ${Math.round((G.eduCov || 0) * 100)}%</div>`;
  if (d.techSchool || d.university) h += `<div class="small dim">Rendimento depende da cobertura da Escola Primária (${Math.round((G.eduCov || 0) * 100)}%).</div>`;
  if (d.housing) {
    h += `<div class="kv"><span>Empregados (est.)</span><b>${Math.round(b.employed || 0)} / ${Math.round(b.workersHome || 0)} disponíveis</b></div>${(G.labor && G.labor.idle > 20) ? `<div class="small dim">${Math.round(G.labor.idle)} ociosos na cidade: há mais trabalhadores do que vagas.</div>` : ''}`;
    const occ = Math.min(1, totalPop() / Math.max(1, G.cov.housingCap));
    h += `<div class="kv"><span>Moradores (est.)</span><b>${Math.round(d.housing * occ)}/${d.housing}</b></div>`;
    h += `<div class="kv"><span>Aquecimento</span><b class="${b.heated || getTemp() >= 5 ? '' : 'bad'}">${b.heated ? 'ligado' : getTemp() < 5 ? 'SEM CALOR' : 'sem calor (não precisa agora)'}</b></div>`;
  }
  h += `</div><div data-pane="acoes"${pane('acoes')}>`;
  if (d.barracks) h += `<h4>Recrutar</h4>` + recruitButtons();
  if (d.workshop) h += `<button data-act="shop" class="big">Abrir mesa CAD da Oficina</button>`;
  if (d.supply) h += `<p class="small dim">Reabastece diesel/munição e repara unidades num raio de ${d.supply} tiles.</p>`;
  if (b.type === 'siloMissil') h += `<button data-act="nukeSilo">☢ Lançar ogiva do silo</button><div class="small dim">Estoque: T ${fmt(G.res.bombaTatica || 0)} · Teatro ${fmt(G.res.bombaTeatro || 0)} · Estratégica ${fmt(G.res.bombaEstrategica || 0)}</div>`;
  if (d.airfield) { const as = (typeof airStatus === 'function') ? airStatus() : null; h += `<div class="kv"><span>Força aérea</span><b>${as ? as.free + '/' + as.planes + ' aviões (' + as.hangars + ' hangares)' : '—'}</b></div><button data-act="patrol">${b.patrol ? '✔ Patrulha aérea: ligada' : 'Patrulha aérea: desligada'}</button><div class="small dim">Patrulha ligada ataca invasões sozinha a cada 4 dias, consumindo diesel/explosivos da cidade.</div>`; }
  if (b.type === 'cais') h += `<button data-act="boatTroops">⛵ Embarcar esquadrão próximo para outro cais</button><div class="small dim">Transporte fluvial armado: leva o esquadrão de infantaria mais perto até o cais mais distante (risco de emboscada no rio).</div>`;
  h += queuesHTML() + '</div>';
  if (!b.built) h += `<button data-act="workPause">${b.workPaused ? '▶ Retomar obra' : '❚❚ Pausar obra'}</button>`;
  else if (!b.zone && b.type !== 'prefeitura' && typeof privatizeBuilding === 'function') h += `<button data-act="privatize">🏷 Privatizar (vira lote de zona)</button>`;
  if (b.type !== 'prefeitura') h += `<button data-act="demolish" class="danger">Demolir</button>`;
  return h;
}

function storeRows(b, keys, capFn) {
  return keys.map(k => {
    const v = b.store[k] || 0, cap = capFn(k);
    const extra = [(b.inc[k] || 0) > 0.5 ? `+${(b.inc[k]).toFixed(0)} a caminho` : '', (b.rsv[k] || 0) > 0.5 ? `${(b.rsv[k]).toFixed(0)} reservado` : ''].filter(Boolean).join(' · ');
    return `<div class="kv"><span>${RES[k].short}</span><b>${v.toFixed(1)} / ${cap.toFixed(0)} ${extra ? '<span class="dim">' + extra + '</span>' : ''}</b></div>${bar(v, cap)}`;
  }).join('');
}
function stationPanel(b) {
  const d = B[b.type];
  let h = `<h4>Ferrovia</h4><div class="small ${railAccess(b) >= 0 ? 'good' : 'bad'}">${railAccess(b) >= 0 ? '✔ Encosta no trilho' : '✖ Sem trilho encostado'}</div>`;
  const ls = G.lines.filter(l => l.rail && l.stops.includes(b.id));
  if (!ls.length) return h + '<div class="small dim">Nenhuma linha. Ferramentas → Linha Ferroviária.</div>';
  for (const l of ls) {
    const tr = G.trains.filter(t => t.line === l.id);
    h += `<div class="kv"><span style="color:${l.color}">■ ${l.name}</span><b>${tr.length} trem(ns) ${l.kind === 'pass' ? '· ' + Math.round(l.load || 0) + '/' + Math.round(lineCapacity(l)) + ' pass.' : '· ' + tr.map(t => Math.round(trainLoad(t)) + '/' + trainCap(t) + ' t').join(', ')} <button data-train="${l.id}">+</button><button data-untrain="${l.id}">−</button><button data-delline="${l.id}">✕</button></b></div>`;
    if (l.kind === 'carga') {
      const lst = l.load[b.id] || [];
      h += `<div class="small dim">Embarcar nesta estação (o resto é desembarcado aqui):</div><div class="mods">` + RES_BAR.map(k => `<label class="chk"><input type="checkbox" data-load="${l.id}:${k}" ${lst.includes(k) ? 'checked' : ''}> ${RES[k].short}</label>`).join('') + '</div>';
    }
  }
  return h + `<div class="small dim">Trem de carga: ${FREIGHT_TRAIN_COST.steel} t aço + ${FREIGHT_TRAIN_COST.money}₴ (4 vagões, 160 t). Passageiros: ${PASS_TRAIN_COST.steel} t + ${PASS_TRAIN_COST.money}₴ (300 lugares).</div>`;
}
function netsPanel(b) {
  const d = B[b.type]; const rows = [];
  if (d.gen || d.power) rows.push(['power', b.grid >= 0 ? (d.gen ? '✔ ligado à rede' : `✔ ${(b.powerRatio * 100).toFixed(0)}% de energia`) : '✖ sem rede elétrica', b.grid >= 0]);
  if (d.heatOut || d.heat) rows.push(['heat', b.heatGrid >= 0 ? (d.heat ? `✔ ${((b.heatRatio || 0) * 100).toFixed(0)}% do calor necessário` : '✔ fornecendo calor') : '✖ sem tubulação de calor', b.heatGrid >= 0]);
  if (d.water || (d.housing && b.type !== 'favela')) rows.push(['water', b.waterGrid >= 0 ? (d.water ? '✔ ligada à adutora' : `✔ ${((b.watered || 0) * 100).toFixed(0)}% abastecido`) : '✖ sem adutora', b.waterGrid >= 0]);
  if (!rows.length) return '';
  return '<h4>Redes</h4>' + rows.map(([n, txt, ok]) => `<div class="kv"><span style="color:${NETWORKS[n].color}">${NETWORKS[n].short}</span><b class="${ok ? '' : 'bad'}">${txt}${ok ? '' : ` <button data-net="${n}">Ligar</button>`}</b></div>`).join('');
}
function logisticsPanel(b) {
  const d = B[b.type];
  if (!needsLogistics(b)) return '';
  let h = '<h4>Logística</h4>';
  const acc = accessTile(b);
  h += acc >= 0 ? '<div class="small good">✔ Conectado à estrada</div>' : `<div class="small bad">✖ SEM ACESSO VIÁRIO — caminhões não chegam.</div><button data-act="connect">Construir estrada de terra até a malha</button>`;
  if (d.storage) {
    const keys = Object.keys(b.store).filter(k => b.store[k] > 0.05);
    h += `<div class="kv"><span>Ocupação</span><b>${storeUsed(b).toFixed(0)} / ${d.storage.cap} t</b></div>${bar(storeUsed(b), d.storage.cap, true)}`;
    h += `<div class="small dim">Aceita: ${d.storage.accepts === '*' ? 'tudo (pequeno)' : d.storage.accepts.map(k => RES[k].short).join(', ')}</div>`;
    if (d.storage.want) h += `<div class="small dim">Meta de estoque: ${Object.keys(d.storage.want).map(k => d.storage.want[k] + ' ' + RES[k].short).join(', ')}</div>`;
    h += storeRows(b, keys, () => d.storage.cap);
  } else {
    const ins = Object.keys(Object.assign({}, d.in || {}, d.boost || {}));
    const outs = Object.keys(outOf(b) || {});
    if (ins.length) h += '<div class="small dim">Entrada (buffer local)</div>' + storeRows(b, ins, k => bufCap(b, k));
    if (outs.length) h += '<div class="small dim">Saída (aguardando caminhão)</div>' + storeRows(b, outs, k => bufCap(b, k));
    if (b.full) h += '<div class="small warn">Saída cheia: a produção parou. Faltam caminhões ou espaço em armazém.</div>';
  }
  const links = G.links.filter(l => l.a === b.id || l.b === b.id);
  if (links.length) h += links.map(l => `<div class="kv"><span>${cargoClass(l.k) === 'liq' ? 'Duto' : 'Esteira'} ${l.a === b.id ? '→ ' + B[bById(l.b).type].name : '← ' + B[bById(l.a).type].name}</span><b>${RES[l.k].short} ${(l.flow || 0).toFixed(0)} t/d <button data-unlink="${l.id}">✕</button></b></div>`).join('');
  if (d.dispatch) {
    const tr = officeTrucks(b);
    const usable = Math.ceil(tr.length * clamp(b.staff, 0, 1));
    h += `<div class="kv"><span>Frota</span><b>${tr.length} caminhões (${usable} com motorista)</b></div>`;
    h += `<div class="kv"><span>Raio de atendimento</span><b>${d.radius} tiles</b></div>`;
    for (const ty in TRUCKS) {
      const n = tr.filter(t => t.type === ty).length, busy = tr.filter(t => t.type === ty && t.job).length;
      h += `<div class="kv"><span>${TRUCKS[ty].name}</span><b>${busy}/${n} em serviço <button data-buy="${ty}" title="${costStr(TRUCKS[ty].cost).replace(/<[^>]+>/g, '')}">+</button><button data-sell="${ty}">−</button></b></div>`;
    }
    h += `<div class="small dim">+ custa ${costStr(TRUCKS.basc.cost)} (basculante). Cada caminhão gasta diesel por tile rodado.</div>`;
    const jobs = tr.filter(t => t.job).slice(0, 6).map(t => { const s = bById(t.job.s), dd = bById(t.job.d); return `<div class="small">· ${RES[t.job.k].short} ${t.job.q.toFixed(0)} t: ${s ? B[s.type].name.split(' ')[0] : '?'} → ${dd ? B[dd.type].name.split(' ')[0] : '?'}${t.stalled ? ' <span class="bad">(sem diesel)</span>' : ''}</div>`; }).join('');
    if (jobs) h += '<div class="small dim">Em rota:</div>' + jobs;
  }
  return h;
}

function recruitButtons() {
  return Object.keys(INF).filter(k => !INF[k].hidden).map(k => {
    const d = INF[k];
    const locked = (d.needLaw && G.laws.servico !== d.needLaw && !(d.merc && G.laws.regime === 'corporativo')) || !isUnlocked('infantry', k);
    return `<button data-recruit="${k}" class="rec ${locked ? 'locked' : ''}" title="${esc(d.desc)}">${d.name} <small>${d.men} homens · ${d.days} d · ${costStr(d.cost)}</small></button>`;
  }).join('');
}

function unitPanel(u) {
  if (u.kind === 'inf') {
    const d = INF[u.type];
    return `<h3>${d.name}</h3><p class="small dim">${d.desc}</p>
      <div class="kv"><span>Efetivo</span><b>${u.men}/${u.maxMen}</b></div>
      <div class="kv"><span>Moral</span><b class="${u.morale < 25 ? 'bad' : u.morale < 45 ? 'warn' : ''}">${u.morale.toFixed(0)} — ${u.morale >= 70 ? 'Firme' : u.morale >= 45 ? 'Cansada' : u.morale >= 25 ? 'Abalada' : 'À beira da fuga'}</b></div>
      <div class="kv"><span>Supressão</span><b class="${u.supp > 65 ? 'bad' : ''}">${u.supp.toFixed(0)}${u.supp > 65 ? ' (pregados ao chão)' : ''}</b></div>
      ${d.rpg ? `<div class="kv"><span>RPG</span><b>${u.rpgAmmo}</b></div>` : ''}${d.atgm ? `<div class="kv"><span>Mísseis</span><b>${u.atgmAmmo}</b></div>` : ''}
      ${d.fpv ? `<div class="kv"><span>Drones</span><b>${G.fiberDrones ? 'fibra óptica' : 'rádio'} (estoque da cidade)</b></div>` : ''}
      <div class="kv"><span>Cobertura</span><b>${inCover(u) ? 'sim' : 'não'}</b></div>
      <div class="kv"><span>Visão</span><b>${u.nvg ? 'NVG' : 'olho nu'}</b></div>
      <div class="row"><button data-act="halt">Parar (H)</button></div>`;
  }
  const st = u.st, ch = CHASSIS[u.bp.chassis];
  return `<h3>${esc(u.name)}</h3><p class="small dim">${ch.name} · ${ENGINES[u.bp.engine].name}</p>
    <div class="comp">${[['Mobilidade', u.comp.mob], ['Motor', u.comp.eng], ['Óptica', u.comp.sens]].map(([n, v]) => `<span class="${v <= 0 ? 'bad' : v < 0.6 ? 'warn' : ''}">${n} ${(v * 100).toFixed(0)}%</span>`).join('')}<span>Tripulação ${u.crew}/${u.maxCrew}</span>${u.fire > 0 ? '<span class="bad">INCÊNDIO</span>' : ''}</div>
    <div class="kv"><span>Estrutura</span><b>${u.hp.toFixed(0)}/${u.maxHp}</b></div>
    <div class="kv"><span>Combustível</span><b class="${u.fuel < st.fuelL * 0.25 ? 'bad' : ''}">${u.fuel.toFixed(0)}/${st.fuelL} L</b></div>
    <div class="kv"><span>Bateria</span><b>${u.battery.toFixed(1)} kWh</b></div>
    <div class="kv"><span>Massa · cv/t</span><b>${st.total.toFixed(1)} t · ${st.pw.toFixed(1)}</b></div>
    <div class="kv"><span>Pressão no solo</span><b>${st.pressure.toFixed(1)} N/cm² <span class="dim">(solo ${groundBearing()})</span></b></div>
    <div class="kv"><span>Desgaste (MTBF)</span><b class="${u.wear > 80 ? 'bad' : ''}">${u.wear.toFixed(0)}%</b></div>
    <div class="kv"><span>Veterania</span><b>${'★'.repeat(u.vet)}${'☆'.repeat(3 - u.vet)} (${Math.floor(u.kills)} abates)</b></div>
    <div class="kv"><span>ERA · APS · Fumaça</span><b>${u.era} · ${u.aps} · ${u.smoke}</b></div>
    ${u.weapons.map(w => { const wd = WEAPONS[w.id]; return `<div class="kv"><span>${SLOT_NAME[w.slot]}</span><b class="${w.dis > 0 ? 'bad' : ''}">${wd.name.split(' ').slice(0, 3).join(' ')} · ${w.ammo}/${wd.mag}</b></div>`; }).join('')}
    <div class="kv"><span>Suprimento</span><b>${u.inSupply ? 'no raio de depósito' : '—'}</b></div>
    <div class="row">
      <button data-act="direct" class="big">Assumir Comando Direto (C)</button>
      ${u.smoke > 0 ? '<button data-act="smoke">Fumaça (F)</button>' : ''}
      ${ENGINES[u.bp.engine].silent ? `<button data-act="silent" class="${u.silent ? 'on' : ''}">Modo Silencioso (V)</button>` : ''}
      ${u.bp.mods.jammer ? `<button data-act="jam" class="${u.jamOn ? 'on' : ''}">Jammer EW (J)</button>` : ''}
      <button data-act="halt">Parar (H)</button>
    </div>`;
}
function multiPanel(sel) {
  const groups = {};
  for (const u of sel) groups[u.name] = (groups[u.name] || 0) + 1;
  return `<h3>${sel.length} unidades</h3>` + Object.keys(groups).map(n => `<div>${groups[n]}× ${esc(n)}</div>`).join('') +
    `<div class="row"><button data-act="smoke">Fumaça (F)</button><button data-act="halt">Parar (H)</button></div>`;
}

function bindSide() {
  const el = $('side');
  el.querySelectorAll('[data-tutgo]').forEach(b => b.onclick = () => { const i = +b.dataset.tutgo; const cat = ['zona', 'redes', 'redes', 'agro'][i]; if (cat) setBuildOpen(true, cat); else if (i === 4) openModal('pesquisa'); else if (i === 5) openModal('trade'); else if (i === 6) openModal('seguranca'); });
  el.querySelectorAll('[data-btab]').forEach(b => b.onclick = () => { UI.bTab = b.dataset.btab; updateSide(); });
  el.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => {
    const inc = (G.incidents || [])[0], ib = inc && bById(inc.bid);
    const foe = G.units.find(u => u.alive && u.side === 1);
    const burn = G.buildings.find(x => x.onFire);
    const tgt = ib || foe || burn || G.buildings.find(x => x.type === 'prefeitura' && (x.owner || 0) === mySide());
    if (!tgt) return;
    const tx = tgt.x !== undefined && tgt.w ? bcx(tgt) : tgt.x, ty = tgt.y !== undefined && tgt.h ? bcy(tgt) : tgt.y;
    if (typeof fbFlyTo === 'function') fbFlyTo(tx, ty, 24); else if (typeof centerOnPalace === 'function') { cam.x = tx - cv.width / cam.z / 2; cam.y = ty - cv.height / cam.z / 2; }
  });
  el.querySelectorAll('[data-prio]').forEach(b => b.onclick = () => { G.selB.priority = +b.dataset.prio; G.dirtyB = true; updateSide(); });
  el.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { G.selB.mode = b.dataset.mode; if (G.selB.type === 'farmaceutico' && b.dataset.mode === 'ilicito') { G.soc.corruption += 4; log('Linha ilícita ativada. Precursores químicos começam a circular…', 'bad'); } updateSide(); });
  el.querySelectorAll('[data-recruit]').forEach(b => b.onclick = () => { queueInfantry(b.dataset.recruit); updateSide(); });
  el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => sideAction(b.dataset.act));
  el.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { buyTruck(G.selB, b.dataset.buy); updateSide(); });
  el.querySelectorAll('[data-sell]').forEach(b => b.onclick = () => { sellTruck(G.selB, b.dataset.sell); updateSide(); });
  el.querySelectorAll('[data-net]').forEach(x => x.onclick = () => { const r = netConnect(G.selB, x.dataset.net, true); if (r === -1) log('Sem caminho até a rede (raio 60).', 'bad'); else if (r === -2) log('Recursos insuficientes para a ligação.', 'bad'); else if (r === 0) log('A rede já encosta neste prédio, mas ela não está ligada a uma fonte (usina, caldeira ou estação de tratamento).', 'bad'); else log(`${r} tiles de ${NETWORKS[x.dataset.net].name} construídos.`, 'good'); updateSide(); });
  el.querySelectorAll('[data-train]').forEach(x => x.onclick = () => { const l = G.lines.find(q => q.id === +x.dataset.train); if (l) addTrain(l); updateSide(); });
  el.querySelectorAll('[data-untrain]').forEach(x => x.onclick = () => { const l = G.lines.find(q => q.id === +x.dataset.untrain); if (l) removeTrain(l); updateSide(); });
  el.querySelectorAll('[data-load]').forEach(x => x.onchange = () => { const [lid, k] = x.dataset.load.split(':'); const l = G.lines.find(q => q.id === +lid); if (!l) return; const lst = l.load[G.selB.id] = l.load[G.selB.id] || []; const i = lst.indexOf(k); if (x.checked && i < 0) lst.push(k); if (!x.checked && i >= 0) lst.splice(i, 1); });
  el.querySelectorAll('[data-bus]').forEach(b => b.onclick = () => { const l = G.lines.find(x => x.id === +b.dataset.bus); if (l) addBus(l); updateSide(); });
  el.querySelectorAll('[data-unbus]').forEach(b => b.onclick = () => { const l = G.lines.find(x => x.id === +b.dataset.unbus); if (l) removeBus(l); updateSide(); });
  el.querySelectorAll('[data-delline]').forEach(b => b.onclick = () => { deleteLine(+b.dataset.delline); updateSide(); });
  el.querySelectorAll('[data-unlink]').forEach(b => b.onclick = () => { removeLink(+b.dataset.unlink); updateSide(); });
}
function sideAction(a) {
  const sel = (G.sel || []).map(uById).filter(Boolean);
  switch (a) {
    case 'demolish': if (G.selB) { demolish(G.selB); G.selB = null; } break;
    case 'workPause': if (G.selB) { const e2 = toggleWorkPause(G.selB); if (e2) log(e2, 'bad'); } break;
    case 'privatize': if (G.selB) { const e2 = privatizeBuilding(G.selB); if (e2) log(e2, 'bad'); else G.selB = null; } break;
    case 'repair': if (G.selB && G.res.steel >= 10) { G.res.steel -= 10; G.selB.condition = Math.min(100, G.selB.condition + 30); } else log('Aço insuficiente.', 'bad'); break;
    case 'shop': openModal('shop'); break;
    case 'connect': if (G.selB) { const r = autoConnect(G.selB, true); if (r === -1) log('Não há caminho livre até a malha viária (raio 45).', 'bad'); else if (r === -2) log('Concreto insuficiente para a estrada.', 'bad'); else if (r > 0) log(`${r} tiles de estrada de terra construídos.`, 'good'); } break;
    case 'direct': if (sel[0]) enterDirect(sel[0]); break;
    case 'patrol': if (G.selB) { G.selB.patrol = !G.selB.patrol; log(`Patrulha aérea ${G.selB.patrol ? 'ligada' : 'desligada'} neste aeródromo.`, 'event'); updateSide(); } break;
    case 'boatTroops': if (G.selB && typeof boatTransfer === 'function') boatTransfer(G.selB); break;
    case 'nukeSilo': if (G.selB) { UI.nukeSilo = { bid: G.selB.id }; log('Lançamento do silo: clique no alvo no mapa.', 'warn'); } break;
    case 'smoke': for (const u of sel) if (u.kind === 'veh') popSmoke(u); break;
    case 'silent': for (const u of sel) if (u.kind === 'veh' && ENGINES[u.bp.engine].silent) { u.silent = !u.silent; if (u.silent && u.battery < 3) { u.silent = false; log('Baterias insuficientes para o modo silencioso.', 'bad'); } } break;
    case 'jam': for (const u of sel) if (u.kind === 'veh' && u.bp.mods.jammer) u.jamOn = !u.jamOn; break;
    case 'halt': for (const u of sel) { u.order = null; u.path = null; u.target = null; } break;
  }
  updateSide();
}

// ---------- Modais ----------
function openModal(kind) {
  UI.modal = kind;
  $('modal').classList.add('show');
  $('modalBox').className = 'box ' + kind;
  if (kind === 'shop' && !UI.bp) UI.bp = cloneBP(G.blueprints[0]);
  renderModal(true);
}
function closeModal() {
  if (UI.modal === 'event' && G && G.activeEvent) return; // decisões não podem ser ignoradas
  UI.modal = null; $('modal').classList.remove('show');
  if (G && G.activeEvent) uiShowEvent(G.activeEvent);
}
function renderModal(full) {
  if (!UI.modal) return;
  const body = $('modalBody');
  switch (UI.modal) {
    case 'gov': body.innerHTML = govHTML(); bindGov(); break;
    case 'soc': body.innerHTML = socHTML(); break;
    case 'mil': body.innerHTML = milHTML(); bindMil(); break;
    case 'trade': body.innerHTML = tradeHTML(); bindTrade(); break;
    case 'help': body.innerHTML = helpHTML(); break;
    case 'region': body.innerHTML = regionHTML(); bindRegion(); break;
    case 'politica': body.innerHTML = politicsHTML(); bindPolitics(); break;
    case 'pesquisa': body.innerHTML = researchHTML(); bindResearch(); break;
    case 'novo':
      body.innerHTML = `<h2>Novo jogo</h2><div class="cols">
        <div class="fac"><h3>Campanha — O Inverno de Karaganda</h3><div class="small">Você herda um complexo siderúrgico semi-abandonado, um microrrayon, fazendas e uma milícia. 60 dias até o inverno de −30 °C, saqueadores desde o dia 10.</div><button class="big" data-novo="campanha">Começar campanha</button></div>
        <div class="fac"><h3>Cidade do zero (modo livre)</h3><div class="small">Terreno aberto de 8 × 8 km com o Palácio, escritórios de obra e logística, geradores a diesel e 320 colonos acampados. Trace ruas, pinte zonas e planeje tudo. Trégua de 35 dias.</div><button class="big" data-novo="zero">Começar do zero</button></div>
        <div class="fac"><h3>Cidade-Estado Portuária</h3><div class="small">O mesmo complexo siderúrgico, refeito para o rio: dois cais de margem, pesca, barcaças de carga e passageiros. Bônus de fundação em data/scenarios.json.</div><button class="big" data-novo="porto">Começar no porto</button></div>
        <div class="fac"><h3>Deserto e Seca</h3><div class="small">Fundar no calor permanente: 320 colonos, trégua de 35 dias, mas água e sombra valem ouro. Marcos do modo livre.</div><button class="big" data-novo="deserto">Começar no deserto</button></div>
        <div class="fac"><h3>PvP — Duelo de Cidades-Estado</h3><div class="small">Duas cidades no mesmo mapa, dois jogadores (lockstep via servidor). Comece aqui e ligue-se pelo botão MP no topo.</div><button class="big" data-novo="pvp">Duelo PvP</button></div>
      </div>
      <h4>Dificuldade e regras</h4>
      <div class="row">${Object.keys(DIFFICULTY).map(k => `<label class="chk" style="display:inline-block;margin-right:14px" title="${esc(DIFFICULTY[k].desc)}"><input type="radio" name="ngDiff" value="${k}" ${k === 'normal' ? 'checked' : ''}> ${DIFFICULTY[k].name} <span class="dim small">— ${esc(DIFFICULTY[k].desc)}</span></label>`).join('')}</div>
      <div class="row"><label class="chk" style="display:inline-block;margin-right:14px"><input type="checkbox" id="ngRaids" checked> Ataques inimigos</label><label class="chk" style="display:inline-block;margin-right:14px"><input type="checkbox" id="ngDis" checked> Desastres</label><label class="chk" style="display:inline-block"><input type="checkbox" id="ngPol" checked> Crises políticas (golpes, revoluções, dramas)</label></div>
      <div class="row"><label class="chk">Mapa (seed): <input id="ngSeed" type="number" min="1" placeholder="aleatória" style="width:110px"> <span class="dim small">mesma seed = mesmo terreno e clima</span></label> <label class="chk">Salvamento automático: <select id="ngAuto"><option value="0">Desligado</option><option value="5">a cada 5 dias</option><option value="10" selected>a cada 10 dias</option><option value="20">a cada 20 dias</option></select></label></div>
      <div class="row"><label class="chk">Relevo: <select id="ngAmp"><option value="0.6">Plano</option><option value="1" selected>Normal</option><option value="1.4">Áspero</option></select></label> <label class="chk">Jazidas: <select id="ngDep"><option value="0.7">Poucas</option><option value="1" selected>Normal</option><option value="1.3">Ricas</option></select></label> <label class="chk">Cidade: <select id="ngCity"><option value="0.8">Pequena</option><option value="1" selected>Normal</option><option value="1.3">Grande</option></select></label> <label class="chk">Donos dos nós: <select id="ngOwners"><option value="fixos" selected>Fixos</option><option value="sorteadas">Sorteados</option></select></label> <button id="ngEditor">Editor de cenários</button></div>
      <div class="small dim">Ajuda e atalhos: tecla F1 ou botão Ajuda.</div>`;
      body.querySelectorAll('[data-novo]').forEach(el => el.onclick = () => {
        const diff = (body.querySelector('input[name=ngDiff]:checked') || {}).value || 'normal';
        newGame(el.dataset.novo, { diff, raids: $('ngRaids').checked, disasters: $('ngDis').checked, politics: $('ngPol').checked, seed: $('ngSeed').value ? +$('ngSeed').value : undefined, autoSaveDays: +$('ngAuto').value, amp: +$('ngAmp').value, dep: +$('ngDep').value, city: +$('ngCity').value, owners: $('ngOwners').value });
        closeModal(); renderBuildList();
      });
      const ngEd = $('ngEditor'); if (ngEd) ngEd.onclick = () => openModal('editor');
      break;
    case 'editor': body.innerHTML = editor2HTML(); bindEditor2(); break;
    case 'moradores': body.innerHTML = moradoresHTML(); bindMoradores(); break;
    case 'seguranca': body.innerHTML = segurancaHTML() + warHTML(); bindSeguranca(); bindWar(); break;
    case 'economia': body.innerHTML = economiaHTML(); bindEconomia(); break;
    case 'shop': if (full) { body.innerHTML = shopHTML(); bindShop(); } updateShopStats(); break;
    case 'event': break;
  }
}

function editorHTML() {
  let ov = {}; try { ov = JSON.parse(localStorage.getItem('sdf_scen_editor') || '{}'); } catch (e) { }
  const cur = ov.porto || {};
  const num = (id, v) => `<input id="${id}" type="number" value="${v === undefined ? 0 : v}" style="width:100px">`;
  return `<h2>Editor de Cenários (dados)</h2><p class="small dim">Ajusta bônus de fundação e prédios extras por modo. Valores ficam neste navegador e valem no próximo jogo novo. Para distribuir, copie para <b>data/scenarios.json</b> no repositório.</p>
  <div class="kv"><span>Modo</span><select id="edMode"><option value="porto">Portuária</option><option value="deserto">Deserto</option><option value="zero">Cidade do zero</option><option value="campanha">Campanha</option></select></div>
  <div class="kv"><span>Bônus: moeda (₴)</span>${num('edMoney', cur.bonus && cur.bonus.money)}</div>
  <div class="kv"><span>Bônus: comida (t)</span>${num('edFood', cur.bonus && cur.bonus.food)}</div>
  <div class="kv"><span>Bônus: diesel (t)</span>${num('edDiesel', cur.bonus && cur.bonus.diesel)}</div>
  <div class="kv"><span>Prédios extras (tipos, separados por vírgula)</span><input id="edExtra" value="${esc((cur.extraBuildings || []).join(', '))}" style="width:260px" placeholder="cais, armazem"></div>
  <div class="row"><button id="edSave" class="big">Salvar ajustes</button> <button id="edReset">Limpar ajustes</button></div><div id="edMsg" class="small good"></div>`;
}
function bindEditor() {
  const b = $('modalBody');
  const load = () => { let ov = {}; try { ov = JSON.parse(localStorage.getItem('sdf_scen_editor') || '{}'); } catch (e) { } const cur = ov[$('edMode').value] || {}; $('edMoney').value = (cur.bonus && cur.bonus.money) || 0; $('edFood').value = (cur.bonus && cur.bonus.food) || 0; $('edDiesel').value = (cur.bonus && cur.bonus.diesel) || 0; $('edExtra').value = (cur.extraBuildings || []).join(', '); };
  $('edMode').onchange = load;
  $('edSave').onclick = () => { let ov = {}; try { ov = JSON.parse(localStorage.getItem('sdf_scen_editor') || '{}'); } catch (e) { } ov[$('edMode').value] = { bonus: { money: +$('edMoney').value || 0, food: +$('edFood').value || 0, diesel: +$('edDiesel').value || 0 }, extraBuildings: $('edExtra').value.split(',').map(s => s.trim()).filter(Boolean) }; try { localStorage.setItem('sdf_scen_editor', JSON.stringify(ov)); } catch (e) { } $('edMsg').textContent = 'Ajustes salvos — valem no próximo jogo novo neste modo.'; };
  $('edReset').onclick = () => { try { localStorage.removeItem('sdf_scen_editor'); } catch (e) { } $('edMsg').textContent = 'Ajustes apagados.'; load(); };
}
let ED2 = null;
function editor2HTML() {
  ED2 = { seed: 4242, amp: 1, dep: 1, edits: {}, buildings: [], tool: '3', bld: 'bloco' };
  return `<h2>Editor de Cenários — pintura no mapa</h2><p class="small dim">Gere o mapa pela seed, pinte terreno (floresta/água/jazidas/116 lavoura), carimbe prédios iniciais e exporte o cenário em JSON. Aplicar salva os ajustes deste navegador; o próximo jogo novo já nasce editado.</p>
  <div class="row">Seed <input id="edSeed" type="number" value="4242" style="width:90px">
  Relevo <select id="edAmp"><option value="0.6">Plano</option><option value="1" selected>Normal</option><option value="1.4">Áspero</option></select>
  Jazidas <select id="edDep"><option value="0.7">Poucas</option><option value="1" selected>Normal</option><option value="1.3">Ricas</option></select>
  <button id="edGen">Gerar prévia</button></div>
  <div class="row">Ferramenta <select id="edTool"><option value="1">Floresta</option><option value="2">Água</option><option value="3">Carvão</option><option value="4">Ferro</option><option value="5">Petróleo</option><option value="6">Escombros</option><option value="7">Lavoura</option><option value="0">Limpar (campo)</option><option value="bld">Prédio</option></select>
  <span id="edBldWrap" style="display:none">Tipo <input id="edBld" value="bloco" style="width:120px" list="edBldList"><datalist id="edBldList">${Object.keys(B).map(k => `<option value="${k}">`).join('')}</datalist></span></div>
  <canvas id="edCv" width="500" height="500" style="border:1px solid #4a5056;image-rendering:pixelated;width:500px;height:500px;cursor:crosshair"></canvas>
  <div class="row"><button id="edApply" class="big">Aplicar e jogar com este mapa</button><button id="edExport">Baixar cenário (.json)</button><label class="chk" style="display:inline-block">Importar <input type="file" id="edImport" accept=".json"></label></div><div id="edMsg" class="small good"></div>`;
}
function edDraw() {
  const cv = $('edCv'); if (!cv) return;
  const g = cv.getContext('2d');
  const m = genMap(ED2.seed, { amp: ED2.amp, dep: ED2.dep });
  const cols = ['#5a6a3e', '#2d4a2d', '#2f5a78', '#1c1c1c', '#6a4a2a', '#4a3a32', '#8a7a5a', '#7a8a3a'];
  const img = g.createImageData(500, 500);
  for (let i = 0; i < 500 * 500; i++) {
    const t = ED2.edits[i] !== undefined ? ED2.edits[i] : m.terr[i];
    const c = cols[t] || cols[0];
    img.data[i * 4] = parseInt(c.slice(1, 3), 16); img.data[i * 4 + 1] = parseInt(c.slice(3, 5), 16); img.data[i * 4 + 2] = parseInt(c.slice(5, 7), 16); img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  g.fillStyle = '#ffd27a';
  for (const b of ED2.buildings) g.fillRect(b.x - 2, b.y - 2, 4, 4);
  g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(`seed ${ED2.seed} · ${Object.keys(ED2.edits).length} tiles pintados · ${ED2.buildings.length} prédios`, 8, 492);
}
function bindEditor2() {
  const b = $('modalBody');
  const redraw = () => { ED2.seed = +$('edSeed').value || 4242; ED2.amp = +$('edAmp').value; ED2.dep = +$('edDep').value; edDraw(); };
  $('edGen').onclick = redraw;
  $('edTool').onchange = e => { ED2.tool = e.target.value; $('edBldWrap').style.display = ED2.tool === 'bld' ? '' : 'none'; };
  const cv = $('edCv'); let painting = false;
  const paint = e => {
    const r = cv.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 500), y = Math.floor((e.clientY - r.top) / r.height * 500);
    if (x < 0 || y < 0 || x >= 500 || y >= 500) return;
    if (ED2.tool === 'bld') { const t = $('edBld').value.trim(); if (B[t]) { ED2.buildings.push({ type: t, x, y }); edDraw(); } return; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (inb(xx, yy)) ED2.edits[idx(xx, yy)] = +ED2.tool; }
    edDraw();
  };
  cv.onmousedown = e => { painting = true; paint(e); };
  cv.onmousemove = e => { if (painting) paint(e); };
  window.addEventListener('mouseup', () => painting = false);
  const payload = () => ({ seed: ED2.seed, amp: ED2.amp, dep: ED2.dep, terrainEdits: ED2.edits, extraBuildings: ED2.buildings });
  $('edApply').onclick = () => { try { localStorage.setItem('sdf_scen_file', JSON.stringify(payload())); } catch (e) { } $('edMsg').textContent = 'Cenário aplicado — próxima partida nova já nasce com este mapa.'; };
  $('edExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(payload())], { type: 'application/json' })); a.download = 'cenario-seed' + ED2.seed + '.json'; a.click(); };
  $('edImport').onchange = e => { const f = e.target.files && e.target.files[0]; if (!f) return; f.text().then(t => { try { const o = JSON.parse(t); ED2 = { seed: o.seed || 4242, amp: o.amp || 1, dep: o.dep || 1, edits: o.terrainEdits || {}, buildings: o.extraBuildings || [], tool: ED2.tool, bld: ED2.bld }; $('edSeed').value = ED2.seed; edDraw(); $('edMsg').textContent = 'Cenário importado.'; } catch (err) { $('edMsg').textContent = 'Arquivo inválido: ' + err.message; } }); };
  edDraw();
}
function govHTML() {
  const LW = (G.mp && G.mp.active && G.mp.side === 1 && G.p1) ? G.p1.laws : G.laws;
  const pth = statePathology();
  let h = `<h2>Palácio do Governo — Constituição e Decretos</h2><p>Patologia de Estado emergente: <b style="color:${pth.color}">${pth.name}</b></p><div class="laws">`;
  let _axI = 0;
  for (const ax in LAWS) {
    const L = LAWS[ax];
    const cd = (G.lawCd[ax] || 0) > G.time;
    h += `<details class="lawax" ${_axI++ === 0 ? 'open' : ''}><summary><b>${L.name}</b>${cd ? ` <span class="dim">(estável por ${(G.lawCd[ax] - G.time).toFixed(1)} d)</span>` : ''}</summary>` +
      Object.keys(L.opts).map(o => `<div class="law ${LW[ax] === o ? 'on' : ''}" data-ax="${ax}" data-o="${o}"><b>${L.opts[o].name}</b><small>${L.opts[o].desc}</small></div>`).join('') + '</details>';
  }
  h += `</div><h4>Gerentes automáticos (opcionais)</h4><div class="row">
    <label class="chk" style="display:inline-block;margin-right:14px"><input type="checkbox" id="mgrServ"> Serviços: ajusta Saúde/Educação/Segurança pela cobertura</label>
    <label class="chk" style="display:inline-block;margin-right:14px"><input type="checkbox" id="mgrInd"> Indústria: compra insumo crítico em falta</label>
    <label class="chk" style="display:inline-block"><input type="checkbox" id="mgrBud"> Orçamento: impostos sobem no déficit, caem no superávit</label>
    <div class="small dim">Desligados por padrão: a automação nunca comanda sem sua ordem.</div></div>
  <h4>Decretos de emergência</h4><div class="row">
    <label>Ração diária: <select id="ration"><option value="0.7">Reduzida (70%)</option><option value="1">Normal</option><option value="1.3">Farta (130%)</option></select></label>
    <label class="chk"><input type="checkbox" id="pensions" ${G.pensions ? 'checked' : ''}> Pensões para mutilados de guerra (${fmt(G.pop.veterans * 0.6, 1)}₴/dia)</label>
    <label class="chk"><input type="checkbox" id="resCut" ${G.resCut ? 'checked' : ''}> Racionamento elétrico: cortar luz residencial durante o dia</label>
    ${LW.moeda === 'fiduciaria' ? '<button id="print">Imprimir 1.500₴ sem lastro</button>' : ''}
  </div>`;
  return h;
}
function bindGov() {
  $('modalBody').querySelectorAll('.law').forEach(el => el.onclick = () => { setLaw(el.dataset.ax, el.dataset.o); renderModal(); });
  G.managers = G.managers || {};
  const mgrMap = { mgrServ: 'services', mgrInd: 'industry', mgrBud: 'budget' };
  for (const id in mgrMap) { const el = $(id); if (el) { el.checked = !!G.managers[mgrMap[id]]; el.onchange = () => { G.managers[mgrMap[id]] = el.checked; log(`Gerente ${el.checked ? 'ativado' : 'desativado'}: ${el.parentElement.textContent.split(':')[0]}.`, 'event'); }; } }
  $('ration').value = String(G.ration);
  $('ration').onchange = e => { G.ration = +e.target.value; };
  $('pensions').onchange = e => { G.pensions = e.target.checked; };
  $('resCut').onchange = e => { G.resCut = e.target.checked; };
  if ($('print')) $('print').onclick = () => { printMoney(); renderModal(); };
}

function bar(v, max, bad) { const f = clamp(v / (max || 100), 0, 1); return `<div class="bar"><div style="width:${f * 100}%;background:${bad ? (f > 0.5 ? '#d9533b' : '#d9b23b') : (f < 0.35 ? '#d9533b' : '#8fbf6a')}"></div></div>`; }
function socHTML() {
  const s = G.soc, p = G.pop, bdg = G.lastBudget || {};
  const pop = totalPop();
  const cov = (a, b) => `${fmt(a)}/${fmt(b)} (${(Math.min(1, a / Math.max(1, b)) * 100).toFixed(0)}%)`;
  return `<h2>Painel de Sociologia Urbana</h2><div class="cols">
  <div><h4>Indicadores</h4>
    ${[['Moral cívica', s.morale], ['Saúde pública', s.health], ['Coesão social', s.cohesion]].map(([n, v]) => `<div class="ind">${n} <b>${v.toFixed(0)}</b>${bar(v)}</div>`).join('')}
    ${[['Desespero existencial', s.despair], ['Corrupção institucional', s.corruption], ['Mercado negro', s.blackMarket], ['Vício', s.addiction], ['Radicalização', s.radical]].map(([n, v]) => `<div class="ind">${n} <b>${v.toFixed(0)}</b>${bar(v, 100, true)}</div>`).join('')}
    <div class="ind">Lealdade militar <b>${s.loyalty.toFixed(0)}</b>${bar(s.loyalty)}</div>
    ${G.laws.regime === 'democracia' ? `<div class="ind">Aprovação eleitoral <b>${s.approval.toFixed(0)}%</b>${bar(s.approval)} <small class="dim">próxima eleição em ${(60 - (G.time - G.lastElection)).toFixed(0)} d · mínimo 45%</small></div>` : ''}
    <div class="ind">Inflação <b>${s.inflation.toFixed(0)}%</b></div>
    ${(() => { const cov2 = G.cov || {}; const fd = (G.res.food || 0) / Math.max(0.01, pop * 0.0012 * G.ration); const drv = [
      ['fome iminente', fd < 10 ? (10 - fd) * 9 : 0], ['frio sem calor', getTemp() < 5 ? (1 - (G.heatCov || 0)) * 100 : 0],
      ['sem-teto', cov2.housingCap && pop > cov2.housingCap ? Math.min(80, (pop - cov2.housingCap) / Math.max(1, pop) * 200) : 0],
      ['desemprego', G.labor.total ? (G.labor.idle / G.labor.total) * 70 : 0], ['crime', Math.min(70, (G.crime && G.crime.total) || 0)],
      ['poluição', (G.pollExpo || 0) * 120], ['desespero', (s.despair || 0) * 0.5],
    ].filter(d => d[1] >= 8).sort((a, b) => b[1] - a[1]).slice(0, 3);
      return `<h4>Maiores causas da moral baixa</h4>` + (drv.length ? drv.map(d => `<div class="kv"><span>${d[0]}</span><b class="bad">peso alto</b></div>`).join('') : '<div class="kv"><span>Nenhuma causa grave agora</span><b class="good">estável</b></div>'); })()}
  </div>
  <div><h4>Demografia</h4>
    <div class="kv"><span>População</span><b>${fmt(pop)}</b></div>
    <div class="kv"><span>Operários / Engenheiros / Cientistas</span><b>${fmt(p.commoners)} / ${fmt(p.engineers)} / ${fmt(p.scientists || 0)}</b></div>
    <div class="kv"><span>Satisfação média dos bairros</span><b>${(G.satAvg || 0).toFixed(0)}</b></div>
    <div class="kv"><span>Cobertura escolar</span><b>${Math.round((G.eduCov || 0) * 100)}%</b></div>
    <div class="kv"><span>Força de trabalho</span><b>${fmt(G.labor.total)} (ociosos ${fmt(G.labor.idle)})</b></div>
    <div class="kv"><span>Engenheiros em uso</span><b>${fmt(G.labor.engUsed)}/${fmt(G.labor.eng)}</b></div>
    <div class="kv"><span>Soldados / teto legal</span><b>${soldierCount()} / ${soldierCap()}</b></div>
    <div class="kv"><span>Feridos em recuperação</span><b>${fmt(p.wounded)}</b></div>
    <div class="kv"><span>Inválidos de guerra</span><b>${fmt(p.veterans)}</b></div>
    <div class="kv"><span>Traumatizados (TEPT)</span><b>${fmt(p.traumatized)}</b></div>
    <div class="kv"><span>Prisioneiros</span><b>${fmt(p.prisoners)}</b></div>
    <h4>Cobertura de serviços</h4>
    <div class="kv"><span>Moradia</span><b>${cov(G.cov.housingCap, pop)}</b></div>
    <div class="kv"><span>Moradia técnica</span><b>${cov(G.cov.engHousingCap, p.engineers)}</b></div>
    <div class="kv"><span>Água tratada</span><b>${cov(G.cov.waterCap, pop)}</b></div>
    <div class="kv"><span>Hospitais</span><b>${cov(G.cov.healthCap, pop)}</b></div>
    <div class="kv"><span>Lazer/cantinas/templos</span><b>${cov(G.cov.leisureCap, pop)}</b></div>
    <div class="kv"><span>Aquecimento</span><b>${(G.heatCov * 100).toFixed(0)}%</b></div>
    <div class="kv"><span>Alimentação (ontem)</span><b>${((G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio) * 100).toFixed(0)}%</b></div>
  </div>
  <div><h4>Orçamento (ontem)</h4>
    <div class="kv"><span>Impostos</span><b>+${fmt(bdg.tax)}</b></div>
    <div class="kv"><span>Narcóticos</span><b>+${fmt(bdg.narco)}</b></div>
    <div class="kv"><span>Comércio</span><b>${fmt(bdg.trade)}</b></div>
    <div class="kv"><span>Soldo</span><b>−${fmt(bdg.upkeep)}</b></div>
    <div class="kv"><span>Serviços públicos</span><b>−${fmt(bdg.services)}</b></div>
    <div class="kv"><span>Pensões</span><b>−${fmt(bdg.pensions)}</b></div>
    <div class="kv"><span>Dependência de narcóticos</span><b class="${G.hist.narcoShare > 0.3 ? 'bad' : ''}">${(G.hist.narcoShare * 100).toFixed(0)}% da receita</b></div>
    <h4>Histórico</h4>
    <div class="kv"><span>Aço produzido</span><b>${fmt(G.hist.steelMade)} t</b></div>
    <div class="kv"><span>Blindados fabricados</span><b>${G.hist.vehiclesBuilt}</b></div>
    <div class="kv"><span>Ataques repelidos</span><b>${G.hist.raidsRepelled}</b></div>
  </div></div>`;
}

function milHTML() {
  const mine = G.units.filter(u => u.side === mySide() && u.alive);
  return `<h2>Estado-Maior</h2><div class="cols"><div>
    <h4>Recrutamento (Quartel)</h4>${recruitButtons()}
    <label class="chk"><input type="checkbox" id="fiber" ${G.fiberDrones ? 'checked' : ''} ${isUnlocked('features', 'fiberDrones') ? '' : 'disabled'}> Drones de fibra óptica (imunes a jamming)</label>
    <p class="small dim">Teto legal: ${soldierCap()} soldados (${LAWS.servico.opts[G.laws.servico].name}). Operários livres: ${laborPool()}.</p>
    ${queuesHTML()}
  </div><div>
    <h4>Forças (${mine.length})</h4>
    ${mine.map(u => `<div class="unitrow" data-uid="${u.id}">${u.kind === 'veh' ? '▣' : '•'} ${esc(u.name)} <span class="dim">${u.kind === 'veh' ? `${(u.fuel / u.st.fuelL * 100).toFixed(0)}% comb. · ${u.crew}/${u.maxCrew} trip.` : `${u.men}/${u.maxMen} homens`}</span></div>`).join('')}
    <h4>Inteligência</h4>
    ${G.cov.sigint ? '<p>Torres SIGINT ativas: ataques serão anunciados com ~2 dias de antecedência.</p>' : '<p class="warn">Sem SIGINT: você só saberá do ataque quando o inimigo for avistado.</p>'}
    ${G.raids.filter(r => r.warned || r.spawned).map(r => `<div>${FACTIONS[r.faction].short}: ${r.preview}</div>`).join('')}
  </div></div>`;
}
function bindMil() {
  $('modalBody').querySelectorAll('[data-recruit]').forEach(b => b.onclick = () => { queueInfantry(b.dataset.recruit); renderModal(); });
  $('fiber').onchange = e => { G.fiberDrones = e.target.checked; };
  $('modalBody').querySelectorAll('[data-uid]').forEach(el => el.onclick = () => { const u = uById(+el.dataset.uid); if (u) { G.sel = [u.id]; G.selB = null; cam.x = u.x - cv.width / cam.z / 2; cam.y = u.y - cv.height / cam.z / 2; closeModal(); } });
}

function tradeHTML() {
  let h = `<h2>Comércio e Diplomacia Regional</h2><p class="small dim">Caravanas compram/vendem lotes (10 t, ou 1 unidade para itens de precisão). Preços dependem da relação, inflação e regime.</p><div class="factions">`;
  for (const fid in FACTIONS) {
    if (FACTIONS[fid].raider) continue; // tribos, gangues e PMC não comerciam
    const F = FACTIONS[fid], st = G.factions[fid];
    h += `<div class="fac"><h4 style="color:${F.color}">${F.name}</h4><p class="small">${F.desc}</p>
      <div class="kv"><span>Relação</span><b class="${st.rel < -20 ? 'bad' : ''}">${st.rel.toFixed(0)}</b></div>
      <div class="kv"><span>Força militar</span><b>${(st.strength * 100).toFixed(0)}%</b></div>
      ${st.tribute > G.time ? `<div class="small warn">Trégua por tributo: ${(st.tribute - G.time).toFixed(0)} d</div>` : ''}`;
    const sells = Object.keys(F.sells), buys = Object.keys(F.buys);
    if (sells.length) h += `<div class="small"><b>Vende:</b></div>` + sells.map(r => `<button data-f="${fid}" data-r="${r}" data-b="1">${RES[r].short} ×${tradeAmount(r)} — ${fmt(tradePrice(fid, r, true) * tradeAmount(r))}₴</button>`).join('');
    if (buys.length) h += `<div class="small"><b>Compra:</b></div>` + buys.map(r => `<button data-f="${fid}" data-r="${r}" data-b="0">${RES[r].short} ×${tradeAmount(r)} — ${fmt(tradePrice(fid, r, false) * tradeAmount(r))}₴</button>`).join('');
    if (fid !== 'bandos') h += `<div class="row"><button data-trib="${fid}">Pagar tributo (${fmt(300 + G.time * 6)}₴)</button></div>`;
    else h += `<div class="row">${['krivoy', 'rionegro', 'comuna', 'hanse'].map(t => `<button data-hire="${t}">Contratar contra ${FACTIONS[t].short} (600₴)</button>`).join('')}</div>`;
    h += '</div>';
  }
  return h + `</div><div class="fac"><h4 style="color:#c8a24a">Companhia Militar Privada</h4><p class="small">Contrato de 180 dias: 2 esquadrões mercenários (800₴ + 20 t de munição), prontos perto do Palácio. Ao expirar, vão embora.</p><div class="row"><button data-pmc="1" ${G.pmc ? 'disabled' : ''}>${G.pmc ? `Em contrato até o dia ${Math.floor(G.pmc.until) + 1}` : 'Assinar contrato PMC (800₴ + 20 t munição)'}</button></div></div>`;
}
function bindTrade() {
  const b = $('modalBody');
  b.querySelectorAll('[data-f]').forEach(el => el.onclick = () => { doTrade(el.dataset.f, el.dataset.r, el.dataset.b === '1'); renderModal(); });
  b.querySelectorAll('[data-trib]').forEach(el => el.onclick = () => { payTribute(el.dataset.trib); renderModal(); });
  b.querySelectorAll('[data-hire]').forEach(el => el.onclick = () => { hireBandos(el.dataset.hire); renderModal(); });
  b.querySelectorAll('[data-pmc]').forEach(el => el.onclick = () => { if (typeof hirePMC === 'function') hirePMC(); renderModal(); });
}

function helpHTML() {
  return `<h2>Manual de Campo</h2><div class="cols"><div>
  <h4>Interface</h4><ul>
  <li><b>Topo:</b> tesouro, população, empregos, energia, aquecimento, comida e satisfação. A barrinha embaixo mostra a proporção; amarelo = atenção, vermelho = problema. Passe o mouse para a explicação; alguns abrem o menu ao clicar.</li>
  <li><b>Faixa de estoques:</b> cada recurso com ícone; esmaecido = zerado, vermelho = acabando. À direita: moral, lealdade, corrupção, soldados e regime.</li>
  <li><b>Trilho à esquerda:</b> menus de gestão com a tecla de atalho no canto. <b>Painel (I)</b> reúne alertas, conselheiros, gráficos históricos e o fluxo de produção.</li>
  <li><b>Alertas:</b> a coluna ao lado do trilho lista os problemas (sem estrada, sem energia, sem trabalhadores, frio, falta de insumo…). Clique para a câmera ir até o próximo prédio afetado. No mapa, um ícone sobre o prédio mostra o problema. Na primeira vez que um problema surge aparece uma <b>dica</b> explicando como resolver.</li>
  <li><b>Barra de obras (embaixo):</b> clique numa aba para abrir os cartões. Perto de uma rua o prédio encaixa sozinho na testada; <b>Ctrl</b> coloca livre; <b>Shift</b> mantém a ferramenta; <b>Esc</b> fecha.</li>
  <li><b>Painel (I) → Indicadores:</b> explica a diferença entre satisfação (vida em casa), moral (humor geral), aprovação (apoio ao governo) e lealdade (fidelidade do aparato), e o que pesa em cada um agora. <b>Dicas</b> guarda todas as dicas já mostradas.</li>
  <li><b>Salvar/Carregar:</b> 6 espaços manuais e 2 automáticos (o jogo salva sozinho a cada 10 dias). <b>Novo jogo:</b> dificuldade e regras (ataques, desastres, crises políticas).</li>
  <li><b>Menus aos poucos:</b> menus, camadas e abas aparecem conforme a cidade precisa deles. No botão 🔊 dá para mostrar tudo desde o início.</li>
  <li><b>Som (🔊):</b> música, efeitos e ambiente com volumes separados. A trilha muda com a situação (calma, inverno, crise, prosperidade, guerra) e o ambiente segue o que está na tela (vento, fábricas, multidão, trânsito, trens).</li></ul>
  <h4>Poder</h4><ul>
  <li><b>Eleições (democracia):</b> a campanha começa 10 dias antes. No Gabinete (K): comícios, promessas de obras (cobradas em 30 dias), controle da imprensa ou fraude. Perdeu? Reconheça, peça recontagem ou dê um autogolpe.</li>
  <li><b>Golpes e revoluções:</b> conspirações e a pressão revolucionária (Gabinete) podem pôr rebeldes nas ruas. Mantenha tropas leais perto do Palácio: se ele ficar cercado por 30 s sem defesa, o governo cai. Diante da revolução, dá para reprimir ou convocar uma Assembleia Constituinte.</li>
  <li><b>Personagens:</b> moradores viram heroínas do trabalho, dissidentes, contrabandistas, pregadores… Cada história tem três atos e uma escolha sua (Moradores, Y).</li>
  <li><b>Tripulações:</b> blindados saem com tripulação novata (−25% de pontaria), a menos que haja uma Escola de Blindados funcionando; treinam perto dela ou viram veteranos com 2 abates.</li>
  <li><b>Polícia de choque:</b> quando gangues ou revoltosos surgem na cidade, cada distrito policial manda esquadrões. Crime alto e pouca polícia fazem as gangues crescerem; postos de fronteira seguram o contrabando.</li>
  <li><b>Líderes das facções:</b> cada vizinho tem um líder com personalidade (belicoso, mercador, paranoico, pragmático, ganancioso, fanático) que pesa no comércio, nos tratados e em exigências de tributo — e pode ser deposto.</li>
  <li><b>Leis novas:</b> política religiosa (laico, tolerância, religião oficial, ateísmo de Estado) e segurança do trabalho (acidentes × produção). Regimes duros e trabalho forçado têm custos ocultos: fuga de cérebros, sabotagem e repúdio externo.</li>
  <li><b>Sociedade:</b> as famílias escolhem as melhores moradias primeiro; hospitais, escolas e lazer lotados atendem pior; há pirâmide etária e lazer de fim de semana. A cidade pode acabar por fome prolongada, êxodo ou queda do Palácio.</li>
  <li><b>Batalha tática regional:</b> quando a Força Expedicionária chega, você escolhe comandar a batalha. A câmera vai a um campo de batalha num canto distante do mapa, onde sua força desembarca a oeste e a guarnição entrincheirada espera a leste. Vencer anexa o local; o botão <b>Recuar a força</b> desiste e traz os sobreviventes.</li>
  <li><b>Prédios em ângulo:</b> junto de ruas diagonais o prédio gira para acompanhar a via (fachada para a rua), e as zonas também crescem alinhadas a elas. Ctrl coloca livre.</li>
  <li><b>Conquista regional:</b> escolha assalto (rápido, sangrento) ou cerco (a guarnição passa fome e se rende). Cidades ocupadas têm resistência e guerrilha; escolha conciliação ou mão de ferro e envie reforços.</li></ul>
  <h4>Cidade</h4><ul>
  <li><b>Ferramentas de rua (aba Vias):</b> rotatória (clique num cruzamento), rua paralela (clique na via e depois do lado) e microrrayon (arraste uma superquadra: blocos, escola, mercado e caldeira em planta). Na aba Redes, marque energia/calor/água para lançá-las automaticamente ao longo de cada rua nova.</li>
  <li><b>Poluição:</b> indústria, usinas a carvão e carros sujam o ar; o vento leva a fumaça. Moradias no smog perdem satisfação e saúde, e há mortes por doença respiratória. Camada <b>Poluição</b>.</li>
  <li><b>Trânsito:</b> parte dos operários vai de carro (mais quanto mais rica a cidade e se houver diesel). Vias cheias atrasam operários e caminhões. Camada <b>Trânsito</b>: verde livre, amarelo cheio, vermelho parado.</li>
  <li><b>Desastres:</b> enchentes no degelo e na chuva (Diques de Contenção na margem protegem), terremotos raros (prédios mal conservados desabam) e acidentes industriais em fábricas químicas, refinarias, alto-forno e munição (manutenção e jornadas menores reduzem o risco).</li>
  <li>Nada surge do nada: toda indústria precisa de operários, engenheiros, energia e insumos físicos.</li>
  <li>Obras pesadas viram <b>canteiros</b>: os caminhões levam concreto, aço e eletrônicos dos armazéns até o local, e a obra só avança até a fração de material já entregue. Precisa de um Escritório de Construção a até 30 tiles (a Prefeitura cobre só 12 tiles com uma equipe pequena). Muros, dentes e estradas são pagos na hora. Empreiteiras cobram moeda e trazem o próprio material.</li>
  <li>Moradias longe do trabalho reduzem a produção. Sem moradia, favelas surgem sozinhas.</li>
  <li>No inverno, blocos fora do raio de aquecimento (termelétrica/caldeira) matam moradores de frio. Use a sobreposição <b>Calor</b>.</li>
  <li>Alto-forno sem energia = metal solidificado. Desligue-o antes de um racionamento.</li>
  <li>Cada soldado recrutado é um operário a menos. O complexo químico alterna entre fertilizante e pólvora.</li>
  <li><b>Logística:</b> cada fábrica tem buffers locais de entrada e saída. Caminhões do Escritório de Distribuição levam cargas entre produtores, armazéns (pátio, armazém, silo, tanques) e consumidores dentro do raio. Saída cheia = produção parada.</li>
  <li>Sem acesso viário (🚧) nada entra nem sai. Use o botão “Construir estrada de terra” no painel do edifício. Asfalto é mais rápido e não vira lama.</li>
  <li>Esteiras/dutos ligam prédios próximos sem caminhão nem diesel. Depósitos avançados só abastecem tropas com o que os caminhões trouxeram.</li>
  <li><b>Deslocamento:</b> cada fábrica recruta moradores a até 16 tiles a pé ou que cheguem de ônibus (ponto a até 8 tiles da casa e do trabalho, na mesma linha). Viagens longas reduzem a produtividade; fábricas isoladas ficam sem operários (🚶✖).</li>
  <li><b>Redes:</b> energia, calor e água são redes físicas (categoria Redes; arraste para construir). Usinas encostam numa Linha de Transmissão; subestações conectadas alimentam prédios a até 9 tiles. Tubulação de calor liga termelétrica/caldeiras aos blocos; adutoras ligam a Estação de Tratamento às moradias. Redes separadas têm balanços separados; artilharia rompe linhas e tubos. Botão “Ligar” no painel do prédio constrói a ligação automática.</li>
  <li><b>Necessidades:</b> cada moradia tem satisfação (comida da loja, bens de consumo, saúde, escola, lazer, calor, água). Mercados de Bairro precisam de comida e bens entregues por caminhão. A média vira moral; bairros infelizes engordam o mercado negro. Sobreposição <b>Satisfação</b>.</li>
  <li><b>Educação:</b> Escola Primária → Escola Técnica (engenheiros) → Universidade (cientistas). Sem base primária, as escolas superiores rendem pouco.</li>
  <li><b>Ferrovia:</b> trilhos (arraste), Estações de Carga (armazéns de 300 t onde caminhões entregam e trens buscam) e de Passageiros (300 lugares, entram no deslocamento). Em cada estação de carga marque o que o trem embarca ali; o resto desembarca. Sinalização por blocos: em via simples os trens esperam — construa desvios.</li>
  <li><b>Fronteira:</b> compras viajam por caravana até o Posto de Fronteira (borda do mapa) e podem ser saqueadas; sem posto, contrabandistas cobram +30%.</li>
  <li><b>Pesquisa (U):</b> Institutos geram pontos (muito mais com cientistas da Universidade). Tanques, caminhantes, blindagem composta, mísseis, termografia e proteção ativa precisam ser pesquisados (🔒). Destruir blindados inimigos captura peças: tecnologias correspondentes ficam 40% mais baratas (engenharia reversa).</li>
  <li><b>Gabinete (K):</b> blocos de poder (sindicatos, militares, igreja, oligarcas, tecnocratas, cartel) ganham poder com a realidade da cidade e aprovam ou não suas leis. Blocos fortes e insatisfeitos fazem exigências com prazo; ignoradas causam greve, conspiração, sermões, fuga de capital ou emigração. Ministros nomeados alteram impostos, corrupção, treino e produção conforme competência e traços — e podem desviar verbas ou conspirar.</li>
  <li><b>Mapa Regional (R):</b> facções com economia real (fome reduz exércitos e aumenta ataques), guerras entre elas, tratados (não agressão, comércio, aliança, paz), embargos e espionagem. Para conquistar: selecione unidades na cidade, abra o mapa regional, escolha o local e envie a Força Expedicionária (consome diesel, munição e comida diariamente). Locais anexados enviam produção por caravana. Controle 60% da região para a hegemonia.</li>
  <li>Use a sobreposição <b>Logística</b> para ver raios dos escritórios, acessos e rotas.</li></ul>
  <h4>Atalhos</h4><ul>
  <li><b>WASD/Setas</b> mover câmera · <b>Roda</b> zoom · <b>Espaço</b> pausa · <b>1/2/3/4</b> velocidade (1x/2x/4x/8x)</li>
  <li><b>Esq.</b> selecionar/arrastar caixa · <b>Dir.</b> mover · <b>Ctrl+Dir.</b> avançar atacando · <b>Dir. em inimigo</b> atacar</li>
  <li><b>C</b> Comando Direto · <b>F</b> fumaça · <b>V</b> modo silencioso · <b>J</b> jammer · <b>H</b> parar · <b>Esc</b> cancelar</li>
  <li><b>Home</b> centraliza no Palácio · <b>+/−</b> ou roda: zoom (do mapa inteiro à rua) · <b>Shift</b> rola mais rápido · mouse na borda da tela rola o mapa · <b>F1</b> ajuda</li>
  <li><b>Construir:</b> perto de uma via o prédio encaixa sozinho na testada (fachada virada para a rua, alinhado aos vizinhos) · <b>Ctrl</b> coloca livre · <b>R</b> gira (fora do encaixe) · <b>Shift</b> mantém a ferramenta</li>
  <li><b>Tempo:</b> 1 dia = 3 min reais na velocidade 1x. Com ataque no mapa ou tropas em movimento o relógio entra em <b>tempo tático</b> (×15 mais lento) e a velocidade fica em 1x, para que 500 m a pé custem horas de jogo, não dias.</li>
  <li><b>E</b> Orçamento · <b>L</b> Segurança e serviços · <b>Y</b> Moradores · <b>U</b> Pesquisa · <b>K</b> Gabinete · <b>R</b> Mapa Regional · <b>G</b> Governo · <b>O</b> Oficina · <b>M</b> Militar · <b>T</b> Comércio · <b>P</b> Sociologia</li></ul>
  </div><div>
  <h4>Combate</h4><ul>
  <li><b>Painel de comando:</b> ao selecionar tropas, a barra de obras vira o painel de comando: cartões com vida, moral/tripulação, munição e combustível, mais ordens, postura e formação.</li>
  <li><b>Ordens:</b> Dir. move · <b>Ctrl+Dir.</b> avança atacando · <b>Shift+Dir.</b> acrescenta destino à fila · <b>Alt+Dir.</b> patrulha entre a posição atual e o ponto · <b>H</b> parar · <b>Q</b> recuar ao ponto de apoio.</li>
  <li><b>Grupos:</b> <b>Ctrl+1–9</b> cria · <b>1–9</b> seleciona · duas vezes centraliza. Sem grupo, 1–4 continuam mudando a velocidade. Duplo clique numa unidade seleciona todas do mesmo tipo na tela.</li>
  <li><b>Postura (Z):</b> defensiva (atira sem sair do lugar), agressiva (persegue até ~400 m), segurar fogo (emboscada). <b>Formação (N):</b> bloco, linha, coluna ou cunha.</li>
  <li><b>Aviação:</b> o Aeródromo de Campanha libera ataques aéreos de Su-25 (diesel + explosivos). Helicópteros e jatos inimigos caem com Bateria Antiaérea, MANPADS e armas com capacidade antiaérea (ZU-23, 2A42, Kord). Aeronaves soltam flares contra mísseis.</li>
  <li><b>Inimigos:</b> além das cidades-estado, há tribos das estepes (mais no frio), gangues que nascem nas favelas e PMCs com helicópteros. Incursões grandes mandam tropas pelo flanco ou em pinça; unidades avariadas recuam sozinhas.</li>
  <li>Blindagem efetiva = espessura ÷ cos(ângulo). Acima de 70° projéteis cinéticos ricocheteiam. Flanqueie: laterais e traseira são finas.</li>
  <li>APFSDS perde penetração com a distância; HEAT não, mas é parada por composta e ERA. ERA fere sua infantaria próxima.</li>
  <li>Sem barra de vida única: lagartas/pernas, motor (incêndio), armas, tripulação, paiol (cook-off) e óptica.</li>
  <li>Sem estabilizador, atirar em movimento é quase inútil. À noite, só termografia enxerga de verdade.</li>
  <li>Drones FPV atacam o teto. Cope cages e jammers protegem; drones de fibra óptica ignoram jammers.</li>
  <li>Unidades reabastecem diesel e munição perto da Prefeitura, Depósitos e Oficina, consumindo os estoques da cidade.</li>
  <li>Caminhantes sobem escombros e florestas; rodas atolam na lama da primavera (pressão no solo × capacidade de suporte).</li>
  <li>No Comando Direto, mire no alvo exato para um tiro de precisão (paiol/juntas).</li></ul>
  </div></div>`;
}

// ---------- OFICINA (mesa CAD) ----------
function opt(val, cur, label) { return `<option value="${val}" ${val === cur ? 'selected' : ''}>${esc(label)}</option>`; }
function shopHTML() {
  const bp = UI.bp, ch = CHASSIS[bp.chassis];
  const slots = ch.slots.map(s => `<label>${SLOT_NAME[s]} <select data-slot="${s}">${opt('', bp.weapons[s] || '', '—')}${Object.keys(WEAPONS).filter(w => WEAPONS[w].slots.includes(s)).map(w => opt(w, bp.weapons[s] || '', lk('weapons', w) + WEAPONS[w].name)).join('')}</select></label>`).join('');
  const sl = (k, label, max) => `<label class="sl">${label} <input type="range" min="0" max="${max}" step="1" data-arm="${k}" value="${Math.min(bp.armor[k], max)}"><b id="arm_${k}">${bp.armor[k]} mm</b></label>`;
  return `<h2>Oficina Estadual de Armamentos — Mesa CAD</h2>
  <div class="shop">
    <div class="form">
      <div class="row"><select id="bpList">${G.blueprints.map((b, i) => opt(String(i), '', b.name + (b.produced ? ` (${b.produced} fabricados)` : ''))).join('')}</select><button id="bpLoad">Carregar</button><button id="bpNew">Novo</button></div>
      <label>Nome do projeto <input id="bpName" value="${esc(bp.name)}"></label>
      <h4>1. Chassi e locomoção</h4>
      <select id="fChassis">${Object.keys(CHASSIS).map(k => opt(k, bp.chassis, lk('chassis', k) + CHASSIS[k].name)).join('')}</select>
      <p class="small dim">${ch.note} Base ${ch.base} t · carga útil ${ch.payload} t · blindagem máx. ${ch.maxArmor} mm · ${ch.crew} tripulante(s)</p>
      <h4>2. Grupo motopropulsor</h4>
      <select id="fEngine">${Object.keys(ENGINES).map(k => opt(k, bp.engine, `${lk('engines', k)}${ENGINES[k].name} (${ENGINES[k].cv} cv, ${ENGINES[k].lph} L/h)`)).join('')}</select>
      <h4>3. Blindagem</h4>
      <select id="fArmor">${Object.keys(ARMOR_TYPES).map(k => opt(k, bp.armorType, lk('armorTypes', k) + ARMOR_TYPES[k].name)).join('')}</select>
      ${sl('f', 'Frontal', ch.maxArmor)}${sl('s', 'Lateral', ch.maxArmor)}${sl('r', 'Traseira', ch.maxArmor)}${sl('t', 'Teto', ch.maxArmor)}
      <label class="sl">Inclinação frontal <input type="range" min="0" max="68" data-slope="f" value="${bp.slope.f}"><b id="slope_f">${bp.slope.f}°</b></label>
      <label class="sl">Inclinação lateral <input type="range" min="0" max="35" data-slope="s" value="${bp.slope.s}"><b id="slope_s">${bp.slope.s}°</b></label>
      <h4>4. Torre e estabilização</h4>
      <select id="fTurret">${Object.keys(TURRETS).map(k => opt(k, bp.turret, TURRETS[k].name)).join('')}</select>
      <select id="fStab">${STABS.map((s, i) => opt(String(i), String(bp.stab), s.name)).join('')}</select>
      <h4>5. Sensores e óptica</h4>
      <select id="fSensor">${Object.keys(SENSORS).map(k => opt(k, bp.sensor, `${lk('sensors', k)}${SENSORS[k].name} (${SENSORS[k].day}/${SENSORS[k].night} m)`)).join('')}</select>
      <h4>6. Armamento</h4>${slots}
      <h4>7. Proteção ativa, EW e módulos</h4>
      <div class="mods">${Object.keys(MODULES).map(m => `<label class="chk" title="${esc(MODULES[m].desc)}"><input type="checkbox" data-mod="${m}" ${bp.mods[m] ? 'checked' : ''}> ${lk('modules', m)}${MODULES[m].name}</label>`).join('')}</div>
    </div>
    <div class="cad">
      <canvas id="cadCv" width="520" height="250"></canvas>
      <div class="row"><label class="chk"><input type="checkbox" id="bpXray"> Raio-X de componentes</label><label class="chk"><input type="checkbox" id="bpSpin" checked> Torre varrendo</label></div>
      <div id="shopStats"></div>
      <div class="row"><button id="bpSave">Salvar projeto</button><button id="bpBuild" class="big">Fabricar em série</button></div>
      <div id="shopQueue"></div>
    </div>
  </div>`;
}
function bindShop() {
  const b = $('modalBody'), bp = UI.bp;
  const re = full => { readShop(); if (full) renderModal(true); else updateShopStats(); };
  $('bpLoad').onclick = () => { UI.bp = cloneBP(G.blueprints[+$('bpList').value]); renderModal(true); };
  $('bpNew').onclick = () => { UI.bp = newBlueprint(); renderModal(true); };
  $('bpName').oninput = () => { UI.bp.name = $('bpName').value; };
  $('fChassis').onchange = () => { UI.bp.chassis = $('fChassis').value; const ch = CHASSIS[UI.bp.chassis]; for (const k in UI.bp.armor) UI.bp.armor[k] = Math.min(UI.bp.armor[k], ch.maxArmor); for (const s in UI.bp.weapons) if (!ch.slots.includes(s)) delete UI.bp.weapons[s]; renderModal(true); };
  ['fEngine', 'fArmor', 'fTurret', 'fStab', 'fSensor'].forEach(id => $(id).onchange = () => re(false));
  const xr = $('bpXray'); if (xr) xr.onchange = () => updateShopStats();
  const sp = $('bpSpin'); if (sp) sp.onchange = () => updateShopStats();
  b.querySelectorAll('input[type=range], select[data-slot], input[data-mod]').forEach(el => el.oninput = el.onchange = () => re(false));
  $('bpSave').onclick = () => {
    readShop();
    const i = G.blueprints.findIndex(x => x.name === UI.bp.name);
    const copy = cloneBP(UI.bp);
    if (i >= 0) { copy.produced = G.blueprints[i].produced || 0; G.blueprints[i] = copy; } else { copy.produced = 0; G.blueprints.push(copy); }
    log(`Projeto salvo: ${UI.bp.name}.`, 'good'); renderModal(true);
  };
  $('bpBuild').onclick = () => {
    readShop();
    let saved = G.blueprints.find(x => x.name === UI.bp.name);
    if (!saved) { saved = cloneBP(UI.bp); saved.produced = 0; G.blueprints.push(saved); }
    else if (JSON.stringify(Object.assign({}, saved, { produced: 0 })) !== JSON.stringify(Object.assign({}, UI.bp, { produced: 0 }))) { const p = saved.produced; Object.assign(saved, cloneBP(UI.bp)); saved.produced = 0; if (p) log('Projeto alterado: gabaritos refeitos, padronização perdida.', 'bad'); }
    UI.bp.produced = saved.produced;
    queueVehicle(saved); updateShopStats();
  };
}
function readShop() {
  const bp = UI.bp, b = $('modalBody');
  bp.engine = $('fEngine').value; bp.armorType = $('fArmor').value; bp.turret = $('fTurret').value; bp.stab = +$('fStab').value; bp.sensor = $('fSensor').value;
  b.querySelectorAll('[data-arm]').forEach(el => { bp.armor[el.dataset.arm] = +el.value; $('arm_' + el.dataset.arm).textContent = el.value + ' mm'; });
  b.querySelectorAll('[data-slope]').forEach(el => { bp.slope[el.dataset.slope] = +el.value; $('slope_' + el.dataset.slope).textContent = el.value + '°'; });
  bp.weapons = {}; b.querySelectorAll('[data-slot]').forEach(el => { if (el.value) bp.weapons[el.dataset.slot] = el.value; });
  bp.mods = {}; b.querySelectorAll('[data-mod]').forEach(el => { if (el.checked) bp.mods[el.dataset.mod] = true; });
  const saved = G.blueprints.find(x => x.name === bp.name); bp.produced = saved ? saved.produced || 0 : 0;
}
function updateShopStats() {
  if (UI.modal !== 'shop' || !$('shopStats')) return;
  const bp = UI.bp, st = computeBP(bp);
  const P = st.prot;
  const loadCol = st.load > 1.1 ? '#d9533b' : st.load > 1 ? '#d9b23b' : '#8fbf6a';
  $('shopStats').innerHTML = `
    <div class="cols3">
      <div><h4>Massa e mobilidade</h4>
        <div class="kv"><span>Massa total</span><b>${st.total.toFixed(2)} t</b></div>
        <div class="kv"><span>Carga útil</span><b style="color:${loadCol}">${(st.load * 100).toFixed(0)}%</b></div>
        <div class="bar"><div style="width:${Math.min(100, st.load * 90)}%;background:${loadCol}"></div></div>
        <div class="kv"><span>Peso-potência</span><b>${st.pw.toFixed(1)} cv/t</b></div>
        <div class="kv"><span>Vel. estrada / terreno</span><b>${st.vRoad.toFixed(0)} / ${st.vOff.toFixed(0)} km/h</b></div>
        <div class="kv"><span>Pressão no solo</span><b>${st.pressure.toFixed(1)} N/cm²</b></div>
        <div class="kv"><span>Consumo · autonomia</span><b>${st.fuelLph.toFixed(0)} L/h · ${st.autonomyH.toFixed(1)} h</b></div>
        <div class="kv"><span>Altura (perfil)</span><b>${st.height.toFixed(1)} m · assinatura ×${st.detect.toFixed(2)}</b></div>
      </div>
      <div><h4>Proteção efetiva (mm RHA)</h4>
        <table class="prot"><tr><th></th><th>KE</th><th>HEAT</th></tr>
        ${[['Frente', P.f], ['Lateral', P.s], ['Traseira', P.r], ['Teto', P.t]].map(([n, p]) => `<tr><td>${n}</td><td>${p.ke.toFixed(0)}</td><td>${p.heat.toFixed(0)}${bp.mods.era && n !== 'Traseira' ? '+ERA' : ''}</td></tr>`).join('')}</table>
        <h4>Elétrico</h4>
        <div class="kv"><span>Alternador / consumo</span><b class="${st.kW > st.kWe ? 'warn' : ''}">${st.kWe} / ${st.kW.toFixed(1)} kW</b></div>
        ${st.kW > st.kWe ? `<div class="kv"><span>Autonomia da bateria</span><b>${isFinite(st.batteryMin) ? st.batteryMin.toFixed(0) + ' min' : '—'}</b></div>` : ''}
        <div class="kv"><span>Detecção dia / noite</span><b>${st.sightDay} / ${st.sightNight} m</b></div>
      </div>
      <div><h4>Custo industrial ${st.std > 0 ? `(−${(st.std * 100).toFixed(0)}% padronização)` : ''}</h4>
        ${Object.keys(st.cost).filter(k => st.cost[k] > 0.005).map(k => `<div class="kv"><span>${RES[k].name}</span><b class="${(G.res[k] || 0) < st.cost[k] ? 'bad' : ''}">${st.cost[k].toFixed(2)} <span class="dim">/ ${fmt(G.res[k], 1)}</span></b></div>`).join('')}
        <div class="kv"><span>Horas-homem</span><b>${st.days} dias de linha</b></div>
        <div class="kv"><span>Tripulação</span><b>${st.crew}</b></div>
      </div>
    </div>
    ${st.errors.concat(lockedParts(bp)).map(e => `<div class="err">✖ ${esc(e)}</div>`).join('')}
    ${st.warns.map(e => `<div class="wrn">⚠ ${esc(e)}</div>`).join('')}`;
  $('shopQueue').innerHTML = queuesHTML();
  drawCAD(bp, st);
}

function drawCAD(bp, st) {
  const c = $('cadCv'); if (!c) return;
  const g = c.getContext('2d'), W = c.width, H = c.height;
  g.fillStyle = '#16283a'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120,170,220,0.15)'; for (let x = 0; x < W; x += 20) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  const ch = CHASSIS[bp.chassis];
  const S = 22; // px por metro
  const armCol = mm => mm > 150 ? '#ff7a2f' : mm > 60 ? '#d99b26' : mm > 15 ? '#cfd6dc' : '#4a6a8a';
  g.font = '10px monospace'; g.fillStyle = '#9fc3e8';
  g.fillText('VISTA SUPERIOR', 10, 14); g.fillText('VISTA LATERAL', 280, 14);
  // superior
  const cx = 130, cy = 130;
  g.save(); g.translate(cx, cy);
  const L = ch.len * S * 0.8, Wd = ch.wid * S * 0.8;
  g.strokeStyle = '#cfe3f7'; g.lineWidth = 1;
  if (ch.cls === 'perna') {
    g.strokeRect(-Wd / 2, -Wd / 2, Wd, Wd);
    const legs = ch.legs === 2 ? [[0, -1], [0, 1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const l of legs) { g.beginPath(); g.moveTo(l[0] * Wd * 0.3, l[1] * Wd * 0.3); g.lineTo(l[0] * Wd * 0.8 + (ch.legs === 2 ? -Wd * 0.2 : 0), l[1] * Wd * 0.9); g.stroke(); }
  } else {
    g.strokeRect(-L / 2, -Wd / 2, L, Wd);
    if (ch.cls === 'lagarta') { g.strokeRect(-L / 2, -Wd / 2, L, Wd * 0.22); g.strokeRect(-L / 2, Wd / 2 - Wd * 0.22, L, Wd * 0.22); }
  }
  g.lineWidth = 4;
  const hl = ch.cls === 'perna' ? Wd / 2 : L / 2;
  g.strokeStyle = armCol(bp.armor.f); g.beginPath(); g.moveTo(hl, -Wd / 2); g.lineTo(hl, Wd / 2); g.stroke();
  g.strokeStyle = armCol(bp.armor.r); g.beginPath(); g.moveTo(-hl, -Wd / 2); g.lineTo(-hl, Wd / 2); g.stroke();
  g.strokeStyle = armCol(bp.armor.s); g.beginPath(); g.moveTo(-hl, -Wd / 2); g.lineTo(hl, -Wd / 2); g.moveTo(-hl, Wd / 2); g.lineTo(hl, Wd / 2); g.stroke();
  g.lineWidth = 1;
  if (bp.turret !== 'none') { g.strokeStyle = '#cfe3f7'; g.beginPath(); g.arc(0, 0, Wd * 0.32, 0, 7); g.stroke(); }
  const main = bp.weapons.main || bp.weapons.dorsal || bp.weapons.armR;
  const spinEl = document.getElementById('bpSpin');
  const ta = spinEl && spinEl.checked ? Math.sin(performance.now() / 900) * 0.5 : 0; // turret sweep
  if (main) { g.strokeStyle = '#ffd27a'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(ta) * L * ({ cn105: 0.85, '2a82': 0.95, howitzer: 1.1 }[main] || 0.5), Math.sin(ta) * L * ({ cn105: 0.85, '2a82': 0.95, howitzer: 1.1 }[main] || 0.5)); g.stroke(); }
  g.restore();
  // lateral
  const bx = 300, by = 200;
  const hgt = st.height * S * 0.8, len = Math.max(ch.len, ch.wid) * S * 0.8;
  g.strokeStyle = '#cfe3f7';
  g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + len, by); g.lineTo(bx + len, by - hgt * 0.45);
  const sl = Math.tan(bp.slope.f * Math.PI / 180) * hgt * 0.3;
  g.lineTo(bx + len - sl, by - hgt * 0.75); g.lineTo(bx, by - hgt * 0.75); g.closePath(); g.stroke();
  if (ch.cls === 'perna') { g.beginPath(); g.moveTo(bx + len * 0.4, by - hgt * 0.75); g.lineTo(bx + len * 0.4, by + 0); g.stroke(); }
  g.fillStyle = '#9fc3e8';
  g.fillText(`${st.height.toFixed(1)} m`, bx + len + 6, by - hgt * 0.4);
  g.fillText(`${ch.len} × ${ch.wid} m`, bx, by + 14);
  g.fillText(`${st.total.toFixed(1)} t · ${st.pw.toFixed(1)} cv/t · ${st.pressure.toFixed(1)} N/cm²`, bx, by + 28);
  g.fillText(`Inclinação frontal ${bp.slope.f}° → KE ${st.prot.f.ke.toFixed(0)} mm`, 10, H - 10);
  g.fillStyle = '#ff7a2f'; g.fillText('■ >150', 10, 30); g.fillStyle = '#d99b26'; g.fillText('■ >60', 60, 30); g.fillStyle = '#cfd6dc'; g.fillText('■ >15', 104, 30); g.fillStyle = '#4a6a8a'; g.fillText('■ fina', 148, 30);
  const xrEl = document.getElementById('bpXray');
  if (xrEl && xrEl.checked) { // component X-ray: engine, turret and sensors labelled over the side view
    const comps = [['Motor', bx + len * 0.72, by - hgt * 0.4], ['Torre', bx + len * 0.45, by - hgt * 0.85], ['Sensores', bx + len * 0.15, by - hgt * 0.8], ['Tripulação', bx + len * 0.3, by - hgt * 0.35]];
    g.font = '10px monospace';
    for (const [n, px, py] of comps) { g.strokeStyle = '#ffb3a0'; g.strokeRect(px - 16, py - 9, 32, 18); g.fillStyle = '#ffb3a0'; g.fillText(n, px - 16, py - 12); }
  }
  const q = (G.prodQueue || []).find(qq => qq.bp && qq.bp.name === bp.name); // assembly progress when this design is queued
  if (q) { g.fillStyle = '#9fc3e8'; g.fillText(`Montagem: ${Math.round((q.progress || 0) * 100)}%${q.waitCrew ? ' — aguardando tripulação' : ''}`, 10, H - 24); g.strokeStyle = '#9fc3e8'; g.strokeRect(10, H - 18, 200, 8); g.fillRect(10, H - 18, 200 * clamp(q.progress || 0, 0, 1), 8); }
}

// ---------- Eventos ----------
function uiShowEvent(ev) {
  UI.modal = 'event';
  $('modal').classList.add('show'); $('modalBox').className = 'box event';
  $('modalBody').innerHTML = `<h2>${esc(ev.title)}</h2><p class="evtext">${esc(ev.text)}</p>` + ev.options.map((o, i) => `<button class="evopt" data-i="${i}"><b>${esc(o.label)}</b>${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</button>`).join('');
  $('modalBody').querySelectorAll('.evopt').forEach(b => b.onclick = () => { resolveEvent(+b.dataset.i); closeModal(); });
}
function uiGameOver(reason) {
  UI.modal = 'event';
  $('modal').classList.add('show'); $('modalBox').className = 'box event';
  const reg = (LAWS[G.laws.regime] && LAWS[G.laws.regime].opts[G.laws.regime] || {}).name || G.laws.regime;
  const close59 = { democracia: 'As urnas fecharam; o palácio esvaziou em silêncio.', junta: 'A junta tomou o palácio ao amanhecer — sem tiros, sem perdão.', corporativo: 'O conselho assumiu as chaves e os livros-caixa.', comuna: 'A comuna proclamou o novo governo na praça.', tecnocracia: 'Os técnicos desligaram as máquinas e foram embora.' }[G.laws.regime] || 'A Cidade-Estado deixou de existir.';
  $('modalBody').innerHTML = `<h2>Fim da Soberania</h2><p class="evtext">${esc(reason)}</p><p class="dim">${close59}</p><div class="kv"><span>Dias sobrevividos</span><b>${Math.floor(G.time)}</b></div><div class="kv"><span>População final (pico ${fmt(G.hist.peakPop || totalPop())})</span><b>${fmt(totalPop())}</b></div><div class="kv"><span>Ataques repelidos</span><b>${G.hist.raidsRepelled}</b></div><div class="kv"><span>Blindados fabricados</span><b>${G.hist.vehiclesBuilt}</b></div><div class="kv"><span>Aço produzido</span><b>${fmt(G.hist.steelMade)} t</b></div><div class="kv"><span>Regime final</span><b>${esc(reg)}</b></div><button class="evopt" id="restart"><b>Nova Cidade-Estado</b></button>`;
  $('restart').onclick = () => { closeModal(); newGame(); };
}
let alertT = 0;
function uiAlert(t) { const a = $('alert'); a.textContent = t; a.classList.add('show'); alertT = 4; }

// ---------- Tick da UI ----------
let uiT = 0;
function updateUI(dt) {
  if (alertT > 0) { alertT -= dt; if (alertT <= 0) $('alert').classList.remove('show'); }
  document.body.classList.toggle('direct', !!G.direct);
  document.body.classList.toggle('placing', !!UI.placing);
  uiT -= dt; if (uiT > 0) return; uiT = 0.3;
  updateTop(); updateLog();
  UI.sideT = (UI.sideT || 0) - 0.3;
  if (!UI.sideHover || UI.sideT <= 0) { updateSide(); UI.sideT = 2.5; }
  if (UI.modal === 'soc') { UI.socT = (UI.socT || 0) - 0.3; if (UI.socT <= 0) { UI.socT = 1.5; const mb = $('modalBody'), st = mb ? mb.scrollTop : 0; renderModal(); const nb = $('modalBody'); if (nb) nb.scrollTop = st; } }
  if (UI.modal === 'region') drawRegion();
  if (UI.modal === 'shop') { const q = $('shopQueue'); if (q) q.innerHTML = queuesHTML(); }
  if (UI.cat !== 'tools' && !UI.buildHover && UI.lastRes !== Math.floor(G.time * 4)) { UI.lastRes = Math.floor(G.time * 4); renderBuildList(); }
}
