'use strict';
// =====================================================================
// PODER — interface (0.6): eleições e estabilidade no Gabinete, cerco ao
// Palácio no mapa, personagens em Moradores, ocupação no Mapa Regional e
// o editor visual da Oficina (prévia do blindado, rosa de blindagem, comparação).
// =====================================================================

// ---------- Gabinete: regime, estabilidade e eleições ----------
(function hookGabinete() {
  const ph = window.politicsHTML;
  window.politicsHTML = function () {
    const base = ph.apply(this, arguments), PL = G.politics, mil = PL.blocs.militares, E = G.election;
    const rv = G.revolt || 0, coup = PL.coupRisk || 0;
    let h = `<div class="cols"><div class="fac"><h4>Estabilidade do regime</h4>
      <div class="kv"><span>Regime</span><b>${esc(DATA.laws.regime.opts[G.laws.regime].name)}</b></div>
      <div class="ind">Pressão revolucionária <b class="${rv > 60 ? 'bad' : ''}">${rv.toFixed(0)}%</b>${bar(rv, 100, true)}</div>
      <div class="small dim">Sobe com radicalização, moral baixa, desespero e fome. Acima de 80% o povo vai às ruas.</div>
      <div class="ind">Risco de golpe <b class="${coup >= 1 ? 'bad' : ''}">${coup >= 2 ? 'ALTO' : coup >= 1 ? 'médio' : 'baixo'}</b> <span class="dim small">militares: poder ${Math.round(mil.power)} · aprovação ${Math.round(mil.approval)}</span></div>
      ${G.coup ? `<div class="bad"><b>${G.coup.kind === 'golpe' ? 'GOLPE EM CURSO' : 'REVOLUÇÃO EM CURSO'}</b>: defenda o Palácio com tropas leais.</div>` : ''}
      ${G.laws.regime !== 'junta' ? `<button data-selfcoup="1" class="danger" title="Dissolve o Conselho e governa por decreto">Autogolpe (dissolver o Conselho)</button>` : ''}</div>`;
    if (G.laws.regime === 'democracia') {
      const left = 60 - (G.time - G.lastElection), poll = electionPoll();
      h += `<div class="fac"><h4>Eleições</h4>
        <div class="kv"><span>Próxima eleição</span><b>em ${Math.max(0, left).toFixed(0)} dias</b></div>
        <div class="ind">Intenção de voto <b class="${poll < 50 ? 'bad' : 'good'}">${poll.toFixed(0)}%</b>${bar(poll)}</div>`;
      if (E) {
        const U = E.used, btn = (k, label, desc) => `<button data-camp="${k}" title="${esc(desc)}">${label}${U[k] ? ` (${U[k]})` : ''}</button>`;
        h += `<div class="small">Adversário: <b>${esc(E.oppName)}</b> (${esc(DATA.blocs[E.opp].name)}) · efeito da campanha ${E.bonus >= 0 ? '+' : ''}${E.bonus.toFixed(1)}</div>
          <div class="row">${btn('comicio', 'Comício (300₴)', '+3 na pesquisa; até 3 vezes.')}${btn('obras', 'Prometer obras', '+6 agora; se não cumprir em 30 dias, −15 de aprovação.')}${btn('imprensa', 'Controlar a imprensa', '+4; tecnocratas −10; 25% de escândalo.')}${btn('fraude', 'Fraude (800₴)', '+10 na apuração; 30% de vazar: −15, protestos.')}</div>`;
      } else h += `<div class="small dim">A campanha começa 10 dias antes da votação. Abaixo de 50% você perde — e terá de escolher entre entregar o poder ou rasgar a Constituição.</div>`;
      if ((G.campaignPromises || []).length) h += `<div class="small">Promessas: ${G.campaignPromises.map(p => `${B[p.type].name} (${Math.max(0, p.until - G.time).toFixed(0)} d)`).join(', ')}</div>`;
      h += `</div>`;
    }
    return base.replace('<div class="cols">', h + '</div><div class="cols">');
  };
  const bp = window.bindPolitics;
  window.bindPolitics = function () {
    bp.apply(this, arguments);
    const b = $('modalBody');
    b.querySelectorAll('[data-camp]').forEach(x => x.onclick = () => { const e = campaignAction(x.dataset.camp); if (e) log(e, 'bad'); renderModal(); });
    b.querySelectorAll('[data-selfcoup]').forEach(x => x.onclick = () => { if (x.dataset.armed) { selfCoup('decreto'); renderModal(); } else { x.dataset.armed = '1'; x.textContent = 'Confirmar autogolpe? (clique de novo)'; } });
  };
})();

