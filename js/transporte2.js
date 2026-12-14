'use strict';
// =====================================================================
// TRANSPORTE 2 (0.21): desvio de trânsito, desgaste da via, última
// milha (van de loja) e aeroporto civil. Trem de carga já existia
// (estações com lista de carga e vagões em rail.js).
// =====================================================================

// ---------- desvio: motoristas migram para o que está menos engarrafado ----------
function trafficDetourHour() {
  if (typeof TRAF === 'undefined' || !TRAF) return;
  let moved = 0;
  for (let k = 0; k < TRAF.length && moved < 400; k += 7) {
    if (TRAF[k] < 2) continue;
    const c = congestion(k); if (c < 1) continue;
    const x = k % MAP_W, y = (k / MAP_W) | 0;
    let best = -1, bc = c;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
      const nk = idx(nx, ny); if (!G.road[nk]) continue;
      const nc = congestion(nk); if (nc < bc - 0.2) { bc = nc; best = nk; }
    }
    if (best >= 0) { const q = Math.min(TRAF[k] * 0.05, 1); TRAF[k] -= q; TRAF[best] += q; moved++; }
  }
}

// ---------- desgaste da via: trânsito gasta o asfalto, manutenção conserta ----------
function roadWearDay() {
  if (!G.roadWear || G.roadWear.length !== MAP_W * MAP_H) G.roadWear = new Uint8Array(MAP_W * MAP_H);
  if (typeof TRAF === 'undefined' || !TRAF) return;
  let total = 0;
  for (let k = 0; k < TRAF.length; k++) {
    const w = G.roadWear[k];
    if (TRAF[k] > 1.5 && w < 255) G.roadWear[k] = Math.min(255, w + Math.min(3, TRAF[k] * 0.1));
    else if (w > 0) G.roadWear[k] = w > 1 ? w - 1 : 0; // reparo: baixa de 1 em 1 (Uint8Array truncaria 0,5)
    total += G.roadWear[k];
  }
  const cost = total * 0.0005;
  if (cost > 0.01 && G.res.money > 0) G.res.money -= cost;
  G._roadUpkeepDay = cost;
}
(function hookTruckSpeed() {
  if (typeof truckSpeed !== 'function') return;
  const ts = truckSpeed;
  truckSpeed = function (k) {
    let v = ts.apply(this, arguments);
    const w = (G.roadWear && G.roadWear[k]) || 0;
    if (w) v *= Math.max(0.6, 1 - w / 255 * 0.4); // via gasta = caminhão lento
    return v;
  };
})();

// ---------- última milha: van leve abastece lojas famintas do depósito vizinho ----------
function lastMileDay() {
  if (G._lastMileDay === Math.floor(G.time)) return;
  G._lastMileDay = Math.floor(G.time);
  const depots = G.buildings.filter(b => b.built && B[b.type].storage);
  if (!depots.length) return;
  for (const shop of G.buildings) {
    if (!shop.built || !B[shop.type].shop) continue;
    const lowK = ['food', 'goods'].find(k => (shop.store[k] || 0) < 2);
    if (!lowK) continue;
    let best = null, bd = 1e9;
    for (const dp of depots) { const q = dp.store[lowK] || 0; if (q < 2) continue; const d = dist(bcx(dp), bcy(dp), bcx(shop), bcy(shop)); if (d < bd) { bd = d; best = dp; } }
    if (!best || bd > 60 || G.res.diesel < 0.2) continue;
    const q = Math.min(2, best.store[lowK]);
    best.store[lowK] -= q; shop.store[lowK] = (shop.store[lowK] || 0) + q; G.res.diesel -= 0.2;
  }
}

// ---------- aeroporto civil: acesso ao mercado internacional ----------
function hasCivilAirport() { return G.buildings.some(b => b.built && b.type === 'aeroportoCivil'); }
(function hookAirport() {
  if (typeof regionPriceMult === 'function') {
    const rp = regionPriceMult;
    regionPriceMult = function (fid, res, buying) { const m = rp.apply(this, arguments); return hasCivilAirport() ? m * (buying ? 0.92 : 1.08) : m; };
  }
  if (typeof deliverRegional === 'function') {
    const dr = deliverRegional;
    deliverRegional = function (id, k, q) {
      if (!hasCivilAirport() || !G.caravans) return dr.apply(this, arguments);
      const saved = G.caravans.length;
      const r = dr.apply(this, arguments);
      const cv = G.caravans[G.caravans.length - 1];
      if (cv && G.caravans.length > saved) cv.arrive = G.time + (cv.arrive - G.time) * 0.5; // frete aéreo chega na metade do tempo
      return r;
    };
  }
})();

registerSystem({ name: 'transp_desvio', phase: 'hour', order: 17, fn: trafficDetourHour });
registerSystem({ name: 'transp_desgaste', phase: 'day', order: 74, fn: roadWearDay });
registerSystem({ name: 'transp_ultima_milha', phase: 'day', order: 75, fn: lastMileDay });
