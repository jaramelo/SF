'use strict';
// =====================================================================
// RENDERIZAÇÃO — "Realismo Documental Pós-Industrial" (Vol. IV)
// =====================================================================

const TP = 16; // px por tile no cache de terreno
const cam = { x: 38, y: 26, z: 18 };
let cv, ctx, terrCv, terrCtx, fogCv, fogCtx, fogImg, miniCv, miniCtx;
let terrSeason = -1;
const particles = [];
const weather = [];
let partT = 0;

function initRender(canvas, mini) {
  cv = canvas; ctx = cv.getContext('2d');
  fogCv = document.createElement('canvas'); fogCv.width = MAP_W; fogCv.height = MAP_H; fogCtx = fogCv.getContext('2d'); fogImg = fogCtx.createImageData(MAP_W, MAP_H);
  miniCv = mini; miniCtx = mini.getContext('2d');
  const gu = document.getElementById('glUnder'), go = document.getElementById('glOver');
  if (gu && go && !/nogl/.test(location.search)) { glInit(gu, go); }
  fogBuf = new Uint8Array(MAP_W * MAP_H);
  const hc = document.getElementById('hud'); if (hc && GLR) hudCtx = hc.getContext('2d');
  resize();
  window.addEventListener('resize', resize);
}
function resize() { cv.width = window.innerWidth; cv.height = window.innerHeight; ctx.imageSmoothingEnabled = true; glResize(cv.width, cv.height); if (hudCtx) { hudCtx.canvas.width = cv.width; hudCtx.canvas.height = cv.height; } }
let fogBuf = null, hudCtx = null;

