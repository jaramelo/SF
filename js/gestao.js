'use strict';
// =====================================================================
// GESTÃO (0.20): privatização de prédios estatais (viram lote de zona),
// praça desenhável com manutenção, calor por distrito e rotas de carga
// como funções (chamáveis pela UI e pelo lockstep do PvP).
// =====================================================================

// ---------- privatização ----------
function zoneCodeForBuilding(b) {
  const d = B[b.type], kind = d.housing ? 'res' : d.shop ? 'com' : d.workers && !d.farm ? 'ind' : d.farm ? 'agr' : null;
  if (!kind) return null;
  for (const c in ZONES()) if (ZONES()[c].demand === kind) return +c;
  return null;
}
function privatizeBuilding(b, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'bact', bid: b.id, act: 'priv' }); return null; }
  if (!b || !b.built || b.zone || B[b.type].road || b.type === 'prefeitura' || B[b.type].wall) return 'Este prédio não pode ser privatizado.';
  const code = zoneCodeForBuilding(b);
  if (code === null) return 'Não há zona correspondente ao uso deste prédio.';
  let val = 0; for (const k in (B[b.type].cost || {})) val += B[b.type].cost[k] * (RES[k] ? RES[k].price : 1) * 0.6;
  val = Math.round(val);
  G.res.money += val;
  Object.assign(b, { zone: code, level: 0, var: (rng() * 4) | 0, selfBuild: false, up: 0, down: 0 });
  log(`${B[b.type].name} privatizado por ${val}₴: agora é lote da zona ${ZONES()[code].name}, sujeito a valorização e decadência.`, 'event');
  return null;
}

// ---------- pausar/retomar obra ----------
function toggleWorkPause(b, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'bact', bid: b.id, act: 'pause' }); return null; }
  if (!b || b.built) return 'Só obras em andamento podem ser pausadas.';
  b.workPaused = !b.workPaused;
  log(b.workPaused ? `Obra de ${B[b.type].name} pausada (materiais e equipe ficam reservados).` : `Obra de ${B[b.type].name} retomada.`, 'event');
  return null;
}

// ---------- praça desenhável (com manutenção) ----------
function ensurePlaza() { if (!G.plaza || G.plaza.length !== MAP_W * MAP_H) G.plaza = new Uint8Array(MAP_W * MAP_H); }
function paintPlaza(wx, wy, r, code) {
  ensurePlaza();
  const cx = Math.floor(wx), cy = Math.floor(wy); let n = 0;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (!inb(x, y) || dist(x, y, cx, cy) > r) continue;
    const k = idx(x, y);
    if (code) {
      if (G.plaza[k] || G.bgrid[k] || G.road[k] || G.terrain[k] === T.WATER || G.terrain[k] === T.RUBBLE) continue;
      if (!canAfford({ concrete: 0.5 })) { return n ? n : -1; }
      pay({ concrete: 0.5 }); G.plaza[k] = 1; n++;
    } else if (G.plaza[k]) { G.plaza[k] = 0; n++; }
  }
  if (n) G.plazaVer = (G.plazaVer || 0) + 1;
  return n;
}
function plazaTiles() { ensurePlaza(); let t = 0; for (let k = 0; k < G.plaza.length; k++) if (G.plaza[k] && !G.bgrid[k]) t++; return t; }
function plazaDay() {
  ensurePlaza();
  const tiles = plazaTiles();
  G._plazaUpkeepDay = tiles * 0.002;
  if (!tiles) return;
  G.res.money -= G._plazaUpkeepDay;
  if (G.landVal) for (let k = 0; k < G.plaza.length; k++) {
    if (!G.plaza[k] || G.bgrid[k]) continue;
    const x = k % MAP_W, y = (k / MAP_W) | 0;
    const ck = clamp((y / PC) | 0, 0, PH - 1) * PW + clamp((x / PC) | 0, 0, PW - 1);
    G.landVal[ck] = clamp(G.landVal[ck] + 1, 0, 100);
  }
}
registerSystem({ name: 'praca', phase: 'day', order: 69, fn: plazaDay });

// ---------- calor por distrito (MP-safe) ----------
function setDistrictHeat(id, off, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'dheat', id, off }); return; }
  id = +id;
  G.heatOffDistricts = G.heatOffDistricts || {};
  G.heatOffDistricts[id] = !!off;
  for (const b of G.buildings) if (districtOf(b) === id) b.heatOff = !!off;
  log(off ? 'Calor desligado no distrito (economia de combustível).' : 'Calor religado no distrito.', 'event');
}

// ---------- rotas fixas de carga (MP-safe) ----------
function addCargoRoute(from, to, res, amount, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'cargoAdd', from, to, res, amount }); return null; }
  ensureFund();
  const a = bById(from), b = bById(to);
  if (!a || !b) return 'Prédio de origem ou destino não existe.';
  if (from === to) return 'Origem e destino iguais.';
  if (G.cargoRoutes.some(r => r.from === from && r.to === to && r.res === res)) return 'Rota idêntica já existe.';
  G.cargoRoutes.push({ from, to, res, amount: Math.max(1, Math.round(amount || 10)) });
  log(`Rota fixa: ${B[a.type].name} → ${B[b.type].name} (${RES[res] ? RES[res].short : res}, ${amount || 10}/dia).`, 'good');
  return null;
}
function removeCargoRoute(i, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'cargoDel', i }); return; }
  ensureFund();
  if (G.cargoRoutes[i]) G.cargoRoutes.splice(i, 1);
}
