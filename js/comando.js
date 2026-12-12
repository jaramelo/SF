'use strict';
// =====================================================================
// COMANDO (0.4): HUD de combate e qualidade de vida de RTS
//  · painel de comando com cartões das unidades selecionadas
//  · ordens, postura, formação, grupos de controle e ataque aéreo
//  · desenho de destinos/patrulhas, aeronaves e alvo do ataque aéreo
// Módulo de interface: não usa Math.random() nem altera a simulação diretamente
// (só chama as funções de ordem de combat.js).
// =====================================================================

const STANCE_UI = [['defensiva', '🛡', 'Defensiva', 'Atira no que estiver ao alcance, sem sair do lugar.'], ['agressiva', '⚔', 'Agressiva', 'Persegue inimigos avistados até ~400 m do ponto de origem.'], ['segurar', '✋', 'Segurar fogo', 'Não atira (emboscada, infiltração). Só com ordem de ataque.']];
const FORM_UI = [['bloco', '▦', 'Bloco'], ['linha', '═', 'Linha'], ['coluna', '║', 'Coluna'], ['cunha', '⋀', 'Cunha']];
function selUnits() { return (G.sel || []).map(uById).filter(u => u && u.alive && u.side === mySide()); }
function orderLabel(u) {
  if (u.retreating || u.routed) return ['RECUANDO', 'bad'];
  const o = u.order;
  if (!o) return u.chasing ? ['PERSEGUINDO', 'warn'] : u.target ? ['COMBATENDO', 'warn'] : ['PARADO', ''];
  return ({ move: ['MOVENDO', ''], amove: ['AVANÇANDO', 'warn'], attack: ['ATACANDO', 'warn'], attackB: ['ATACANDO', 'warn'], patrol: ['PATRULHA', ''] })[o.type] || ['—', ''];
}
function bar2(f, col) { return `<div class="cb"><i style="width:${clamp(f, 0, 1) * 100}%;background:${col}"></i></div>`; }
function unitCard(u) {
  const veh = u.kind === 'veh';
  const hp = veh ? u.hp / u.maxHp : u.men / u.maxMen;
  const sec = veh ? u.crew / u.maxCrew : u.morale / 100;
  let ammo = 1;
  if (veh) { let a = 0, m = 0; for (const w of u.weapons) { a += Math.max(0, w.ammo); m += WEAPONS[w.id].mag; } ammo = m ? a / m : 1; }
  else if (INF[u.type].rpg) ammo = u.rpgAmmo / 6; else if (INF[u.type].atgm) ammo = u.atgmAmmo / 4; else if (INF[u.type].manpads) ammo = (u.manpadsAmmo === undefined ? 4 : u.manpadsAmmo) / 4;
  const fuel = veh ? u.fuel / (u.st.fuelL || 1) : null;
  const [ol, oc] = orderLabel(u), grp = Object.keys(G.groups || {}).find(g => (G.groups[g] || []).includes(u.id));
  const st = STANCE_UI.find(s => s[0] === (u.stance || 'defensiva'));
  return `<div class="ucard ${hp < 0.35 ? 'hurt' : ''}" data-u="${u.id}" title="${esc(u.name)}${veh ? '' : ` · ${u.men}/${u.maxMen} homens`}">
    <div class="uh"><span class="emo">${veh ? (u.cls === 'perna' ? '🦿' : '🛡') : INF[u.type].manpads ? '🚀' : INF[u.type].sniper ? '🎯' : INF[u.type].mortar ? '💣' : '👥'}</span><b>${esc(u.name.length > 20 ? u.name.slice(0, 19) + '…' : u.name)}</b>${grp ? `<span class="ug">${grp}</span>` : ''}</div>
    ${bar2(hp, hp < 0.35 ? '#d9533b' : hp < 0.65 ? '#d9b23b' : '#8fbf6a')}${bar2(sec, '#7fb0e0')}${bar2(ammo, '#ffd27a')}${fuel !== null ? bar2(fuel, '#a08a6a') : ''}
    <div class="uf"><span class="${oc}">${ol}</span><span title="Postura: ${st[2]}">${st[1]}</span></div></div>`;
}
function cmdHTML(sel) {
  const groups = Object.keys(G.groups || {}).filter(g => (G.groups[g] || []).some(id => UID.has(id)));
  const stance = sel[0].stance || 'defensiva', form = UI.formation || 'bloco', air = airStatus();
  const anyVeh = sel.some(u => u.kind === 'veh'), smoke = sel.some(u => u.kind === 'veh' && u.smoke > 0), silent = sel.some(u => u.kind === 'veh' && ENGINES[u.bp.engine].silent), jam = sel.some(u => u.kind === 'veh' && u.bp.mods.jammer);
  const cards = sel.slice(0, 18).map(unitCard).join('') + (sel.length > 18 ? `<div class="ucard more">+${sel.length - 18}</div>` : '');
  const btn = (act, icon, label, tip, on, dis) => `<button data-cmd="${act}" class="${on ? 'on' : ''}" ${dis ? 'disabled' : ''} title="${esc(tip)}"><i>${icon}</i>${label}</button>`;
  return `<div class="ch"><b>${sel.length} ${sel.length > 1 ? 'unidades' : 'unidade'}</b>
      <span class="grp">${groups.map(g => `<button data-grp="${g}" title="Grupo ${g} (tecla ${g}; Ctrl+${g} redefine)">${g}<small>${(G.groups[g] || []).filter(id => UID.has(id)).length}</small></button>`).join('')}<button data-cmd="army" title="Selecionar todo o exército">Exército</button></span>
      <span class="dim small">Dir.: mover · Ctrl: avançar atacando · Shift: + destino · Alt: patrulhar · Ctrl+1–9: grupo · duplo clique: mesmo tipo</span></div>
    <div class="cbody"><div class="ucards">${cards}</div>
    <div class="cmds">
      <div class="cg"><span>Ordens</span>${btn('halt', '⏹', 'Parar', 'Para e limpa a fila de destinos (H)')}${btn('retreat', '↩', 'Recuar', 'Volta ao ponto de apoio mais próximo para reparo e munição (Q)')}${anyVeh && sel.length === 1 ? btn('direct', '🎮', 'Direto', 'Comando direto do blindado (C)') : ''}${btn('air', '✈', `Ataque aéreo${air.fields.length ? ` (${air.free}/${air.planes})` : ''}`, air.fields.length ? 'Clique no mapa para marcar o alvo do Su-25 (1,5 t diesel + 1,2 t explosivos)' : 'Requer um Aeródromo de Campanha (aba Militar)', UI.airTarget, !air.fields.length)}</div>
      <div class="cg"><span>Postura (Z)</span>${STANCE_UI.map(([k, i, l, t]) => btn('st:' + k, i, l, t, stance === k)).join('')}</div>
      <div class="cg"><span>Formação (N)</span>${FORM_UI.map(([k, i, l]) => btn('fm:' + k, i, l, 'Formação ao mover: ' + l, form === k)).join('')}</div>
      ${anyVeh ? `<div class="cg"><span>Blindados</span>${btn('smoke', '🌫', 'Fumaça', 'Lança fumaça (F)', false, !smoke)}${silent ? btn('silent', '🔋', 'Silencioso', 'Motor elétrico silencioso (V)') : ''}${jam ? btn('jam', '📡', 'Jammer', 'Liga/desliga bloqueador de drones (J)') : ''}</div>` : ''}
    </div></div>`;
}
function bindCmd(el) {
  el.onclick = e => {
    const sel = selUnits();
    const card = e.target.closest('[data-u]');
    if (card) {
      const id = +card.dataset.u, u = uById(id); if (!u) return;
      if (e.shiftKey) G.sel = (G.sel || []).filter(x => x !== id);
      else if (e.detail >= 2) { cam.x = u.x - cv.width / cam.z / 2; cam.y = u.y - cv.height / cam.z / 2; }
      else G.sel = [id];
      UI.sideT = 0; updateSide(); refreshCmd(true); return;
    }
    const g = e.target.closest('[data-grp]'); if (g) { G.sel = (G.groups[g.dataset.grp] || []).filter(id => UID.has(id)); updateSide(); refreshCmd(true); return; }
    const b = e.target.closest('[data-cmd]'); if (!b || b.disabled) return;
    const c = b.dataset.cmd;
    if (c === 'halt') for (const u of sel) { u.order = null; u.path = null; u.target = null; u.queue = []; u.chasing = false; }
    else if (c === 'retreat') orderRetreat(sel);
    else if (c === 'direct') sideAction('direct');
    else if (c === 'smoke' || c === 'silent') sideAction(c);
    else if (c === 'jam') sideAction('jam');
    else if (c === 'army') { G.sel = G.units.filter(u => u.alive && u.side === mySide() && u.kind !== 'drone').map(u => u.id); updateSide(); }
    else if (c === 'air') { UI.airTarget = !UI.airTarget; if (UI.airTarget) log('Ataque aéreo: clique no alvo (botão direito cancela).', 'event'); }
    else if (c.startsWith('st:')) setStance(sel, c.slice(3));
    else if (c.startsWith('fm:')) UI.formation = c.slice(3);
    refreshCmd(true);
  };
}
let cmdKey = '';
function refreshCmd(force) {
  const el = $('cmdbar'); if (!el || !G) return;
  const sel = G.direct ? [] : selUnits();
  const on = sel.length > 0;
  document.body.classList.toggle('cmd', on);
  el.classList.toggle('show', on);
  if (!on) { cmdKey = ''; renderGroupBar(); return; }
  // reconstrói só quando algo visível muda (evita perder o clique no meio de um redesenho)
  const key = sel.map(u => [u.id, u.kind === 'veh' ? Math.round(u.hp) : u.men, Math.round(u.kind === 'veh' ? u.crew : u.morale / 5), orderLabel(u)[0], u.stance || '', u.kind === 'veh' ? Math.round(u.weapons.reduce((a, w) => a + w.ammo, 0)) : u.rpgAmmo + (u.atgmAmmo || 0)].join(',')).join(';') + '|' + (UI.formation || '') + (UI.airTarget ? 'A' : '') + JSON.stringify(G.groups || {}) + airStatus().free;
  if (!force && key === cmdKey) return;
  cmdKey = key; el.innerHTML = cmdHTML(sel);
}
function renderGroupBar() {
  const el = $('groupBar'); if (!el) return;
  const groups = Object.keys(G.groups || {}).filter(g => (G.groups[g] || []).some(id => UID.has(id)));
  el.style.display = groups.length && !document.body.classList.contains('cmd') ? 'flex' : 'none';
  const k = groups.join(',');
  if (el._k !== k) { el._k = k; el.innerHTML = '<span>Grupos</span>' + groups.map(g => `<button data-grp="${g}" title="Grupo ${g}">${g}</button>`).join(''); }
}

