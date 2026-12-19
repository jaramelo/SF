'use strict';
// =====================================================================
// CIDADE (0.75) — itens de cidade que faltavam do FUROS:
//  29 cruzamentos têm custo (semáforo atrasa; rotatória alivia; viaduto evita)
//  36 neve acumula nas ruas no inverno; garagem de limpa-neve abre caminho
//  35 peças e quebras: máquinas gastas quebram e só voltam com aço/eletrônicos
//  49 terremoto: reforço estrutural (prevenção) além da Defesa Civil (resgate)
//  45 microrrayon com modelos (padrão, verde, denso) e planta editável
// Simulação determinística: só rng().
// =====================================================================

// ---------- 29: cruzamentos ----------
let XING = null, XING_VER = -1, XING_G = null;
function xingMap() {
  if (XING && XING_G === G && XING_VER === (G.roadVer || 0) && XING.length === MAP_W * MAP_H) return XING;
  XING = new Uint8Array(MAP_W * MAP_H); XING_VER = G.roadVer || 0; XING_G = G;
  if (!G.streets) return XING;
  const deg = new Map();
  for (const s of G.streets.segs) { if (s.tunnel) continue; deg.set(s.a, (deg.get(s.a) || 0) + 1); deg.set(s.b, (deg.get(s.b) || 0) + 1); }
  const rb = G.roundabouts || [];
  for (const n of G.streets.nodes) {
    if ((deg.get(n.id) || 0) < 3) continue;
    const x = Math.floor(n.x), y = Math.floor(n.y); if (!inb(x, y)) continue;
    const round = rb.some(r => dist(r.x, r.y, n.x, n.y) <= r.R * 1.35);
    XING[idx(x, y)] = round ? 2 : 1;
  }
  return XING;
}
function xingStats() { const X = xingMap(); let sig = 0, nr = 0; for (let k = 0; k < X.length; k++) { if (X[k] === 1) sig++; else if (X[k] === 2) nr++; } return { sig, rnd: nr }; }
const XING_DELAY = { 1: 0.9, 2: 0.25 }; // tiles-equivalentes de espera em cada cruzamento

// ---------- 36: neve nas ruas ----------
const SNC = 10, SNW = Math.ceil(MAP_W / SNC), SNH = Math.ceil(MAP_H / SNC);
function snowCell(x, y) { return clamp(Math.floor(y / SNC), 0, SNH - 1) * SNW + clamp(Math.floor(x / SNC), 0, SNW - 1); }
function ensureSnow() { if (!G.snowSt || G.snowSt.length !== SNW * SNH) G.snowSt = new Array(SNW * SNH).fill(0); return G.snowSt; }
function snowAt(k) { if (!G.snowSt) return 0; return G.snowSt[snowCell(k % MAP_W, (k / MAP_W) | 0)] || 0; }
const PLOW_R = 45;
function snowDay() {
  const S = ensureSnow(), winter = seasonIdx() === 3;
  if (winter) {
    const fall = rng() < 0.55 ? 0.12 + rng() * 0.3 : 0.02;           // nevasca ou garoa de neve
    for (let i = 0; i < S.length; i++) S[i] = Math.min(1.5, S[i] + fall);
    G.snowFall = fall;
  } else { for (let i = 0; i < S.length; i++) S[i] = Math.max(0, S[i] - 0.5); G.snowFall = 0; }
}
function snowHour() {
  const S = G.snowSt; if (!S) return;
  let any = false; for (let i = 0; i < S.length; i++) if (S[i] > 0.02) { any = true; break; } if (!any) return;
  for (const b of G.buildings) {
    if (!b.built || !B[b.type].plow || b.priority === 0) continue;
    const f = (b.eff || 0) * 0.06; if (f <= 0) continue;
    const cx = bcx(b), cy = bcy(b), r = PLOW_R / SNC;
    const c0 = Math.floor(cx / SNC), r0 = Math.floor(cy / SNC);
    // prioridade: as células com mais neve dentro do raio
    for (let j = Math.max(0, Math.floor(r0 - r)); j <= Math.min(SNH - 1, Math.ceil(r0 + r)); j++)
      for (let i = Math.max(0, Math.floor(c0 - r)); i <= Math.min(SNW - 1, Math.ceil(c0 + r)); i++) {
        if (Math.hypot(i - c0, j - r0) > r) continue;
        const k = j * SNW + i; if (S[k] > 0) S[k] = Math.max(0, S[k] - f * (0.6 + S[k]));
      }
    G.res.diesel = Math.max(0, (G.res.diesel || 0) - 0.04 * b.eff); // combustível dos caminhões
  }
}
function snowAvgUrban() {
  const S = G.snowSt; if (!S) return 0; let s = 0, n = 0;
  for (const b of G.buildings) if (b.built && B[b.type].housing) { s += S[snowCell(bcx(b), bcy(b))]; n++; }
  return n ? s / n : 0;
}

