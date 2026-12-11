'use strict';
// =====================================================================
// ARTE DAS UNIDADES — veículos militares montados do projeto da Oficina,
// infantaria em bonecos, caminhões/ônibus por modelo, moradores animados.
// Carregado DEPOIS de render.js/transport.js/agents.js: substitui as
// funções de desenho antigas. Aleatoriedade só visual (Math.random), nunca Math.random().
// =====================================================================

const CAMO = { 0: ['#66734a', '#4e5a38', '#7d7550', '#3f4630'] };
function camoOf(u) {
  if (u.side === 0) return CAMO[0];
  const c = FACTIONS[u.faction || 'bandos'].color;
  return [shadeHex(c, 0.85), shadeHex(c, 0.65), mixHex(c, '#7d7550', 0.4), shadeHex(c, 0.5)];
}
function camoBlotches(u, x, y, w, h, cols) {
  const r = seedRng(u.id * 977 + 3);
  for (let i = 0; i < 7; i++) { ctx.fillStyle = cols[1 + (i % 3)]; ctx.beginPath(); ctx.ellipse(x + r() * w, y + r() * h, w * (0.08 + r() * 0.12), h * (0.12 + r() * 0.2), r() * 3, 0, 7); ctx.fill(); }
}

// ---------- veículos militares ----------
function drawVehicle(u) {
  const z = cam.z, [sx, sy] = w2s(u.x, u.y);
  if (sx < -60 || sy < -60 || sx > cv.width + 60 || sy > cv.height + 60) return;
  const ch = CHASSIS[u.bp.chassis];
  let L = ch.len / TILE_M * z, W = ch.wid / TILE_M * z;
  const minL = 11; if (L < minL) { const k = minL / L; L *= k; W *= k; }
  const cols = camoOf(u), col = cols[0];
  const sel = G.sel && G.sel.includes(u.id), detail = L > 22;
  ctx.save(); ctx.translate(sx, sy);
  if (sel) { ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, L * 0.75, 0, 7); ctx.stroke(); }
  if (G.direct === u.id) { ctx.strokeStyle = '#ff7a2f'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(0, 0, L * 0.9, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  ctx.rotate(u.ang);
  // sombra projetada (sol a noroeste)
  ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fillRect(-L / 2 + L * 0.06, -W / 2 + W * 0.12, L, W);
  if (u.cls === 'perna') drawWalker(u, ch, L, W, col);
  else {
    const odo = ((u.x * 7.3 + u.y * 5.1) * z) % 6;
    if (u.cls === 'lagarta') {
      ctx.fillStyle = '#1b1d1f'; ctx.fillRect(-L / 2, -W / 2, L, W * 0.24); ctx.fillRect(-L / 2, W / 2 - W * 0.24, L, W * 0.24);
      ctx.fillStyle = '#3c3f42'; const n = Math.max(6, Math.round(L / 4));
      for (let i = 0; i < n; i++) { const xx = -L / 2 + ((i * L / n + (u.moving ? odo : 0)) % L); ctx.fillRect(xx, -W / 2, 1, W * 0.24); ctx.fillRect(xx, W / 2 - W * 0.24, 1, W * 0.24); }
      if (detail) { ctx.fillStyle = '#2a2c2e'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-L / 2 + L * (i + 0.5) / 6, -W / 2 + W * 0.12, W * 0.08, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(-L / 2 + L * (i + 0.5) / 6, W / 2 - W * 0.12, W * 0.08, 0, 7); ctx.fill(); } }
    } else {
      ctx.fillStyle = '#141516'; const n = u.bp.chassis === 'hilux' ? 2 : u.bp.chassis === 'mrap' ? 3 : 4;
      for (let i = 0; i < n; i++) { const wx = -L / 2 + L * (i + 0.5) / n - L * 0.08; ctx.fillRect(wx, -W / 2 - 1, L * 0.16, W * 0.22); ctx.fillRect(wx, W / 2 - W * 0.22 + 1, L * 0.16, W * 0.22); if (detail) { ctx.fillStyle = '#3a3c3e'; ctx.fillRect(wx + L * 0.06, -W / 2 - 1, L * 0.04, W * 0.22); ctx.fillRect(wx + L * 0.06, W / 2 - W * 0.22 + 1, L * 0.04, W * 0.22); ctx.fillStyle = '#141516'; } }
    }
    const hw = u.cls === 'lagarta' ? W * 0.56 : W * 0.8;
    // casco com camuflagem e luz de cima
    ctx.save(); ctx.beginPath(); ctx.rect(-L / 2 + 1, -hw / 2, L - 2, hw); ctx.clip();
    ctx.fillStyle = col; ctx.fillRect(-L / 2 + 1, -hw / 2, L - 2, hw);
    if (L > 14) camoBlotches(u, -L / 2, -hw / 2, L, hw, cols);
    const g = ctx.createLinearGradient(0, -hw / 2, 0, hw / 2); g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.25)'); ctx.fillStyle = g; ctx.fillRect(-L / 2, -hw / 2, L, hw);
    ctx.restore();
    ctx.fillStyle = shadeHex(col, 1.12); ctx.beginPath(); ctx.moveTo(L / 2 - 1, -hw / 2); ctx.lineTo(L / 2 + L * 0.06, 0); ctx.lineTo(L / 2 - 1, hw / 2); ctx.fill();
    if (u.bp.chassis === 'hilux') { ctx.fillStyle = shadeHex(col, 0.7); ctx.fillRect(L * 0.05, -hw / 2, L * 0.3, hw); ctx.fillStyle = 'rgba(30,45,55,0.85)'; ctx.fillRect(L * 0.3, -hw / 2 + 1, L * 0.06, hw - 2); }
    if (u.bp.mods.era) { ctx.fillStyle = '#7d7a55'; for (let i = 0; i < 6; i++) { ctx.fillRect(-L / 2 + 2 + i * L / 6, -hw / 2 - 1, L / 7, 2.5); ctx.fillRect(-L / 2 + 2 + i * L / 6, hw / 2 - 1.5, L / 7, 2.5); } }
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(-L / 2 + 1, -hw / 4, L * 0.18, hw / 2); // grade do motor
    if (detail) { ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.moveTo(-L * 0.28, -hw / 2); ctx.lineTo(-L * 0.28, hw / 2); ctx.moveTo(L * 0.3, -hw / 2); ctx.lineTo(L * 0.3, hw / 2); ctx.stroke(); ctx.fillStyle = '#2a2c2a'; ctx.fillRect(-L / 2 + 2, -hw / 2 + 2, 3, 3); ctx.fillRect(-L / 2 + 2, hw / 2 - 5, 3, 3); }
    // faróis à noite
    if (isNight() && !G.blackout) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const lg = ctx.createRadialGradient(L / 2 + L * 0.6, 0, 0, L / 2 + L * 0.6, 0, L * 0.9); lg.addColorStop(0, 'rgba(255,235,180,0.35)'); lg.addColorStop(1, 'rgba(255,235,180,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(L / 2, -hw * 0.3); ctx.lineTo(L * 1.6, -hw * 1.4); ctx.lineTo(L * 1.6, hw * 1.4); ctx.lineTo(L / 2, hw * 0.3); ctx.fill(); ctx.restore(); }
    // torre
    ctx.save(); ctx.rotate(u.tAng - u.ang);
    const main = u.weapons.find(w => w.slot === 'main' || w.slot === 'dorsal');
    const bl = main ? ({ kord: 0.35, pkt: 0.3, '2a42': 0.55, cn105: 0.85, '2a82': 0.95, howitzer: 1.05, vasilek: 0.4, kornet: 0.3, rockets57: 0.3, tos: 0.5, flame: 0.4, harpoon: 0.45 }[main.id] || 0.5) : 0;
    const tr = u.bp.turret === 'none' ? 0 : W * 0.34;
    if (bl) { ctx.fillStyle = '#1c1e20'; ctx.fillRect(0, -1.3, L * bl, 2.6); if (detail) { ctx.fillStyle = '#2a2c2e'; ctx.fillRect(L * bl - 3, -2, 3, 4); ctx.fillRect(tr * 0.8, -2, L * 0.08, 4); } }
    if (main && (main.id === 'kornet' || main.id === 'rockets57' || main.id === 'tos')) { ctx.fillStyle = shadeHex(col, 0.75); ctx.fillRect(-W * 0.3, -W * 0.25, W * 0.6, W * 0.5); if (detail) { ctx.fillStyle = '#111'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(W * 0.25, -W * 0.15 + i * W * 0.15, W * 0.04, 0, 7); ctx.fill(); } } }
    if (tr) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(tr * 0.12, tr * 0.12, tr, 0, 7); ctx.fill();
      const tg = ctx.createRadialGradient(-tr * 0.3, -tr * 0.3, tr * 0.1, 0, 0, tr); tg.addColorStop(0, shadeHex(col, 1.25)); tg.addColorStop(1, shadeHex(col, 0.85));
      ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, tr, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke();
      if (detail) { ctx.fillStyle = '#2a2c2a'; ctx.beginPath(); ctx.arc(-tr * 0.35, -tr * 0.3, tr * 0.2, 0, 7); ctx.fill(); ctx.fillStyle = '#5a5e54'; ctx.fillRect(-tr * 0.2, tr * 0.25, tr * 0.35, tr * 0.25); }
    }
    if (u.bp.mods.cage) { ctx.strokeStyle = 'rgba(200,200,190,0.7)'; ctx.lineWidth = 0.8; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(-tr * 1.3, i * tr * 0.5); ctx.lineTo(tr * 1.3, i * tr * 0.5); ctx.stroke(); } ctx.lineWidth = 1; }
    if (u.bp.mods.aps && detail) { ctx.fillStyle = '#2f3a2f'; ctx.fillRect(-tr * 0.9, -tr * 1.05, tr * 0.4, tr * 0.25); ctx.fillRect(-tr * 0.9, tr * 0.8, tr * 0.4, tr * 0.25); }
    if (u.bp.mods.jammer && detail) { ctx.strokeStyle = '#9a9ea2'; ctx.beginPath(); ctx.moveTo(-tr * 0.6, 0); ctx.lineTo(-tr * 0.6 - L * 0.12, -W * 0.3); ctx.stroke(); }
    if (u.weapons.some(w => w.slot === 'roof')) { ctx.fillStyle = '#111'; ctx.fillRect(-tr * 0.5, -tr * 0.7, tr * 0.8, 1.5); }
    if (u.flashT > 1.0 && bl) { ctx.fillStyle = 'rgba(255,220,120,0.95)'; ctx.beginPath(); ctx.arc(L * bl + 3, 0, 4 + Math.random() * 3, 0, 7); ctx.fill(); }
    ctx.restore();
    if (u.side === 0 && z > 14) { ctx.fillStyle = 'rgba(235,235,225,0.9)'; ctx.font = `bold ${Math.max(6, z * 0.3)}px Bahnschrift, monospace`; ctx.textAlign = 'center'; ctx.fillText(String(u.id % 100).padStart(2, '0'), -L * 0.3, W * 0.12); }
    else if (u.side === 1 && z > 14) { ctx.fillStyle = FACTIONS[u.faction || 'bandos'].color; ctx.fillRect(-L * 0.42, -hw / 2, L * 0.06, hw); }
  }
  ctx.restore();
  // fumaça de escapamento em movimento
  if (u.moving && Math.random() < 0.15) particles.push({ x: u.x - Math.cos(u.ang) * ch.len / TILE_M * 0.55, y: u.y - Math.sin(u.ang) * ch.len / TILE_M * 0.55, vx: -Math.cos(u.ang) * 0.1, vy: -0.08, t: 0, life: 1.6, r: 0.12, c: 45 });
  drawUnitBars(u, sx, sy, L);
  if (u.fire > 0) { ctx.fillStyle = `rgba(255,${100 + Math.random() * 80 | 0},30,0.8)`; ctx.beginPath(); ctx.arc(sx + (Math.random() - 0.5) * 4, sy + (Math.random() - 0.5) * 4, 3 + Math.random() * 3, 0, 7); ctx.fill(); if (Math.random() < 0.3) particles.push({ x: u.x, y: u.y, vx: 0.05, vy: -0.3, t: 0, life: 3, r: 0.3, c: 25 }); }
  if (u.silent) { ctx.fillStyle = '#9fd3ff'; ctx.font = '9px sans-serif'; ctx.fillText('SILENT', sx, sy - L * 0.9 - 8); }
}

