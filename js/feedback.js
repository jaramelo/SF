'use strict';
// =====================================================================
// FEEDBACK (0.75) — camada visual de resposta ao jogador. Só interface:
// nada aqui entra no save nem usa Math.random() da simulação.
//  • cidade: poeira ao construir/demolir, "obra concluída" com anel dourado,
//    +moradores nas casas, variação do tesouro no HUD, notificações empilhadas,
//    contorno pulsante na seleção, câmera e zoom suaves
//  • combate: marcadores de acerto (perfurou / não perfurou / ricochete),
//    clarão vermelho na unidade atingida, onda de choque e tremor de tela,
//    placar de abates, avisos "sob ataque" com ping no minimapa, anel de ordem
// =====================================================================
const FB = { vfx: [], shake: 0, pings: [], feed: [], lastG: null, seen: new WeakSet(), hp: new WeakMap(), res: new WeakMap(), money: null, scanT: 0, attackT: {}, opts: { shake: true, smooth: true, toasts: true, pauseContact: true, camShot: false } };
try { const s = JSON.parse(localStorage.getItem('sdf_feedback') || 'null'); if (s) Object.assign(FB.opts, s); } catch (e) { /* padrão */ }
function fbSave() { try { localStorage.setItem('sdf_feedback', JSON.stringify(FB.opts)); } catch (e) { /* ignora */ } }
const fbR = (a, b) => a + Math.random() * (b - a);
function fbVisible(x, y) { if (!G || !G.visible) return true; const tx = clamp(Math.floor(x), 0, MAP_W - 1), ty = clamp(Math.floor(y), 0, MAP_H - 1); return !!G.visible[idx(tx, ty)]; }
function fbOnScreen(x, y, m) { const [sx, sy] = w2s(x, y); m = m || 40; return sx > -m && sy > -m && sx < cv.width + m && sy < cv.height + m; }
function vfx(o) { o.t = 0; if (FB.vfx.length > 260) FB.vfx.shift(); FB.vfx.push(o); return o; }
function fbFloat(x, y, txt, color, opt) { return vfx(Object.assign({ type: 'float', x, y, txt, color: color || '#fff', life: 1.8, size: 12 }, opt || {})); }
function fbRing(x, y, r, color, life, w) { return vfx({ type: 'ring', x, y, r, color, life: life || 0.6, w: w || 2 }); }
function fbDust(x, y, w, h, n, col) { for (let i = 0; i < (n || 10); i++) vfx({ type: 'dust', x: x + fbR(0, w), y: y + fbR(0, h), vx: fbR(-0.6, 0.6), vy: fbR(-0.7, -0.1), r: fbR(0.3, 0.8) * Math.max(1, Math.min(w, h) * 0.35), life: fbR(0.8, 1.6), col: col || [176, 160, 132] }); }
function fbShake(amount) { if (FB.opts.shake) FB.shake = Math.min(14, FB.shake + amount); }

// ---------- notificações empilhadas ----------
function fbToast(msg, type, at) {
  if (!FB.opts.toasts) return;
  let box = document.getElementById('toastStack');
  if (!box) { box = document.createElement('div'); box.id = 'toastStack'; document.body.appendChild(box); }
  const same = [...box.children].find(el => el.dataset.msg === msg);
  if (same) { same._n = (same._n || 1) + 1; same.querySelector('.tn').textContent = '×' + same._n; same._born = performance.now(); return; }
  const el = document.createElement('div'); el.className = 'toast ' + (type || 'info'); el.dataset.msg = msg; el._born = performance.now();
  const ico = { good: '✔', bad: '⚠', event: '★', attack: '⚔', info: '•' }[type] || '•';
  const short = msg.length > 150 ? msg.slice(0, 147).replace(/\s+\S*$/, '') + '…' : msg;
  el.innerHTML = `<i>${ico}</i><span>${esc(short)}</span><b class="tn"></b>`; if (short !== msg) el.title = msg;
  if (at) { el.classList.add('link'); el.title = 'Clique para ir até o local'; el.onclick = () => fbFlyTo(at[0], at[1], 14); }
  box.prepend(el); while (box.children.length > 5) box.lastChild.remove();
  requestAnimationFrame(() => el.classList.add('in'));
}
setInterval(() => { const box = document.getElementById('toastStack'); if (!box) return; const now = performance.now(); for (const el of [...box.children]) if (now - el._born > (el.classList.contains('bad') || el.classList.contains('attack') ? 8000 : 5500)) { el.classList.add('out'); setTimeout(() => el.remove(), 400); } }, 500);

