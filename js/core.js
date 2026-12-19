'use strict';
// =====================================================================
// NÚCLEO — registro de sistemas e versionamento de salvamento
// Cada sistema se registra com uma fase:
//   'frame' → a cada passo de simulação (dt em segundos de jogo)
//   'hour'  → uma vez por hora de jogo
//   'day'   → uma vez por dia de jogo
// A ordem (order) define a sequência dentro da fase. O tempo médio gasto
// por sistema fica em SYSTEMS[i].ms (útil para perfilar).
// =====================================================================

const SYSTEMS = [];
function registerSystem(s) {
  if (SYSTEMS.some(x => x.name === s.name)) return;
  SYSTEMS.push(Object.assign({ order: 100, enabled: true, ms: 0 }, s));
  SYSTEMS.sort((a, b) => a.order - b.order);
}
const _now = (typeof performance !== 'undefined' && performance.now) ? () => performance.now() : () => Date.now();
function runSystems(phase, dt) {
  for (const s of SYSTEMS) {
    if (s.phase !== phase || !s.enabled) continue;
    if (G && G.gameOver && s.stopOnGameOver !== false) continue;
    const t0 = _now();
    s.fn(dt);
    s.ms = s.ms * 0.95 + (_now() - t0) * 0.05;
  }
}

// ---------------------------------------------------------------------
// Ponte nativa (executável Tauri) e mods em tempo de execução
// ---------------------------------------------------------------------
const NATIVE = (typeof window !== 'undefined' && window.__TAURI__ && window.__TAURI__.core) ? window.__TAURI__.core : null;
// Mesmas regras de tools/build-data.js, mas mesclando DENTRO dos objetos de DATA
// (os aliases de data.js apontam para eles). Deve rodar antes de iniciar o jogo.
function mergeInto(target, over) {
  for (const k in over) {
    const v = over[k];
    if (v === null) { if (Array.isArray(target)) continue; delete target[k]; continue; }
    if (v && typeof v === 'object' && !Array.isArray(v) && v.$append && Array.isArray(target[k])) { target[k].push(...v.$append); continue; }
    if (DANGEROUS_KEYS.has(k)) continue; // mods/saves não podem mexer em prototypes
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) { mergeInto(target[k], v); continue; }
    target[k] = v;
  }
}
// saneamento de dados não confiáveis (save importado, snapshot do PvP, mods)
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
function sanitizeData(o, depth) {
  if (!o || typeof o !== 'object' || (depth || 0) > 40) return o;
  if (Array.isArray(o)) { for (const v of o) sanitizeData(v, (depth || 0) + 1); return o; }
  for (const k of Object.keys(o)) {
    if (DANGEROUS_KEYS.has(k)) { delete o[k]; continue; }
    sanitizeData(o[k], (depth || 0) + 1);
  }
  return o;
}
const RUNTIME_MODS = [];
function applyRuntimeMods(packs) {
  const ok = (packs || []).filter(p => p.meta && p.meta.enabled !== false).sort((a, b) => (a.meta.load_order || 100) - (b.meta.load_order || 100));
  for (const p of ok) {
    try {
      if (!p.tables || typeof p.tables !== 'object') { console.warn(`[mod ${p.dir}] sem tabela de conteudo: ignorado`); continue; }
      for (const [table, data] of Object.entries(p.tables)) {
        try {
          if (!(table in DATA)) { console.warn(`[mod ${p.dir}] tabela desconhecida: ${table}`); continue; }
          if (Array.isArray(DATA[table])) { if (!data || typeof data !== 'object') { console.warn(`[mod ${p.dir}] ${table}: dado invalido ignorado`); continue; } if (data.$append) DATA[table].push(...data.$append); else if (Array.isArray(data)) { DATA[table].length = 0; DATA[table].push(...data); } else console.warn(`[mod ${p.dir}] ${table}: esperado array ou $append, ignorado`); }
          else { if (!data || typeof data !== 'object' || Array.isArray(data)) { console.warn(`[mod ${p.dir}] ${table}: dado invalido ignorado`); continue; } mergeInto(DATA[table], data); }
        } catch (e) { console.warn(`[mod ${p.dir}] tabela ${table} ignorada: ${e.message}`); }
      }
    } catch (e) { console.warn(`[mod ${p.dir}] ignorado por erro: ${e.message}`); continue; }
    for (const e of p.errors || []) console.warn(`[mod ${p.dir}] ${e}`);
    RUNTIME_MODS.push(`${p.meta.name || p.dir} ${p.meta.version || ''}`.trim());
  }
  return RUNTIME_MODS.length;
}

