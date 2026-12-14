'use strict';
// =====================================================================
// NECESSIDADES, LOJAS E EDUCAÇÃO — Fase 5
// Moradores comem da loja do bairro (abastecida por caminhão); sem loja,
// buscam ração nos armazéns centrais (penalidade). Cada moradia tem uma
// satisfação 0–100 composta por: comida, bens, saúde, educação, lazer,
// calor e água. A média ponderada entra na moral; bairros infelizes
// alimentam o mercado negro.
// =====================================================================

const SHOP_R = 38, SCHOOL_R = 62, HEALTH_R = 94, LEISURE_R = 62; // tiles de 16 m (≈0,6 / 1 / 1,5 / 1 km)
const FOOD_PP = 0.0012, GOODS_PP = 0.0004; // t por pessoa por dia
const NEED_W = { food: 25, goods: 12, health: 15, edu: 10, leisure: 13, heat: 13, water: 12 };
const NEED_NAME = { food: 'Comida (loja)', goods: 'Bens de consumo', health: 'Saúde', edu: 'Escola', leisure: 'Lazer/culto', heat: 'Calor', water: 'Água' };

function svcNear(b, pred, r) {
  let best = null, bd = r;
  for (const s of G.buildings) { if (!s.built || !pred(s)) continue; const d = dist(bcx(s), bcy(s), bcx(b), bcy(b)); if (d <= bd) { bd = d; best = s; } }
  return best;
}

function needsHour(h) {
  svcRefresh();
  const homes = G.buildings.filter(b => b.built && B[b.type].housing);
  const cold = getTemp() < 5;
  let foodNeed = 0, foodGot = 0, satW = 0, satSum = 0, eduRes = 0, resTot = 0;
  for (const s of G.buildings) if (s.built && B[s.type].shop) s.served = 0;
  for (const s of G.buildings) if (s.built && B[s.type].school) s.served = 0;
  for (const b of homes) {
    const res = b.residents || 0; resTot += res;
    if (res <= 0) { b.sat = b.sat || 50; continue; }
    const n = b.needs || (b.needs = {});
    // comida e bens
    const shop = svcReach(b, 'shop', s => s.eff > 0.15);
    const fNeed = res * FOOD_PP * h * G.ration, gNeed = res * GOODS_PP * h;
    foodNeed += fNeed;
    let fGot = 0, gGot = 0;
    if (shop) {
      fGot = takeLocal(shop, 'food', fNeed); gGot = takeLocal(shop, 'goods', gNeed); shop.served += res; shop.servedDay = (shop.servedDay || 0) + res; // served = 1 hora (UI); servedDay = receita da empresa
    }
    let fromDepot = 0;
    if (fGot < fNeed - 1e-6) { const before = RESRAW.food; G.res.food -= (fNeed - fGot); fromDepot = before - RESRAW.food; }
    foodGot += fGot + fromDepot;
    const fr = fNeed > 0 ? (fGot + fromDepot) / fNeed : 1;
    n.food = fNeed > 0 ? Math.min(1, fGot / fNeed + 0.5 * fromDepot / fNeed) * (fr < 0.99 ? fr : 1) : 1;
    n.goods = gNeed > 0 ? Math.min(1, gGot / gNeed) : 1;
    // serviços
    const hosp = svcReach(b, 'health', s => s.eff > 0.2);
    n.health = hosp ? Math.min(1, hosp.eff + 0.2) * (RESRAW.medicine > 0 ? 1 : 0.6) * (SVC().hlevel[B[hosp.type].hlevel || 3] || 1) : 0;
    if (hosp && typeof svcCapFactor === 'function') { n.health *= svcCapFactor(hosp, 'health'); hosp._loadNext = (hosp._loadNext || 0) + res; } // lotado = atendimento pior
    const school = svcReach(b, 'school', s => s.eff > 0.2), sc2 = svcReach(b, 'school2', s => s.eff > 0.2);
    n.edu = school ? Math.min(1, school.eff + 0.2) * (sc2 ? 1 : 0.8) : (sc2 ? 0.4 : 0);
    if (school && typeof svcCapFactor === 'function') { const kids = res * (G.demo ? G.demo.c : 0.22); n.edu *= svcCapFactor(school, 'school'); school._loadNext = (school._loadNext || 0) + kids; }
    if (svcReach(b, 'creche', s => s.staff > 0.2)) n.edu = Math.min(1, n.edu + 0.1);
    if (school) { school.served += res; eduRes += res; }
    const leis = svcReach(b, 'leisure', s => s.eff > 0.2 || !B[s.type].workers);
    n.leisure = leis ? 1 : 0;
    if (leis && typeof svcCapFactor === 'function') { n.leisure *= svcCapFactor(leis, 'leisure'); leis._loadNext = (leis._loadNext || 0) + res; }
    n.heat = cold ? (b.heated ? 1 : (b.heatRatio || 0) * 0.6) : 1;
    n.water = (b.type === 'favela' || b.type === 'z_barraco') ? 0.3 : (b.watered || 0);
    let sat = 0; for (const k in NEED_W) sat += NEED_W[k] * (n[k] || 0);
    if (b.type === 'favela') sat *= 0.7;
    if (leis) sat = Math.max(sat, 38); // neighborhood bonus: leisure nearby floors satisfaction
    if (housingMult() > 1 && b.type !== 'favela') sat -= 8; // kommunalka: cozinha e banheiro divididos
    if (b.condition !== undefined && b.condition < 50) sat -= (50 - b.condition) * 0.4; // infiltração, mofo, elevador parado
    if (B[b.type].housing >= 200 && !leis) sat -= 5; // blocos densos sem praça: claustrofobia
    b.sat = (b.sat === undefined ? sat : b.sat + (sat - b.sat) * 0.08);
    satW += res; satSum += b.sat * res;
  }
  // ração extra de soldados e prisioneiros (quartel, direto dos armazéns)
  const extra = (soldierCount() * 0.0006 * (G.laws.moeda === 'vales' ? 2 : 1) + G.pop.prisoners * 0.0009) * h;
  const before = RESRAW.food; G.res.food -= extra; foodGot += before - RESRAW.food; foodNeed += extra;
  // pessoas sem moradia comem do armazém
  // sem-teto só comem onde há refeitório/assistência; os demais passam fome (efeitos em polimento.js)
  const homeless = Math.max(0, totalPop() - resTot);
  let soupCap = 0; for (const s of G.buildings) if (s.built && B[s.type].soup) soupCap += B[s.type].soup * Math.max(0.2, s.eff || (B[s.type].workers ? s.staff || 0 : 1));
  const fed = Math.min(homeless, soupCap); G.hungryHomeless = Math.max(0, homeless - fed); G.homeless = homeless;
  if (fed > 0) { const need = fed * FOOD_PP * h * G.ration; const b0 = RESRAW.food; G.res.food -= need; foodGot += b0 - RESRAW.food; foodNeed += need; }
  G.dayFood.need += foodNeed; G.dayFood.got += foodGot;
  G.satAvg = satW ? satSum / satW : 50;
  G.eduCov = resTot ? eduRes / resTot : 0;
}