// ---------- placar de abates ----------
function fbFeed(txt, side, at) {
  let box = document.getElementById('killFeed');
  if (!box) { box = document.createElement('div'); box.id = 'killFeed'; document.body.appendChild(box); }
  const el = document.createElement('div'); el.className = 'kf ' + (side === 0 ? 'loss' : 'win');
  el.innerHTML = `<i>${side === 0 ? '✖' : '☠'}</i>${esc(txt)}`;
  if (at) el.onclick = () => fbFlyTo(at[0], at[1]);
  box.prepend(el); while (box.children.length > 6) box.lastChild.remove();
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, 9000);
}

// ---------- câmera suave ----------
const CAMFX = { z: null, ax: 0, ay: 0, fly: null };
function fbFlyTo(x, y, z) {
  if (!FB.opts.smooth) { if (z) cam.z = z; cam.x = x - cv.width / cam.z / 2; cam.y = y - cv.height / cam.z / 2; return; }
  CAMFX.z = null;
  CAMFX.fly = { x0: cam.x + cv.width / cam.z / 2, y0: cam.y + cv.height / cam.z / 2, z0: cam.z, x, y, z: z ? Math.max(cam.z, z) : cam.z, t: 0, d: 0.55 };
}
function camFxTick(dt) {
  if (CAMFX.fly) {
    const F = CAMFX.fly; F.t += dt; const k = Math.min(1, F.t / F.d), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    cam.z = F.z0 + (F.z - F.z0) * e; const cx = F.x0 + (F.x - F.x0) * e, cy = F.y0 + (F.y - F.y0) * e;
    cam.x = cx - cv.width / cam.z / 2; cam.y = cy - cv.height / cam.z / 2;
    if (k >= 1) CAMFX.fly = null;
  } else if (CAMFX.z != null) {
    const [wx, wy] = s2w(CAMFX.ax, CAMFX.ay), nz = cam.z + (CAMFX.z - cam.z) * Math.min(1, dt * 14);
    cam.z = Math.abs(nz - CAMFX.z) < 0.01 ? CAMFX.z : nz; cam.x = wx - CAMFX.ax / cam.z; cam.y = wy - CAMFX.ay / cam.z;
    if (cam.z === CAMFX.z) CAMFX.z = null;
  }
}