function w2s(x, y) { return [(x - cam.x) * cam.z, (y - cam.y) * cam.z]; }
function s2w(sx, sy) { return [sx / cam.z + cam.x, sy / cam.z + cam.y]; }
function hash2(x, y) { let h = x * 374761393 + y * 668265263; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  r = clamp(Math.round(r * f), 0, 255); g = clamp(Math.round(g * f), 0, 255); b = clamp(Math.round(b * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}
function mixHex(a, b, t) {
  const A = parseInt(a.slice(1), 16), Bn = parseInt(b.slice(1), 16);
  const r = Math.round((A >> 16) * (1 - t) + (Bn >> 16) * t), g = Math.round(((A >> 8) & 255) * (1 - t) + ((Bn >> 8) & 255) * t), bb = Math.round((A & 255) * (1 - t) + (Bn & 255) * t);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + bb).toString(16).slice(1);
}

// ---------- Terreno (GPU: 500×500 tiles de 16 m) ----------
// O mapa inteiro em 16 px/tile seria 8000×8000 px — impossível. O chão é um
// shader no WebGL; as ruas continuam vetoriais; o minimapa usa 1 px/tile.
const MINI_COL = { 0: '#556a36', 1: '#2e4226', 2: '#34505c', 3: '#2a2a2b', 4: '#6a4536', 5: '#26292d', 6: '#5b5a57', 7: '#8d8a3e' };
let miniTerr = null, miniKey = '';
function terrainKey() { let s = 0; const T0 = G.terrain, st = 19; for (let i = 0; i < T0.length; i += st) s = (s * 31 + T0[i]) | 0; return seasonIdx() + ':' + s + ':' + G.roadVer; }
function drawTerrainCache() {
  const key = terrainKey();
  if (key !== miniKey) { buildMiniTerrain(); miniKey = key; }
  if (GLR) { glTerrainDraw(); drawRoadRaster(); }
  else { const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y)), x1 = Math.min(MAP_W, x0 + Math.ceil(cv.width / cam.z) + 1), y1 = Math.min(MAP_H, y0 + Math.ceil(cv.height / cam.z) + 1);
    const [dx, dy] = w2s(x0, y0); ctx.imageSmoothingEnabled = cam.z < 12; ctx.drawImage(miniTerr, x0, y0, x1 - x0, y1 - y0, dx, dy, (x1 - x0) * cam.z, (y1 - y0) * cam.z); }
  G.terrainDirty = false;
}
function buildMiniTerrain() {
  if (!miniTerr) { miniTerr = document.createElement('canvas'); miniTerr.width = MAP_W; miniTerr.height = MAP_H; }
  const c = miniTerr.getContext('2d'), img = c.createImageData(MAP_W, MAP_H), D = img.data, winter = seasonIdx() === 3;
  for (let k = 0; k < G.terrain.length; k++) {
    let hex = MINI_COL[G.terrain[k]] || '#556a36';
    if (winter && (G.terrain[k] === T.GRASS || G.terrain[k] === T.FIELD)) hex = '#c3ccca';
    if (G.road[k]) hex = G.road[k] === 1 ? '#6b5a44' : '#3a3e42';
    const n = parseInt(hex.slice(1), 16); D[k * 4] = n >> 16; D[k * 4 + 1] = (n >> 8) & 255; D[k * 4 + 2] = n & 255; D[k * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}
// estradas em tiles (herdadas/autoConnect): só o retângulo visível
function drawRoadRaster() {
  const z = cam.z, x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y)), x1 = Math.min(MAP_W, x0 + Math.ceil(cv.width / z) + 1), y1 = Math.min(MAP_H, y0 + Math.ceil(cv.height / z) + 1);
  const loose = G.streets ? G.streets.loose : [];
  const set = new Set(loose.map(e => e[0]));
  for (const [k, v] of loose) { const tx = k % MAP_W, ty = (k / MAP_W) | 0; if (tx < x0 || tx >= x1 || ty < y0 || ty >= y1) continue; const [sx, sy] = w2s(tx, ty); ctx.fillStyle = v === 1 ? (seasonIdx() === 0 || G.rain ? '#6b5a44' : '#7a6a4e') : '#383c40'; ctx.fillRect(sx, sy, z, z); }
  if (!G.streets) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = idx(x, y); if (!G.road[k]) continue; const [sx, sy] = w2s(x, y); ctx.fillStyle = G.road[k] === 1 ? '#6b5a44' : '#383c40'; ctx.fillRect(sx, sy, z, z); }
}
function updateFog() {
  if (GLR) { if (!fogBuf || fogBuf.length !== MAP_W * MAP_H) fogBuf = new Uint8Array(MAP_W * MAP_H); for (let i = 0; i < MAP_W * MAP_H; i++) fogBuf[i] = G.explored[i] ? (G.visible[i] ? 0 : 55) : 255; glTexture(GLR.over, 'fog', fogBuf, true, { w: MAP_W, h: MAP_H }); return; }
  const d = fogImg.data; for (let i = 0; i < MAP_W * MAP_H; i++) { const a = G.explored[i] ? (G.visible[i] ? 0 : 55) : 255; d[i * 4] = 10; d[i * 4 + 1] = 12; d[i * 4 + 2] = 16; d[i * 4 + 3] = a; }
  fogCtx.putImageData(fogImg, 0, 0);
}
function drawVillages() {
  if (!G.decor || !G.decor.length || cam.z < 2) return;
  const z = cam.z, x0 = cam.x - 2, y0 = cam.y - 2, x1 = cam.x + cv.width / z + 2, y1 = cam.y + cv.height / z + 2;
  for (const v of G.decor) {
    if (v.x < x0 || v.x > x1 || v.y < y0 || v.y > y1) continue;
    const [x, y] = w2s(v.x, v.y);
    if (v.k === 'house') { ctx.fillStyle = '#7a6a55'; ctx.fillRect(x - z * 0.35, y - z * 0.5, z * 0.7, z * 0.55); ctx.fillStyle = '#4a3a30'; ctx.beginPath(); ctx.moveTo(x - z * 0.4, y - z * 0.5); ctx.lineTo(x, y - z * 0.9); ctx.lineTo(x + z * 0.4, y - z * 0.5); ctx.fill(); }
    else { ctx.fillStyle = '#b0a694'; ctx.fillRect(x - z * 0.5, y - z * 0.9, z, z * 0.9); ctx.fillStyle = '#5a4a3a'; ctx.beginPath(); ctx.moveTo(x - z * 0.55, y - z * 0.9); ctx.lineTo(x, y - z * 1.7); ctx.lineTo(x + z * 0.55, y - z * 0.9); ctx.fill(); ctx.strokeStyle = '#c9a13b'; ctx.beginPath(); ctx.moveTo(x, y - z * 1.7); ctx.lineTo(x, y - z * 2.1); ctx.stroke(); }
  }
}
// ---------- Edifícios ----------
function drawBuilding(b, night) {
  const d = B[b.type], z = cam.z;
  const [x0, y0] = w2s(b.px !== undefined ? b.px : b.x, b.py !== undefined ? b.py : b.y);
  const w = b.w * z, h = b.h * z;
  if (x0 > cv.width + 50 || y0 > cv.height + 80 || x0 + w < -50 || y0 + h < -10) return;
  const winter = seasonIdx() === 3;
  const built = b.built, prog = built ? 1 : b.progress;
  const special = b.type === 'fazenda' || b.type === 'solar' || b.type === 'dentes';
  const hp = special ? d.height * z * 0.22 * (built ? 1 : 0.25 + 0.75 * prog) : artHgt(b) * z * HK * (built ? 1 : Math.max(0.05, prog));
  const col = b.zone && b.var ? mixHex(d.color, VAR_TINT[b.var], 0.24) : (d.color || '#666');
  ctx.globalAlpha = built ? 1 : 0.75;
  // sombra (AO na base)
  if (special) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x0 + 2, y0 + 2, w + hp * 0.35, h); }
  if (b.type === 'fazenda') {
    const crop = season().farm > 0 ? (seasonIdx() === 2 ? '#a08a3c' : '#6f7a35') : (winter ? '#d6dadb' : '#5c4d3a');
    ctx.fillStyle = crop; ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
    for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.moveTo(x0, y0 + h * i / 8); ctx.lineTo(x0 + w, y0 + h * i / 8); ctx.stroke(); }
    ctx.fillStyle = '#6e473b'; ctx.fillRect(x0 + w * 0.7, y0 + h * 0.05 - hp, w * 0.25, h * 0.25); ctx.fillStyle = '#4a3028'; ctx.fillRect(x0 + w * 0.7, y0 + h * 0.3 - hp, w * 0.25, hp);
  } else if (b.type === 'solar') {
    ctx.fillStyle = '#1f2a38'; ctx.fillRect(x0, y0, w, h);
    ctx.fillStyle = '#35507a'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) ctx.fillRect(x0 + 2 + i * w / 4, y0 + 2 + j * h / 4, w / 4 - 3, h / 4 - 3);
  } else if (b.type === 'dentes') {
    ctx.fillStyle = '#8a8b8c';
    for (let i = 0; i < 4; i++) { const cx = x0 + (i % 2 + 0.5) * w / 2, cy = y0 + (Math.floor(i / 2) + 0.5) * h / 2; ctx.beginPath(); ctx.moveTo(cx, cy - z * 0.3); ctx.lineTo(cx + z * 0.2, cy + z * 0.15); ctx.lineTo(cx - z * 0.2, cy + z * 0.15); ctx.fill(); }
  } else {
    ctx.globalAlpha = 1;
    drawArtBuilding(b, d, x0, y0, night);
    if (built && b.zone && (b.level || 0) >= 2 && b.type !== 'favela') { // garagem anexa no lote denso (0.17)
      const gx = b.x + b.w, gy = b.y + ((b.h / 2) | 0);
      if (inb(gx, gy) && !G.bgrid[idx(gx, gy)] && !G.road[idx(gx, gy)]) {
        const [ax, ay] = w2s(gx, gy), aw = z * 0.9, ah = z * 0.55;
        ctx.fillStyle = 'rgba(30,32,34,0.85)'; ctx.fillRect(ax, ay, aw, ah);
        ctx.fillStyle = '#565a5e'; ctx.fillRect(ax + 1, ay + 1, aw - 2, 2);
        ctx.fillStyle = '#2e3b55'; ctx.fillRect(ax + aw * 0.25, ay + ah * 0.45, aw * 0.5, ah * 0.3);
      }
    }
  }
  ctx.globalAlpha = 1;
  if (!built) {
    ctx.strokeStyle = PAL.safety; ctx.setLineDash([4, 3]); ctx.strokeRect(x0, y0 - hp, w, h + hp); ctx.setLineDash([]);
    ctx.fillStyle = '#111'; ctx.fillRect(x0, y0 + h + 2, w, 4); ctx.fillStyle = b.contractor ? '#b07a1f' : PAL.safety; ctx.fillRect(x0, y0 + h + 2, w * prog, 4);
    if (b.need) { ctx.fillStyle = '#111'; ctx.fillRect(x0, y0 + h + 7, w, 3); ctx.fillStyle = '#4f7a8c'; ctx.fillRect(x0, y0 + h + 7, w * siteMatFrac(b), 3); }
    if (z >= 12 && (b.noCrew || b.waitMat || (b.need && accessTile(b) < 0))) { ctx.font = `${Math.max(9, z * 0.55)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffb070'; ctx.fillText(b.need && accessTile(b) < 0 ? '🚧' : b.noCrew ? '👷✖' : '📦…', x0 + w / 2, y0 - hp - 4); }
  }
  if (G.selB === b) { ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2; ctx.strokeRect(x0 - 1, y0 - hp - 1, w + 2, h + hp + 2); ctx.lineWidth = 1; }
  // indicadores de estado
  if (built && z >= 12) {
    const icons = [];
    if (d.workers && b.priority > 0 && b.staff < 0.5) icons.push(['👷', '#ffb3a0']);
    if (d.power && !d.housing && b.priority > 0 && (b.grid < 0 || b.powerRatio < 0.9)) icons.push([b.grid < 0 ? '⚡✖' : '⚡', '#ffd27a']);
    if (d.housing && b.type !== 'favela' && b.type !== 'z_barraco' && (b.watered || 0) < 0.5) icons.push(['💧✖', '#9fd3ff']);
    if (b.starved && b.priority > 0) icons.push(['!', '#ff7a2f']);
    if (d.housing && !b.heated && getTemp() < 5) icons.push(['❄', '#9fd3ff']);
    if (b.priority === 0 && (d.workers || d.gen)) icons.push(['⏸', '#cfd6dc']);
    if (b.condition < 40 && d.workers) icons.push(['🔧', '#ffb3a0']);
    if (b.noAccess || (needsLogistics(b) && accessTile(b) < 0)) icons.push(['🚧', '#ffb070']);
    if (b.unreach) icons.push(['🚶✖', '#ffb3a0']);
    if (b.full) icons.push(['📦', '#ffd27a']);
    ctx.font = `${Math.max(9, z * 0.55)}px sans-serif`; ctx.textAlign = 'center';
    icons.forEach((ic, i) => { ctx.fillStyle = ic[1]; ctx.fillText(ic[0], x0 + w / 2 + (i - (icons.length - 1) / 2) * z * 0.7, y0 - hp - 4); });
  }
  if (built && d.storage && z >= 10) {
    const f = storeUsed(b) / d.storage.cap;
    ctx.fillStyle = '#111'; ctx.fillRect(x0, y0 + h + 1, w, 3); ctx.fillStyle = f > 0.9 ? '#d9533b' : '#4f7a8c'; ctx.fillRect(x0, y0 + h + 1, w * f, 3);
  }
  if (built && b.hp < b.maxHp * 0.98 && b.maxHp > 0) {
    ctx.fillStyle = '#111'; ctx.fillRect(x0, y0 - hp - 3, w, 3); ctx.fillStyle = b.hp / b.maxHp > 0.5 ? '#8fbf6a' : '#d9533b'; ctx.fillRect(x0, y0 - hp - 3, w * b.hp / b.maxHp, 3);
  }
}

function drawBuildingDetail(b, d, x, y, w, h, hp, night) {
  const z = cam.z;
  const lit = night && b.built && (G.power.ratio > 0.5 || d.gen) && !(d.housing && G.resCut && !isNight());
  const winCol = lit ? 'rgba(255,190,90,0.9)' : 'rgba(20,24,28,0.75)';
  const t = b.type;
  if (d.housing && t !== 'favela') {
    ctx.fillStyle = winCol;
    const rows = Math.max(1, Math.round(hp / (z * 0.22)));
    for (let r = 0; r < rows; r++) for (let c = 0; c < b.w * 3; c++) if (!lit || hash2(b.id * 7 + c, r) > 0.25) ctx.fillRect(x + 2 + c * (w - 4) / (b.w * 3), y + h + 2 + r * (hp - 3) / rows, Math.max(1, (w - 4) / (b.w * 3) - 2), Math.max(1, (hp - 3) / rows - 2));
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + w * 0.65, y + h * 0.15, w * 0.2, h * 0.2);
  }
  if (t === 'favela') {
    const cols = ['#6b5b48', '#5a6065', '#7a4a3a', '#4b6a7a', '#8c734b'];
    for (let i = 0; i < 9; i++) { ctx.fillStyle = cols[i % 5]; ctx.fillRect(x + (i % 3) * w / 3 + 1, y + Math.floor(i / 3) * h / 3 + 1, w / 3 - 2, h / 3 - 2); }
  }
  if (t === 'termeletrica') {
    for (let i = 0; i < 2; i++) {
      const cx = x + w * (0.3 + i * 0.4), cy = y + h * 0.4, r = w * 0.17;
      ctx.fillStyle = '#7b7f82'; ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a3d40'; ctx.beginPath(); ctx.ellipse(cx, cy, r * 0.65, r * 0.5, 0, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#9a4b3a'; ctx.fillRect(x + w * 0.82, y + h * 0.55 - hp * 0.6, w * 0.08, hp * 0.6 + h * 0.2);
    ctx.fillStyle = '#ddd'; ctx.fillRect(x + w * 0.82, y + h * 0.55 - hp * 0.45, w * 0.08, 2);
  }
  if (d.smoke && t !== 'termeletrica') { ctx.fillStyle = '#3a3d40'; ctx.fillRect(x + w * 0.75, y + h * 0.1 - hp * 0.5, w * 0.12, hp * 0.5 + h * 0.2); }
  if (t === 'altoForno') { ctx.fillStyle = '#3b302a'; ctx.beginPath(); ctx.arc(x + w * 0.35, y + h * 0.45, w * 0.22, 0, 7); ctx.fill(); if (b.eff > 0.2) { ctx.fillStyle = 'rgba(255,120,40,0.8)'; ctx.beginPath(); ctx.arc(x + w * 0.35, y + h * 0.45, w * 0.09, 0, 7); ctx.fill(); } }
  if (t === 'prefeitura') { ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.lineTo(x + w / 2, y + h / 2 - hp * 1.2); ctx.stroke(); ctx.fillStyle = PAL.safety; ctx.fillRect(x + w / 2, y + h / 2 - hp * 1.2, z * 0.6, z * 0.35); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + w * 0.1, y + h * 0.1, w * 0.8, h * 0.15); }
  if (t === 'hospital') { ctx.fillStyle = '#c0392b'; const s = z * 0.5; ctx.fillRect(x + w / 2 - s / 2, y + h / 2 - s * 1.5, s, s * 3); ctx.fillRect(x + w / 2 - s * 1.5, y + h / 2 - s / 2, s * 3, s); }
  if (t === 'oficina' || t === 'quartel') { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + w * 0.1, y + h + hp * 0.2, w * 0.8, hp * 0.8); ctx.fillStyle = PAL.safety; for (let i = 0; i < 8; i++) if (i % 2 === 0) ctx.fillRect(x + w * 0.1 + i * w * 0.1, y + h + hp * 0.1, w * 0.1, 2); }
  if (t === 'minaCarvao' || t === 'minaFerro') { ctx.fillStyle = '#1b1b1c'; ctx.beginPath(); ctx.ellipse(x + w * 0.4, y + h * 0.55, w * 0.3, h * 0.25, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#8c734b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + w * 0.7, y + h * 0.8); ctx.lineTo(x + w * 0.8, y + h * 0.1 - hp); ctx.lineTo(x + w * 0.9, y + h * 0.8); ctx.stroke(); ctx.lineWidth = 1; }
  if (t === 'poco') { ctx.strokeStyle = '#d99b26'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + w * 0.2, y + h * 0.8); ctx.lineTo(x + w * 0.5, y + h * 0.2 - hp * 0.5); ctx.lineTo(x + w * 0.8, y + h * 0.8); ctx.stroke(); ctx.lineWidth = 1; }
  if (t === 'refinaria' || t === 'quimico' || t === 'ft') { for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#9aa0a4' : '#7d8286'; ctx.beginPath(); ctx.arc(x + w * (0.2 + i * 0.25), y + h * 0.55, Math.min(w, h) * 0.16, 0, 7); ctx.fill(); } ctx.fillStyle = PAL.safety; ctx.fillRect(x, y + h - 2, w, 2); }
  if (t === 'eta') { ctx.fillStyle = '#4a6a78'; ctx.beginPath(); ctx.arc(x + w * 0.3, y + h * 0.5, w * 0.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x + w * 0.72, y + h * 0.5, w * 0.2, 0, 7); ctx.fill(); }
  if (t === 'torre' || t === 'sigint' || t === 'radar') { ctx.fillStyle = '#2b2e33'; ctx.fillRect(x + w * 0.25, y + h * 0.25, w * 0.5, h * 0.5); if (t === 'sigint') { ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.lineTo(x + w / 2, y - hp); ctx.stroke(); } if (t === 'radar') { ctx.fillStyle = '#9aa0a4'; ctx.fillRect(x + w * 0.1, y + h * 0.1, w * 0.8, h * 0.25); } }
  if (t === 'muro') { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(x + w / 2 - 0.5, y, 1, h); }
  if (t === 'deposito') { ctx.fillStyle = '#4b533e'; for (let i = 0; i < 4; i++) ctx.fillRect(x + 3 + (i % 2) * w / 2, y + 3 + Math.floor(i / 2) * h / 2, w / 2 - 5, h / 2 - 5); }
  if (t === 'escritorio') { ctx.fillStyle = PAL.safety; ctx.fillRect(x + w * 0.2, y + h * 0.3, w * 0.25, h * 0.2); ctx.fillRect(x + w * 0.55, y + h * 0.55, w * 0.25, h * 0.2); }
}

// ---------- Unidades ----------
function sideColor(u) { if (u.side === 0) return '#66734a'; return shade(FACTIONS[u.faction || 'bandos'].color, 0.85); }

function drawVehicle(u) {
  const z = cam.z, [sx, sy] = w2s(u.x, u.y);
  if (sx < -40 || sy < -40 || sx > cv.width + 40 || sy > cv.height + 40) return;
  const ch = CHASSIS[u.bp.chassis];
  let L = ch.len / TILE_M * z, W = ch.wid / TILE_M * z;
  const minL = 11; if (L < minL) { const k = minL / L; L *= k; W *= k; }
  const col = sideColor(u);
  const sel = G.sel && G.sel.includes(u.id);
  ctx.save(); ctx.translate(sx, sy);
  if (sel) { ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, L * 0.75, 0, 7); ctx.stroke(); }
  if (G.direct === u.id) { ctx.strokeStyle = '#ff7a2f'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(0, 0, L * 0.9, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  ctx.rotate(u.ang);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-L / 2 + 2, -W / 2 + 2, L, W);
  if (u.cls === 'perna') drawWalker(u, ch, L, W, col);
  else {
    if (u.cls === 'lagarta') { ctx.fillStyle = '#1e2022'; ctx.fillRect(-L / 2, -W / 2, L, W * 0.24); ctx.fillRect(-L / 2, W / 2 - W * 0.24, L, W * 0.24); ctx.fillStyle = '#3a3d40'; for (let i = 0; i < 6; i++) { ctx.fillRect(-L / 2 + i * L / 6 + 1, -W / 2, 1, W * 0.24); ctx.fillRect(-L / 2 + i * L / 6 + 1, W / 2 - W * 0.24, 1, W * 0.24); } }
    else { ctx.fillStyle = '#141516'; const n = u.bp.chassis === 'hilux' ? 2 : u.bp.chassis === 'mrap' ? 3 : 4; for (let i = 0; i < n; i++) { const wx = -L / 2 + L * (i + 0.5) / n - L * 0.08; ctx.fillRect(wx, -W / 2 - 1, L * 0.16, W * 0.22); ctx.fillRect(wx, W / 2 - W * 0.22 + 1, L * 0.16, W * 0.22); } }
    const hw = u.cls === 'lagarta' ? W * 0.56 : W * 0.8;
    ctx.fillStyle = col; ctx.fillRect(-L / 2 + 1, -hw / 2, L - 2, hw);
    ctx.fillStyle = shade(col.startsWith('#') ? col : '#66734a', 1.15); ctx.beginPath(); ctx.moveTo(L / 2 - 1, -hw / 2); ctx.lineTo(L / 2 + L * 0.06, 0); ctx.lineTo(L / 2 - 1, hw / 2); ctx.fill();
    if (u.bp.chassis === 'hilux') { ctx.fillStyle = shade('#66734a', 0.7); ctx.fillRect(L * 0.05, -hw / 2, L * 0.3, hw); }
    if (u.bp.mods.era) { ctx.fillStyle = '#7d7a55'; for (let i = 0; i < 5; i++) { ctx.fillRect(-L / 2 + 2 + i * L / 5, -hw / 2 - 1, L / 6, 2); ctx.fillRect(-L / 2 + 2 + i * L / 5, hw / 2 - 1, L / 6, 2); } }
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-L / 2 + 1, -hw / 4, L * 0.18, hw / 2); // grade do motor
    // torre
    ctx.save(); ctx.rotate(u.tAng - u.ang);
    const main = u.weapons.find(w => w.slot === 'main' || w.slot === 'dorsal');
    const bl = main ? ({ kord: 0.35, pkt: 0.3, '2a42': 0.55, cn105: 0.85, '2a82': 0.95, howitzer: 1.05, vasilek: 0.4, kornet: 0.3, rockets57: 0.3, tos: 0.5, flame: 0.4, harpoon: 0.45 }[main.id] || 0.5) : 0;
    const tr = u.bp.turret === 'none' ? 0 : W * 0.34;
    ctx.fillStyle = '#202224';
    if (bl) ctx.fillRect(0, -1.2, L * bl, 2.4);
    if (main && (main.id === 'kornet' || main.id === 'rockets57' || main.id === 'tos')) { ctx.fillStyle = shade('#66734a', 0.8); ctx.fillRect(-W * 0.3, -W * 0.25, W * 0.6, W * 0.5); }
    if (tr) { ctx.fillStyle = shade(col.startsWith('#') ? col : '#66734a', 1.05); ctx.beginPath(); ctx.arc(0, 0, tr, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.stroke(); }
    if (u.bp.mods.cage) { ctx.strokeStyle = 'rgba(200,200,190,0.7)'; ctx.lineWidth = 0.8; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(-tr * 1.3, i * tr * 0.5); ctx.lineTo(tr * 1.3, i * tr * 0.5); ctx.stroke(); } ctx.lineWidth = 1; }
    if (u.weapons.some(w => w.slot === 'roof')) { ctx.fillStyle = '#111'; ctx.fillRect(-tr * 0.5, -tr * 0.7, tr * 0.8, 1.5); }
    ctx.restore();
    if (u.side === 0 && z > 14) { ctx.fillStyle = 'rgba(230,230,220,0.85)'; ctx.font = `${Math.max(6, z * 0.32)}px monospace`; ctx.textAlign = 'center'; ctx.fillText(String(u.id % 100).padStart(2, '0'), -L * 0.25, W * 0.15); }
  }
  ctx.restore();
  drawUnitBars(u, sx, sy, L);
  if (u.fire > 0) { ctx.fillStyle = `rgba(255,${100 + Math.random() * 80},30,0.8)`; ctx.beginPath(); ctx.arc(sx + vrnd(-2, 2), sy + vrnd(-2, 2), 3 + Math.random() * 3, 0, 7); ctx.fill(); }
  if (u.silent) { ctx.fillStyle = '#9fd3ff'; ctx.font = '9px sans-serif'; ctx.fillText('SILENT', sx, sy - L * 0.9 - 8); }
}

function drawWalker(u, ch, L, W, col) {
  const legs = ch.legs, ph = u.legPhase || 0, z = cam.z;
  const R = Math.max(L, W) * 0.5;
  ctx.strokeStyle = '#25272a'; ctx.lineWidth = Math.max(2, R * 0.22); ctx.lineCap = 'round';
  const legList = legs === 2 ? [[0, 1], [0, -1]] : [[0.6, 1], [0.6, -1], [-0.6, 1], [-0.6, -1]];
  legList.forEach((l, i) => {
    const swing = Math.sin(ph + i * Math.PI) * R * 0.45 * (u.moving ? 1 : 0.15);
    const hx = l[0] * R * 0.5, hy = l[1] * R * 0.45;
    const fx = hx * 1.6 + swing, fy = l[1] * R * 1.05;
    const kx = (hx + fx) / 2 + (legs === 2 ? -R * 0.35 : 0), ky = (hy + fy) / 2 + l[1] * R * 0.25;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.fillStyle = '#3a3d40'; ctx.fillRect(fx - R * 0.18, fy - R * 0.12, R * 0.36, R * 0.24);
    ctx.fillStyle = '#d99b26'; ctx.beginPath(); ctx.arc(kx, ky, Math.max(1, R * 0.08), 0, 7); ctx.fill();
  });
  ctx.lineCap = 'butt'; ctx.lineWidth = 1;
  ctx.fillStyle = col; ctx.fillRect(-R * 0.55, -R * 0.45, R * 1.1, R * 0.9);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-R * 0.55, -R * 0.12, R * 0.22, R * 0.24);
  ctx.save(); ctx.rotate(u.tAng - u.ang);
  ctx.fillStyle = shade('#66734a', 1.1); ctx.fillRect(-R * 0.3, -R * 0.3, R * 0.65, R * 0.6);
  ctx.fillStyle = '#111'; ctx.fillRect(R * 0.2, -R * 0.08, R * 0.18, R * 0.16);
  for (const w of u.weapons) {
    if (w.slot === 'armL' || w.slot === 'armR') { const s = w.slot === 'armL' ? -1 : 1; ctx.fillStyle = '#2a2c2e'; ctx.fillRect(-R * 0.1, s * R * 0.48 - R * 0.1, R * 0.9, R * 0.2); }
    if (w.slot === 'dorsal') { ctx.fillStyle = '#2a2c2e'; ctx.fillRect(-R * 0.2, -R * 0.12, R * 1.3, R * 0.24); }
  }
  ctx.restore();
}

function drawUnitBars(u, sx, sy, L) {
  const sel = G.sel && G.sel.includes(u.id);
  if (!sel && u.side === 1 && u.hp >= u.maxHp && cam.z < 22) return;
  const bw = Math.max(16, L), y = sy - L * 0.75 - 6;
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(sx - bw / 2, y, bw, 3);
  const f = u.hp / u.maxHp; ctx.fillStyle = f > 0.6 ? '#8fbf6a' : f > 0.3 ? '#d9b23b' : '#d9533b'; ctx.fillRect(sx - bw / 2, y, bw * clamp(f, 0, 1), 3);
  if (u.side === 0 || sel) {
    const pips = [['mob', u.comp.mob], ['eng', u.comp.eng], ['sens', u.comp.sens], ['crew', u.crew / u.maxCrew]];
    pips.forEach((p, i) => { ctx.fillStyle = p[1] <= 0 ? '#d9533b' : p[1] < 0.6 ? '#d9b23b' : '#4c5b40'; ctx.fillRect(sx - bw / 2 + i * 5, y + 4, 4, 2); });
    const fuelF = u.fuel / u.st.fuelL; if (fuelF < 0.25) { ctx.fillStyle = '#ff7a2f'; ctx.fillRect(sx + bw / 2 - 4, y + 4, 4, 2); }
  }
}

function drawInfantry(u) {
  const [sx, sy] = w2s(u.x, u.y);
  if (sx < -30 || sy < -30 || sx > cv.width + 30 || sy > cv.height + 30) return;
  const z = cam.z, col = u.side === 0 ? (u.exo ? '#8a8f6a' : '#7d8a5a') : shade(FACTIONS[u.faction || 'bandos'].color, 1.05);
  const n = u.men, r = Math.max(1.4, z * 0.09) * (u.exo ? 1.6 : 1);
  const sel = G.sel && G.sel.includes(u.id);
  if (sel) { ctx.strokeStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(sx, sy, z * 0.65, 0, 7); ctx.stroke(); }
  const ca = Math.cos(u.ang), sa = Math.sin(u.ang);
  for (let i = 0; i < n; i++) {
    const row = Math.floor((i + 1) / 2), side = i % 2 ? 1 : -1;
    const lx = -row * 0.28 * z * 0.6, ly = (i === 0 ? 0 : side) * row * 0.22 * z * 0.6;
    const px = sx + lx * ca - ly * sa, py = sy + lx * sa + ly * ca;
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(px + 1, py + 1, r, 0, 7); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
  }
  if (u.flashT > 1.0) { ctx.fillStyle = 'rgba(255,220,120,0.9)'; ctx.beginPath(); ctx.arc(sx + ca * r * 2, sy + sa * r * 2, r * 0.9, 0, 7); ctx.fill(); }
  if (sel || u.side === 0) {
    const bw = Math.max(14, z * 0.9), y = sy - z * 0.6 - 4;
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(sx - bw / 2, y, bw, 3);
    ctx.fillStyle = '#8fbf6a'; ctx.fillRect(sx - bw / 2, y, bw * u.men / u.maxMen, 3);
    ctx.fillStyle = u.supp > 65 ? '#d9533b' : u.morale < 25 ? '#d9b23b' : '#4f7a8c'; ctx.fillRect(sx - bw / 2, y + 4, bw * clamp(u.morale / 100, 0, 1), 2);
  }
}

// ---------- Frame ----------
function render(dt) {
  if (!G) return;
  if (G.terrainDirty || terrSeason !== seasonIdx()) {
    if (GLR) glTerrainUpdate();
    const k = terrainKey(); if (k !== miniKey) { buildMiniTerrain(); miniKey = k; }
    G.terrainDirty = false; terrSeason = seasonIdx();
  }
  const z = cam.z, W = cv.width, H = cv.height;
  if (GLR) {
    ctx.clearRect(0, 0, W, H);
    const L = GLR.under;
    glBegin(L); L.gl.clearColor(0.039, 0.047, 0.063, 1); L.gl.clear(L.gl.COLOR_BUFFER_BIT);
    if (!L.terrReady) glTerrainUpdate();
    glTerrainDraw();
    glBegin(GLR.over);
  } else {
    ctx.fillStyle = '#0a0c10'; ctx.fillRect(0, 0, W, H);
    if (!miniTerr) buildMiniTerrain();
    const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y)), x1 = Math.min(MAP_W, x0 + Math.ceil(W / z) + 1), y1 = Math.min(MAP_H, y0 + Math.ceil(H / z) + 1);
    const [dx, dy] = w2s(x0, y0); ctx.imageSmoothingEnabled = false; ctx.drawImage(miniTerr, x0, y0, x1 - x0, y1 - y0, dx, dy, (x1 - x0) * z, (y1 - y0) * z);
  }
  ctx.imageSmoothingEnabled = true;
  // vias: vetoriais, desenhadas ao vivo (o mapa inteiro não cabe num cache)
  drawRoadRaster();
  if (G.streets) { ctx.save(); ctx.setTransform(z / TP, 0, 0, z / TP, -cam.x * z, -cam.y * z); drawStreetsTerrain(ctx, seasonIdx() === 3); ctx.restore(); }
  drawVillages();
  const sx0 = Math.max(0, cam.x), sy0 = Math.max(0, cam.y);
  const sw = Math.min(MAP_W - sx0, W / z), sh = Math.min(MAP_H - sy0, H / z);

  const night = nightLevel() > 0.4;
  // overlays de terreno
  if (G.overlay) { UI._ovA = Math.min(1, (UI._ovA || 0) + dt * 3); ctx.save(); ctx.globalAlpha = UI._ovA;
    if (G.overlay === 'heat') drawHeatOverlay();
    if (G.overlay === 'supply') drawSupplyOverlay();
    if (G.overlay === 'log') drawLogOverlay();
    if (G.overlay === 'sat') drawNeedsOverlay();
    ctx.restore();
  } else UI._ovA = 0;
  drawCoverageOverlay();
  // destroços
  for (const w of G.wrecks) {
    const [x, y] = w2s(w.x, w.y);
    const L = Math.max(10, w.len / TILE_M * z), Wd = Math.max(6, w.wid / TILE_M * z);
    ctx.save(); ctx.translate(x, y); ctx.rotate(w.ang); ctx.fillStyle = '#1b1a19'; ctx.fillRect(-L / 2, -Wd / 2, L, Wd); ctx.fillStyle = '#3a2a22'; ctx.fillRect(-L / 4, -Wd / 4, L / 2, Wd / 2); ctx.restore();
    if (w.t < w.burn && Math.random() < 0.3) particles.push({ x: w.x + vrnd(-0.2, 0.2), y: w.y, vx: 0.15, vy: -0.4, t: 0, life: 3, r: 0.25, c: 30 });
  }
  drawZones(); drawDistricts();
  drawNets(G.overlay);
  drawRail();
  // edifícios (ordem por y para sobreposição)
  const bs = G.buildings.slice().sort((a, b) => (a.y + a.h) - (b.y + b.h));
  for (const b of bs) drawBuilding(b, night);
  drawPlans();
  drawWar();
  // fumaça
  if (GLR) for (const s of G.smokes) glDisc(GLR.over, s.x, s.y, s.r, 0.745, 0.765, 0.776, 0.75 * (1 - s.t / s.life));
  else for (const s of G.smokes) { const [x, y] = w2s(s.x, s.y); const a = 0.75 * (1 - s.t / s.life); const g = ctx.createRadialGradient(x, y, 0, x, y, s.r * z); g.addColorStop(0, `rgba(190,195,198,${a})`); g.addColorStop(1, 'rgba(190,195,198,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s.r * z, 0, 7); ctx.fill(); }
  // unidades
  for (const u of G.units) {
    if (!u.alive) continue;
    if (u.side !== mySide() && !seenByMe(u)) continue;
    if (u.kind === 'veh') drawVehicle(u); else if (u.kind === 'inf') drawInfantry(u);
  }
  drawAgents();
  drawServices();
  drawLinks();
  if (G.overlay === 'bus' || UI.placing === 'line') drawLinesOverlay();
  drawTrucks();
  drawBuses();
  drawTrains();
  drawCaravans();
  // projéteis
  for (const m of G.missiles) { const [x, y] = w2s(m.x, m.y); ctx.fillStyle = '#fff1b0'; ctx.beginPath(); ctx.arc(x, y, 2, 0, 7); ctx.fill(); particles.push({ x: m.x, y: m.y, vx: 0, vy: 0, t: 0, life: 0.8, r: 0.12, c: 200 }); }
  for (const s of G.shells) { if (s.t < 0) continue; const k = s.t / s.flight; const wx = s.x0 + (s.tx - s.x0) * k, wy = s.y0 + (s.ty - s.y0) * k - Math.sin(k * Math.PI) * (s.rocket ? 0.6 : 3); if (G.visible[idx(clamp(Math.floor(wx), 0, MAP_W - 1), clamp(Math.floor(s.ty), 0, MAP_H - 1))] || s.side === 0) { const [x, y] = w2s(wx, wy); ctx.fillStyle = '#ffe6a0'; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); } }
  for (const d of G.drones) { const k = idx(clamp(Math.floor(d.x), 0, MAP_W - 1), clamp(Math.floor(d.y), 0, MAP_H - 1)); if (!G.visible[k] && d.side === 1) continue; const [x, y] = w2s(d.x, d.y); ctx.strokeStyle = d.side === 0 ? '#c7e08a' : '#ffb070'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke(); ctx.lineWidth = 1; }
  // partículas (chaminés, fumaça de destroços)
  updateParticles(dt);
  if (GLR) for (const p of particles) { const a = (1 - p.t / p.life) * (p.c > 100 ? 0.6 : 0.45), r = p.r * (1 + p.t / p.life); if (p.c > 100) glDisc(GLR.over, p.x, p.y, r, 0.94, 0.9, 0.78, a); else glDisc(GLR.over, p.x, p.y, r, (p.c + 40) / 255, (p.c + 42) / 255, (p.c + 45) / 255, a); }
  else for (const p of particles) { const [x, y] = w2s(p.x, p.y); const a = (1 - p.t / p.life) * (p.c > 100 ? 0.6 : 0.45); ctx.fillStyle = p.c > 100 ? `rgba(240,230,200,${a})` : `rgba(${p.c + 40},${p.c + 42},${p.c + 45},${a})`; ctx.beginPath(); ctx.arc(x, y, p.r * z * (1 + p.t / p.life), 0, 7); ctx.fill(); }
  // efeitos
  for (const f of G.fx) {
    const k = f.t / f.life;
    if (f.type === 'tracer') { const [a, b] = w2s(f.x1, f.y1), [c, d] = w2s(f.x2, f.y2); ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(a + (c - a) * k * 0.6, b + (d - b) * k * 0.6); ctx.lineTo(c, d); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 1; }
    else if (f.type === 'boom' && GLR) { const c = hexRGB(f.color); glDisc(GLR.over, f.x, f.y, f.r * (0.4 + k), c[0], c[1], c[2], (1 - k) * 0.95, true); if (f.t < 0.05) for (let i = 0; i < 4; i++) particles.push({ x: f.x + vrnd(-f.r, f.r) * 0.5, y: f.y + vrnd(-f.r, f.r) * 0.5, vx: vrnd(-0.2, 0.2), vy: -0.3, t: 0, life: 2.5, r: f.r * 0.4, c: 40 }); if (f.t < 0.05) for (let i = 0; i < 10; i++) { const a = Math.random() * 6.283, sp = 1 + Math.random() * 2.5; particles.push({ x: f.x, y: f.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.5 + Math.random() * 0.5, r: 0.09, c: 210, frag: true }); } }
    else if (f.type === 'boom') { const [x, y] = w2s(f.x, f.y); const r = f.r * z * (0.4 + k); const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,240,200,${1 - k})`); g.addColorStop(0.4, hexA(f.color, (1 - k) * 0.9)); g.addColorStop(1, 'rgba(60,50,40,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); if (f.t < 0.05) for (let i = 0; i < 4; i++) particles.push({ x: f.x + vrnd(-f.r, f.r) * 0.5, y: f.y + vrnd(-f.r, f.r) * 0.5, vx: vrnd(-0.2, 0.2), vy: -0.3, t: 0, life: 2.5, r: f.r * 0.4, c: 40 }); if (f.t < 0.05) for (let i = 0; i < 10; i++) { const a = Math.random() * 6.283, sp = 1 + Math.random() * 2.5; particles.push({ x: f.x, y: f.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.5 + Math.random() * 0.5, r: 0.09, c: 210, frag: true }); } }
    else if (f.type === 'nuke') { const [x, y] = w2s(f.x, f.y); const R = f.r * z * (0.25 + k * 1.1); ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffb070'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(255,220,170,0.5)'; ctx.beginPath(); ctx.arc(x, y, R * 0.4, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(90,80,70,0.55)'; const cw = R * 0.5; ctx.fillRect(x - cw * 0.18, y - R * 0.9, cw * 0.36, R * 0.9); ctx.beginPath(); ctx.ellipse(x, y - R * 0.9, cw * 0.55, R * 0.22, 0, 0, 7); ctx.fill(); ctx.restore(); if (f.t < 0.05) for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283, sp = 1 + Math.random() * 4; particles.push({ x: f.x + Math.cos(a) * f.r * 0.2 * Math.random(), y: f.y + Math.sin(a) * f.r * 0.2 * Math.random(), vx: Math.cos(a) * sp * 0.4, vy: -2 - Math.random() * 3, t: 0, life: 3 + Math.random() * 3, r: 0.5 + Math.random() * 0.8, c: 60 }); } }
    else if (f.type === 'text') { const [x, y] = w2s(f.x, f.y); ctx.globalAlpha = 1 - k; ctx.fillStyle = f.color; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.fillText(f.txt, x, y - k * 18); ctx.globalAlpha = 1; }
    else if (f.type === 'spark') { const [x, y] = w2s(f.x, f.y); ctx.fillStyle = `rgba(255,255,220,${1 - k})`; for (let i = 0; i < 5; i++) ctx.fillRect(x + vrnd(-6, 6), y + vrnd(-6, 6), 2, 2); }
  }
  // fog of war
  if (fogDirty || (GLR && !GLR.over.tex.fog)) { updateFog(); fogDirty = false; }
  if (GLR && !GLR.under.terrReady) glTerrainUpdate();
  const nl = nightLevel();
  if (GLR) {
    const L = GLR.over; glFlush(L);
    glQuad(L, 'fog', 1, 0, 0, MAP_W, MAP_H);
    if (nl > 0) {
      glQuad(L, null, 2, cam.x, cam.y, W / z, H / z, [6 / 255, 10 / 255, 22 / 255, 0.5 * nl]);
      if (!G.blackout) for (const b of G.buildings) {
        if (!b.built || !(G.power.ratio > 0.4 || B[b.type].gen)) continue; const d = B[b.type]; if (d.road || d.wall && !d.tower || d.teeth) continue;
        glDisc(L, b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) * 0.9 + (d.tower ? 4 : 0), 1, 0.478, 0.184, 0.22 * nl);
      }
      for (const f of G.fx) if (f.type === 'boom') glDisc(L, f.x, f.y, f.r * 3, 1, 0.667, 0.314, 0.5 * (1 - f.t / f.life));
      if (!G.blackout && G.power.ratio > 0.4) { const vx0 = cam.x - 2, vy0 = cam.y - 2, vx1 = cam.x + W / z + 2, vy1 = cam.y + H / z + 2; for (const [lx, ly] of STREET_LAMPS) if (lx > vx0 && lx < vx1 && ly > vy0 && ly < vy1) { const ph = ((Math.floor(lx) * 7 + Math.floor(ly) * 13) % 10) / 10, on = clamp((nl * 1.4 - ph) * 3, 0, 1); glDisc(L, lx, ly, 1.7, 1, 0.82, 0.5, 0.2 * nl * on); } }
      for (const b of G.buildings) if (b.fire) glDisc(L, bcx(b), bcy(b), 2.5 + b.fire * 3, 1, 0.55, 0.2, 0.35 * b.fire);
      glFlush(L, true);
    }
  } else {
  ctx.imageSmoothingEnabled = true;
  const [fx, fy] = w2s(0, 0); ctx.drawImage(fogCv, fx, fy, MAP_W * z, MAP_H * z);
  }
  if (nl > 0 && !GLR) {
    ctx.fillStyle = `rgba(6,10,22,${0.5 * nl})`; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    if (!G.blackout) for (const b of G.buildings) {
      if (!b.built || !(G.power.ratio > 0.4 || B[b.type].gen)) continue; const d = B[b.type]; if (d.road || d.wall && !d.tower || d.teeth) continue;
      const [x, y] = w2s(b.x + b.w / 2, b.y + b.h / 2); if (x < -100 || y < -100 || x > W + 100 || y > H + 100) continue;
      const r = (Math.max(b.w, b.h) * 0.9 + (d.tower ? 4 : 0)) * z;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,122,47,${0.22 * nl})`); g.addColorStop(1, 'rgba(255,122,47,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    for (const f of G.fx) if (f.type === 'boom') { const [x, y] = w2s(f.x, f.y); const r = f.r * z * 3; const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,170,80,${0.5 * (1 - f.t / f.life)})`); g.addColorStop(1, 'rgba(255,170,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  }
  if (nl > 0) { // twilight tint, stars and moon in the top band
    const tw = 1 - Math.abs(nl - 0.5) * 2;
    if (tw > 0) { ctx.fillStyle = `rgba(255,130,60,${0.12 * tw})`; ctx.fillRect(0, 0, W, H); }
    ctx.fillStyle = `rgba(220,230,255,${0.75 * nl})`;
    for (const s of STARS56) { const sx = s[0] * W, sy = s[1] * H * 0.35; ctx.globalAlpha = nl * (1 - sy / (H * 0.4)); ctx.fillRect(sx, sy, s[2], s[2]); }
    ctx.globalAlpha = nl;
    ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.arc(W - 84, 58, 15, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(6,10,22,0.85)'; ctx.beginPath(); ctx.arc(W - 76, 52, 13, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  const ctx0 = ctx;
  if (GLR && hudCtx) { ctx = hudCtx; ctx.clearRect(0, 0, W, H); }
  try {
    drawWeather(dt);
    if (!UI.placing && UI.mouseTile && !UI.modal) { const hb = buildingAt(UI.mouseTile[0], UI.mouseTile[1]); if (hb && hb.id !== (G.selB && G.selB.id)) { const [hx, hy] = w2s(hb.x, hb.y); ctx.strokeStyle = 'rgba(255,210,122,0.65)'; ctx.lineWidth = 1.5; ctx.strokeRect(hx - 2, hy - 2, hb.w * z + 4, hb.h * z + 4); ctx.lineWidth = 1; } }
    drawPlacementGhost();
    drawSelectionBox();
    if (G.selB && B[G.selB.type].radius) { const sb = G.selB, [sx2, sy2] = w2s(bcx(sb), bcy(sb)); ctx.strokeStyle = 'rgba(255,210,122,0.8)'; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.arc(sx2, sy2, B[sb.type].radius * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ffd27a'; ctx.font = '11px sans-serif'; ctx.fillText(`${B[sb.type].radius * TILE_M} m`, sx2 + 6, sy2 - B[sb.type].radius * z - 6); }
    if (G.direct) drawDirectHUD();
    drawOrdersPreview();
    if (GLR && hudCtx && typeof drawPost === 'function') drawPost(W, H);
  } finally { ctx = ctx0; }
}
let fogDirty = true;
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }

function updateParticles(dt) {
  partT -= dt;
  if (partT <= 0) {
    partT = 0.25;
    for (const b of G.buildings) if (b.built && B[b.type].smoke && b.eff > 0.15 && particles.length < 400) {
      const cx = b.type === 'termeletrica' ? b.x + b.w * 0.86 : b.x + b.w * 0.8;
      particles.push({ x: cx, y: b.y + b.h * 0.2 - B[b.type].height * 0.22, vx: 0.25 + vrnd(0, 0.1), vy: -0.35, t: 0, life: 5, r: 0.35, c: b.type === 'altoForno' ? 25 : 70 });
    }
  }
  for (const p of particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.frag) { p.vx *= Math.max(0, 1 - 1.6 * dt); p.vy *= Math.max(0, 1 - 1.6 * dt); } }
  for (let i = particles.length - 1; i >= 0; i--) if (particles[i].t > particles[i].life) particles.splice(i, 1);
}

function drawWeather(dt) {
  const winter = seasonIdx() === 3;
  if (!G.rain && !winter) { // clear-day ambience: birds crossing the top of the view
    if (nightLevel() < 0.3) {
      ctx.strokeStyle = 'rgba(30,34,38,0.55)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const bx = ((G.time * 900 + i * 310) % (cv.width + 160)) - 80;
        const by = 46 + i * 26 + Math.sin(G.time * 40 + i * 2) * 7;
        const flap = Math.sin(performance.now() / 140 + i) * 4;
        ctx.beginPath(); ctx.moveTo(bx - 7, by + flap); ctx.lineTo(bx, by); ctx.lineTo(bx + 7, by + flap); ctx.stroke();
      }
    }
    weather.length = 0; return;
  }
  const n = winter ? 160 : 220;
  while (weather.length < n) weather.push({ x: Math.random() * cv.width, y: Math.random() * cv.height, s: vrnd(0.5, 1.5) });
  ctx.strokeStyle = winter ? 'rgba(240,245,250,0.7)' : 'rgba(170,190,210,0.35)';
  ctx.fillStyle = 'rgba(240,245,250,0.75)';
  for (const p of weather) {
    if (winter) { p.y += 40 * p.s * dt; p.x += 15 * dt; ctx.fillRect(p.x, p.y, 1.6 * p.s, 1.6 * p.s); }
    else { p.y += 600 * p.s * dt; p.x += 90 * dt; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3, p.y - 10 * p.s); ctx.stroke(); }
    if (p.y > cv.height) { p.y = -5; p.x = Math.random() * cv.width; } if (p.x > cv.width) p.x = 0;
  }
}

function drawHeatOverlay() {
  const z = cam.z;
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built) continue;

    if (d.housing) { const [x, y] = w2s(b.x, b.y); ctx.fillStyle = b.heated ? 'rgba(255,150,60,0.35)' : 'rgba(80,160,255,0.45)'; ctx.fillRect(x, y, b.w * z, b.h * z); }
  }
}
function drawSupplyOverlay() {
  const z = cam.z;
  for (const b of G.buildings) { const d = B[b.type]; if (!b.built || !d.supply) continue; const [x, y] = w2s(b.x + b.w / 2, b.y + b.h / 2); ctx.fillStyle = 'rgba(143,191,106,0.12)'; ctx.beginPath(); ctx.arc(x, y, d.supply * z, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(143,191,106,0.6)'; ctx.stroke(); }
  for (const b of G.buildings) if (b.built && B[b.type].sigint) { const [x, y] = w2s(b.x + 0.5, b.y + 0.5); ctx.strokeStyle = 'rgba(159,211,255,0.4)'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(x, y, 30 * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
}

function drawTrucks() {
  const z = cam.z;
  const L = Math.max(7, z * 0.75), W = Math.max(4, z * 0.32);
  for (const t of G.trucks) {
    const [x, y] = w2s(t.x, t.y);
    if (x < -20 || y < -20 || x > cv.width + 20 || y > cv.height + 20) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t.ang);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-L / 2 + 1, -W / 2 + 1, L, W);
    ctx.fillStyle = TRUCKS[t.type].color; ctx.fillRect(-L / 2, -W / 2, L * 0.7, W);
    ctx.fillStyle = '#3a3d40'; ctx.fillRect(L * 0.22, -W / 2, L * 0.28, W);
    if (t.cargo > 0) { ctx.fillStyle = cargoColor(t.ck); ctx.fillRect(-L / 2 + 1, -W / 2 + 1, L * 0.62, W - 2); }
    if (t.stalled) { ctx.fillStyle = '#d9533b'; ctx.fillRect(-1, -W, 2, 2); }
    ctx.restore();
    if (isNight()) { ctx.fillStyle = 'rgba(255,230,160,0.5)'; ctx.beginPath(); ctx.arc(x + Math.cos(t.ang) * L * 0.6, y + Math.sin(t.ang) * L * 0.6, 2, 0, 7); ctx.fill(); }
  }
}
function cargoColor(k) { return ({ coal: '#1b1b1c', iron: '#8a5a44', concrete: '#a9aaa8', fertilizer: '#c9c39a', crude: '#2a2420', diesel: '#c9a04a', nafta: '#7aa0b0', food: '#c8a85a', steel: '#8d959b', rha: '#6f7a80', ammo: '#6f7d4f', explosives: '#a0522d', electronics: '#4f7a8c', medicine: '#e8e8e0', ligas: '#9a8fb0', narcotics: '#d0d0d0' })[k] || '#999'; }
function drawLinks() {
  const off = (performance.now() / 120) % 8;
  for (const l of G.links) {
    const a = bById(l.a), b = bById(l.b); if (!a || !b) continue;
    const [x1, y1] = w2s(bcx(a), bcy(a)), [x2, y2] = w2s(bcx(b), bcy(b));
    ctx.strokeStyle = cargoClass(l.k) === 'liq' ? '#8a9096' : '#4a4d50'; ctx.lineWidth = Math.max(2, cam.z * 0.18);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    if (l.flow > 0.1) { ctx.strokeStyle = cargoColor(l.k); ctx.lineWidth = Math.max(1, cam.z * 0.08); ctx.setLineDash([3, 5]); ctx.lineDashOffset = -off; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); }
    ctx.lineWidth = 1;
  }
  if (UI.linkFrom) { const a = bById(UI.linkFrom); if (a && UI.mouseTile) { const [x1, y1] = w2s(bcx(a), bcy(a)); const [x2, y2] = w2s(UI.mouseTile[0] + 0.5, UI.mouseTile[1] + 0.5); const len = dist(bcx(a), bcy(a), UI.mouseTile[0] + 0.5, UI.mouseTile[1] + 0.5); ctx.strokeStyle = len > LINK_MAX ? '#d9533b' : '#ffd27a'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]); } }
}
function drawLogOverlay() {
  const z = cam.z;
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    if (b.type === 'escritorio') { const [x, y] = w2s(bcx(b), bcy(b)); ctx.strokeStyle = 'rgba(143,191,106,0.55)'; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.arc(x, y, d.radius * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    if (d.dispatch) { const [x, y] = w2s(bcx(b), bcy(b)); ctx.fillStyle = 'rgba(217,155,38,0.07)'; ctx.beginPath(); ctx.arc(x, y, d.radius * z, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(217,155,38,0.6)'; ctx.stroke(); }
    if (needsLogistics(b) && accessTile(b) < 0) { const [x, y] = w2s(b.x, b.y); ctx.strokeStyle = '#d9533b'; ctx.lineWidth = 2; ctx.strokeRect(x, y, b.w * z, b.h * z); ctx.lineWidth = 1; }
    else if (needsLogistics(b)) { const a = accessTile(b); const [x, y] = w2s(a % MAP_W, (a / MAP_W) | 0); ctx.strokeStyle = 'rgba(143,191,106,0.8)'; ctx.strokeRect(x + 1, y + 1, z - 2, z - 2); }
  }
  for (const [ex, ey] of dangerList) { const [x, y] = w2s(ex, ey); ctx.fillStyle = 'rgba(217,83,59,0.10)'; ctx.beginPath(); ctx.arc(x, y, 9 * z, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(217,83,59,0.5)'; ctx.stroke(); }
  for (const t of G.trucks) if (t.st === 'go' && t.path) {
    ctx.strokeStyle = t.cargo > 0 ? 'rgba(255,210,122,0.35)' : 'rgba(159,211,255,0.25)'; ctx.beginPath();
    let [x, y] = w2s(t.x, t.y); ctx.moveTo(x, y);
    for (let i = t.pi; i < t.path.length; i += 2) { const k = t.path[i]; [x, y] = w2s(k % MAP_W + 0.5, ((k / MAP_W) | 0) + 0.5); ctx.lineTo(x, y); }
    ctx.stroke();
  }
}

function drawPlacementGhost() {
  if (!UI.placing || UI.mouseTile == null) return;
  if (drawCityGhost()) return;
  const z = cam.z, [mx, my] = UI.mouseTile;
  if (UI.placing === 'rail') {
    for (const [tx, ty] of (UI.dragLine || [[mx, my]])) { if (!inb(tx, ty)) continue; const k = idx(tx, ty); const ok = !G.rail[k] && railTileOk(k); const [x, y] = w2s(tx, ty); ctx.fillStyle = ok ? (G.terrain[k] === T.WATER ? 'rgba(217,155,38,0.5)' : 'rgba(154,160,164,0.5)') : 'rgba(217,83,59,0.4)'; ctx.fillRect(x, y, z, z); }
    return;
  }
  if (UI.placing.startsWith('net:')) {
    const n = UI.placing.slice(4);
    for (const [tx, ty] of (UI.dragLine || [[mx, my]])) { if (!inb(tx, ty)) continue; const k = idx(tx, ty); const ok = !G.nets[n][k] && netTileOk(n, k); const [x, y] = w2s(tx, ty); ctx.fillStyle = ok ? hexA(NETWORKS[n].color, 0.45) : 'rgba(217,83,59,0.4)'; ctx.fillRect(x, y, z, z); }
    return;
  }
  if (UI.placing === 'clear' || UI.placing === 'demolish' || UI.placing === 'link' || UI.placing === 'railline') {
    const [x, y] = w2s(mx, my); ctx.strokeStyle = UI.placing === 'demolish' ? '#d9533b' : '#d99b26'; ctx.lineWidth = 2; ctx.strokeRect(x, y, z, z); ctx.lineWidth = 1; return;
  }
  const d = B[UI.placing];
  const tiles = UI.dragLine || [[mx, my]];
  for (const [tx, ty] of tiles) {
    const ok = canPlace(UI.placing, tx, ty).ok;
    const [x, y] = w2s(tx, ty);
    ctx.fillStyle = ok ? 'rgba(143,191,106,0.35)' : 'rgba(217,83,59,0.4)'; ctx.fillRect(x, y, d.w * z, d.h * z);
    ctx.strokeStyle = ok ? '#8fbf6a' : '#d9533b'; ctx.strokeRect(x, y, d.w * z, d.h * z);
  }
  const [x, y] = w2s(mx + d.w / 2, my + d.h / 2);
  if (d.heatRadius) { ctx.strokeStyle = 'rgba(255,122,47,0.7)'; ctx.beginPath(); ctx.arc(x, y, d.heatRadius * z, 0, 7); ctx.stroke(); }
  if (d.supply) { ctx.strokeStyle = 'rgba(143,191,106,0.7)'; ctx.beginPath(); ctx.arc(x, y, d.supply * z, 0, 7); ctx.stroke(); }
  if (d.tower) { ctx.strokeStyle = 'rgba(255,210,122,0.5)'; ctx.beginPath(); ctx.arc(x, y, mToTiles(1200) * z, 0, 7); ctx.stroke(); }
  if (!d.road) {
    const cp = canPlace(UI.placing, mx, my);
    ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(cp.ok ? (d.deposit !== undefined ? `Jazida: ${(cp.deposit * 100).toFixed(0)}%` : '') : cp.why, x + d.w * z / 2 + 6, y);
  }
}

function drawSelectionBox() {
  if (!UI.boxStart || !UI.boxEnd) return;
  const [a, b] = UI.boxStart, [c, d] = UI.boxEnd;
  ctx.strokeStyle = '#ffd27a'; ctx.fillStyle = 'rgba(255,210,122,0.08)';
  ctx.fillRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b)); ctx.strokeRect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b));
}

function drawOrdersPreview() {
  if (!G.sel || !G.sel.length) return;
  ctx.setLineDash([2, 4]);
  for (const id of G.sel) {
    const u = uById(id); if (!u || !u.path || u.pathI >= u.path.length) continue;
    ctx.strokeStyle = u.order && u.order.type === 'attack' ? 'rgba(217,83,59,0.6)' : 'rgba(255,210,122,0.45)';
    ctx.beginPath(); let [x, y] = w2s(u.x, u.y); ctx.moveTo(x, y);
    for (let i = u.pathI; i < u.path.length; i += 2) { [x, y] = w2s(u.path[i][0], u.path[i][1]); ctx.lineTo(x, y); }
    const last = u.path[u.path.length - 1]; [x, y] = w2s(last[0], last[1]); ctx.lineTo(x, y); ctx.stroke();
  }
  ctx.setLineDash([]);
  if (G.sel.length === 1) {
    const u = uById(G.sel[0]);
    if (u && u.kind === 'veh') {
      const [x, y] = w2s(u.x, u.y);
      ctx.strokeStyle = 'rgba(159,211,255,0.25)'; ctx.beginPath(); ctx.arc(x, y, (u._sight || 10) * cam.z, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,122,47,0.3)'; ctx.beginPath(); ctx.arc(x, y, unitMaxRange(u) * cam.z, 0, 7); ctx.stroke();
      if (u.jamOn) { ctx.strokeStyle = 'rgba(159,211,255,0.6)'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(x, y, JAM_RADIUS * cam.z, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    }
  }
}

function drawDirectHUD() {
  const u = uById(G.direct); if (!u) { G.direct = null; return; }
  const W = cv.width, H = cv.height;
  cam.x += ((u.x - W / cam.z / 2) - cam.x) * 0.15; cam.y += ((u.y - H / cam.z / 2) - cam.y) * 0.15;
  const thermal = u.st.thermal && nightLevel() > 0.3 && u.battery > 0;
  if (thermal) { ctx.fillStyle = 'rgba(160,200,170,0.10)'; ctx.fillRect(0, 0, W, H); }
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const [mx, my] = w2s(G.aimX, G.aimY);
  const [ux, uy] = w2s(u.x, u.y);
  ctx.strokeStyle = thermal ? '#e8f5e0' : '#ff7a2f'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(mx, my, 14, 0, 7); ctx.moveTo(mx - 24, my); ctx.lineTo(mx - 8, my); ctx.moveTo(mx + 8, my); ctx.lineTo(mx + 24, my); ctx.moveTo(mx, my - 24); ctx.lineTo(mx, my - 8); ctx.moveTo(mx, my + 8); ctx.lineTo(mx, my + 24); ctx.stroke();
  ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.moveTo(ux, uy); ctx.lineTo(ux + Math.cos(u.tAng) * 400, uy + Math.sin(u.tAng) * 400); ctx.stroke(); ctx.setLineDash([]);
  const dm = dist(u.x, u.y, G.aimX, G.aimY) * TILE_M / RANGE_SCALE;
  ctx.fillStyle = '#ffd27a'; ctx.font = '12px monospace'; ctx.textAlign = 'left';
  ctx.fillText(`TELÊMETRO ${dm.toFixed(0)} m`, mx + 20, my - 18);
  // painel inferior
  const px = 20, py = H - 150;
  ctx.fillStyle = 'rgba(15,18,22,0.85)'; ctx.fillRect(px, py, 380, 130); ctx.strokeStyle = '#5a6065'; ctx.strokeRect(px, py, 380, 130);
  ctx.fillStyle = '#d99b26'; ctx.font = 'bold 13px monospace'; ctx.fillText('COMANDO DIRETO — ' + u.name, px + 10, py + 18);
  ctx.font = '11px monospace'; ctx.fillStyle = '#cfd6dc';
  ctx.fillText(`Combustível ${u.fuel.toFixed(0)}/${u.st.fuelL} L · Bateria ${u.battery.toFixed(1)} kWh · Tripulação ${u.crew}/${u.maxCrew}`, px + 10, py + 36);
  ctx.fillText(`Mobilidade ${(u.comp.mob * 100).toFixed(0)}% · Motor ${(u.comp.eng * 100).toFixed(0)}% · Óptica ${(u.comp.sens * 100).toFixed(0)}% · ERA ${u.era} · APS ${u.aps} · Fumaça ${u.smoke}`, px + 10, py + 52);
  u.weapons.forEach((w, i) => {
    const wd = WEAPONS[w.id]; const y = py + 70 + i * 16;
    ctx.fillStyle = w.dis > 0 ? '#d9533b' : '#cfd6dc';
    ctx.fillText(`${SLOT_NAME[w.slot].slice(0, 10).padEnd(10)} ${wd.name.slice(0, 26).padEnd(26)} ${(wd.ammo[w.sel].name || w.sel).padEnd(10)} ${w.ammo}`, px + 10, y);
    ctx.fillStyle = '#333'; ctx.fillRect(px + 330, y - 8, 40, 6); ctx.fillStyle = w.cd <= 0 ? '#8fbf6a' : '#d99b26'; ctx.fillRect(px + 330, y - 8, 40 * (1 - clamp(w.cd / wd.rof, 0, 1)), 6);
  });
}

// ---------- Minimapa ----------
const STARS56 = Array.from({ length: 90 }, (_, i) => [(Math.sin(i * 127.1) * 43758.5 % 1 + 1) % 1, (Math.sin(i * 311.7) * 12543.8 % 1 + 1) % 1, i % 3 === 0 ? 2 : 1]);
let miniT = 0;
function renderMini(dt) {
  miniT -= dt; if (miniT > 0) return; miniT = 0.4;
  const c = miniCtx, w = miniCv.width, h = miniCv.height, sx = w / MAP_W, sy = h / MAP_H;
  if (miniTerr) c.drawImage(miniTerr, 0, 0, w, h);
  for (const b of G.buses) { c.fillStyle = '#9fd3ff'; c.fillRect(b.x * sx - 0.5, b.y * sy - 0.5, 1.5, 1.5); }
  for (const t of G.trucks) { c.fillStyle = '#ffd27a'; c.fillRect(t.x * sx - 0.5, t.y * sy - 0.5, 1.5, 1.5); }
  for (const b of G.buildings) { if (B[b.type].road) continue; c.fillStyle = b.type === 'prefeitura' ? '#d99b26' : '#b8b3a6'; c.fillRect(b.x * sx, b.y * sy, Math.max(1.5, b.w * sx), Math.max(1.5, b.h * sy)); }
  for (const u of G.units) { if (!u.alive || (u.side !== mySide() && !seenByMe(u))) continue; c.fillStyle = u.side === mySide() ? '#9fe07a' : '#ff4a3a'; c.fillRect(u.x * sx - 1, u.y * sy - 1, 3, 3); }
  for (const inc of G.incidents || []) { const b = bById(inc.bid); if (!b) continue; c.fillStyle = '#ff8c1a'; c.beginPath(); c.arc(bcx(b) * sx, bcy(b) * sy, 3, 0, 7); c.fill(); }
  c.globalAlpha = 0.85; c.drawImage(fogCv, 0, 0, w, h); c.globalAlpha = 1;
  c.strokeStyle = '#ffd27a'; c.strokeRect(cam.x * sx, cam.y * sy, cv.width / cam.z * sx, cv.height / cam.z * sy);
  for (const r of G.raids) if (r.warned && !r.spawned) { c.fillStyle = '#ff4a3a'; const p = { N: [w / 2, 4], S: [w / 2, h - 4], W: [4, h / 2], E: [w - 4, h / 2] }[r.edge]; c.beginPath(); c.arc(p[0], p[1], 4, 0, 7); c.fill(); }
}