// ---------- infantaria: bonecos com capacete e arma ----------
function drawSoldier(px, py, ang, r, col, weapon, moving, i, firing, crouch) {
  const t = performance.now() / 160 + i * 1.7, ca = Math.cos(ang), sa = Math.sin(ang);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(px + r * 0.6, py + r * 0.5, r * 1.1, r * 0.7, 0, 0, 7); ctx.fill();
  if (moving && !crouch) { const s = Math.sin(t) * r * 0.7; ctx.strokeStyle = shadeHex(col, 0.6); ctx.lineWidth = Math.max(1, r * 0.45); ctx.beginPath(); ctx.moveTo(px - sa * r * 0.35, py + ca * r * 0.35); ctx.lineTo(px - sa * r * 0.35 + ca * s, py + ca * r * 0.35 + sa * s); ctx.moveTo(px + sa * r * 0.35, py - ca * r * 0.35); ctx.lineTo(px + sa * r * 0.35 - ca * s, py - ca * r * 0.35 - sa * s); ctx.stroke(); }
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(px, py, r * 0.8, r * (crouch ? 0.78 : 1.05), ang, 0, 7); ctx.fill();
  const rec = firing ? 0.3 : 0; // weapon recoil kick on firing frames
  ctx.strokeStyle = '#151515'; ctx.lineWidth = Math.max(1, r * 0.3); ctx.beginPath(); ctx.moveTo(px + ca * r * (0.2 - rec), py + sa * r * (0.2 - rec)); ctx.lineTo(px + ca * r * ((weapon === 'tube' ? 2.2 : 1.9) - rec), py + sa * r * ((weapon === 'tube' ? 2.2 : 1.9) - rec)); ctx.stroke();
  if (weapon === 'tube') { ctx.strokeStyle = '#3a4030'; ctx.lineWidth = Math.max(1.5, r * 0.6); ctx.beginPath(); ctx.moveTo(px - ca * r * 0.6, py - sa * r * 0.6); ctx.lineTo(px + ca * r * 1.2, py + sa * r * 1.2); ctx.stroke(); }
  ctx.fillStyle = shadeHex(col, 0.75); ctx.beginPath(); ctx.arc(px + ca * r * 0.15, py + sa * r * 0.15, r * 0.55, 0, 7); ctx.fill();
  ctx.lineWidth = 1;
  if (firing) { ctx.fillStyle = 'rgba(255,225,130,0.95)'; ctx.beginPath(); ctx.arc(px + ca * r * 2.3, py + sa * r * 2.3, r * 0.6, 0, 7); ctx.fill(); }
}
function drawInfantry(u) {
  const [sx, sy] = w2s(u.x, u.y);
  if (sx < -30 || sy < -30 || sx > cv.width + 30 || sy > cv.height + 30) return;
  const z = cam.z, col = u.side === 0 ? (u.exo ? '#8a8f6a' : '#6f7d4f') : shadeHex(FACTIONS[u.faction || 'bandos'].color, 1.05);
  const n = u.men, r = Math.max(1.4, z * 0.085) * (u.exo ? 1.5 : 1);
  const sel = G.sel && G.sel.includes(u.id);
  if (sel) { ctx.strokeStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(sx, sy, z * 0.65, 0, 7); ctx.stroke(); }
  const ca = Math.cos(u.ang), sa = Math.sin(u.ang), firing = u.flashT > 1.0, weap = /atgm|rpg|konk/i.test(u.type || '') ? 'tube' : 'rifle';
  for (let i = 0; i < n; i++) {
    const row = Math.floor((i + 1) / 2), side = i % 2 ? 1 : -1;
    const lx = -row * 0.28 * z * 0.6, ly = (i === 0 ? 0 : side) * row * 0.22 * z * 0.6;
    const px = sx + lx * ca - ly * sa, py = sy + lx * sa + ly * ca;
    if (z < 14) { ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(px + 1, py + 1, r, 0, 7); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); }
    else drawSoldier(px, py, u.ang, r, col, i === n - 1 ? weap : 'rifle', u.moving, i + u.id, firing && i % 3 === (Math.floor(performance.now() / 120) % 3), (u.supp || 0) > 65);
  }
  if (sel || u.side === 0) {
    const bw = Math.max(14, z * 0.9), y = sy - z * 0.6 - 4;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(sx - bw / 2, y, bw, 3);
    ctx.fillStyle = '#8fbf6a'; ctx.fillRect(sx - bw / 2, y, bw * u.men / u.maxMen, 3);
    ctx.fillStyle = u.supp > 65 ? '#d9533b' : u.morale < 25 ? '#d9b23b' : '#4f7a8c'; ctx.fillRect(sx - bw / 2, y + 4, bw * clamp(u.morale / 100, 0, 1), 2);
  }
}