// ---------- ganchos ----------
(function hookFeedback() {
  // zoom suave (a roda e as teclas +/- passam por zoomAt)
  const za = zoomAt;
  zoomAt = function (sx, sy, f) {
    if (!FB.opts.smooth) return za.apply(this, arguments);
    CAMFX.fly = null; const base = CAMFX.z != null ? CAMFX.z : cam.z;
    CAMFX.z = clamp(base * f, 1.2, 96); CAMFX.ax = sx; CAMFX.ay = sy;
  };
  // ir até o alerta: voo curto em vez de salto
  if (typeof focusAlert === 'function') {
    const fa = focusAlert;
    focusAlert = function () {
      const x0 = cam.x, y0 = cam.y, z0 = cam.z; fa.apply(this, arguments);
      if (!FB.opts.smooth || (x0 === cam.x && y0 === cam.y && z0 === cam.z)) return;
      const tx = cam.x + cv.width / cam.z / 2, ty = cam.y + cv.height / cam.z / 2, tz = cam.z; cam.x = x0; cam.y = y0; cam.z = z0; fbFlyTo(tx, ty, tz);
      if (G.selB) fbRing(bcx(G.selB), bcy(G.selB), Math.max(G.selB.w, G.selB.h) * 0.9, '#ffd27a', 1.2, 3);
    };
  }
  // construir: poeira e custo flutuando
  const tp = tryPlace;
  tryPlace = function (type, x, y, quiet) {
    const n = G.buildings.length, ok = tp.apply(this, arguments);
    if (ok && G.buildings.length > n) {
      const b = G.buildings[G.buildings.length - 1], d = B[b.type];
      if (!d.road) {
        fbDust(b.x, b.y, b.w, b.h, Math.min(18, 6 + b.w * b.h));
        fbRing(bcx(b), bcy(b), Math.max(b.w, b.h) * 0.75, '#ffd27a', 0.5, 2);
        const c = d.cost && d.cost.money; if (c && !quiet) fbFloat(bcx(b), b.y, `−${fmt(c)} ₴`, '#ffb3a0', { size: 11 });
      }
    }
    return ok;
  };
  const dm = demolish;
  demolish = function (b) {
    const x = b.x, y = b.y, w = b.w, h = b.h, r = dm.apply(this, arguments);
    if (r !== false) { fbDust(x, y, w, h, Math.min(26, 10 + w * h), [120, 110, 100]); fbFloat(x + w / 2, y, 'demolido', '#cfd6dc', { size: 11 }); }
    return r;
  };
  // combate: marcadores de acerto
  const ah = armorHit;
  armorHit = function (t, sx, sy) {
    const r = ah.apply(this, arguments);
    if (r === 'none' || !(t.side === 0 || fbVisible(t.x, t.y))) return r;
    if (r === 'pen') { vfx({ type: 'hit', x: t.x, y: t.y, col: '#ff4a3a', life: 0.7, big: true }); vfx({ type: 'flash', u: t, life: 0.45 }); if (t.side === 0) fbUnderAttack(t.x, t.y, t.name); }
    else if (r === 'nopen') { vfx({ type: 'hit', x: t.x, y: t.y, col: '#d9dee2', life: 0.5 }); if (Math.random() < 0.35) fbFloat(t.x, t.y - 0.4, 'não perfurou', '#aeb6bd', { size: 10, life: 1.1 }); if (t.side === 0) fbUnderAttack(t.x, t.y, t.name); }
    else if (r === 'ricochet') vfx({ type: 'hit', x: t.x, y: t.y, col: '#9fd3ff', life: 0.5 });
    else if (r === 'aps') fbRing(t.x, t.y, 0.9, '#9fd3ff', 0.5, 2);
    return r;
  };
  const ic = infCasualties;
  infCasualties = function (u, k) {
    const alive = u.alive, men = u.men, r = ic.apply(this, arguments), lost = men - u.men;
    if (lost > 0 && (u.side === 0 || fbVisible(u.x, u.y))) {
      vfx({ type: 'flash', u, life: 0.35 });
      fbFloat(u.x + fbR(-0.3, 0.3), u.y - 0.3, `−${lost}`, u.side === 0 ? '#ff8a7a' : '#c7e08a', { size: 11, life: 1.1 });
      if (u.side === 0) fbUnderAttack(u.x, u.y, u.name);
    }
    if (alive && !u.alive) { fbFeed(`${u.side === 0 ? 'Perdemos' : 'Eliminado'}: ${u.name || 'esquadrão'}`, u.side, [u.x, u.y]); vfx({ type: 'skull', x: u.x, y: u.y, life: 2.2, side: u.side }); if (u.side === 0 && FB.opts.camShot) fbFlyTo(u.x, u.y, 36); }
    return r;
  };
  const ku = killUnit;
  killUnit = function (u, silent, cookoff) {
    const was = u.alive, r = ku.apply(this, arguments);
    if (was && !u.alive && !silent && u.kind === 'veh') {
      fbFeed(`${u.side === 0 ? 'Perdemos' : 'Destruído'}: ${u.name}${cookoff ? ' (paiol)' : ''}`, u.side, [u.x, u.y]);
      vfx({ type: 'skull', x: u.x, y: u.y, life: 2.6, side: u.side });
      fbRing(u.x, u.y, cookoff ? 3.2 : 1.8, u.side === 0 ? '#ff4a3a' : '#ffd27a', 0.8, 3);
      if (fbOnScreen(u.x, u.y)) fbShake(cookoff ? 9 : 4);
      if (u.side === 0 && FB.opts.camShot) fbFlyTo(u.x, u.y, 36);
    }
    return r;
  };
  const sb = spawnBoom;
  spawnBoom = function (x, y, r) {
    const out = sb.apply(this, arguments);
    if (r >= 0.7 && fbOnScreen(x, y, 120)) {
      fbRing(x, y, r * 2.4, 'rgba(255,230,190,0.9)', 0.45, Math.max(1.5, r * 1.6));
      fbShake(Math.min(8, r * 2.6) * clamp(cam.z / 18, 0.4, 1.3));
    }
    return out;
  };
  // notificações a partir do registro
  const lg = log;
  log = function (msg, type) {
    const r = lg.apply(this, arguments);
    if (G && !G.testFast && (type === 'bad' || type === 'event' || (type === 'good' && /^Obra concluída|^Pesquisa|^Lei |eleito|vitória|Vitória/.test(msg))) && !/^Não é possível|^Materiais insuficientes/.test(msg)) fbToast(msg, type);
    return r;
  };
})();
function fbUnderAttack(x, y, name) {
  const key = Math.floor(x / 40) + ',' + Math.floor(y / 40), now = performance.now();
  FB.pings.push({ x, y, t: 0 }); if (FB.pings.length > 30) FB.pings.shift();
  if (now - (FB.attackT[key] || 0) < 25000) return;
  FB.attackT[key] = now;
  fbToast(`Sob ataque: ${name || 'nossas forças'}`, 'attack', [x, y]);
  if (FB.opts.pauseContact && typeof G !== 'undefined' && G && !G.paused && G.time - (FB._cpAt || -9) > 0.5) { G.paused = true; FB._cpAt = G.time; }
  if (typeof SFX !== 'undefined' && AUDIO.ctx) SFX.bad();
}