// ---------------------------------------------------------------------
// Salvamento versionado
// ---------------------------------------------------------------------
// Compactação RLE de arrays tipados nos saves (o mapa de 8 km tem 250 mil tiles).
function packTA(a) {
  if (!a) return a; const out = []; let i = 0; const n = a.length;
  while (i < n) { const v = a[i]; let j = i + 1; while (j < n && a[j] === v) j++; out.push(v, j - i); i = j; }
  return { rle: out, n };
}
function unpackTA(x, Ctor) {
  if (!x) return x;
  if (Array.isArray(x)) return Ctor.from(x);
  if (x.rle) { const a = new Ctor(x.n); let p = 0; for (let i = 0; i < x.rle.length; i += 2) { a.fill(x.rle[i], p, p + x.rle[i + 1]); p += x.rle[i + 1]; } return a; }
  return x;
}
const SAVE_VERSION = 18;
// MIGRATIONS[n] converte um save da versão n para n+1
const MIGRATIONS = {
  1: d => { // pré-logística → fase 1
    d.trucks = d.trucks || []; d.links = d.links || []; d.roadVer = d.roadVer || 1;
    for (const b of d.buildings) { b.store = b.store || {}; b.rsv = b.rsv || {}; b.inc = b.inc || {}; }
    return d;
  },
  2: d => { // fase 1/2 → fase 3 (transporte)
    d.lines = d.lines || []; d.buses = d.buses || [];
    for (const b of d.buildings) if (b.need === undefined) b.need = null;
    return d;
  },
  3: d => { // fase 3 → fase 4 (redes de utilidade): redes construídas automaticamente ao carregar
    d.needsNetBootstrap = true; d.netVer = 1;
    return d;
  },
  15: d => { d.streets = d.streets || null; d.zone = d.zone || []; return d; },
  16: d => { // new products (plastico/vidro/papel/racao) and expanded trade: default zero stocks
    d.res = d.res || {};
    for (const k in RES) if (!(k in d.res)) d.res[k] = 0;
    if (d.region && d.region.fac) for (const f in d.region.fac) { const s = d.region.fac[f].stocks || (d.region.fac[f].stocks = {}); for (const k of ['goods', 'concrete', 'plastico', 'vidro', 'papel', 'racao']) if (!(k in s)) s[k] = 0; }
    return d;
  },
  14: d => { if (d.terrain && d.terrain.length && d.terrain.length !== MAP_W * MAP_H) throw new Error('Este save usa a escala antiga de 8 m e não pode ser convertido. Comece um jogo novo.'); return d; },
  13: d => { d.alert = false; return d; },
  12: d => { d.svcVeh = []; d.incidents = []; d.gangs = d.gangs || []; return d; },
  11: d => { d.laws = d.laws || {}; if (!d.laws.moradia) d.laws.moradia = 'fila'; return d; },
  10: d => { d.districts = d.districts || []; return d; },
  9: d => { // pesquisa → ruas vetoriais e zonas (ensureStreets vetoriza as estradas em tiles)
    d.streets = null;
    return d;
  },
  8: d => { // política → pesquisa (saves antigos ganham tudo pesquisado para não quebrar projetos existentes)
    d.needsResearchInit = true;
    return d;
  },
  7: d => { // mapa regional → política interna
    d.needsPoliticsInit = true;
    return d;
  },
  6: d => { // fase 6 → mapa regional
    d.needsRegionInit = true;
    return d;
  },
  5: d => { // fase 5 → fase 6 (ferrovia e fronteira)
    d.rail = null; d.trains = []; d.caravans = []; d.railVer = 1;
    for (const l of d.lines || []) if (!l.kind) l.kind = 'bus';
    return d;
  },
  4: d => { // fase 4 → fase 5 (necessidades e educação)
    d.pop.scientists = d.pop.scientists || 0;
    for (const b of d.buildings) if (b.type === 'escola') b.acc = 0;
    return d;
  },
  17: d => { // população unificada: jovens fora do total voltam aos commoners (idades só em G.demo)
    if (d.pop) { d.pop.commoners = (d.pop.commoners || 0) + Math.round(d.pop.youth || 0); delete d.pop.youth; d.pop.unsupported = Math.min(d.pop.unsupported || 0, d.pop.commoners); }
    return d;
  },
};
function migrateSave(d) {
  let v = d.saveVersion || (d.nets ? 4 : d.lines ? 3 : d.trucks ? 2 : 1);
  if (v > SAVE_VERSION) throw new Error(`Save da versão ${v} é mais novo que o jogo (${SAVE_VERSION}).`);
  while (v < SAVE_VERSION) { d = MIGRATIONS[v](d); v++; }
  d.saveVersion = SAVE_VERSION;
  return d;
}
// side controlled by the local player (1 only for the joining player of a PvP duel)
function mySide() { return G && G.mp && G.mp.active ? G.mp.side : 0; }
function seenByMe(u) { return mySide() === 0 ? u.seen0 : u.seen1; }
