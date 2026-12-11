'use strict';
// =====================================================================
// OFICINA ESTADUAL DE ARMAMENTOS — física de projeto (Vol. III Parte I)
// =====================================================================

const SLOT_NAME = { main: 'Armamento principal', sec: 'Secundário / coaxial', roof: 'Teto (RWS)', armL: 'Braço esquerdo', armR: 'Braço direito', dorsal: 'Módulo dorsal' };

function cloneBP(bp) { return JSON.parse(JSON.stringify(bp)); }

function newBlueprint() {
  return { name: 'Projeto sem nome', chassis: 'hilux', engine: 'v8', armorType: 'rha', armor: { f: 10, s: 8, r: 0, t: 0 }, slope: { f: 20, s: 0 }, turret: 'none', stab: 0, sensor: 'peri', weapons: { main: 'kord' }, mods: {}, produced: 0 };
}

// Calcula todas as grandezas derivadas de um projeto.
function computeBP(bp) {
  const ch = CHASSIS[bp.chassis], en = ENGINES[bp.engine], at = ARMOR_TYPES[bp.armorType];
  const tu = TURRETS[bp.turret] || TURRETS.manned, st = STABS[bp.stab || 0], se = SENSORS[bp.sensor];
  const errors = [], warns = [], parts = [];
  const cost = { steel: 0, rha: 0, ligas: 0, electronics: 0, explosives: 0, diesel: 0, ammo: 0 };

  // --- Blindagem: massa = espessura × área × densidade / cos(inclinação)
  const A = bp.armor, S = bp.slope;
  const cosF = Math.cos((S.f || 0) * Math.PI / 180), cosS = Math.cos((S.s || 0) * Math.PI / 180);
  let armorMass = (A.f / 1000) * ch.area.f * at.density / cosF
    + 2 * (A.s / 1000) * ch.area.s * at.density / cosS
    + (A.r / 1000) * ch.area.r * at.density
    + (A.t / 1000) * ch.area.t * at.density;
  armorMass *= tu.armorMult;
  for (const k of ['f', 's', 'r', 't']) if (A[k] > ch.maxArmor) errors.push(`Blindagem ${({ f: 'frontal', s: 'lateral', r: 'traseira', t: 'do teto' })[k]} acima do máximo do chassi (${ch.maxArmor} mm).`);
  parts.push(['Chassi ' + (ch.name.split('"')[1] || ch.name), ch.base]);
  parts.push(['Motor: ' + en.name, en.mass]);
  parts.push(['Blindagem (' + (bp.armorType === 'rha' ? 'RHA' : 'Composta') + ')', armorMass]);
  if (bp.armorType === 'rha') cost.rha += armorMass; else { cost.ligas += armorMass * 0.6; cost.rha += armorMass * 0.25; }

  // --- Armas
  let weapMass = 0, kW = tu.kW + st.kW + se.kW, maxRecoil = 0, ammoLots = 0;
  const weaponList = [];
  for (const slot of ch.slots) {
    const wid = bp.weapons[slot];
    if (!wid) continue;
    const w = WEAPONS[wid];
    if (!w) continue;
    if (!w.slots.includes(slot)) { errors.push(`${w.name} não pode ir em "${SLOT_NAME[slot]}".`); continue; }
    weapMass += w.mass; kW += w.kW || 0;
    cost.electronics += w.electronics || 0;
    maxRecoil = Math.max(maxRecoil, w.recoil);
    ammoLots += w.mag / w.perLot;
    weaponList.push({ slot, id: wid });
    parts.push([SLOT_NAME[slot] + ': ' + w.name, w.mass]);
  }
  for (const s in bp.weapons) if (bp.weapons[s] && !ch.slots.includes(s)) warns.push(`Slot "${SLOT_NAME[s]}" não existe neste chassi (ignorado).`);
  if (!weaponList.length) warns.push('Projeto sem armamento (veículo de apoio).');

  // --- Módulos
  let modMass = 0, height = ch.height;
  for (const m in bp.mods) {
    if (!bp.mods[m]) continue;
    const md = MODULES[m];
    modMass += md.mass; kW += md.kW || 0;
    cost.electronics += md.electronics || 0; cost.steel += md.steel || 0; cost.explosives += md.explosives || 0;
    height += md.height || 0;
    parts.push([md.name, md.mass]);
  }
  parts.push(['Sensores: ' + se.name, se.mass]);

  const total = ch.base + en.mass + armorMass + weapMass + modMass + se.mass;
  const load = (total - ch.base) / ch.payload;
  if (load > 1.10) errors.push(`SOBRECARGA CRÍTICA: ${(load * 100).toFixed(0)}% da carga útil. Bloqueio de engenharia (>110%).`);
  else if (load > 1.0) warns.push(`Sobrecarga leve (${(load * 100).toFixed(0)}%): vida útil da suspensão −60%, risco de quebra de eixo/vazamento hidráulico.`);

  // --- Recuo / tombamento (τ = F · h)
  if (maxRecoil > ch.recoil) errors.push(`Recuo excessivo: a estrutura (classe ${ch.recoil}) tomba ou trinca ao disparar uma arma classe ${maxRecoil}. Use chassi mais pesado, quadrúpede ancorado ou plataforma de caminhão.`);
  else if (maxRecoil === ch.recoil && ch.cls === 'perna' && !ch.anchor && maxRecoil > 0) warns.push('Recuo no limite para um bípede: precisão −25% (oscila ao disparar).');
  for (const wl of weaponList) {
    const w = WEAPONS[wl.id];
    if (w.minMass && total < w.minMass) errors.push(`${w.name} exige veículo acima de ${w.minMass} t para absorver o recuo (atual ${total.toFixed(1)} t).`);
  }

  // --- Mobilidade
  const pw = en.cv / total;
  const refPW = ch.cls === 'perna' ? 16 : 20;
  let spdFactor = Math.min(1, Math.sqrt(pw / refPW));
  if (load > 1) spdFactor *= 0.85;
  const vRoad = ch.vRoad * spdFactor, vOff = ch.vOff * spdFactor;
  const pressure = (total * 1000 * 9.81) / (ch.contact * 10000); // N/cm²
  if (pw < 12) warns.push(`Relação peso-potência ${pw.toFixed(1)} cv/t: uma lesma, mal sobe morros.`);
  if (ch.cls === 'roda' && pw > 30) { /* ok */ }

  // --- Elétrico
  const kWe = en.kWe;
  const battery = bp.mods.battery ? 30 : 0;
  const deficit = Math.max(0, kW - kWe);
  if (deficit > 0 && !battery) warns.push(`Consumo elétrico ${kW.toFixed(1)} kW > alternador ${kWe} kW: sensores e jammer desligam em combate prolongado. Instale banco de baterias.`);
  const batteryMin = deficit > 0 ? (battery / deficit) * 60 : Infinity;

  // --- Proteção efetiva
  const eff = (t, slope) => ({ ke: t * at.ke / Math.cos(slope * Math.PI / 180), heat: t * at.heat / Math.cos(slope * Math.PI / 180) });
  const prot = { f: eff(A.f, S.f || 0), s: eff(A.s, S.s || 0), r: eff(A.r, 0), t: eff(A.t, 0) };

  // --- Custos
  cost.steel += ch.steel + en.steel + weapMass * 0.7 + (tu === TURRETS.manned ? 0.5 : 0);
  cost.ligas += en.ligas || 0;
  cost.electronics += (en.electronics || 0) + tu.electronics + st.electronics + se.electronics;
  cost.diesel = ch.fuel / DIESEL_L_PER_T;
  cost.ammo = ammoLots;
  const std = Math.min(0.35, (bp.produced || 0) * 0.05);
  for (const k in cost) if (k !== 'diesel' && k !== 'ammo') cost[k] = +(cost[k] * (1 - std)).toFixed(2);
  const days = +((1.2 + total * 0.12 + cost.electronics * 0.08) * (1 - std)).toFixed(1);

  // --- Assinaturas
  let detect = 1.0;
  if (ch.cls === 'perna') detect *= 1.3; // perfil alto
  if (ch.height < 2.4) detect *= 0.9;
  if (bp.mods.camo) detect *= 0.7;
  const heatSig = en.heat;
  const fuelLph = en.lph * Math.max(0.6, Math.min(1.6, total / (ch.base + ch.payload * 0.7)));
  const autonomyH = ch.fuel / fuelLph;

  if (ch.hydraulic) warns.push('Pernas hidráulicas: manutenção preventiva a cada 24 h de marcha (desgaste alto fora do raio de suprimento).');
  if (bp.engine === 'turbina') warns.push('Turbina: escapamento a 600 °C é um farol em câmeras FLIR inimigas e bebe o dobro de combustível.');
  if (bp.mods.era) warns.push('ERA fere infantaria aliada a menos de 8 m do veículo.');

  return {
    total, load, pw, vRoad, vOff, pressure, kW, kWe, battery, batteryMin, prot, cost, days, detect, heatSig,
    fuelL: ch.fuel, fuelLph, autonomyH, height, crew: ch.crew, parts, errors, warns, weaponList, std,
    sightDay: se.day, sightNight: se.night, fcs: se.fcs, thermal: !!se.thermal, cls: ch.cls,
  };
}

function bpCanAfford(st, res) {
  for (const k in st.cost) if ((res[k] || 0) < st.cost[k] - 1e-6) return false;
  return true;
}