// ---------- caminhões ----------
function drawTruckShape(L, W, type, cargo, ck, stalled) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-L / 2 + 2, -W / 2 + 2, L, W);
  ctx.fillStyle = '#141516'; for (const fx of [-0.35, 0, 0.32]) { ctx.fillRect(L * fx - L * 0.06, -W / 2 - 1, L * 0.12, 2); ctx.fillRect(L * fx - L * 0.06, W / 2 - 1, L * 0.12, 2); }
  const tc = TRUCKS[type] ? TRUCKS[type].color : '#888';
  // cabine
  ctx.fillStyle = shadeHex(tc, 0.85); ctx.fillRect(L * 0.22, -W / 2, L * 0.28, W);
  ctx.fillStyle = 'rgba(30,45,55,0.9)'; ctx.fillRect(L * 0.4, -W / 2 + 1, L * 0.08, W - 2);
  // carroceria por modelo
  if (type === 'tanq') { const g = ctx.createLinearGradient(0, -W / 2, 0, W / 2); g.addColorStop(0, '#d0d6da'); g.addColorStop(0.5, '#aeb4b8'); g.addColorStop(1, '#7d8286'); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-L / 2, -W / 2 + 0.5, L * 0.68, W - 1, W / 2) : ctx.rect(-L / 2, -W / 2 + 0.5, L * 0.68, W - 1); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-L * 0.2, -W / 2, 1, W); }
  else if (type === 'basc') { ctx.fillStyle = shadeHex(tc, 0.7); ctx.fillRect(-L / 2, -W / 2, L * 0.7, W); ctx.fillStyle = cargo > 0 ? cargoColor(ck) : '#3a3530'; ctx.fillRect(-L / 2 + 1.5, -W / 2 + 1.5, L * 0.7 - 3, W - 3); if (cargo > 0) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.ellipse(-L * 0.15, 0, L * 0.18, W * 0.25, 0, 0, 7); ctx.fill(); } }
  else { ctx.fillStyle = tc; ctx.fillRect(-L / 2, -W / 2, L * 0.7, W); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(-L / 2, -W / 2, L * 0.7, W * 0.3); ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.strokeRect(-L / 2 + 0.5, -W / 2 + 0.5, L * 0.7 - 1, W - 1); if (cargo > 0) { ctx.fillStyle = cargoColor(ck); ctx.fillRect(-L / 2 + 1, W / 2 - 2, L * 0.2, 1.5); } }
  if (stalled) { ctx.fillStyle = '#d9533b'; ctx.fillRect(-1, -W, 2, 2); }
}
function headlights(x, y, ang, L) {
  if (!isNight() || G.blackout) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const hx = x + Math.cos(ang) * L * 0.5, hy = y + Math.sin(ang) * L * 0.5, fx = x + Math.cos(ang) * L * 2.2, fy = y + Math.sin(ang) * L * 2.2;
  const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, L * 1.8); g.addColorStop(0, 'rgba(255,235,170,0.4)'); g.addColorStop(1, 'rgba(255,235,170,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(fx - Math.sin(ang) * L * 0.8, fy + Math.cos(ang) * L * 0.8); ctx.lineTo(fx + Math.sin(ang) * L * 0.8, fy - Math.cos(ang) * L * 0.8); ctx.fill();
  ctx.restore();
}
function drawTrucks() {
  const z = cam.z, L = Math.max(8, z * 0.8), W = Math.max(4, z * 0.32);
  for (const t of G.trucks) {
    const [x, y] = w2s(t.x, t.y);
    if (x < -30 || y < -30 || x > cv.width + 30 || y > cv.height + 30) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t.ang); drawTruckShape(L, W, t.type, t.cargo, t.ck, t.stalled); ctx.restore();
    headlights(x, y, t.ang, L);
  }
}
// ---------- ônibus ----------
function drawBuses() {
  const z = cam.z, L = Math.max(10, z * 1.05), W = Math.max(4, z * 0.34);
  for (const b of G.buses) {
    const [x, y] = w2s(b.x, b.y);
    if (x < -30 || y < -30 || x > cv.width + 30 || y > cv.height + 30) continue;
    const l = G.lines.find(q => q.id === b.line), c = l ? l.color : '#c9b870';
    ctx.save(); ctx.translate(x, y); ctx.rotate(b.ang);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-L / 2 + 2, -W / 2 + 2, L, W);
    ctx.fillStyle = '#d8d2b8'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-L / 2, -W / 2, L, W, W * 0.3) : ctx.rect(-L / 2, -W / 2, L, W); ctx.fill();
    ctx.fillStyle = c; ctx.fillRect(-L / 2, -W / 2 + W * 0.35, L, W * 0.3);
    ctx.fillStyle = 'rgba(25,35,45,0.85)'; for (let i = 0; i < 5; i++) { ctx.fillRect(-L / 2 + 2 + i * L / 5.5, -W / 2 + 0.8, L / 7, W * 0.25); ctx.fillRect(-L / 2 + 2 + i * L / 5.5, W / 2 - W * 0.25 - 0.8, L / 7, W * 0.25); }
    ctx.fillStyle = 'rgba(25,35,45,0.9)'; ctx.fillRect(L / 2 - 2.5, -W / 2 + 1, 2, W - 2);
    if (b.stalled) { ctx.fillStyle = '#d9533b'; ctx.fillRect(-1, -W, 2, 2); }
    ctx.restore();
    headlights(x, y, b.ang, L);
  }
}