// ---------- Moradores: personagens ----------
(function hookMoradores() {
  const mh = window.moradoresHTML;
  window.moradoresHTML = function () {
    const base = mh.apply(this, arguments), N = G.notables || [];
    const h = `<h4>Personagens da cidade</h4>${N.length ? `<div class="cols3">${N.map(n => `<div class="fac"><b>${esc(n.name)}</b> <span class="dim small">${esc(ARCS[n.arc].title)}${n.done ? ' · história encerrada' : ` · ato ${n.act}/3`}</span><ul>${n.log.map(l => `<li class="small"><span class="dim">D${Math.floor(l.t) + 1}</span> ${esc(l.text)}</li>`).join('')}</ul></div>`).join('')}</div>` : '<div class="small dim">Nenhum morador se destacou ainda. Histórias surgem com o tempo: heroínas do trabalho, dissidentes, contrabandistas, pregadores…</div>'}`;
    return base + h;
  };
})();

// ---------- Mapa regional: ocupação, reforços e modo de cerco ----------
(function hookRegion() {
  const rh = window.regionHTML;
  window.regionHTML = function () {
    let html = rh.apply(this, arguments);
    const R = G.region, sel = R.sel; let add = '';
    if (sel && sel !== 'capital' && R.nodes[sel].owner === 'player') {
      const O = occState(sel), n = R.nodes[sel], selU = (G.sel || []).map(uById).filter(u => u && u.side === 0);
      add += `<h4>Ocupação</h4><div class="ind">Resistência local <b class="${O.unrest > 60 ? 'bad' : ''}">${O.unrest.toFixed(0)}%</b>${bar(O.unrest, 100, true)}</div>
        <div class="small dim">Acima de 40% há guerrilha (emboscadas e sabotagem); em 90% com guarnição fraca, a cidade se levanta.</div>
        <div class="row"><button data-occ="${sel}:branda" class="${O.policy === 'branda' ? 'on' : ''}" title="Resistência cai devagar; produção normal">Conciliação</button><button data-occ="${sel}:dura" class="${O.policy === 'dura' ? 'on' : ''}" title="Guarnição forte esmaga a resistência e a estabilidade sobe, mas o ressentimento cresce${G.laws.regime === 'democracia' ? '; na democracia custa aprovação' : ''}">Mão de ferro</button></div>
        <button data-rexp="${sel}">Reforçar a guarnição com ${selU.length} unidade(s) selecionada(s)</button>`;
    }
    if (R.exped.length) add += `<h4>Tática dos cercos</h4>` + R.exped.filter(e => !e.reinforce && e.state !== 'return').map(e => `<div class="small">${esc(RN()[e.target].name)}: <button data-emode="${e.id}:assalto" class="${(e.mode || 'assalto') === 'assalto' ? 'on' : ''}" title="Rápido e sangrento">Assalto</button><button data-emode="${e.id}:cerco" class="${e.mode === 'cerco' ? 'on' : ''}" title="Bloqueio: a guarnição passa fome e se rende; poucas perdas, mais dias">Cerco</button>${e.mode === 'cerco' && rNode(e.target).siegeFood !== undefined ? ` · víveres do defensor: ${Math.max(0, rNode(e.target).siegeFood)} d` : ''}</div>`).join('');
    return add ? html.replace('<h4>Facções</h4>', add + '<h4>Facções</h4>') : html;
  };
  const br = window.bindRegion;
  window.bindRegion = function () {
    br.apply(this, arguments);
    const b = $('modalBody');
    b.querySelectorAll('[data-occ]').forEach(x => x.onclick = () => { const [id, p] = x.dataset.occ.split(':'); setOccupation(id, p); renderModal(true); });
    b.querySelectorAll('[data-emode]').forEach(x => x.onclick = () => { const [id, m] = x.dataset.emode.split(':'); setSiegeMode(+id, m); renderModal(true); });
  };
})();