// ---------- varreduras (obra pronta, moradores, danos a prédios, tesouro) ----------
function fbScan(dt) {
  FB.scanT -= dt; if (FB.scanT > 0) return; FB.scanT = 0.5;
  const fresh = FB.lastG !== G; FB.lastG = G;
  let shown = 0;
  for (const b of G.buildings) {
    if (b.built && !FB.seen.has(b)) {
      FB.seen.add(b);
      if (!fresh && !B[b.type].road && fbOnScreen(bcx(b), bcy(b), 60) && shown < 6) {
        shown++;
        fbRing(bcx(b), bcy(b), Math.max(b.w, b.h) * 0.9, '#ffd27a', 1.1, 3);
        vfx({ type: 'glow', b, life: 1.4 });
        if (!b.zone) fbFloat(bcx(b), b.y - 0.3, '✔ ' + B[b.type].name, '#ffe39a', { size: 13, life: 2.4 });
      }
    }
    if (b.residents !== undefined) {
      const prev = FB.res.get(b); FB.res.set(b, b.residents);
      if (!fresh && prev !== undefined && b.residents > prev && shown < 10 && fbOnScreen(bcx(b), bcy(b))) { shown++; fbFloat(bcx(b), b.y, `+${b.residents - prev} 👤`, '#c7e08a', { size: 10, life: 1.5 }); }
    }
    if (b.built && b.hp !== undefined) {
      const ph = FB.hp.get(b); FB.hp.set(b, b.hp);
      if (!fresh && ph !== undefined && b.hp < ph - 0.5) { vfx({ type: 'glow', b, life: 0.5, col: '255,74,58' }); if (b.owner !== 1 && !B[b.type].road) fbUnderAttack(bcx(b), bcy(b), B[b.type].name); }
    }
  }
  // tesouro: variação ao lado do valor no HUD
  const m = G.res.money || 0;
  if (FB.money !== null && !fresh) { const d = m - FB.money; if (Math.abs(d) >= 1) fbMoneyDelta(d); }
  FB.money = m;
}
let fbMoneyAcc = 0, fbMoneyT = 0;
function fbMoneyDelta(d) {
  fbMoneyAcc += d; if (performance.now() - fbMoneyT < 1500) return; fbMoneyT = performance.now();
  const v = fbMoneyAcc; fbMoneyAcc = 0; if (Math.abs(v) < 1) return;
  const pill = [...document.querySelectorAll('.pill')].find(p => p.textContent.includes('₴')); if (!pill) return;
  const r = pill.getBoundingClientRect(), el = document.createElement('div');
  el.className = 'moneyDelta ' + (v > 0 ? 'up' : 'down'); el.textContent = (v > 0 ? '+' : '−') + fmt(Math.abs(v)) + ' ₴';
  el.style.left = (r.left + r.width / 2) + 'px'; el.style.top = (r.bottom + 2) + 'px'; document.body.appendChild(el);
  pill.classList.remove('pulseUp', 'pulseDown'); void pill.offsetWidth; pill.classList.add(v > 0 ? 'pulseUp' : 'pulseDown');
  setTimeout(() => el.remove(), 1600);
}
// anel nas ordens dadas às tropas (aproveita o texto que o jogo já cria no clique)
const FB_ORDER = new WeakSet();
function fbOrders() {
  for (const f of G.fx) if (f.type === 'text' && f.t < 0.1 && !FB_ORDER.has(f) && /^(⇢|\+ destino|⟲|✈)/.test(f.txt)) { FB_ORDER.add(f); fbRing(f.x, f.y, 1.4, f.txt[0] === '✈' ? '#ff7a2f' : '#c7e08a', 0.55, 2.5); vfx({ type: 'chev', x: f.x, y: f.y, life: 0.7 }); }
}