// ---------- 35: peças e quebras ----------
function repairSteel(b) { return clamp(Math.sqrt(b.w * b.h) * 1.6, 2, 14); }
function breakdownDay() {
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || !d.workers || !(d.out || d.modes || d.gen)) continue;
    if (b.broken && (b.condition || 0) >= 55) { b.priority = b.broken.prio || 2; delete b.broken; G.dirtyB = true; log(`${d.name} voltou a operar (já reparado).`, 'good'); continue; } // reparo manual/outro já trocou as peças
    if (b.broken) {
      // conserto: equipe de manutenção usa aço e eletrônicos (ou o dobro de aço)
      const steel = repairSteel(b), elec = steel * 0.25;
      const hasE = (G.res.electronics || 0) >= elec, needS = hasE ? steel : steel * 2;
      if ((G.res.steel || 0) >= needS) {
        b.broken.days = (b.broken.days || 0) + 1;
        if (b.broken.days >= 2) {
          G.res.steel -= needS; if (hasE) G.res.electronics -= elec;
          b.priority = b.broken.prio || 2; b.condition = Math.max(b.condition, 55); delete b.broken; G.dirtyB = true;
          log(`${d.name} consertado (${needS.toFixed(1)} t de aço${hasE ? `, ${elec.toFixed(1)} t de eletrônicos` : ''}).`, 'good');
        }
      } else if (!b.broken.warned) { b.broken.warned = true; log(`${d.name} parado à espera de peças: faltam ${needS.toFixed(1)} t de aço no estoque.`, 'bad'); }
      continue;
    }
    if (b.priority === 0 || (b.eff || 0) < 0.05) continue;
    // a chance cresce rápido abaixo de 40% de condição (máquinas sem manutenção)
    const c = b.condition === undefined ? 100 : b.condition;
    if (c >= 40) continue;
    const p = (40 - c) / 40 * 0.12 * (d.furnace || d.gen ? 1.2 : 1) * (G.rules && G.rules.disasters === false ? 0.5 : 1);
    if (rng() < p) {
      b.broken = { prio: b.priority, days: 0, t: G.time }; b.priority = 0; b.lastEff = 0; G.dirtyB = true;
      log(`QUEBRA: ${d.name} parou — máquinas gastas (condição ${Math.round(c)}%). O conserto leva 2 dias e consome aço e eletrônicos.`, 'bad');
    }
  }
}

// ---------- 49: reforço estrutural ----------
function reinforceCost(b) { const a = Math.min(b.w * b.h, 40); return { concrete: Math.ceil(a * 2 + 4), steel: Math.ceil(a + 2), money: Math.ceil(a * 20 + 40) }; }
function reinforceBuilding(b, free) {
  if (!b || !b.built || b.reinforced || B[b.type].road) return { ok: false, why: 'Não se aplica' };
  const c = reinforceCost(b); if (!free && !canAfford(c)) return { ok: false, why: 'Materiais insuficientes' };
  if (!free) for (const k in c) G.res[k] -= c[k];
  b.reinforced = true; b.condition = Math.min(100, (b.condition || 100) + 10);
  return { ok: true, cost: c };
}
function reinforceArea(cx, cy, r, filter) {
  let n = 0, fail = 0;
  const list = G.buildings.filter(b => b.built && !b.reinforced && !B[b.type].road && dist(bcx(b), bcy(b), cx, cy) <= r && (!filter || filter(b)))
    .sort((a, b) => (B[b.type].housing ? b.residents || 0 : 0) - (B[a.type].housing ? a.residents || 0 : 0));
  for (const b of list) { const res = reinforceBuilding(b); if (res.ok) n++; else { fail++; break; } }
  return { n, left: list.length - n };
}

