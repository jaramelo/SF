'use strict';
// =====================================================================
// ARTE PROCEDURAL DOS PRÉDIOS — "Realismo Documental Pós-Industrial"
// Cada prédio vira um conjunto de VOLUMES (caixas, cilindros, chaminés,
// pátios, árvores, guindastes...) gerados pelo tipo + semente do id.
// Projeção oblíqua 2.5D: teto deslocado para cima pela altura, fachada sul.
// Estados: obra em etapas, desgaste, abandono, dano/desabamento, atividade.
// LOD: longe = só telhados; médio = volumes; perto = janelas e detalhes.
// =====================================================================

const ART = new Map();
const HK = 0.22; // pixels de altura por unidade de altura por pixel de zoom
const PALA = {
  concrete: '#8a877f', panel: '#7a766d', panel2: '#6f6c66', brick: '#7a5646', brickD: '#5e4236', rust: '#7a4a35', metal: '#6d7174', metalL: '#8f9498',
  tar: '#3e4042', roofFlat: '#5a5c5e', tile: '#6b4a3a', tin: '#7b8084', glass: '#4a6470', white: '#b9bab4', green: '#56663f', grass: '#4f6338', dirt: '#5d4c3b',
  yellow: '#c99a2e', red: '#9a3a2e', blue: '#3e5a7a',
};
function seedRng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function tintCol(hex, r, amt) { const t = ['#a0522d', '#6b7f8a', '#c2b280', '#5f6b4f', '#8a8a8a', '#7a5a6a']; return mixHex(hex, t[(r() * t.length) | 0], amt * r()); }