// Formação: escola técnica (operários → engenheiros) e universidade (engenheiros → cientistas)
function educationDay() {
  const P = G.pop, cov = G.eduCov || 0;
  if (G.laws.jornada === 'total') return; // jovens nas fábricas
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    if (d.techSchool) { b.acc = (b.acc || 0) + b.eff * (0.25 + 0.75 * cov); while (b.acc >= 1 && P.commoners > 100) { b.acc -= 1; P.commoners--; P.engineers++; } }
    if (d.university) { b.acc = (b.acc || 0) + b.eff * 0.5 * (0.3 + 0.7 * cov); while (b.acc >= 1 && P.engineers > 10) { b.acc -= 1; P.engineers--; P.scientists = (P.scientists || 0) + 1; } }
  }
}

// ---------- Renderização ----------
function satColor(s) { const t = clamp((s - 20) / 60, 0, 1); return `rgba(${Math.round(220 - 140 * t)},${Math.round(80 + 120 * t)},70,0.5)`; }
function drawNeedsOverlay() {
  const z = cam.z;
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    if (d.housing && b.sat !== undefined) { const [x, y] = w2s(b.x, b.y); ctx.fillStyle = satColor(b.sat); ctx.fillRect(x, y, b.w * z, b.h * z); if (z >= 12) { ctx.fillStyle = '#fff'; ctx.font = `${Math.max(9, z * 0.5)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(Math.round(b.sat), x + b.w * z / 2, y + b.h * z / 2 + 4); } }
    const r = d.shop ? SHOP_R : d.school ? SCHOOL_R : d.health ? HEALTH_R : d.leisure ? LEISURE_R : 0;
    if (r) { const [x, y] = w2s(bcx(b), bcy(b)); ctx.strokeStyle = d.shop ? 'rgba(217,155,38,0.5)' : d.school ? 'rgba(159,211,255,0.5)' : d.health ? 'rgba(224,100,77,0.5)' : 'rgba(143,191,106,0.45)'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(x, y, r * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  }
}

registerSystem({ name: 'necessidades', phase: 'hour', order: 15, fn: needsHour });
registerSystem({ name: 'educacao', phase: 'day', order: 5, fn: educationDay });