// ---------- Mapa da cidade: cerco ao Palácio ----------
(function hookCoupDraw() {
  const r0 = window.render;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (G && G.coup) {
        const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner); if (!pref) return out;
        const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx, [x, y] = w2s(bcx(pref), bcy(pref)), p = clamp(G.coup.hold / 30, 0, 1);
        g.save(); g.strokeStyle = 'rgba(224,100,77,0.8)'; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath(); g.arc(x, y, 5 * cam.z, 0, 7); g.stroke(); g.setLineDash([]);
        if (p > 0) { g.strokeStyle = '#ff3b2a'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 5 * cam.z + 6, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); g.stroke(); }
        g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,0.7)'; const t = p > 0 ? `PALÁCIO CERCADO — ${Math.round(p * 100)}%` : (G.coup.kind === 'golpe' ? 'GOLPE EM CURSO: defenda o Palácio' : 'REVOLUÇÃO: defenda o Palácio');
        const w = g.measureText(t).width + 16; g.fillRect(x - w / 2, y - 5 * cam.z - 30, w, 20); g.fillStyle = '#ff8a6a'; g.fillText(t, x, y - 5 * cam.z - 15); g.restore();
      }
    } catch (e) { /* nada */ }
    return out;
  };
  // alertas e conselhos políticos
  if (typeof globalAlerts === 'function') {
    const ga = window.globalAlerts;
    window.globalAlerts = function () {
      const out = ga.apply(this, arguments);
      if (G.coup) out.unshift({ id: 'g_coup', icon: '⚑', title: G.coup.kind === 'golpe' ? 'Golpe em curso' : 'Revolução em curso', sev: 3, tip: 'Rebeldes marcham para o Palácio. Mantenha tropas leais a menos de ~100 m dele: se o cercarem sozinhos por 30 s, o governo cai.', items: [] });
      if ((G.revolt || 0) > 60) out.push({ id: 'g_revolt', icon: '✊', title: `Pressão revolucionária ${Math.round(G.revolt)}%`, sev: 2, tip: 'Comida, calor, moral e menos radicalização baixam a pressão. Acima de 80% o povo vai às ruas.', open: 'politica' });
      if (G.election) { const p = electionPoll(); if (p < 52) out.push({ id: 'g_elec', icon: '🗳', title: `Eleição: ${p.toFixed(0)}% nas pesquisas`, sev: p < 45 ? 2 : 1, tip: 'Faça campanha no Gabinete (K): comícios, promessas, controle da imprensa — ou fraude.', open: 'politica' }); }
      return out;
    };
  }
  if (typeof advisors === 'function') {
    const ad = window.advisors;
    window.advisors = function () {
      const A = ad.apply(this, arguments), soc = A[1].list, def = A[2].list;
      if ((G.revolt || 0) > 50) soc.push([G.revolt > 70 ? 3 : 2, `Pressão revolucionária em ${Math.round(G.revolt)}%. Reduza a radicalização e a fome antes que haja barricadas.`]);
      if (G.election) soc.push([electionPoll() < 50 ? 2 : 1, `Eleição em ${Math.max(0, 60 - (G.time - G.lastElection)).toFixed(0)} dias: ${electionPoll().toFixed(0)}% nas pesquisas.`]);
      if (G.politics && (G.politics.coupRisk || 0) >= 1) def.push([2, 'Oficiais conspiram. Atenda às exigências dos militares ou prepare tropas leais perto do Palácio.']);
      for (const a of A) { a.list = a.list.filter(x => x[0] > 0 || a.list.length === 1).sort((x, y) => y[0] - x[0]).slice(0, 5); if (!a.list.length) a.list = [[0, 'Tudo em ordem.']]; }
      return A;
    };
  }
})();