// ---------- desenho no mapa ----------
function drawCommandOverlay() {
  if (!G) return;
  const c = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx, z = cam.z;
  c.save();
  // destinos, fila e patrulhas das unidades selecionadas
  const sel = selUnits();
  c.lineWidth = 1.2; c.setLineDash([4, 4]);
  for (const u of sel) {
    const o = u.order; if (!o) continue;
    const pts = [];
    if (o.type === 'patrol') { pts.push(o.pts[0], o.pts[1], o.pts[0]); c.strokeStyle = 'rgba(127,176,224,0.8)'; }
    else if (o.x !== undefined) { pts.push([u.x, u.y], [o.x, o.y]); for (const q of (u.queue || [])) if (q.x !== undefined) pts.push([q.x, q.y]); c.strokeStyle = o.type === 'amove' ? 'rgba(255,122,47,0.75)' : 'rgba(143,191,106,0.75)'; }
    if (pts.length < 2) continue;
    c.beginPath(); pts.forEach((p, i) => { const [x, y] = w2s(p[0], p[1]); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke();
    for (let i = 1; i < pts.length; i++) { const [x, y] = w2s(pts[i][0], pts[i][1]); c.fillStyle = c.strokeStyle; c.fillRect(x - 2.5, y - 2.5, 5, 5); }
  }
  c.setLineDash([]);
  // número do grupo sobre as unidades
  if (G.groups && z > 6) { c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; for (const g in G.groups) for (const id of G.groups[g]) { const u = uById(id); if (!u) continue; const [x, y] = w2s(u.x, u.y); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x + 6, y - 16, 10, 11); c.fillStyle = '#ffd27a'; c.fillText(g, x + 11, y - 7); } }
  // aeronaves (sombra no chão + silhueta)
  for (const a of (G.aircraft || [])) {
    if (a.state === 'wait') continue;
    const [x, y] = w2s(a.x, a.y), s = clamp(z * 1.4, 14, 38), col = a.side === 0 ? '#9fc6ff' : '#ff8a6a';
    c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(x + s * 0.9, y + s * 1.3, s * 0.6, s * 0.3, 0, 0, 7); c.fill();
    c.save(); c.translate(x, y); c.rotate(a.ang); c.fillStyle = '#2f3437'; c.strokeStyle = col; c.lineWidth = 1.5;
    if (a.type === 'jato') { c.beginPath(); c.moveTo(s, 0); c.lineTo(-s * 0.7, -s * 0.75); c.lineTo(-s * 0.4, 0); c.lineTo(-s * 0.7, s * 0.75); c.closePath(); c.fill(); c.stroke(); }
    else { c.fillRect(-s * 0.6, -s * 0.18, s * 1.1, s * 0.36); c.strokeRect(-s * 0.6, -s * 0.18, s * 1.1, s * 0.36); c.fillRect(-s * 1.2, -s * 0.06, s * 0.6, s * 0.12); c.rotate(performance.now() / 40); c.strokeStyle = 'rgba(220,220,220,0.5)'; c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.moveTo(0, -s); c.lineTo(0, s); c.stroke(); }
    c.restore();
    c.fillStyle = col; c.fillRect(x - s * 0.6, y - s - 6, s * 1.2 * (a.hp / a.maxHp), 2.5);
  }
  // alvo do ataque aéreo
  if (UI.airTarget && mouse.wx !== undefined) {
    const [x, y] = w2s(mouse.wx, mouse.wy), r = 2.6 * z;
    c.strokeStyle = '#ff7a2f'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.moveTo(x - r - 6, y); c.lineTo(x + r + 6, y); c.moveTo(x, y - r - 6); c.lineTo(x, y + r + 6); c.stroke();
    // fogo amigo: as bombas caem num raio de ~2 tiles e ferem qualquer um
    const friends = G.units.filter(u => u.alive && u.side === mySide() && dist(u.x, u.y, mouse.wx, mouse.wy) < 4.5).length;
    c.fillStyle = '#ff7a2f'; c.font = '12px sans-serif'; c.textAlign = 'left'; c.fillText('✈ ATAQUE AÉREO — clique no alvo', x + r + 8, y - 6);
    if (friends) { c.fillStyle = '#ff3b2a'; c.font = 'bold 12px sans-serif'; c.fillText(`⚠ ${friends} unidade(s) amiga(s) no raio das bombas!`, x + r + 8, y + 10); }
  }
  c.restore();
}

// ---------- aeródromo no painel lateral ----------
function airfieldPanel(b) {
  const s = airStatus();
  return `<h4>Esquadrilha</h4><div class="kv"><span>Aviões Su-25</span><b>${s.planes} (${s.free} livres)</b></div><div class="kv"><span>Perdidos</span><b>${(G.air && G.air.lost) || 0}</b></div>
    <div class="small dim">Selecione tropas e use “Ataque aéreo” no painel de comando, ou o botão abaixo.</div>
    <button data-airbtn="strike">✈ Marcar ataque aéreo</button>${G.air && G.air.lost ? '<button data-airbtn="replace">Repor avião (1.500 ₴, 25 t aço, 10 eletr.)</button>' : ''}
    ${nukeStock('bombaTatica') + nukeStock('bombaTeatro') + nukeStock('bombaEstrategica') > 0 ? `<button data-airbtn="nuke" style="border-color:#e0644d">☢ Ataque nuclear (T:${nukeStock('bombaTatica')} TT:${nukeStock('bombaTeatro')} E:${nukeStock('bombaEstrategica')})</button><button data-airbtn="plant">☢ Plantar ogiva com esquadrão selecionado</button>` : '<div class="small dim">Sem ogivas — construa a Planta Nuclear (seu programa nuclear).</div>'}`;
}

// ---------- integração ----------
(function hookComando() {
  const r0 = window.render;
  window.render = function () { const r = r0.apply(this, arguments); try { drawCommandOverlay(); } catch (e) { /* nunca derruba o render */ } return r; };
  const up = window.updateUI;
  let t = 0;
  window.updateUI = function (dt) { up.apply(this, arguments); if (!G) return; t -= dt; if (t <= 0) { t = 0.25; refreshCmd(false); } };
  const bp = window.buildingPanel;
  window.buildingPanel = function (b) { const h = bp.apply(this, arguments); return B[b.type] && B[b.type].airfield && b.built ? h + airfieldPanel(b) : h; };
  const bs = window.bindSide;
  window.bindSide = function () {
    bs.apply(this, arguments);
    $('side').querySelectorAll('[data-airbtn]').forEach(x => x.onclick = () => { if (x.dataset.airbtn === 'strike') { UI.airTarget = true; log('Ataque aéreo: clique no alvo (botão direito cancela).', 'event'); } else if (x.dataset.airbtn === 'nuke') { UI.airTarget = 'nuke'; log('Bombardeio nuclear: clique no alvo. O avião pode ser abatido no caminho.', 'bad'); } else if (x.dataset.airbtn === 'plant') { UI.plantTarget = true; log('Plantar ogiva: clique no ponto onde o esquadrão selecionado deve detonar (ele não volta).', 'warn'); } else { const e = replacePlane(); if (e) log(e, 'bad'); } updateSide(); });
  };
})();
window.addEventListener('load', () => {
  const el = $('cmdbar'); if (el) bindCmd(el);
  const gb = $('groupBar'); if (gb) gb.onclick = e => { const g = e.target.closest('[data-grp]'); if (!g) return; G.sel = (G.groups[g.dataset.grp] || []).filter(id => UID.has(id)); G.selB = null; updateSide(); refreshCmd(true); };
});