// ---------- 45: microrrayon com modelos ----------
const MICRO_MODELS = {
  padrao: { name: 'Padrão', gap: 1, extras: ['escolaPrimaria', 'mercado', 'caldeira'], desc: 'Blocos no perímetro, escola, mercado e caldeira no miolo.' },
  verde: { name: 'Verde', gap: 2.5, extras: ['parque', 'escolaPrimaria', 'parque', 'caldeira'], desc: 'Menos blocos, mais praças: moradores mais felizes, menos poluição.' },
  denso: { name: 'Denso', gap: 0.5, inner: true, extras: ['escolaPrimaria', 'mercado', 'caldeira', 'mercado'], desc: 'Blocos colados e uma segunda fileira interna: mais moradias, mais trânsito.' },
};

// ---------- ganchos ----------
(function hookCidade2() {
  // cruzamentos e neve deixam caminhões e ônibus mais lentos
  const ts = truckSpeed;
  truckSpeed = function (k) {
    let v = ts(k);
    const r = G.road[k];
    if (r >= 2 && seasonIdx() === 3) v /= 0.85;                       // o inverno genérico vira neve real
    if (r >= 2) { const s = snowAt(k); if (s > 0.05) v *= Math.max(0.35, 1 - 0.45 * Math.min(1.3, s)); }
    const x = XING && XING_VER === (G.roadVer || 0) ? XING[k] : xingMap()[k];
    if (x) v *= x === 1 ? 0.55 : 0.85;
    return v;
  };
  // neve reduz a capacidade das vias
  const cg = congestion;
  congestion = function (k) { const c = cg(k); if (!c) return c; const s = G.road[k] >= 2 ? snowAt(k) : 0; return s > 0.05 ? c * (1 + 0.8 * Math.min(1.3, s)) : c; };
  // atraso dos operários nos semáforos
  const th = trafficHour;
  trafficHour = function () {
    const r = th.apply(this, arguments);
    if (!G._tPaths || !G._tPaths.length) return r;
    const X = xingMap(), add = {};
    let tot = 0, n = 0;
    for (const t of G._tPaths) {
      let wait = 0; for (const k of t.path) if (X[k]) wait += XING_DELAY[X[k]] * (1 + Math.min(2, congestion(k)));
      const extra = wait / t.path.length; tot += extra; n++;
      const a = add[t.job] || (add[t.job] = [0, 0]); a[0] += extra; a[1]++;
    }
    for (const id in add) { const b = bById(+id); if (b) b.traffPen = clamp((b.traffPen || 0) + add[id][0] / add[id][1] * 0.35, 0, 0.35); }
    if (G.trafficStat) { const s = xingStats(); G.trafficStat.signals = s.sig; G.trafficStat.roundabouts = s.rnd; G.trafficStat.xDelay = n ? tot / n : 0; }
    return r;
  };
  // rotatórias ficam registradas para o mapa de cruzamentos
  const br = buildRoundabout;
  buildRoundabout = function (x, y) {
    const n = snapNode(x, y, 2.5), c = n ? [n.x, n.y] : [x, y], r = br.apply(this, arguments);
    if (r && r.ok) { (G.roundabouts = G.roundabouts || []).push({ x: c[0], y: c[1], R: r.R }); XING_VER = -1; }
    return r;
  };
  // terremoto: prédio reforçado aguenta muito mais (mesma sequência de sorteios)
  const eq = earthquake;
  earthquake = function () {
    const keep = [];
    for (const b of G.buildings) if (b.reinforced && b.built) { keep.push([b, b.condition]); b.condition = 135; }
    try { return eq.apply(this, arguments); }
    finally { for (const [b, c] of keep) { const lost = 135 - (b.condition === undefined ? 135 : b.condition); b.condition = clamp(c - lost * 0.4, 0, 100); } }
  };
  // microrrayon: modelo escolhido
  const pm = planMicrorrayon;
  planMicrorrayon = function (x0, y0, x1, y1, model) {
    const M = MICRO_MODELS[model || G.microModel || 'padrao'] || MICRO_MODELS.padrao;
    if (M === MICRO_MODELS.padrao) return pm.apply(this, arguments);
    // reaproveita a planta padrão e depois ajusta: remove blocos para o modelo verde, adiciona fileira interna no denso
    const nB = G.plans.b.length, r = pm.call(this, x0, y0, x1, y1);
    if (!r.ok) return r;
    const mine = G.plans.b.slice(nB), blocks = mine.filter(p => p.type === 'bloco'), extras = mine.filter(p => p.type !== 'bloco');
    if (model === 'verde' || M === MICRO_MODELS.verde) {
      const drop = blocks.filter((p, i) => i % 3 === 1);
      G.plans.b = G.plans.b.filter(p => !drop.includes(p));
      r.blocks -= drop.length;
      // praças no miolo: no quadrante livre e ao lado dos equipamentos
      if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0];
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, W = B.parque.w, spots = [];
      for (const [qx, qy] of [[(mx + x1) / 2, (my + y1) / 2], [(x0 + mx) / 2, (y0 + my) / 2], [(mx + x1) / 2, (y0 + my) / 2], [(x0 + mx) / 2, (my + y1) / 2]])
        for (const [ox, oy] of [[0, 0], [0, 4], [0, -4], [5, 0], [-5, 0]]) spots.push([Math.round((qx - W / 2 + ox) * 2) / 2, Math.round((qy - W / 2 + oy) * 2) / 2]);
      let parks = 0; for (const [px, py] of spots) { if (parks >= 3) break; const ok = planBuilding('parque', px, py, 0); if (ok && ok.ok) parks++; }
      r.parks = parks;
    } else {
      // denso: fileira interna paralela à de cima e à de baixo
      if (x0 > x1) [x0, x1] = [x1, x0]; if (y0 > y1) [y0, y1] = [y1, y0];
      const mx = (x0 + x1) / 2, rr = RTYPES().rua.width / 2, bw = B.bloco.w;
      for (const yy of [y0 + rr + 3.2, y1 - rr - 4.2]) for (let x = x0 + 2.5; x + bw <= x1 - 2.5; x += bw + 0.5) {
        if (Math.abs(x + bw / 2 - mx) < bw / 2 + 0.8) continue;
        const ok = planBuilding('bloco', x, yy, 0); if (ok && ok.ok) r.blocks++;
      }
    }
    r.homes = r.blocks * (B.bloco.housing || 250); r.buildings = G.plans.b.length - nB; r.model = M.name;
    return r;
  };
})();
// remove a planta de prédio (ou de via) sob o ponto — usado pela prévia editável (Alt+clique)
function removePlanAt(wx, wy) {
  if (!G.plans) return null;
  const i = G.plans.b.findIndex(p => wx >= p.px && wx < p.px + p.w && wy >= p.py && wy < p.py + p.h);
  if (i >= 0) return { kind: 'b', p: G.plans.b.splice(i, 1)[0] };
  let best = -1, bd = 1.2;
  G.plans.s.forEach((s, j) => { const pts = samplePolyline(s.p0, s.ctrl, s.p1); for (const q of pts) { const d = Math.hypot(q[0] - wx, q[1] - wy); if (d < bd) { bd = d; best = j; } } });
  if (best >= 0) return { kind: 's', p: G.plans.s.splice(best, 1)[0] };
  return null;
}

registerSystem({ name: 'neve_dia', phase: 'day', order: 12, fn: snowDay });
registerSystem({ name: 'neve_hora', phase: 'hour', order: 40, fn: snowHour });
registerSystem({ name: 'quebras', phase: 'day', order: 62, fn: breakdownDay });