// ---------- Oficina: editor visual ----------
// Prévia do blindado com a arte do jogo (girável), "rosa" de blindagem efetiva por ângulo
// de ataque e comparação com um projeto salvo.
(function hookOficina() {
  const sh = window.shopHTML;
  window.shopHTML = function () {
    const html = sh.apply(this, arguments);
    const cmp = `<div class="row small">Comparar com <select id="bpCmp"><option value="">—</option>${G.blueprints.map((b, i) => `<option value="${i}" ${String(UI.cmpBp) === String(i) ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>`;
    return html.replace('<canvas id="cadCv" width="520" height="250"></canvas>', `<div class="cadviz"><canvas id="prevCv" width="300" height="230" title="Arraste para girar"></canvas><canvas id="roseCv" width="220" height="230" title="Proteção efetiva KE por ângulo de ataque"></canvas></div><canvas id="cadCv" width="520" height="250"></canvas>${cmp}<div id="cmpBox"></div>`);
  };
  const bs = window.bindShop;
  window.bindShop = function () {
    bs.apply(this, arguments);
    const pc = $('prevCv');
    if (pc) { let drag = null; pc.onmousedown = e => { drag = e.clientX; }; window.addEventListener('mouseup', () => { drag = null; }); pc.onmousemove = e => { if (drag === null) return; UI.prevAng = (UI.prevAng || -0.6) + (e.clientX - drag) * 0.02; drag = e.clientX; drawPreview(UI.bp); }; }
    const s = $('bpCmp'); if (s) s.onchange = () => { UI.cmpBp = s.value; updateShopStats(); };
  };
  const dc = window.drawCAD;
  window.drawCAD = function (bp, st) { dc.apply(this, arguments); try { drawPreview(bp); drawRose(bp, st); drawCompare(bp, st); } catch (e) { /* prévia nunca derruba a oficina */ } };
})();
function previewUnit(bp) {
  const st = computeBP(bp), ch = CHASSIS[bp.chassis];
  return { id: 7, side: 0, faction: null, kind: 'veh', bp, st, cls: ch.cls, x: 0, y: 0, ang: UI.prevAng === undefined ? -0.6 : UI.prevAng, tAng: (UI.prevAng === undefined ? -0.6 : UI.prevAng) + 0.25, moving: false, legPhase: 1, alive: true, crew: ch.crew, maxCrew: ch.crew, hp: ch.hp, maxHp: ch.hp, comp: { mob: 1, eng: 1, sens: 1, wpn: 1 }, era: bp.mods.era ? 8 : 0, aps: bp.mods.aps ? 4 : 0, smoke: 3, jamOn: false, silent: false, fire: 0, weapons: st.weaponList.map(w => ({ slot: w.slot, id: w.id, ammo: 1, dis: 0 })), vet: 0, flashT: 0 };
}
function drawPreview(bp) {
  const c = $('prevCv'); if (!c) return;
  const g = c.getContext('2d'), W = c.width, H = c.height;
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, '#2a2f28'); grad.addColorStop(1, '#1a1d19'); g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,0.04)'; for (let i = 0; i < W; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); }
  const ch = CHASSIS[bp.chassis], u = previewUnit(bp);
  // usa a arte real do jogo desenhando num canvas próprio (troca temporária de ctx/câmera)
  const z = Math.min(W * 0.62 / (Math.max(ch.len, ch.wid) / TILE_M), 520);
  const saved = { ctx, x: cam.x, y: cam.y, z: cam.z, night: G.blackout };
  try {
    ctx = g; cam.z = z; cam.x = -W / 2 / z; cam.y = -H / 2 / z;
    if (typeof drawVehicle === 'function') drawVehicle(u);
  } finally { ctx = saved.ctx; cam.x = saved.x; cam.y = saved.y; cam.z = saved.z; }
  g.fillStyle = '#cfd6dc'; g.font = '11px sans-serif'; g.textAlign = 'left';
  g.fillText(bp.name, 8, 16); g.fillStyle = '#8a9399'; g.fillText(`${ch.len} × ${ch.wid} m · arraste para girar`, 8, H - 8);
}
// proteção KE efetiva vista de cada direção (0° = de frente)
function drawRose(bp, st) {
  const c = $('roseCv'); if (!c) return;
  const g = c.getContext('2d'), W = c.width, H = c.height, cx = W / 2, cy = H / 2 + 8, R = Math.min(W, H) * 0.36;
  g.fillStyle = '#16283a'; g.fillRect(0, 0, W, H);
  const P = st.prot, maxV = Math.max(P.f.ke, P.s.ke, P.r.ke, 50);
  const face = a => { const d = Math.abs(((a + 540) % 360) - 180); return d < 35 ? P.f.ke : d > 145 ? P.r.ke : P.s.ke; };
  const col = v => v > 300 ? '#ff7a2f' : v > 120 ? '#d99b26' : v > 40 ? '#cfd6dc' : '#4a6a8a';
  for (const rr of [0.33, 0.66, 1]) { g.strokeStyle = 'rgba(120,170,220,0.18)'; g.beginPath(); g.arc(cx, cy, R * rr, 0, 7); g.stroke(); }
  for (let a = 0; a < 360; a += 5) {
    const v = face(a), r = R * Math.min(1, v / maxV), a0 = (a - 90 - 2.5) * Math.PI / 180, a1 = (a - 90 + 2.5) * Math.PI / 180;
    g.fillStyle = col(v); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, Math.max(3, r), a0, a1); g.closePath(); g.fill();
  }
  g.fillStyle = '#9fc3e8'; g.font = '10px monospace'; g.textAlign = 'center';
  g.fillText('PROTEÇÃO KE POR ÂNGULO', cx, 14); g.fillText(`frente ${P.f.ke.toFixed(0)}`, cx, cy - R - 6); g.fillText(`traseira ${P.r.ke.toFixed(0)}`, cx, cy + R + 14);
  g.textAlign = 'left'; g.fillText(`lado ${P.s.ke.toFixed(0)}`, cx + R * 0.7, cy + 4); g.textAlign = 'center'; g.fillText('▲ frente', cx, cy - 2);
}
function drawCompare(bp, st) {
  const box = $('cmpBox'); if (!box) return;
  const i = UI.cmpBp; if (i === undefined || i === '' || !G.blueprints[+i]) { box.innerHTML = ''; return; }
  const o = computeBP(G.blueprints[+i]);
  const rows = [['Massa (t)', st.total, o.total, -1], ['Peso-potência (cv/t)', st.pw, o.pw, 1], ['Vel. terreno (km/h)', st.vOff, o.vOff, 1], ['KE frente (mm)', st.prot.f.ke, o.prot.f.ke, 1], ['KE lado (mm)', st.prot.s.ke, o.prot.s.ke, 1], ['HEAT frente (mm)', st.prot.f.heat, o.prot.f.heat, 1], ['Autonomia (h)', st.autonomyH, o.autonomyH, 1], ['Aço (t)', st.cost.steel || 0, o.cost.steel || 0, -1]];
  box.innerHTML = `<table class="prot"><tr><th>Atual × ${esc(G.blueprints[+i].name)}</th><th>atual</th><th>salvo</th><th></th></tr>${rows.map(([n, a, b, good]) => { const d = a - b, better = d * good > 0.01, worse = d * good < -0.01; return `<tr><td>${n}</td><td>${a.toFixed(1)}</td><td>${b.toFixed(1)}</td><td class="${better ? 'good' : worse ? 'bad' : 'dim'}">${better ? '▲' : worse ? '▼' : '='}</td></tr>`; }).join('')}</table>`;
}