// ---------- geração das peças ----------
function artKey(b) { return b.type + ':' + b.w + 'x' + b.h + ':' + (b.var || 0) + ':' + b.id; }
function artOf(b) {
  const k = artKey(b); let A = ART.get(k);
  if (!A) { A = genArt(b); ART.set(k, A); if (ART.size > 4000) ART.delete(ART.keys().next().value); }
  return A;
}
function genArt(b) {
  const d = B[b.type], r = seedRng(b.id * 2654435761 + 7), W = b.w, H = b.h, P = [], t = b.type;
  const box = (x, y, w, dd, h, o) => P.push(Object.assign({ k: 'box', x, y, w, d: dd, h, wall: PALA.concrete, roof: 'flat', face: 'blank' }, o || {}));
  const cyl = (x, y, rr, h, o) => P.push(Object.assign({ k: 'cyl', x, y, r: rr, h, col: PALA.metal }, o || {}));
  const chim = (x, y, h, o) => P.push(Object.assign({ k: 'chim', x, y, r: 0.12, h, col: '#5a4a44', band: true }, o || {}));
  const yard = (x, y, w, dd, col, o) => P.push(Object.assign({ k: 'yard', x, y, w, d: dd, col }, o || {}));
  const tree = (x, y, s) => P.push({ k: 'tree', x, y, s: s || 0.35 + r() * 0.2 });
  const pile = (x, y, s, col) => P.push({ k: 'pile', x, y, s, col });
  const crane = (x, y, h) => P.push({ k: 'crane', x, y, h });
  const ant = (x, y, h) => P.push({ k: 'ant', x, y, h });
  const flag = (x, y, h, col) => P.push({ k: 'flag', x, y, h, col });
  const fence = (x, y, w, dd) => P.push({ k: 'fence', x, y, w, d: dd });
  const veh = (x, y, col) => P.push({ k: 'veh', x, y, col, a: r() < 0.5 ? 0 : 1 });
  const hgt = d.height || 3, kind = d.zkind || (d.housing ? 'res' : null);

  // --- moradias
  if (t === 'favela' || t === 'z_barraco') {
    const n = t === 'favela' ? 9 + ((r() * 5) | 0) : 1 + ((r() * 2) | 0), cols = ['#6b5b48', '#5a6065', '#7a4a3a', '#4b6a7a', '#8c734b', '#6e6a5e'];
    yard(0, 0, W, H, PALA.dirt);
    for (let i = 0; i < n; i++) { const s = 0.3 + r() * 0.35, x = r() * (W - s), y = r() * (H - s); box(x, y, s, s * (0.8 + r() * 0.4), 0.8 + r() * 0.7, { wall: cols[(r() * cols.length) | 0], roof: r() < 0.5 ? 'shed' : 'tin', rcol: cols[(r() * cols.length) | 0], face: 'shack' }); }
    if (r() < 0.6) pile(r() * W, r() * H, 0.25, '#3a3530');
    return P;
  }
  if (t === 'z_casa' || t === 'z_sobrado' || t === 'z_misto1') {
    yard(0, 0, W, H, r() < 0.5 ? PALA.grass : '#55603e'); fence(0, 0, W, H);
    const bw = W * (0.62 + r() * 0.15), bd = H * (0.5 + r() * 0.15), bx = (W - bw) * r(), by = (H - bd) * 0.35;
    box(bx, by, bw, bd, hgt, { wall: tintCol(r() < 0.5 ? PALA.brick : '#9a8a72', r, 0.35), roof: 'gable', rcol: r() < 0.6 ? PALA.tile : PALA.tin, face: t === 'z_misto1' ? 'mixed' : 'house', floors: t === 'z_casa' ? 1 : 2 });
    chim(bx + bw * (0.2 + r() * 0.6), by + bd * 0.3, hgt + 0.9, { col: PALA.brickD, band: false, smoke: 'home' });
    if (r() < 0.8) tree(bx + bw + 0.15 < W ? W - 0.2 : 0.2, H - 0.25);
    if (r() < 0.5) yard(0.1, H - 0.35, W * 0.4, 0.25, '#3f4f2a', { rows: true });
    return P;
  }
  if (d.housing && t !== 'prefeitura') { // blocos e torres
    const tower = hgt >= 12, bw = W - 0.25, bd = H - (tower ? 0.5 : 0.35), bx = 0.12, by = 0.1;
    yard(0, 0, W, H, '#55574f');
    box(bx, by, bw, bd, hgt, { wall: tintCol(t === 'tecnico' ? '#8b8576' : PALA.panel, r, 0.25), roof: 'flat', face: kind === 'mix' || t === 'z_misto2' ? 'mixed' : 'res', floors: Math.max(2, Math.round(hgt / 1.05)), balc: r() < 0.7, panels: true });
    box(bx + bw * (0.2 + r() * 0.5), by + bd * 0.3, 0.35, 0.3, hgt + 0.6, { wall: PALA.panel2, roof: 'flat', face: 'blank', roofOnly: true }); // casa de máquinas
    if (r() < 0.7) ant(bx + bw * r(), by + bd * 0.5, hgt + 1.5);
    if (tower) cyl(bx + bw * 0.75, by + bd * 0.25, 0.18, hgt + 0.9, { col: '#6a6e72' });
    if (r() < 0.6) tree(W - 0.25, H - 0.2); if (r() < 0.5) tree(0.2, H - 0.2);
    return P;
  }
  // --- palácio
  if (t === 'prefeitura') {
    yard(0, 0, W, H, '#6d6a62', { paved: true });
    box(0.2, 0.4, W - 0.4, H - 1.1, hgt * 0.55, { wall: '#7c7a72', roof: 'flat', face: 'civic', floors: 3 });
    box(W / 2 - 0.55, 0.1, 1.1, H - 0.9, hgt, { wall: '#86837a', roof: 'flat', face: 'civic', floors: 5, cols: true });
    flag(W / 2, 0.5, hgt + 3, PALA.yellow);
    tree(0.3, H - 0.3, 0.3); tree(W - 0.3, H - 0.3, 0.3);
    return P;
  }
  // --- serviços cívicos
  if (d.health || d.clinic) {
    box(0.1, 0.1, W - 0.2, H - 0.45, hgt, { wall: PALA.white, roof: 'flat', face: 'office', floors: Math.max(2, Math.round(hgt / 1.2)) });
    P.push({ k: 'cross', x: W / 2, y: (H - 0.45) / 2 + 0.1, h: hgt });
    if (d.ambulances) veh(W - 0.6, H - 0.25, '#e8e8e8');
    return P;
  }
  if (d.school || d.techSchool || d.university || d.creche) {
    const bw = W * 0.65; box(0.05, 0.1, bw, H - 0.3, hgt, { wall: tintCol('#9a8a70', r, 0.2), roof: d.creche ? 'gable' : 'flat', rcol: PALA.tile, face: 'office', floors: Math.max(1, Math.round(hgt / 1.2)) });
    yard(bw + 0.1, 0.1, W - bw - 0.15, H - 0.2, '#6b6a5a', { court: true });
    if (d.university) flag(bw / 2, 0.3, hgt + 2.5, PALA.red);
    return P;
  }
  if (d.faith) {
    yard(0, 0, W, H, '#5d6450'); fence(0, 0, W, H);
    const f = d.faith === true ? 'ort' : d.faith;
    box(0.35, 0.45, W - 0.7, H - 0.9, hgt * 0.5, { wall: f === 'mus' ? '#b7ad94' : '#a9a397', roof: f === 'cat' ? 'gable' : 'flat', rcol: '#5a4a3a', face: 'civic', floors: 1 });
    if (f === 'ort') { P.push({ k: 'dome', x: W / 2, y: H / 2, r: 0.32, h: hgt * 0.5, col: '#c9a13b', onion: true }); P.push({ k: 'dome', x: W / 2 - 0.45, y: H / 2 + 0.2, r: 0.16, h: hgt * 0.5, col: '#4f6f8a', onion: true }); }
    if (f === 'mus') { P.push({ k: 'dome', x: W / 2, y: H / 2, r: 0.4, h: hgt * 0.5, col: '#4f8a7a' }); P.push({ k: 'chim', x: 0.35, y: 0.4, r: 0.09, h: hgt * 1.6, col: '#c2b8a0', band: false }); }
    if (f === 'cat') P.push({ k: 'chim', x: W / 2, y: 0.5, r: 0.17, h: hgt * 1.5, col: '#9a9488', band: false, spire: true });
    tree(0.25, H - 0.25); tree(W - 0.25, 0.3);
    return P;
  }
  if (d.park) { yard(0, 0, W, H, PALA.grass, { paths: true }); for (let i = 0; i < 6; i++) tree(0.25 + r() * (W - 0.5), 0.25 + r() * (H - 0.5)); P.push({ k: 'dome', x: W / 2, y: H / 2, r: 0.2, h: 0.4, col: '#7a6a5a' }); return P; }
  if (d.stadium) { yard(0, 0, W, H, '#5a5c55'); P.push({ k: 'oval', x: W / 2, y: H / 2, rx: W / 2 - 0.2, ry: H / 2 - 0.2, h: hgt }); return P; }
  if (d.cemetery) { yard(0, 0, W, H, '#4c5a3c', { graves: true }); fence(0, 0, W, H); for (let i = 0; i < 4; i++) tree(0.3 + r() * (W - 0.6), 0.3 + r() * (H - 0.6), 0.25); return P; }
  if (d.prison) {
    yard(0, 0, W, H, '#5e5c58'); P.push({ k: 'wall', x: 0.05, y: 0.05, w: W - 0.1, d: H - 0.1, h: 1.6 });
    box(0.5, 0.5, W - 1, 0.7, hgt, { wall: '#6a6660', face: 'cells', floors: 3 }); box(0.5, H - 1.3, W - 1, 0.7, hgt, { wall: '#6a6660', face: 'cells', floors: 3 });
    for (const [x, y] of [[0.15, 0.15], [W - 0.15, 0.15], [0.15, H - 0.15], [W - 0.15, H - 0.15]]) box(x - 0.15, y - 0.15, 0.3, 0.3, 3.2, { wall: '#55524c', face: 'blank' });
    return P;
  }
  if (d.police || d.fireStation || d.civil || d.repair || d.secret) {
    const col = d.police ? '#6a7582' : d.fireStation ? '#8a5a4e' : d.secret ? '#4a4a52' : d.repair ? '#7a6a4e' : '#8a7e5a';
    box(0.1, 0.1, W - 0.2, H - 0.5, hgt, { wall: col, roof: 'flat', face: d.fireStation || d.repair ? 'garage' : 'office', floors: Math.max(1, Math.round(hgt / 1.2)), stripe: d.police ? '#3e6aa8' : d.fireStation ? '#b8322a' : d.civil ? PALA.yellow : null });
    if (d.fireStation) box(W - 0.45, 0.15, 0.3, 0.3, hgt + 2.2, { wall: '#7a4a3e' });
    if (d.police || d.secret || d.civil) ant(W * 0.7, 0.4, hgt + 2.5);
    if (d.police) veh(0.5, H - 0.25, '#3a6fd0'); if (d.fireStation) veh(0.6, H - 0.25, '#c8322a'); if (d.repair) { veh(0.6, H - 0.25, PALA.yellow); pile(W - 0.4, H - 0.3, 0.2, '#8a8a8a'); }
    return P;
  }
  if (d.leisure || d.shop) {
    const sign = ['#b5473a', '#3a6fb5', '#c9a13b', '#4f8a5a'][(r() * 4) | 0];
    box(0.1, 0.15, W - 0.2, H - 0.45, hgt, { wall: tintCol(d.color || '#8c6a40', r, 0.25), roof: W * H <= 2 && r() < 0.5 ? 'shed' : 'flat', rcol: PALA.tin, face: 'shop', floors: Math.max(1, Math.round(hgt / 1.3)), sign });
    if (d.shop && r() < 0.6) yard(0.15, H - 0.28, W - 0.3, 0.2, '#6d6a62', { stalls: true, sign });
    return P;
  }
  // --- indústria e energia
  if (t === 'altoForno') {
    yard(0, 0, W, H, '#4e4842'); pile(W - 0.5, H - 0.45, 0.4, '#6a4536'); pile(W - 0.4, 0.4, 0.3, '#1b1b1c');
    box(0.2, H * 0.45, W * 0.6, H * 0.45, 3, { wall: PALA.rust, roof: 'saw', face: 'ind' });
    cyl(W * 0.32, H * 0.35, 0.55, hgt * 1.2, { col: '#4a3a32', glow: true });
    for (let i = 0; i < 3; i++) cyl(W * (0.62 + i * 0.12), H * 0.25, 0.22, hgt * 0.9, { col: '#6a5a50' });
    P.push({ k: 'belt', x1: W - 0.4, y1: H - 0.5, x2: W * 0.32, y2: H * 0.3, h: hgt * 1.1 });
    chim(0.25, 0.25, hgt * 1.6, { smoke: 'heavy' });
    return P;
  }
  if (t === 'termeletrica') {
    yard(0, 0, W, H, '#4e4c48'); pile(0.4, H - 0.4, 0.35, '#1b1b1c');
    for (let i = 0; i < 2; i++) P.push({ k: 'cool', x: W * (0.25 + i * 0.35), y: H * 0.4, r: Math.min(W, H) * 0.2, h: hgt * 1.3 });
    box(W * 0.6, H * 0.45, W * 0.35, H * 0.45, hgt * 0.7, { wall: '#7a6e64', face: 'ind' });
    chim(W * 0.85, H * 0.25, hgt * 2.2, { smoke: 'heavy', col: '#8a4a3a' });
    return P;
  }
  if (t === 'minaCarvao' || t === 'minaFerro') {
    yard(0, 0, W, H, t === 'minaCarvao' ? '#2e2d2c' : '#5a4034');
    pile(W * 0.3, H * 0.6, 0.6, t === 'minaCarvao' ? '#1b1b1c' : '#6a4536');
    P.push({ k: 'headframe', x: W * 0.72, y: H * 0.45, h: hgt * 2 });
    box(W * 0.55, H * 0.6, W * 0.4, H * 0.35, 2.2, { wall: PALA.brick, face: 'ind', roof: 'gable', rcol: PALA.tin });
    return P;
  }
  if (t === 'poco') { yard(0, 0, W, H, '#3a3836'); P.push({ k: 'pump', x: W / 2, y: H / 2, h: hgt * 1.4 }); cyl(W * 0.8, H * 0.7, 0.2, 1.2, { col: '#4a4a4a' }); return P; }
  if (t === 'refinaria' || t === 'quimico' || t === 'ft' || t === 'tanque') {
    yard(0, 0, W, H, '#4d4f4f');
    const n = t === 'tanque' ? 2 : 3;
    for (let i = 0; i < n; i++) cyl(W * (0.2 + i * (0.6 / Math.max(1, n - 1))), H * 0.65, Math.min(W, H) * 0.17, 1.6, { col: i % 2 ? '#9aa0a4' : '#82878b', flatTop: true });
    if (t !== 'tanque') { for (let i = 0; i < 2; i++) cyl(W * (0.3 + i * 0.25), H * 0.25, 0.14, hgt * 1.5, { col: '#7a7f83', rings: true }); chim(W * 0.88, H * 0.2, hgt * 1.8, { col: '#6a6a6a', flare: true, band: false }); P.push({ k: 'pipes', x: 0.1, y: H * 0.45, w: W - 0.2 }); }
    return P;
  }
  if (t === 'cimento') { yard(0, 0, W, H, '#7a7a76'); for (let i = 0; i < 3; i++) cyl(W * (0.15 + i * 0.18), H * 0.3, 0.22, hgt * 1.3, { col: '#9a9a96' }); P.push({ k: 'kiln', x: W * 0.1, y: H * 0.7, w: W * 0.8, h: 1.1 }); chim(W * 0.85, H * 0.3, hgt * 1.7, { smoke: 'dust' }); return P; }
  if (t === 'estufa') { yard(0, 0, W, H, '#4f5a3a'); for (let i = 0; i < Math.max(1, W); i++) box(0.1 + i * (W - 0.2) / Math.max(1, W), 0.15, (W - 0.2) / Math.max(1, W) - 0.08, H - 0.3, 1.6, { wall: '#8aa6aa', roof: 'arch', rcol: '#9fc2c6', face: 'glass' }); return P; }
  if (t === 'eta') { yard(0, 0, W, H, '#5a5c58'); P.push({ k: 'basin', x: W * 0.3, y: H * 0.5, r: Math.min(W, H) * 0.25 }); P.push({ k: 'basin', x: W * 0.72, y: H * 0.5, r: Math.min(W, H) * 0.25 }); return P; }
  if (d.storage) {
    yard(0, 0, W, H, '#5a5852');
    box(0.1, 0.1, W - 0.2, H * 0.6, hgt, { wall: tintCol(PALA.tin, r, 0.2), roof: 'arch', rcol: PALA.metalL, face: 'garage' });
    for (let i = 0; i < W * 2; i++) if (r() < 0.6) P.push({ k: 'crate', x: 0.2 + i * 0.45, y: H * 0.78, col: ['#4b533e', '#7a4a35', '#3e5a7a', '#8c734b'][(r() * 4) | 0] });
    return P;
  }
  if (d.barracks || t === 'oficina' || d.institute) {
    yard(0, 0, W, H, d.barracks ? '#5a5e4a' : '#5a5852', { court: !!d.barracks });
    box(0.1, 0.1, W - 0.2, H * 0.55, hgt, { wall: d.barracks ? '#5b6048' : '#6d6a5e', roof: d.institute ? 'flat' : 'arch', rcol: PALA.metal, face: d.institute ? 'office' : 'garage', floors: 2 });
    if (!d.institute) { veh(0.5, H - 0.3, '#4b533e'); veh(1.3, H - 0.3, '#4b533e'); }
    if (d.institute) { P.push({ k: 'dome', x: W - 0.5, y: 0.5, r: 0.3, h: hgt, col: '#b9bab4' }); ant(0.4, 0.4, hgt + 2); }
    return P;
  }
  if (d.tower || d.wall) {
    if (t === 'casamata') { P.push({ k: 'bunker', x: 0.05, y: 0.05, w: W - 0.1, d: H - 0.1, h: hgt }); return P; }
    if (d.tower) { box(0.3, 0.3, W - 0.6, H - 0.6, hgt * 0.9, { wall: '#5c5f58', face: 'blank' }); box(0.15, 0.15, W - 0.3, H - 0.3, 0.5, { wall: '#4a4d48', face: 'slit', z0: hgt * 0.9 }); return P; }
    box(0, 0.2, W, H - 0.4, hgt, { wall: '#6c6e70', face: 'blank' }); return P;
  }
  if (d.out || d.workers) { // fábrica genérica
    yard(0, 0, W, H, '#55534e');
    const saw = r() < 0.6;
    box(0.1, 0.12, W - 0.2, H * 0.6, hgt, { wall: tintCol(d.color || PALA.brick, r, 0.25), roof: saw ? 'saw' : 'gable', rcol: PALA.tin, face: 'ind' });
    if (d.smoke || d.power > 1.5 || r() < 0.5) chim(W * (0.75 + r() * 0.15), H * 0.2, hgt * 1.7, { smoke: d.smoke ? 'heavy' : 'light' });
    if (d.in || d.out) for (let i = 0; i < Math.min(3, W); i++) pile(0.4 + i * 0.6, H - 0.35, 0.22, ['#1b1b1c', '#6a4536', '#8a8a86'][(r() * 3) | 0]);
    if (W * H >= 6) veh(W - 0.6, H - 0.3, '#7a6a3e');
    return P;
  }
  box(0.1, 0.1, W - 0.2, H - 0.2, hgt, { wall: d.color || PALA.concrete, roof: r() < 0.35 ? 'gable' : r() < 0.55 ? 'shed' : 'flat', rcol: r() < 0.5 ? PALA.tin : PALA.tile, face: 'blank' });
  return P;
}

