'use strict';
// =====================================================================
// SOBERANIA DE FERRO — Constantes do motor
// O CONTEÚDO (prédios, armas, leis, facções...) vive em data/*.json e mods/,
// compilado em js/data.bundle.js por tools/build-data.js.
// =====================================================================

const TILE_M = 16;           // 1 tile = 16 m reais (escala real; mapa de 8 × 8 km)
const MAP_W = 500, MAP_H = 500;
const DAY_SEC = 180;         // segundos reais por dia de jogo (velocidade 1x)
// Em combate (ou com tropas em movimento) o relógio desacelera: as unidades andam em
// tempo real, então uma caminhada de 500 m custa horas de jogo, não dias.
const TACTICAL_DILATION = 15;
const SEASON_DAYS = 20;      // dias por estação (ano = 80 dias)
const RANGE_SCALE = 0.24;    // compressão tática de alcances (m reais -> m de mapa)
const COMBAT_H_PER_SEC = 1 / 60; // horas de motor por segundo real de combate
const SPEED_SCALE = 0.7;    // compressão de velocidade tática
const DIESEL_L_PER_T = 1180;

function mToTiles(m) { return (m * RANGE_SCALE) / TILE_M; }
function kmhToTps(kmh) { return (kmh / 3.6 / TILE_M) * SPEED_SCALE; }

const PAL = {
  slate: '#1E2226', concrete: '#5A6065', rust: '#6E473B', olive: '#4B533E',
  ochre: '#8C734B', asphalt: '#2B2E33', safety: '#D99B26', sodium: '#FF7A2F',
};

// ---------------------------------------------------------------------
// Terreno
// ---------------------------------------------------------------------
const T = { GRASS: 0, FOREST: 1, WATER: 2, COAL: 3, IRON: 4, OIL: 5, RUBBLE: 6, FIELD: 7, URANIUM: 8 };
const TERRAIN_NAME = ['Campo', 'Floresta', 'Rio', 'Jazida de Carvão', 'Jazida de Ferro', 'Poço/Xisto', 'Escombros', 'Lavoura', 'Urânio'];
// custo de movimento por classe de locomoção
const MOVE_COST = {
  inf:     [1.0, 1.4, Infinity, 1.0, 1.0, 1.0, 1.5, 1.1],
  roda:    [1.7, 4.0, Infinity, 1.7, 1.7, 1.7, Infinity, 2.2],
  lagarta: [1.25, 2.0, Infinity, 1.25, 1.25, 1.25, 4.5, 1.4],
  perna:   [1.1, 1.25, Infinity, 1.1, 1.1, 1.1, 1.3, 1.2],
};
const ROAD_COST = { inf: 0.85, roda: 0.55, lagarta: 0.8, perna: 0.95 };

// ---------------------------------------------------------------------
// Tabelas de conteúdo (data/*.json + mods)
// ---------------------------------------------------------------------
const RES = DATA.resources;
const RES_BAR = DATA.resourceBar;
const B = DATA.buildings;
const BUILD_CATS = DATA.buildCategories;
const SEASONS = DATA.seasons;
const LAWS = DATA.laws;
const LAW_DEFAULT = DATA.lawDefaults;
const CHASSIS = DATA.chassis;
const ENGINES = DATA.engines;
const ARMOR_TYPES = DATA.armorTypes;
const TURRETS = DATA.turrets;
const STABS = DATA.stabilizers;
const SENSORS = DATA.sensors;
const WEAPONS = DATA.weapons;
const MODULES = DATA.modules;
const INF = DATA.infantry;
const FACTIONS = DATA.factions;
const REF_BP = DATA.blueprints;
const ENEMY_BP = DATA.enemyBlueprints;
const NETWORKS = DATA.networks;