// ---------- desenho ----------
function fbDraw(c, dt) {
  const z = cam.z, now = performance.now() / 1000;
  // seleção: contorno pulsante
  if (G.selB && G.selB.w) {
    const b = G.selB, [x, y] = w2s(b.x, b.y), p = 0.5 + 0.5 * Math.sin(now * 5);
    c.save(); c.strokeStyle = `rgba(255,210,122,${0.45 + 0.4 * p})`; c.lineWidth = 2; c.setLineDash([6, 4]); c.lineDashOffset = -now * 18;
    if (b.rot) { c.translate(x + b.w * z / 2, y + b.h * z / 2); c.rotate(b.rot); c.strokeRect(-b.w * z / 2 - 3, -b.h * z / 2 - 3, b.w * z + 6, b.h * z + 6); } else c.strokeRect(x - 3, y - 3, b.w * z + 6, b.h * z + 6);
    c.restore();
  }
  for (const f of FB.vfx) {
    f.t += dt; const k = Math.min(1, f.t / f.life);
    if (f.type === 'float') {
      const [x, y] = w2s(f.x, f.y), a = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4);
      c.save(); c.globalAlpha = a; c.font = `bold ${f.size}px "Segoe UI", system-ui, sans-serif`; c.textAlign = 'center';
      c.lineWidth = 3; c.strokeStyle = 'rgba(10,12,16,0.85)'; c.strokeText(f.txt, x, y - 6 - k * 26); c.fillStyle = f.color; c.fillText(f.txt, x, y - 6 - k * 26); c.restore();
    } else if (f.type === 'ring') {
      const [x, y] = w2s(f.x, f.y), r = Math.max(4, f.r * z * (0.35 + 0.65 * (1 - Math.pow(1 - k, 3))));
      c.save(); c.globalAlpha = 1 - k; c.strokeStyle = f.color; c.lineWidth = f.w * (1 - k * 0.5); c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.restore();
    } else if (f.type === 'dust') {
      f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96;
      const [x, y] = w2s(f.x, f.y), r = f.r * z * (0.6 + k);
      c.fillStyle = `rgba(${f.col[0]},${f.col[1]},${f.col[2]},${0.45 * (1 - k)})`; c.beginPath(); c.arc(x, y, Math.max(1.5, r), 0, 7); c.fill();
    } else if (f.type === 'hit') {
      const [x, y] = w2s(f.x, f.y), s = (f.big ? 14 : 10) * (1 + k * 0.5);
      c.save(); c.globalAlpha = 1 - k; c.strokeStyle = f.col; c.lineWidth = f.big ? 3.5 : 2.4; c.beginPath();
      for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + dx * s * 0.45, y + dy * s * 0.45); c.lineTo(x + dx * s, y + dy * s); }
      c.stroke(); c.restore();
    } else if (f.type === 'flash') {
      const u = f.u; if (!u) continue; const [x, y] = w2s(u.x, u.y), r = Math.max(7, (u.kind === 'veh' ? 0.9 : 0.6) * z);
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,70,50,${0.55 * (1 - k)})`); g.addColorStop(1, 'rgba(255,70,50,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    } else if (f.type === 'skull') {
      const [x, y] = w2s(f.x, f.y), a = 1 - Math.max(0, (k - 0.5) / 0.5);
      c.save(); c.globalAlpha = a; c.font = 'bold 15px "Segoe UI Symbol", system-ui, sans-serif'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(10,12,16,0.9)';
      const s = f.side === 0 ? '✖' : '☠'; c.strokeText(s, x, y - 10 - k * 10); c.fillStyle = f.side === 0 ? '#ff6a5a' : '#ffe39a'; c.fillText(s, x, y - 10 - k * 10); c.restore();
    } else if (f.type === 'glow') {
      const b = f.b, [x, y] = w2s(b.x, b.y); c.save(); c.globalAlpha = (1 - k) * 0.55; c.fillStyle = f.col ? `rgb(${f.col})` : '#ffe39a';
      if (b.rot) { c.translate(x + b.w * z / 2, y + b.h * z / 2); c.rotate(b.rot); c.fillRect(-b.w * z / 2, -b.h * z / 2, b.w * z, b.h * z); } else c.fillRect(x, y, b.w * z, b.h * z);
      c.restore();
    } else if (f.type === 'chev') {
      const [x, y] = w2s(f.x, f.y); c.save(); c.globalAlpha = 1 - k; c.strokeStyle = '#c7e08a'; c.lineWidth = 2;
      for (let i = 0; i < 4; i++) { c.save(); c.translate(x, y); c.rotate(i * Math.PI / 2); const d = 14 - k * 8; c.beginPath(); c.moveTo(-4, -d - 4); c.lineTo(0, -d); c.lineTo(4, -d - 4); c.stroke(); c.restore(); }
      c.restore();
    }
  }
  FB.vfx = FB.vfx.filter(f => f.t < f.life);
}
(function hookRender() {
  const rd = render;
  render = function (dt) {
    if (!G) return rd.apply(this, arguments);
    const nowT = performance.now(), rdt = Math.min(0.05, (nowT - (FB.lastT || nowT)) / 1000) || 1 / 60; FB.lastT = nowT; // tempo real, mesmo pausado
    camFxTick(rdt);
    let ox = 0, oy = 0;
    if (FB.shake > 0.05) { ox = fbR(-1, 1) * FB.shake / cam.z; oy = fbR(-1, 1) * FB.shake / cam.z; cam.x += ox; cam.y += oy; FB.shake *= 0.88; } else FB.shake = 0;
    try {
      rd.apply(this, arguments);
      fbScan(rdt); fbOrders();
      const c = (typeof GLR !== 'undefined' && GLR && hudCtx) ? hudCtx : ctx;
      fbDraw(c, rdt);
    } finally { cam.x -= ox; cam.y -= oy; }
  };
  // pings de ataque no minimapa
  const rm = renderMini;
  renderMini = function () {
    const r = rm.apply(this, arguments);
    if (G && miniT === 0.4 && FB.pings.length) {
      const c = miniCtx, sx = miniCv.width / MAP_W, sy = miniCv.height / MAP_H;
      for (const p of FB.pings) { p.t += 0.4; const k = Math.min(1, p.t / 4); c.strokeStyle = `rgba(255,74,58,${1 - k})`; c.lineWidth = 2; c.beginPath(); c.arc(p.x * sx, p.y * sy, 3 + k * 10, 0, 7); c.stroke(); }
      FB.pings = FB.pings.filter(p => p.t < 4); c.lineWidth = 1;
    }
    return r;
  };
  // minimap navigation: click or drag flies the camera
  const gotoMini = e => { const r = miniCv.getBoundingClientRect(); const wx = (e.clientX - r.left) / r.width * MAP_W, wy = (e.clientY - r.top) / r.height * MAP_H; if (typeof fbFlyTo === 'function') fbFlyTo(wx, wy); else { cam.x = wx - cv.width / cam.z / 2; cam.y = wy - cv.height / cam.z / 2; } };
  window.addEventListener('load', () => miniCv && miniCv.addEventListener('mousedown', e => { gotoMini(e); const mv = ev => gotoMini(ev); const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); }; window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); }));
})();

// ---------- opções no painel de som/visual ----------
window.addEventListener('load', () => {
  const pop = document.getElementById('soundPop'); if (!pop) return;
  const box = document.createElement('div');
  box.innerHTML = `<h4 style="margin-top:8px">Efeitos visuais</h4>
    <label class="chk"><input type="checkbox" data-fb="shake"> Tremor de tela em explosões</label>
    <label class="chk"><input type="checkbox" data-fb="smooth"> Câmera e zoom suaves</label>
    <label class="chk"><input type="checkbox" data-fb="toasts"> Notificações empilhadas</label>
    <label class="chk"><input type="checkbox" data-fb="pauseContact"> Pausar no primeiro contato</label>
    <label class="chk"><input type="checkbox" data-fb="camShot"> Câmera segue a baixa nossa</label>`;
  pop.appendChild(box);
  box.querySelectorAll('[data-fb]').forEach(i => { i.checked = !!FB.opts[i.dataset.fb]; i.onchange = () => { FB.opts[i.dataset.fb] = i.checked; fbSave(); }; });
});