// ---------- desenho ----------
let ART_LOD = 2;
function artHgt(b) { let m = 0; for (const p of artOf(b)) m = Math.max(m, (p.h || 0) + (p.z0 || 0)); return m || B[b.type].height || 2; }
function drawArtBuilding(b, d, X0, Y0, night) {
  const z = cam.z, k = z * HK, P = artOf(b);
  const lod = z < 9 ? 0 : z < 18 ? 1 : 2;
  const built = b.built, prog = built ? 1 : b.progress;
  const lit = night && !G.blackout && built && (G.power.ratio > 0.4 || d.gen) && (d.housing ? (b.residents || 0) > 0.5 : (b.staff || 0) > 0.2 || !d.workers);
  const abandoned = built && ((d.housing && b.type !== 'prefeitura' && (b.residents || 0) < 0.5 && G.time - (b.builtAt || 0) > 3) || (b.down || 0) > 15);
  const wear = clamp(1 - (b.condition === undefined ? 100 : b.condition) / 100, 0, 1) + (abandoned ? 0.4 : 0);
  const collapsed = built && b.hp < b.maxHp * 0.35;
  const winter = seasonIdx() === 3;
  const order = P.slice().sort((a, c) => (a.k === 'yard' ? -1 : 0) - (c.k === 'yard' ? -1 : 0) || ((a.y + (a.d || 0)) - (c.y + (c.d || 0))));
  // sombras (sol a noroeste: sombra para sudeste)
  if (lod > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (const p of order) {
      if (p.k === 'box' || p.k === 'bunker') { const hh = (p.h + (p.z0 || 0)) * k * (built ? 1 : prog); ctx.beginPath(); ctx.moveTo(X0 + (p.x + p.w) * z, Y0 + p.y * z); ctx.lineTo(X0 + (p.x + p.w) * z + hh * 0.45, Y0 + p.y * z + hh * 0.25); ctx.lineTo(X0 + (p.x + p.w) * z + hh * 0.45, Y0 + (p.y + p.d) * z + hh * 0.25); ctx.lineTo(X0 + p.x * z + hh * 0.45, Y0 + (p.y + p.d) * z + hh * 0.25); ctx.lineTo(X0 + p.x * z, Y0 + (p.y + p.d) * z); ctx.closePath(); ctx.fill(); }
      else if (p.k === 'cyl' || p.k === 'chim' || p.k === 'cool') { const hh = p.h * k * (built ? 1 : prog); ctx.beginPath(); ctx.ellipse(X0 + p.x * z + hh * 0.22, Y0 + p.y * z + hh * 0.12, p.r * z + hh * 0.2, p.r * z * 0.8, 0.5, 0, 7); ctx.fill(); }
    }
  }
  // obra: fundação / estrutura
  if (!built && prog < 0.2) { drawFoundation(b, X0, Y0, z); return; }
  for (const p of order) {
    if (!built && (p.k === 'tree' || p.k === 'veh' || p.k === 'flag' || p.k === 'ant')) continue;
    const hm = built ? 1 : clamp((prog - 0.2) / 0.8, 0.05, 1);
    switch (p.k) {
      case 'yard': drawYard(p, X0, Y0, z, lod, winter); break;
      case 'box': drawBox(b, p, X0, Y0, z, k * hm, lod, { lit, abandoned, wear, winter, skeleton: !built && prog < 0.6, scaffold: !built, collapsed: collapsed && p === P.find(q => q.k === 'box') }); break;
      case 'bunker': drawBox(b, Object.assign({ wall: '#55574f', roof: 'flat', face: 'slit' }, p), X0, Y0, z, k * hm, lod, { winter }); break;
      case 'cyl': case 'chim': drawCyl(b, p, X0, Y0, z, k * hm, lod, winter); break;
      case 'cool': drawCool(p, X0, Y0, z, k * hm, b); break;
      case 'dome': drawDome(p, X0, Y0, z, k * hm, winter); break;
      case 'tree': if (lod > 0) drawTree(p, X0, Y0, z, winter, b); break;
      case 'pile': drawPile(p, X0, Y0, z, winter); break;
      default: if (lod > 0) drawProp(b, p, X0, Y0, z, k * hm, winter);
    }
  }
  if (!built && prog >= 0.2 && lod > 0 && b.w * b.h >= 4) { const top = artHgt(b) * k * prog; drawCraneAt(X0 + b.w * z * 0.85, Y0 + b.h * z * 0.2, top + z * 1.2, z); }
  if (collapsed && lod > 0) { ctx.fillStyle = '#4a4744'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(X0 + b.w * z * (0.2 + ((b.id * 13 + i * 31) % 60) / 100), Y0 + b.h * z * (0.55 + ((b.id * 7 + i * 17) % 40) / 100), z * (0.15 + (i % 3) * 0.08), 0, 7); ctx.fill(); } }
}
function drawFoundation(b, X0, Y0, z) {
  ctx.fillStyle = '#6e6c66'; ctx.fillRect(X0 + z * 0.1, Y0 + z * 0.1, b.w * z - z * 0.2, b.h * z - z * 0.2);
  ctx.fillStyle = '#5a4c3b'; ctx.fillRect(X0, Y0, b.w * z, z * 0.1); ctx.fillRect(X0, Y0 + b.h * z - z * 0.1, b.w * z, z * 0.1);
  if (z >= 12) { ctx.fillStyle = '#8a5a3a'; for (let i = 0.3; i < b.w; i += 0.5) for (let j = 0.3; j < b.h; j += 0.5) ctx.fillRect(X0 + i * z - 1, Y0 + j * z - 1, 2, 2); }
}
function shadeHex(hex, f) { return mixHex(hex, f < 1 ? '#000000' : '#ffffff', Math.abs(1 - f)); }
function drawBox(b, p, X0, Y0, z, k, lod, s) {
  const x = X0 + p.x * z, y = Y0 + p.y * z, w = p.w * z, dd = p.d * z, z0 = (p.z0 || 0) * k;
  let hh = p.h * k; if (s.collapsed) hh *= 0.55;
  const top = y - hh - z0, wall = p.wall || PALA.concrete;
  // esqueleto em obra
  if (s.skeleton) {
    ctx.strokeStyle = '#8a8680'; ctx.lineWidth = 1;
    const cols = Math.max(2, Math.round(p.w * 2)), fl = Math.max(1, Math.round(p.h / 1.2 * (hh / (p.h * k || 1))));
    for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / cols, y + dd - z0); ctx.lineTo(x + w * i / cols, y + dd - hh - z0); ctx.stroke(); }
    for (let f = 0; f <= fl; f++) { const yy = y + dd - z0 - hh * f / fl; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    ctx.fillStyle = 'rgba(110,108,102,0.6)'; ctx.fillRect(x, top, w, dd);
    drawScaffold(x, y + dd - hh - z0, w, hh, z); return;
  }
  // fachada (sul)
  const fy = y + dd - hh - z0;
  ctx.fillStyle = shadeHex(wall, 0.72); ctx.fillRect(x, fy, w, hh);
  if (lod > 0 && hh > 3) drawFacade(b, p, x, fy, w, hh, z, lod, s);
  // lateral leste (leve profundidade)
  if (lod > 0 && hh > 2) { ctx.fillStyle = shadeHex(wall, 0.6); ctx.beginPath(); ctx.moveTo(x + w, fy); ctx.lineTo(x + w + Math.min(3, z * 0.08), fy + 2); ctx.lineTo(x + w + Math.min(3, z * 0.08), fy + hh); ctx.lineTo(x + w, fy + hh); ctx.fill(); }
  // telhado
  drawRoof(b, p, x, top, w, dd, z, lod, s, wall);
  if (s.wear > 0.35 && lod > 1) { ctx.fillStyle = `rgba(30,28,24,${Math.min(0.35, s.wear * 0.3)})`; for (let i = 0; i < Math.round(p.w * 3); i++) { const sx = x + ((b.id * 17 + i * 23) % 97) / 97 * w; ctx.fillRect(sx, fy, Math.max(1, z * 0.05), hh * (0.4 + ((i * 7) % 5) / 10)); } }
  if (s.scaffold && lod > 0) drawScaffold(x, fy, w, hh, z);
  if (lod > 0) { ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, top + 0.5, w - 1, dd - 1); }
}
function drawRoof(b, p, x, y, w, dd, z, lod, s, wall) {
  const roofCol = p.rcol || (p.roof === 'flat' ? PALA.roofFlat : PALA.tin);
  const snow = s.winter && b.built;
  const base = snow ? mixHex(roofCol, '#dfe4e6', 0.7) : roofCol;
  if (p.roof === 'gable' || p.roof === 'shed' || p.roof === 'tin') {
    const horiz = w >= dd;
    if (p.roof === 'gable') {
      ctx.fillStyle = shadeHex(base, 1.08); if (horiz) ctx.fillRect(x, y, w, dd / 2); else ctx.fillRect(x, y, w / 2, dd);
      ctx.fillStyle = shadeHex(base, 0.82); if (horiz) ctx.fillRect(x, y + dd / 2, w, dd / 2); else ctx.fillRect(x + w / 2, y, w / 2, dd);
      if (lod > 1) { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); if (horiz) { ctx.moveTo(x, y + dd / 2); ctx.lineTo(x + w, y + dd / 2); } else { ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + dd); } ctx.stroke();
        ctx.strokeStyle = 'rgba(0,0,0,0.12)'; for (let i = 1; i < 6; i++) { ctx.beginPath(); if (horiz) { ctx.moveTo(x + w * i / 6, y); ctx.lineTo(x + w * i / 6, y + dd); } else { ctx.moveTo(x, y + dd * i / 6); ctx.lineTo(x + w, y + dd * i / 6); } ctx.stroke(); } }
    } else { ctx.fillStyle = base; ctx.fillRect(x, y, w, dd); if (lod > 1) { ctx.strokeStyle = 'rgba(0,0,0,0.2)'; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / 4, y); ctx.lineTo(x + w * i / 4, y + dd); ctx.stroke(); } } }
  } else if (p.roof === 'saw') {
    const n = Math.max(2, Math.round(p.w * 2));
    for (let i = 0; i < n; i++) { ctx.fillStyle = shadeHex(base, 0.85); ctx.fillRect(x + w * i / n, y, w / n, dd); ctx.fillStyle = snow ? '#e8ecee' : (s.lit ? 'rgba(255,200,110,0.85)' : '#8fa4ad'); ctx.fillRect(x + w * (i + 0.72) / n, y, Math.max(1, w / n * 0.28), dd); }
  } else if (p.roof === 'arch') {
    const g = ctx.createLinearGradient(x, y, x, y + dd); g.addColorStop(0, shadeHex(base, 1.15)); g.addColorStop(0.5, base); g.addColorStop(1, shadeHex(base, 0.7));
    ctx.fillStyle = g; ctx.fillRect(x, y, w, dd);
    if (lod > 1) { ctx.strokeStyle = 'rgba(0,0,0,0.15)'; for (let i = 1; i < p.w * 3; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / (p.w * 3), y); ctx.lineTo(x + w * i / (p.w * 3), y + dd); ctx.stroke(); } }
  } else {
    ctx.fillStyle = base; ctx.fillRect(x, y, w, dd);
    if (lod > 1 && !p.roofOnly) { // platibanda e equipamentos
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.strokeRect(x + 2, y + 2, w - 4, dd - 4);
      const r = seedRng(b.id * 31 + Math.round(p.x * 10)); ctx.fillStyle = snow ? '#c9cfd2' : '#4a4c4e';
      for (let i = 0; i < Math.round(p.w * p.d * 1.5); i++) ctx.fillRect(x + 3 + r() * (w - 10), y + 3 + r() * (dd - 10), z * 0.15, z * 0.12);
      if (b.fire === undefined && b.built && s.abandoned) { ctx.fillStyle = 'rgba(70,90,50,0.5)'; for (let i = 0; i < 4; i++) ctx.fillRect(x + r() * w, y + r() * dd, z * 0.2, z * 0.12); }
    }
  }
  if (p.stripe && lod > 0) { ctx.fillStyle = p.stripe; ctx.fillRect(x, y + dd - Math.max(2, z * 0.08), w, Math.max(2, z * 0.08)); }
}
function drawFacade(b, p, x, y, w, hh, z, lod, s) {
  const floors = p.floors || Math.max(1, Math.round(p.h / 1.2)), fh = hh / floors;
  const face = p.face;
  const winLit = (i, f) => s.lit && !s.abandoned && hash2(b.id * 7 + i, f + (Math.floor(G.time * 3) % 2 ? 0 : 0)) > 0.35;
  if (face === 'res' || face === 'mixed' || face === 'house' || face === 'office' || face === 'civic' || face === 'cells' || face === 'shop') {
    const cols = Math.max(2, Math.round(p.w * (face === 'house' ? 2 : 3.2)));
    const startF = face === 'mixed' || face === 'shop' ? 1 : 0;
    if (lod > 1 || (lod === 1 && z >= 12)) for (let f = startF; f < floors; f++) for (let i = 0; i < cols; i++) {
      const wx = x + (i + 0.22) * w / cols, wy = y + f * fh + fh * 0.22, ww = w / cols * 0.56, wh = fh * (face === 'cells' ? 0.25 : 0.5);
      const broken = s.abandoned && hash2(b.id + i, f) > 0.55;
      ctx.fillStyle = broken ? '#141414' : winLit(i, f) ? (hash2(i, f + b.id) > 0.5 ? 'rgba(255,196,110,0.95)' : 'rgba(235,225,170,0.9)') : (face === 'office' || face === 'civic' ? 'rgba(40,58,68,0.85)' : 'rgba(34,40,46,0.85)');
      ctx.fillRect(wx, wy, Math.max(1, ww), Math.max(1, wh));
      if (p.balc && lod > 1 && f > 0 && i % 2 === 0) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(wx - ww * 0.15, wy + wh + 1, ww * 1.3, Math.max(1, fh * 0.12)); }
    }
    if (p.panels && lod > 1) { ctx.strokeStyle = 'rgba(0,0,0,0.12)'; for (let f = 1; f < floors; f++) { ctx.beginPath(); ctx.moveTo(x, y + f * fh); ctx.lineTo(x + w, y + f * fh); ctx.stroke(); } }
    if (face === 'mixed' || face === 'shop') { const sh = fh; ctx.fillStyle = p.sign || '#b5473a'; ctx.fillRect(x, y + hh - sh, w, Math.max(2, sh * 0.25)); ctx.fillStyle = s.lit ? 'rgba(255,210,140,0.9)' : 'rgba(60,70,76,0.85)'; ctx.fillRect(x + w * 0.08, y + hh - sh * 0.68, w * 0.84, sh * 0.55); }
    if (face === 'civic' && p.cols && lod > 1) { ctx.fillStyle = 'rgba(220,215,200,0.6)'; for (let i = 0; i < 5; i++) ctx.fillRect(x + w * (0.1 + i * 0.2), y + hh * 0.55, Math.max(1, w * 0.04), hh * 0.45); }
    if (face !== 'cells' && lod > 1) { ctx.fillStyle = 'rgba(20,20,20,0.75)'; ctx.fillRect(x + w * 0.45, y + hh - fh * 0.6, w * 0.1, fh * 0.6); }
  } else if (face === 'ind') {
    ctx.fillStyle = s.lit ? 'rgba(255,190,100,0.75)' : 'rgba(40,50,56,0.8)'; ctx.fillRect(x + 2, y + hh * 0.12, w - 4, Math.max(1, hh * 0.18));
    ctx.fillStyle = 'rgba(15,15,15,0.7)'; ctx.fillRect(x + w * 0.35, y + hh * 0.45, w * 0.3, hh * 0.55);
    if (lod > 1) { ctx.fillStyle = PALA.yellow; for (let i = 0; i < 6; i++) if (i % 2 === 0) ctx.fillRect(x + w * 0.35 + i * w * 0.05, y + hh * 0.42, w * 0.05, 2); }
  } else if (face === 'garage') {
    const n = Math.max(1, Math.round(p.w)); for (let i = 0; i < n; i++) { ctx.fillStyle = b.type === 'bombeiros' ? '#7a2a22' : 'rgba(30,32,34,0.85)'; ctx.fillRect(x + w * (i + 0.12) / n, y + hh * 0.3, w / n * 0.76, hh * 0.7); if (lod > 1) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; for (let j = 1; j < 4; j++) ctx.fillRect(x + w * (i + 0.12) / n, y + hh * 0.3 + hh * 0.7 * j / 4, w / n * 0.76, 1); } }
  } else if (face === 'glass') { ctx.fillStyle = 'rgba(160,200,205,0.55)'; ctx.fillRect(x, y, w, hh); }
  else if (face === 'shack') { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x + w * 0.3, y + hh * 0.35, w * 0.3, hh * 0.65); if (s.lit && hash2(b.id, p.x * 10) > 0.4) { ctx.fillStyle = 'rgba(255,170,80,0.8)'; ctx.fillRect(x + w * 0.65, y + hh * 0.3, w * 0.2, hh * 0.25); } }
  else if (face === 'slit') { ctx.fillStyle = '#111'; ctx.fillRect(x + w * 0.15, y + hh * 0.35, w * 0.7, Math.max(1, hh * 0.15)); }
}
function drawScaffold(x, y, w, hh, z) {
  ctx.strokeStyle = 'rgba(190,160,90,0.75)'; ctx.lineWidth = 1;
  const n = Math.max(2, Math.round(w / (z * 0.4))), m = Math.max(2, Math.round(hh / (z * 0.3)));
  for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / n, y); ctx.lineTo(x + w * i / n, y + hh); ctx.stroke(); }
  for (let j = 0; j <= m; j++) { ctx.beginPath(); ctx.moveTo(x, y + hh * j / m); ctx.lineTo(x + w, y + hh * j / m); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(190,160,90,0.35)'; for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / n, y); ctx.lineTo(x + w * (i + 1) / n, y + hh); ctx.stroke(); }
}
function drawCraneAt(x, y, h, z) {
  ctx.strokeStyle = PALA.yellow; ctx.lineWidth = Math.max(1, z * 0.06);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.lineTo(x - z * 2.2, y - h); ctx.moveTo(x, y - h); ctx.lineTo(x + z * 0.6, y - h); ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(30,30,30,0.7)'; ctx.beginPath(); ctx.moveTo(x - z * 1.6, y - h); ctx.lineTo(x - z * 1.6, y - h * 0.45); ctx.stroke();
  ctx.fillStyle = '#4a4a4a'; ctx.fillRect(x + z * 0.35, y - h - 2, z * 0.3, 5);
}
function drawCyl(b, p, X0, Y0, z, k, lod, winter) {
  const cx = X0 + p.x * z, cy = Y0 + p.y * z, r = p.r * z, hh = p.h * k;
  ctx.fillStyle = shadeHex(p.col, 0.7); ctx.fillRect(cx - r, cy - hh, r * 2, hh);
  if (lod > 0) { const g = ctx.createLinearGradient(cx - r, 0, cx + r, 0); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)'); ctx.fillStyle = g; ctx.fillRect(cx - r, cy - hh, r * 2, hh); }
  if (p.band && lod > 0) { ctx.fillStyle = '#d8d8d8'; ctx.fillRect(cx - r, cy - hh + hh * 0.08, r * 2, Math.max(1, hh * 0.05)); ctx.fillStyle = '#a03a2e'; ctx.fillRect(cx - r, cy - hh + hh * 0.15, r * 2, Math.max(1, hh * 0.05)); }
  if (p.rings && lod > 1) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 5; i++) ctx.fillRect(cx - r, cy - hh * i / 5, r * 2, 1); }
  ctx.fillStyle = winter && b.built ? '#dfe4e6' : p.col; ctx.beginPath(); ctx.ellipse(cx, cy - hh, r, r * 0.75, 0, 0, 7); ctx.fill();
  if (p.k === 'chim' && !p.spire) { ctx.fillStyle = '#1b1b1c'; ctx.beginPath(); ctx.ellipse(cx, cy - hh, r * 0.6, r * 0.45, 0, 0, 7); ctx.fill(); }
  if (p.spire) { ctx.fillStyle = '#5a4a3a'; ctx.beginPath(); ctx.moveTo(cx - r, cy - hh); ctx.lineTo(cx, cy - hh - r * 4); ctx.lineTo(cx + r, cy - hh); ctx.fill(); }
  if (p.glow && b.eff > 0.2) { ctx.fillStyle = 'rgba(255,130,40,0.85)'; ctx.beginPath(); ctx.ellipse(cx, cy - hh, r * 0.45, r * 0.33, 0, 0, 7); ctx.fill(); }
  if (p.flare && b.eff > 0.1 && b.built) { const f = 0.7 + 0.3 * Math.sin(performance.now() / 90 + b.id); ctx.fillStyle = `rgba(255,${140 + 60 * f | 0},40,0.9)`; ctx.beginPath(); ctx.moveTo(cx - r, cy - hh); ctx.quadraticCurveTo(cx, cy - hh - r * 6 * f, cx + r, cy - hh); ctx.fill(); }
  // fumaça viva
  if (p.smoke && b.built && (b.eff > 0.2 || (p.smoke === 'home' && (b.residents || 0) > 0 && getTemp() < 8)) && rng2() < (p.smoke === 'heavy' ? 0.35 : 0.12)) {
    const wx = (cx) / z + cam.x, wy = (cy - hh) / z + cam.y;
    particles.push({ x: wx, y: wy, vx: 0.12 + Math.random() * 0.1, vy: -0.25, t: 0, life: p.smoke === 'heavy' ? 4 : 2.5, r: p.smoke === 'heavy' ? 0.35 : 0.18, c: p.smoke === 'dust' ? 120 : 35 });
  }
}
let _r2 = 1; function rng2() { _r2 = (_r2 * 16807) % 2147483647; return _r2 / 2147483647; } // aleatório só visual: não toca a simulação
function drawCool(p, X0, Y0, z, k, b) {
  const cx = X0 + p.x * z, cy = Y0 + p.y * z, r = p.r * z, hh = p.h * k;
  ctx.fillStyle = '#7b7f82'; ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.quadraticCurveTo(cx - r * 0.55, cy - hh * 0.6, cx - r * 0.7, cy - hh); ctx.lineTo(cx + r * 0.7, cy - hh); ctx.quadraticCurveTo(cx + r * 0.55, cy - hh * 0.6, cx + r, cy); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(cx - r, 0, cx + r, 0); g.addColorStop(0, 'rgba(255,255,255,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0.35)'); ctx.fillStyle = g; ctx.fill();
  ctx.fillStyle = '#9a9ea0'; ctx.beginPath(); ctx.ellipse(cx, cy - hh, r * 0.7, r * 0.5, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#3a3d40'; ctx.beginPath(); ctx.ellipse(cx, cy - hh, r * 0.55, r * 0.38, 0, 0, 7); ctx.fill();
  if (b.built && b.eff > 0.2 && rng2() < 0.4) particles.push({ x: (cx) / z + cam.x, y: (cy - hh) / z + cam.y, vx: 0.08, vy: -0.3, t: 0, life: 5, r: p.r * 0.7, c: 150 });
}
function drawDome(p, X0, Y0, z, k, winter) {
  const cx = X0 + p.x * z, cy = Y0 + p.y * z - p.h * k, r = p.r * z;
  ctx.fillStyle = winter ? '#dfe4e6' : p.col; ctx.beginPath();
  if (p.onion) { ctx.moveTo(cx - r, cy); ctx.quadraticCurveTo(cx - r * 1.2, cy - r * 1.2, cx, cy - r * 2); ctx.quadraticCurveTo(cx + r * 1.2, cy - r * 1.2, cx + r, cy); }
  else ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.5, r * 0.25, 0, 7); ctx.fill();
  if (p.onion) { ctx.strokeStyle = '#c9a13b'; ctx.beginPath(); ctx.moveTo(cx, cy - r * 2); ctx.lineTo(cx, cy - r * 2.6); ctx.moveTo(cx - r * 0.25, cy - r * 2.35); ctx.lineTo(cx + r * 0.25, cy - r * 2.35); ctx.stroke(); }
}
function drawYard(p, X0, Y0, z, lod, winter) {
  const x = X0 + p.x * z, y = Y0 + p.y * z, w = p.w * z, dd = p.d * z;
  ctx.fillStyle = winter ? mixHex(p.col, '#d6dadb', 0.6) : p.col; ctx.fillRect(x, y, w, dd);
  if (lod < 2) return;
  if (p.rows) { ctx.fillStyle = 'rgba(0,0,0,0.2)'; for (let i = 0; i < 4; i++) ctx.fillRect(x, y + dd * i / 4, w, 1); }
  if (p.court) { ctx.strokeStyle = 'rgba(230,230,220,0.35)'; ctx.strokeRect(x + w * 0.15, y + dd * 0.15, w * 0.7, dd * 0.7); ctx.beginPath(); ctx.moveTo(x + w / 2, y + dd * 0.15); ctx.lineTo(x + w / 2, y + dd * 0.85); ctx.stroke(); }
  if (p.paths) { ctx.strokeStyle = 'rgba(190,175,140,0.7)'; ctx.lineWidth = Math.max(1, z * 0.08); ctx.beginPath(); ctx.moveTo(x, y + dd / 2); ctx.lineTo(x + w, y + dd / 2); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + dd); ctx.stroke(); ctx.lineWidth = 1; }
  if (p.graves) { ctx.fillStyle = 'rgba(200,200,190,0.6)'; for (let i = 0.3; i < p.w - 0.2; i += 0.35) for (let j = 0.3; j < p.d - 0.2; j += 0.3) ctx.fillRect(X0 + (p.x + i) * z, Y0 + (p.y + j) * z, Math.max(1, z * 0.1), Math.max(1, z * 0.06)); }
  if (p.stalls) { ctx.fillStyle = p.sign; for (let i = 0; i < 3; i++) ctx.fillRect(x + w * (0.05 + i * 0.33), y, w * 0.25, Math.max(2, dd * 0.5)); }
  if (p.paved) { ctx.strokeStyle = 'rgba(0,0,0,0.08)'; for (let i = 1; i < p.w * 2; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / (p.w * 2), y); ctx.lineTo(x + w * i / (p.w * 2), y + dd); ctx.stroke(); } }
}
function drawTree(p, X0, Y0, z, winter, b) {
  const x = X0 + p.x * z, y = Y0 + p.y * z, r = p.s * z;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + r * 0.4, y + r * 0.2, r, r * 0.6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x - 1, y - r * 0.6, 2, r * 0.6);
  const leaf = winter ? '#9aa6a0' : seasonIdx() === 2 ? '#8a6a2a' : '#3d5a2a';
  ctx.fillStyle = leaf; ctx.beginPath(); ctx.arc(x, y - r * 0.9, r, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 1.2, r * 0.45, 0, 7); ctx.fill();
}
function drawPile(p, X0, Y0, z, winter) {
  const x = X0 + p.x * z, y = Y0 + p.y * z, r = p.s * z;
  ctx.fillStyle = winter ? mixHex(p.col, '#dfe4e6', 0.5) : p.col; ctx.beginPath(); ctx.moveTo(x - r * 1.4, y + r * 0.4); ctx.quadraticCurveTo(x, y - r * 1.2, x + r * 1.4, y + r * 0.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.beginPath(); ctx.moveTo(x - r * 0.8, y); ctx.quadraticCurveTo(x - r * 0.2, y - r * 0.8, x, y - r * 0.6); ctx.lineTo(x - r * 0.3, y); ctx.fill();
}
function drawProp(b, p, X0, Y0, z, k, winter) {
  const x = X0 + p.x * z, y = Y0 + p.y * z;
  switch (p.k) {
    case 'ant': ctx.strokeStyle = '#9a9ea2'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - p.h * k); ctx.moveTo(x - z * 0.15, y - p.h * k * 0.8); ctx.lineTo(x + z * 0.15, y - p.h * k * 0.8); ctx.stroke(); if ((performance.now() / 600 | 0) % 2) { ctx.fillStyle = '#ff3030'; ctx.fillRect(x - 1, y - p.h * k - 2, 2, 2); } break;
    case 'flag': ctx.strokeStyle = '#ccc'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - p.h * k); ctx.stroke(); { const wv = Math.sin(performance.now() / 300 + b.id) * z * 0.06; ctx.fillStyle = p.col; ctx.beginPath(); ctx.moveTo(x, y - p.h * k); ctx.lineTo(x + z * 0.7, y - p.h * k + wv); ctx.lineTo(x + z * 0.7, y - p.h * k + z * 0.4 + wv); ctx.lineTo(x, y - p.h * k + z * 0.4); ctx.fill(); } break;
    case 'fence': ctx.strokeStyle = 'rgba(70,60,50,0.7)'; ctx.setLineDash([2, 2]); ctx.strokeRect(X0 + p.x * z + 1, Y0 + p.y * z + 1, p.w * z - 2, p.d * z - 2); ctx.setLineDash([]); break;
    case 'veh': { const L = z * 0.55, Wd = z * 0.28; ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - L / 2 + 2, y - Wd / 2 + 2, L, Wd); ctx.fillStyle = p.col; ctx.fillRect(x - L / 2, y - Wd / 2, L, Wd); ctx.fillStyle = 'rgba(30,40,50,0.8)'; ctx.fillRect(x + L * 0.15, y - Wd / 2 + 1, L * 0.22, Wd - 2); break; }
    case 'crate': ctx.fillStyle = p.col; ctx.fillRect(x, y - z * 0.15, z * 0.38, z * 0.22); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, y - z * 0.15, z * 0.38, 2); break;
    case 'cross': { const s = z * 0.35, yy = y - p.h * k; ctx.fillStyle = '#fff'; ctx.fillRect(x - s * 1.6, yy - s * 1.6, s * 3.2, s * 3.2); ctx.fillStyle = '#c0392b'; ctx.fillRect(x - s / 2, yy - s * 1.3, s, s * 2.6); ctx.fillRect(x - s * 1.3, yy - s / 2, s * 2.6, s); break; }
    case 'belt': { const a = [X0 + p.x1 * z, Y0 + p.y1 * z], c = [X0 + p.x2 * z, Y0 + p.y2 * z - p.h * k]; ctx.strokeStyle = '#3a3330'; ctx.lineWidth = Math.max(2, z * 0.18); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); ctx.lineWidth = 1; break; }
    case 'headframe': { const hh = p.h * k; ctx.strokeStyle = '#7a5a3a'; ctx.lineWidth = Math.max(1.5, z * 0.08); ctx.beginPath(); ctx.moveTo(x - z * 0.4, y); ctx.lineTo(x, y - hh); ctx.lineTo(x + z * 0.4, y); ctx.moveTo(x - z * 0.25, y - hh * 0.4); ctx.lineTo(x + z * 0.25, y - hh * 0.4); ctx.moveTo(x, y - hh); ctx.lineTo(x - z * 0.9, y - hh * 0.3); ctx.stroke(); ctx.lineWidth = 1; ctx.fillStyle = '#5a5a5a'; ctx.beginPath(); ctx.arc(x, y - hh, z * 0.18, 0, 7); ctx.fill(); break; }
    case 'pump': { const hh = p.h * k, a = Math.sin(performance.now() / 500 + b.id) * (b.eff > 0.1 ? 0.25 : 0); ctx.strokeStyle = '#d99b26'; ctx.lineWidth = Math.max(1.5, z * 0.08); ctx.beginPath(); ctx.moveTo(x - z * 0.3, y); ctx.lineTo(x, y - hh * 0.6); ctx.lineTo(x + z * 0.3, y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - z * 0.7 * Math.cos(a), y - hh * 0.6 - z * 0.7 * Math.sin(a)); ctx.lineTo(x + z * 0.6 * Math.cos(a), y - hh * 0.6 + z * 0.6 * Math.sin(a)); ctx.stroke(); ctx.lineWidth = 1; break; }
    case 'pipes': ctx.strokeStyle = '#8a8f93'; ctx.lineWidth = Math.max(1, z * 0.07); for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(X0 + p.x * z, y + i * z * 0.12); ctx.lineTo(X0 + (p.x + p.w) * z, y + i * z * 0.12); ctx.stroke(); } ctx.lineWidth = 1; break;
    case 'kiln': { const w = p.w * z, hh = p.h * k; ctx.fillStyle = '#7a6a5a'; ctx.fillRect(x, y - hh, w, hh); ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 6; i++) ctx.fillRect(x + w * i / 6, y - hh, 2, hh); break; }
    case 'basin': { const r = p.r * z; ctx.fillStyle = '#6a6c6a'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = winter ? '#cfd8dc' : '#3f6a78'; ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); const a = performance.now() / 2000; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85); ctx.stroke(); break; }
    case 'oval': { const hh = p.h * k; ctx.fillStyle = '#6c6c66'; ctx.beginPath(); ctx.ellipse(x, y - hh * 0.5, p.rx * z, p.ry * z, 0, 0, 7); ctx.fill(); ctx.fillStyle = winter ? '#dfe4e6' : '#4f7a3a'; ctx.beginPath(); ctx.ellipse(x, y - hh * 0.5, p.rx * z * 0.7, p.ry * z * 0.62, 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.strokeRect(x - p.rx * z * 0.5, y - hh * 0.5 - p.ry * z * 0.4, p.rx * z, p.ry * z * 0.8); break; }
    case 'wall': { const hh = p.h * k; ctx.strokeStyle = '#7c7a74'; ctx.lineWidth = Math.max(2, z * 0.12); ctx.strokeRect(X0 + p.x * z, Y0 + p.y * z - hh, p.w * z, p.d * z); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(200,200,200,0.4)'; ctx.setLineDash([2, 3]); ctx.strokeRect(X0 + p.x * z, Y0 + p.y * z - hh - 2, p.w * z, p.d * z); ctx.setLineDash([]); break; }
  }
}