// ---------- moradores: bonecos animados ----------
const SKIN = ['#d8b89a', '#c49a7a', '#a87a5a', '#e0c4a8', '#8a6448'];
function drawAgents() {
  if (!G.agents || cam.z < 7) return;
  const lens = LENS[UI.agentLens || 'classe'], z = cam.z, t = performance.now() / 140;
  for (const a of G.agents) {
    if (!agentVisible(a)) continue;
    const k = idx(clamp(Math.floor(a.x), 0, MAP_W - 1), clamp(Math.floor(a.y), 0, MAP_H - 1)); if (!G.explored[k]) continue;
    const [x, y] = w2s(a.x, a.y); if (x < -6 || y < -6 || x > cv.width + 6 || y > cv.height + 6) continue;
    const col = a.prot > G.time ? '#c8402c' : lens(a);
    if (z < 16) { const r = Math.max(2.5, z * 0.15); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - r / 2 - 1, y - r / 2 - 1, r + 2, r + 2); ctx.fillStyle = col; ctx.fillRect(x - r / 2, y - r / 2, r, r); continue; }
    const s = z * (a.ageG === 'c' ? 0.07 : 0.1), walk = !!a.path, ph = t + a.id;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + s * 0.6, y + s * 0.4, s * 1.1, s * 0.5, 0, 0, 7); ctx.fill();
    if (walk) { const sw = Math.sin(ph) * s * 0.6; ctx.strokeStyle = '#2a2a2c'; ctx.lineWidth = Math.max(1, s * 0.4); ctx.beginPath(); ctx.moveTo(x - s * 0.25, y); ctx.lineTo(x - s * 0.25 + sw, y + s * 0.9); ctx.moveTo(x + s * 0.25, y); ctx.lineTo(x + s * 0.25 - sw, y + s * 0.9); ctx.stroke(); ctx.lineWidth = 1; }
    ctx.fillStyle = col; ctx.fillRect(x - s * 0.5, y - s * 1.2, s, s * 1.3);
    if (a.vice === 2 && !walk) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - s * 0.5, y - s * 1.2, s, s * 1.3); }
    ctx.fillStyle = SKIN[a.id % SKIN.length]; ctx.beginPath(); ctx.arc(x, y - s * 1.6, s * 0.45, 0, 7); ctx.fill();
    if (a.cls === 2) { ctx.fillStyle = '#222'; ctx.fillRect(x - s * 0.5, y - s * 2.05, s, s * 0.25); }
    else if (a.fem && a.ageG !== 'c') { ctx.fillStyle = ['#7a3a3a', '#3a4a6a', '#5a5a3a'][a.id % 3]; ctx.beginPath(); ctx.arc(x, y - s * 1.75, s * 0.42, Math.PI, 0); ctx.fill(); }
    if (a.prot > G.time && (a.id % 4 === 0)) { ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(x + s * 0.5, y - s); ctx.lineTo(x + s * 0.5, y - s * 3); ctx.stroke(); ctx.fillStyle = '#d9533b'; ctx.fillRect(x + s * 0.5, y - s * 3, s * 1.6, s * 0.9); }
  }
}

// ---------- pós-processamento: vinheta, granulação (grade de cor via CSS) ----------
let POST = null;
function drawPost(W, H) {
  if (!(W > 0 && H > 0)) return; // janela minimizada/oculta: canvas de tamanho zero derrubaria o loop
  if (!POST || POST.w !== W || POST.h !== H) {
    const v = document.createElement('canvas'); v.width = W; v.height = H; const c = v.getContext('2d');
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,10,14,0.55)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const n = document.createElement('canvas'); n.width = n.height = 256; const nc = n.getContext('2d'), img = nc.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v2 = Math.random() * 255 | 0; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v2; img.data[i * 4 + 3] = 255; }
    nc.putImageData(img, 0, 0);
    POST = { w: W, h: H, vig: v, pat: ctx.createPattern(n, 'repeat') };
  }
  ctx.drawImage(POST.vig, 0, 0);
  ctx.save(); ctx.globalAlpha = 0.045; ctx.globalCompositeOperation = 'overlay';
  ctx.translate(Math.random() * 256 | 0, Math.random() * 256 | 0); ctx.fillStyle = POST.pat; ctx.fillRect(-256, -256, W + 512, H + 512);
  ctx.restore();
}
