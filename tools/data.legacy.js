'use strict';
// =====================================================================
// SOBERANIA DE FERRO — Dados de jogo (fonte da verdade unificada)
// Valores reconciliados entre GDD Mestre, Vol. II, Vol. III e Vol. IV.
// =====================================================================

const TILE_M = 8;            // 1 tile = 8 m reais
const MAP_W = 240, MAP_H = 180;
const DAY_SEC = 14;          // segundos reais por dia de jogo (velocidade 1x)
const SEASON_DAYS = 20;      // dias por estação (ano = 80 dias)
const RANGE_SCALE = 0.12;    // compressão tática de alcances (m reais -> m de mapa)
const COMBAT_H_PER_SEC = 1 / 60; // horas de motor por segundo real de combate
const SPEED_SCALE = 0.35;    // compressão de velocidade tática
const DIESEL_L_PER_T = 1180;

function mToTiles(m) { return (m * RANGE_SCALE) / TILE_M; }
function kmhToTps(kmh) { return (kmh / 3.6 / TILE_M) * SPEED_SCALE; }

const PAL = {
  slate: '#1E2226', concrete: '#5A6065', rust: '#6E473B', olive: '#4B533E',
  ochre: '#8C734B', asphalt: '#2B2E33', safety: '#D99B26', sodium: '#FF7A2F',
};

// ---------------------------------------------------------------------
// Estações (Cinturão Industrial Enferrujado)
// ---------------------------------------------------------------------
const SEASONS = [
  { id: 'prim', name: 'Primavera (degelo)', tmin: -2, tmax: 12, bearing: 13, farm: 0.6, tint: '#4d5a3c' },
  { id: 'ver', name: 'Verão', tmin: 12, tmax: 26, bearing: 40, farm: 1.2, tint: '#55603d' },
  { id: 'out', name: 'Outono (colheita)', tmin: -4, tmax: 10, bearing: 24, farm: 1.4, tint: '#6b5f3e' },
  { id: 'inv', name: 'Inverno', tmin: -30, tmax: -12, bearing: 30, farm: 0, tint: '#9aa1a6' },
];

// ---------------------------------------------------------------------
// Terreno
// ---------------------------------------------------------------------
const T = { GRASS: 0, FOREST: 1, WATER: 2, COAL: 3, IRON: 4, OIL: 5, RUBBLE: 6 };
const TERRAIN_NAME = ['Campo', 'Floresta', 'Rio', 'Jazida de Carvão', 'Jazida de Ferro', 'Poço/Xisto', 'Escombros'];
// custo de movimento por classe de locomoção
const MOVE_COST = {
  inf:     [1.0, 1.4, Infinity, 1.0, 1.0, 1.0, 1.5],
  roda:    [1.7, 4.0, Infinity, 1.7, 1.7, 1.7, Infinity],
  lagarta: [1.25, 2.0, Infinity, 1.25, 1.25, 1.25, 4.5],
  perna:   [1.1, 1.25, Infinity, 1.1, 1.1, 1.1, 1.3],
};
const ROAD_COST = { inf: 0.85, roda: 0.55, lagarta: 0.8, perna: 0.95 };

// ---------------------------------------------------------------------
// Recursos
// ---------------------------------------------------------------------
const RES = {
  money:      { name: 'Moeda', short: '₴', price: 1 },
  food:       { name: 'Alimentos (t)', short: 'Comida', price: 8 },
  coal:       { name: 'Carvão (t)', short: 'Carvão', price: 3 },
  iron:       { name: 'Minério de Ferro (t)', short: 'Minério', price: 4 },
  crude:      { name: 'Petróleo Bruto (t)', short: 'Petróleo', price: 6 },
  concrete:   { name: 'Concreto (t)', short: 'Concreto', price: 5 },
  steel:      { name: 'Aço Estrutural (t)', short: 'Aço', price: 12 },
  rha:        { name: 'Placas RHA (t)', short: 'RHA', price: 30 },
  ligas:      { name: 'Ligas/Cerâmica (t)', short: 'Ligas', price: 75 },
  diesel:     { name: 'Diesel (t)', short: 'Diesel', price: 14 },
  nafta:      { name: 'Nafta Química (t)', short: 'Nafta', price: 14 },
  explosives: { name: 'Pólvora/RDX (t)', short: 'Explos.', price: 32 },
  fertilizer: { name: 'Fertilizante (t)', short: 'Fertil.', price: 10 },
  ammo:       { name: 'Munição (lotes)', short: 'Munição', price: 26 },
  electronics:{ name: 'Eletrônicos (un)', short: 'Eletrôn.', price: 90 },
  medicine:   { name: 'Medicamentos (cx)', short: 'Remédio', price: 40 },
  narcotics:  { name: 'Narcóticos (kg×10)', short: 'Narcót.', price: 0 },
};
const RES_BAR = ['food', 'coal', 'iron', 'crude', 'concrete', 'steel', 'rha', 'ligas', 'diesel', 'nafta', 'explosives', 'fertilizer', 'ammo', 'electronics', 'medicine', 'narcotics'];

// ---------------------------------------------------------------------
// Edifícios
// in/out: por dia a 100% de eficiência
// ---------------------------------------------------------------------
const B = {
  prefeitura: { name: 'Palácio do Governo', cat: null, w: 3, h: 3, hp: 3500, housing: 60, power: 1, sight: 14, supply: 10, height: 9, color: '#4a4f55', storage: { accepts: '*', cap: 200 },
    desc: 'Sede do Estado. Se cair, a Cidade-Estado cai.' },
  bloco: { name: 'Bloco Habitacional (Khrushchyovka)', cat: 'hab', w: 2, h: 3, cost: { concrete: 30, steel: 6 }, days: 3, hp: 800, housing: 250, power: 0.6, heat: true, height: 7, color: '#77736b',
    desc: 'Barato, denso e fácil de aquecer. Sem praças, cantinas e clínicas por perto, gera claustrofobia e crime.' },
  tecnico: { name: 'Bairro Técnico', cat: 'hab', w: 2, h: 2, cost: { concrete: 20, steel: 10, electronics: 2 }, days: 4, hp: 500, housing: 60, engHousing: true, power: 0.8, heat: true, height: 4, color: '#8b8576',
    desc: 'Água quente 24h e segurança. Indispensável para reter e atrair engenheiros e médicos (evita fuga de cérebros).' },
  favela: { name: 'Favela / Acampamento', cat: null, w: 2, h: 2, hp: 150, housing: 140, height: 1.5, color: '#6b5b48',
    desc: 'Surge sozinha quando falta moradia. Moral baixa, doenças e recrutas para gangues.' },
  escritorio: { name: 'Escritório de Construção', cat: 'infra', w: 2, h: 2, cost: { concrete: 15, steel: 10 }, days: 2, hp: 400, workers: 40, in: { diesel: 0.5 }, power: 0.3, height: 2.5, color: '#8c734b', radius: 30,
    desc: 'Escavadeiras, betoneiras e operários. Cada escritório toca uma frente de obra estatal por vez dentro de 30 tiles. Os materiais chegam aos canteiros por caminhão.' },
  estrada: { name: 'Estrada de Terra', cat: 'log', w: 1, h: 1, cost: { concrete: 0.1 }, days: 0.05, hp: 0, road: 1,
    desc: 'Barata e lenta (caminhões a 60%). Vira lama na primavera e na chuva, e neve a deixa ainda pior. Ponte se construída sobre o rio.' },
  asfalto: { name: 'Estrada Asfaltada', cat: 'log', w: 1, h: 1, cost: { concrete: 0.6 }, days: 0.05, hp: 0, road: 2,
    desc: 'Velocidade plena para caminhões e veículos sobre rodas o ano todo. Pode ser construída sobre estrada de terra.' },
  distribuicao: { name: 'Escritório de Distribuição Rodoviária', cat: 'log', w: 3, h: 2, cost: { concrete: 20, steel: 20 }, days: 3, hp: 500, workers: 20, power: 0.3, dispatch: true, radius: 40, height: 2.5, color: '#7a6a3a',
    desc: 'Garagem de caminhões. Despacha automaticamente cargas entre produtores, armazéns e consumidores num raio de 40 tiles. Motoristas vêm do quadro de operários.' },
  ponto: { name: 'Ponto de Ônibus', cat: 'log', w: 1, h: 1, cost: { concrete: 1 }, days: 0.2, hp: 400, height: 1, color: '#4f7a8c',
    desc: 'Moradores a até 8 tiles embarcam aqui. Ao lado de uma estrada.' },
  garagem: { name: 'Garagem de Ônibus', cat: 'log', w: 3, h: 2, cost: { concrete: 20, steel: 15 }, days: 3, hp: 500, workers: 25, power: 0.3, in: { diesel: 0.2 }, height: 3, color: '#4f6a7a',
    desc: 'Motoristas e manutenção. Linhas são criadas com a ferramenta "Linha de Ônibus" (clique nos pontos e feche no primeiro).' },
  patio: { name: 'Pátio de Granel', cat: 'log', w: 3, h: 3, cost: { concrete: 15, steel: 5 }, days: 2, hp: 400, storage: { accepts: ['coal', 'iron', 'concrete', 'fertilizer'], cap: 600 }, height: 0.8, color: '#55524c',
    desc: 'Pilhas a céu aberto de carvão, minério, concreto e fertilizante (600 t).' },
  armazem: { name: 'Armazém de Carga Geral', cat: 'log', w: 3, h: 2, cost: { concrete: 25, steel: 12 }, days: 3, hp: 600, storage: { accepts: ['steel', 'rha', 'ligas', 'ammo', 'electronics', 'medicine', 'explosives', 'narcotics', 'food'], cap: 400 }, height: 4, color: '#6b6658',
    desc: 'Galpão para aço, blindagem, munição, eletrônicos, remédios e alimentos (400 t).' },
  silo: { name: 'Silo e Câmara Fria', cat: 'log', w: 2, h: 2, cost: { concrete: 25, steel: 8 }, days: 3, hp: 500, power: 0.3, storage: { accepts: ['food'], cap: 500 }, height: 6, color: '#8a8478',
    desc: 'Grãos e alimentos refrigerados (500 t). A comida da população sai daqui.' },
  tanque: { name: 'Parque de Tanques de Combustível', cat: 'log', w: 2, h: 2, cost: { steel: 20 }, days: 3, hp: 400, storage: { accepts: ['diesel', 'crude', 'nafta'], cap: 350 }, height: 3, color: '#7d8286', explosive: true,
    desc: 'Diesel, petróleo e nafta (350 t). Explode se atingido por artilharia.' },
  eta: { name: 'Estação de Tratamento de Água', cat: 'infra', w: 2, h: 2, cost: { concrete: 25, steel: 8 }, days: 3, hp: 500, workers: 12, eng: 1, power: 1.5, water: 2200, height: 2, color: '#5b6f78',
    desc: 'Filtragem com cloro e carvão ativado. Cobre ~2.200 pessoas; sem ela: disenteria e chumbo no sangue.' },
  termeletrica: { name: 'Usina Termelétrica a Carvão', cat: 'energia', w: 3, h: 3, cost: { concrete: 60, steel: 40 }, days: 8, hp: 1500, workers: 40, eng: 4, in: { coal: 26 }, gen: 45, heatRadius: 15, height: 10, color: '#5e6266', smoke: true,
    desc: '45 MW + aquecimento distrital em raio de 15 tiles. Se a manutenção cair no inverno, a caldeira racha.' },
  gerador: { name: 'Gerador a Diesel de Emergência', cat: 'energia', w: 1, h: 1, cost: { steel: 8 }, days: 1, hp: 200, workers: 2, in: { diesel: 1.6 }, gen: 6, height: 1.5, color: '#4b533e',
    desc: '6 MW queimando diesel que o exército também precisa.' },
  solar: { name: 'Campo Solar Improvisado', cat: 'energia', w: 2, h: 2, cost: { steel: 10, electronics: 4 }, days: 2, hp: 150, gen: 4, solar: true, height: 0.6, color: '#2d3a4a',
    desc: 'Baixa densidade, só de dia, metade no inverno.' },
  caldeira: { name: 'Caldeira Distrital', cat: 'energia', w: 2, h: 2, cost: { concrete: 15, steel: 15 }, days: 3, hp: 600, workers: 10, in: { coal: 8 }, heatRadius: 10, power: 0.4, height: 4, color: '#6a5f57', smoke: true,
    desc: 'Água superaquecida por tubulações isoladas. Aquece blocos e hospitais num raio de 10 tiles.' },
  fazenda: { name: 'Fazenda Mecanizada', cat: 'agro', w: 3, h: 3, cost: { concrete: 5, steel: 6 }, days: 2, hp: 200, workers: 30, in: { diesel: 0.25 }, boost: { fertilizer: 0.8 }, out: { food: 3.5 }, seasonal: true, height: 0.8, color: '#6d6a3a',
    desc: 'Trigo e batata. Depende da estação; fertilizante aumenta a colheita em 60%. Nada no inverno.' },
  estufa: { name: 'Estufa Hidropônica', cat: 'agro', w: 2, h: 2, cost: { concrete: 20, steel: 10, electronics: 3 }, days: 4, hp: 300, workers: 15, eng: 2, power: 6, out: { food: 1.6 }, height: 2, color: '#6f8b7a',
    desc: 'Vegetais frescos até no inverno subártico, a 6 MW por bloco.' },
  minaCarvao: { name: 'Mina de Carvão a Céu Aberto', cat: 'ind', w: 2, h: 2, cost: { concrete: 10, steel: 12 }, days: 3, hp: 400, workers: 60, eng: 2, power: 1.5, in: { diesel: 0.6, explosives: 0.08 }, out: { coal: 60 }, deposit: T.COAL, height: 2, color: '#3b3b3b',
    desc: 'Precisa estar sobre jazida de carvão. Silicose sem EPI.' },
  minaFerro: { name: 'Mina de Ferro', cat: 'ind', w: 2, h: 2, cost: { concrete: 12, steel: 14 }, days: 4, hp: 400, workers: 70, eng: 3, power: 3, in: { explosives: 0.15 }, out: { iron: 40 }, deposit: T.IRON, height: 3, color: '#6e473b',
    desc: 'Sobre jazida de ferro. Gás grisu explode se a ventilação elétrica falhar.' },
  poco: { name: 'Poço de Petróleo/Xisto', cat: 'ind', w: 2, h: 2, cost: { steel: 16 }, days: 3, hp: 300, workers: 15, power: 1, out: { crude: 22 }, deposit: T.OIL, height: 3, color: '#2f2f33',
    desc: 'Sobre jazida de petróleo/xisto.' },
  cimento: { name: 'Fábrica de Cimento e Concreto', cat: 'ind', w: 2, h: 2, cost: { steel: 10 }, days: 2, hp: 500, workers: 40, power: 2, in: { coal: 5 }, out: { concrete: 25 }, height: 4, color: '#7d7f80', smoke: true,
    desc: 'Calcário + carvão → concreto.' },
  altoForno: { name: 'Coqueria e Alto-Forno', cat: 'ind', w: 3, h: 3, cost: { concrete: 50, steel: 30 }, days: 8, hp: 1400, workers: 80, eng: 8, power: 10, in: { coal: 24, iron: 36 }, out: { steel: 20 }, furnace: true, height: 11, color: '#5a4a40', smoke: true,
    desc: 'CRÍTICO: sem energia sem desligamento controlado, o metal solidifica e a instalação é danificada.' },
  laminacao: { name: 'Laminação de Blindagem RHA', cat: 'ind', w: 2, h: 3, cost: { concrete: 30, steel: 30 }, days: 6, hp: 900, workers: 40, eng: 10, power: 14, in: { steel: 12 }, out: { rha: 8 }, height: 5, color: '#55585c',
    desc: 'Placas de aço homogêneo laminado para blindados.' },
  fundicao: { name: 'Fundição de Ligas e Cerâmica', cat: 'ind', w: 2, h: 2, cost: { concrete: 25, steel: 20, electronics: 4 }, days: 7, hp: 700, workers: 30, eng: 18, power: 18, in: { steel: 4, coal: 4 }, out: { ligas: 2.5 }, height: 5, color: '#5d5a66', smoke: true,
    desc: 'Cerâmica de carbeto de boro, núcleos de tungstênio e superligas para turbinas. Exige muitos engenheiros.' },
  refinaria: { name: 'Refinaria de Petróleo', cat: 'quim', w: 3, h: 2, cost: { concrete: 30, steel: 40 }, days: 7, hp: 800, workers: 40, eng: 6, power: 6, in: { crude: 40 }, out: { diesel: 18, nafta: 5 }, height: 7, color: '#6a6458', smoke: true, explosive: true,
    desc: 'Diesel para tanques e tratores; nafta para química e remédios.' },
  ft: { name: 'Usina Fischer-Tropsch', cat: 'quim', w: 3, h: 2, cost: { concrete: 40, steel: 40 }, days: 8, hp: 800, workers: 50, eng: 8, power: 16, in: { coal: 24 }, out: { diesel: 6 }, height: 7, color: '#585048', smoke: true,
    desc: 'Tecnologia de emergência: carvão → diesel sintético. Eficiência terrível e muita poluição.' },
  quimico: { name: 'Complexo Químico de Nitrogênio', cat: 'quim', w: 2, h: 2, cost: { concrete: 25, steel: 25 }, days: 6, hp: 600, workers: 30, eng: 8, power: 5, in: { coal: 6 }, modes: { agri: { out: { fertilizer: 10 }, name: 'Modo Agrícola (fertilizante)' }, belico: { out: { explosives: 6 }, name: 'Modo Bélico (pólvora/RDX)' } }, height: 5, color: '#6a6a4a', explosive: true,
    desc: 'Dilema real: cada tonelada de amônia para bombas é fertilizante a menos para a safra.' },
  municao: { name: 'Fábrica de Munição', cat: 'mil', w: 2, h: 2, cost: { concrete: 25, steel: 20 }, days: 5, hp: 700, workers: 50, eng: 4, power: 4, in: { steel: 3, explosives: 2 }, out: { ammo: 8 }, height: 4, color: '#585d4a', explosive: true,
    desc: 'Latão, aço e pólvora → lotes de munição.' },
  eletronicos: { name: 'Reciclagem e Eletrônicos', cat: 'ind', w: 2, h: 2, cost: { concrete: 20, steel: 15 }, days: 5, hp: 500, workers: 45, eng: 12, power: 8, in: { steel: 0.5 }, out: { electronics: 1.6 }, stablePower: true, height: 3, color: '#4c5664',
    desc: 'Mineração urbana de sucata eletrônica. Exige energia 100% estável.' },
  farmaceutico: { name: 'Laboratório Farmacêutico', cat: 'quim', w: 2, h: 2, cost: { concrete: 20, steel: 12, electronics: 2 }, days: 5, hp: 400, workers: 20, eng: 10, power: 3, in: { nafta: 0.6 }, modes: { legal: { out: { medicine: 3 }, name: 'Linha Legal (antibióticos/morfina)' }, ilicito: { out: { narcotics: 2 }, name: 'Linha Ilícita (opioides sintéticos)' } }, height: 3, color: '#6c7076',
    desc: 'Antibióticos reduzem a mortalidade hospitalar de 45% para 8%. A linha ilícita dá margem de 800%…' },
  hospital: { name: 'Hospital Municipal', cat: 'serv', w: 3, h: 2, cost: { concrete: 40, steel: 15 }, days: 6, hp: 900, workers: 20, eng: 10, power: 2, in: { medicine: 0.4 }, health: 1800, heat: true, supply: 0, height: 5, color: '#8e8e88',
    desc: 'Cobre ~1.800 pessoas. Feridos que chegam na “Hora de Ouro” têm 85% de chance de sobreviver.' },
  cantina: { name: 'Cantina e Mercado', cat: 'serv', w: 2, h: 2, cost: { concrete: 12, steel: 6 }, days: 2, hp: 300, workers: 15, power: 0.3, leisure: 1400, height: 2, color: '#7f6a50',
    desc: 'Comida quente e troca. Reduz desespero em ~1.400 pessoas.' },
  templo: { name: 'Centro Cívico / Templo', cat: 'serv', w: 2, h: 2, cost: { concrete: 20, steel: 4 }, days: 3, hp: 400, workers: 6, leisure: 2000, faith: true, height: 4, color: '#75716a',
    desc: 'Coesão social e consolo. Reduz desespero existencial.' },
  bar: { name: 'Bar Regulado', cat: 'serv', w: 1, h: 1, cost: { concrete: 4, steel: 2 }, days: 1, hp: 100, workers: 4, leisure: 500, bar: true, height: 1.5, color: '#6e5a4a',
    desc: 'Com álcool regulado, gera impostos e evita metanol clandestino.' },
  clinica: { name: 'Clínica Ortopédica e Psiquiátrica', cat: 'serv', w: 2, h: 2, cost: { concrete: 18, steel: 10, electronics: 2 }, days: 4, hp: 400, workers: 10, eng: 4, power: 1, in: { medicine: 0.1 }, clinic: true, height: 3, color: '#86888a',
    desc: 'Próteses e terapia de TEPT: veteranos mutilados voltam ao trabalho como instrutores e operadores.' },
  escola: { name: 'Escola Técnica', cat: 'serv', w: 2, h: 2, cost: { concrete: 20, steel: 8, electronics: 1 }, days: 4, hp: 400, workers: 10, eng: 4, power: 1, school: true, height: 3, color: '#7c7a72',
    desc: 'Forma ~1 engenheiro/técnico por dia a partir de operários.' },
  quartel: { name: 'Quartel e Centro de Treinamento', cat: 'mil', w: 3, h: 2, cost: { concrete: 30, steel: 15 }, days: 4, hp: 1000, power: 1, barracks: true, sight: 10, height: 3, color: '#4b533e',
    desc: 'Recruta e treina infantaria. Todo soldado é um operário a menos na fundição.' },
  oficina: { name: 'Oficina Estadual de Armamentos', cat: 'mil', w: 4, h: 3, cost: { concrete: 60, steel: 50 }, days: 8, hp: 1600, workers: 60, eng: 10, power: 8, workshop: true, supply: 8, sight: 10, height: 6, color: '#4b533e',
    desc: 'Linha de montagem de blindados e caminhantes projetados na mesa CAD. Repara e reabastece unidades.' },
  deposito: { name: 'Depósito Avançado de Campanha', cat: 'mil', w: 2, h: 2, cost: { concrete: 10, steel: 10 }, days: 2, hp: 500, supply: 8, sight: 8, height: 2, color: '#5d5a44', explosive: true, storage: { accepts: ['ammo', 'diesel', 'explosives'], cap: 150, want: { ammo: 30, diesel: 30 } },
    desc: 'Estoque militar (150 t) mantido por caminhões. Unidades num raio de 8 tiles recebem diesel e munição DESTE estoque local, além de reparos leves.' },
  muro: { name: 'Muralha de Concreto', cat: 'def', w: 1, h: 1, cost: { concrete: 4 }, days: 0.25, hp: 700, wall: true, height: 2.5, color: '#6c6e70',
    desc: 'Bloqueia passagem. O inimigo terá de demolir.' },
  dentes: { name: 'Dentes de Dragão', cat: 'def', w: 1, h: 1, cost: { concrete: 2 }, days: 0.15, hp: 450, teeth: true, height: 0.8, color: '#7a7b7c',
    desc: 'Barreira antitanque. Infantaria passa, veículos não.' },
  torre: { name: 'Torre de Guarda (12,7 mm)', cat: 'def', w: 1, h: 1, cost: { concrete: 8, steel: 3 }, days: 1, hp: 700, wall: true, tower: true, sight: 12, height: 4, color: '#5c5f58',
    desc: 'Metralhadora pesada Kord. Consome munição dos estoques.' },
  sigint: { name: 'Torre de Escuta SIGINT', cat: 'def', w: 1, h: 1, cost: { steel: 6, electronics: 4 }, days: 2, hp: 250, power: 1, sigint: true, sight: 6, height: 6, color: '#4c5664',
    desc: 'Intercepta rádio inimigo: avisa ataques com dias de antecedência e revela bloqueadores (jammers) ativos.' },
  radar: { name: 'Radar de Contrabateria', cat: 'def', w: 1, h: 1, cost: { steel: 6, electronics: 8 }, days: 3, hp: 250, power: 3, radar: true, sight: 4, height: 3, color: '#4c5664',
    desc: 'Rastreia trajetórias e revela a posição da artilharia inimiga quando ela dispara.' },
};
const BUILD_CATS = [
  { id: 'log', name: 'Logística' }, { id: 'hab', name: 'Habitação' }, { id: 'infra', name: 'Infraestrutura' }, { id: 'energia', name: 'Energia/Calor' },
  { id: 'agro', name: 'Agro' }, { id: 'ind', name: 'Indústria' }, { id: 'quim', name: 'Química' },
  { id: 'serv', name: 'Serviços' }, { id: 'mil', name: 'Militar' }, { id: 'def', name: 'Defesa' },
];

// ---------------------------------------------------------------------
// LEIS (6 eixos institucionais + moeda)
// ---------------------------------------------------------------------
const LAWS = {
  regime: { name: 'Regime Político', opts: {
    democracia: { name: 'Democracia Representativa Municipal', desc: '+25% ciência/administração, −40% greves, atrai qualificados. Eleições a cada 60 dias: aprovação <45% = derrota política. Trabalho forçado e confisco custam aprovação.' },
    tecnocracia: { name: 'Autocracia Tecnocrática', desc: '+20% velocidade de construção, atrai engenheiros. Operários se sentem números numa planilha (−5 moral).' },
    junta: { name: 'Junta Militar de Emergência', desc: 'Treino 50% mais rápido, −15% custo militar, sem greves. +corrupção dos oficiais, −30% agro/comércio, risco de golpe se a lealdade cair <40%.' },
    corporativo: { name: 'Estado Corporativo', desc: '+40% receita comercial, preços melhores, mercenários. Desigualdade abissal (−moral), favelas, corrupção.' },
    comuna: { name: 'Comuna de Guerra', desc: 'Racionamento igualitário: fome dói menos na moral, alta resiliência em cerco. −15% eficiência por falta de incentivo; mercado negro cresce.' },
  } },
  jornada: { name: 'Legislação Trabalhista', opts: {
    j8: { name: 'Turno Padrão (8h)', desc: 'Saúde e natalidade boas, produção moderada.' },
    j12: { name: 'Emergência Bélica (12h)', desc: '+35% produção. Estresse dispara em ~3 semanas: acidentes, erros de montagem.' },
    total: { name: 'Mobilização Total (jovens 14+)', desc: '+18% mão de obra e +20% produção, mas a escola técnica para e a moral cai.' },
  } },
  penal: { name: 'Sistema Penal', opts: {
    civil: { name: 'Tribunais Civis e Reabilitação', desc: 'Confiança na lei. Presos consomem comida.' },
    trabalho: { name: 'Batalhões de Trabalho Penal', desc: 'Presos e prisioneiros de guerra trabalham nas minas (força de trabalho extra). Risco de motim; condenação externa.' },
    sumario: { name: 'Tribunais Sumários', desc: 'Medo derruba crime e mercado negro rápido; radicaliza opositores e traumatiza a população.' },
  } },
  substancias: { name: 'Política de Substâncias', opts: {
    proibicao: { name: 'Proibição Total', desc: 'Mercado negro cresce; risco de metanol clandestino.' },
    regulada: { name: 'Álcool e Tabaco Regulados', desc: 'Bares geram impostos; vício sob controle.' },
    exportacao: { name: 'Exportação Livre de Narcóticos', desc: 'Linha ilícita aberta e vendida às claras. A Comuna rompe; corrupção cresce.' },
  } },
  servico: { name: 'Serviço Militar', opts: {
    voluntario: { name: 'Exército Profissional Voluntário', desc: 'Soldo 1,0/dia. Teto: 10% dos adultos. Moral alta.' },
    conscricao: { name: 'Conscrição Universal', desc: 'Soldo 0,4/dia. Teto: 25% dos adultos. −5 moral.' },
    penalmerc: { name: 'Batalhões Penais e Mercenários', desc: 'Libera batalhões penais e mercenários estrangeiros.' },
  } },
  fiscal: { name: 'Política Fiscal', opts: {
    progressivo: { name: 'Imposto Progressivo + Serviços', desc: 'Custo de serviços, força de trabalho saudável e leal.' },
    flat: { name: 'Taxa Única + Saúde Privada', desc: '+20% comércio; pobres morrem de doenças tratáveis.' },
    confisco: { name: 'Confisco de Guerra (Prodrazvyorstka)', desc: '+comida imediata das fazendas; camponeses escondem a próxima safra (−40% agro). −moral.' },
  } },
  moeda: { name: 'Sistema Monetário', opts: {
    vales: { name: 'Vales de Ração', desc: 'Sem impostos em dinheiro; soldo pago em comida. Comércio só por escambo (+30% preços).' },
    lastro: { name: 'Moeda Lastreada (Litro-Diesel)', desc: 'Estável e confiável no exterior. Não permite imprimir.' },
    fiduciaria: { name: 'Moeda Fiduciária Estatal', desc: 'Permite imprimir dinheiro. Sem lastro produtivo: hiperinflação, greves e soldo sem valor.' },
  } },
};
const LAW_DEFAULT = { regime: 'tecnocracia', jornada: 'j8', penal: 'civil', substancias: 'regulada', servico: 'voluntario', fiscal: 'progressivo', moeda: 'lastro' };

// ---------------------------------------------------------------------
// OFICINA — Chassis (Vol. III Parte II). Massa base sem motor.
// area: m² de chapa a blindar por face (f, cada lateral s, r, t)
// ---------------------------------------------------------------------
const CHASSIS = {
  hilux: { name: 'Picape Civil Reforçada "Hilux-M"', cls: 'roda', base: 1.8, payload: 2.2, vRoad: 125, vOff: 65, contact: 0.12, crew: 2, maxArmor: 15, area: { f: 2, s: 4, r: 1.5, t: 3 }, len: 5, wid: 2.2, height: 1.9, recoil: 1, fuel: 160, slots: ['main', 'roof'], hp: 60, steel: 1.2,
    note: 'Custo mínimo, peças civis. Capota com armas pesadas.' },
  mrap: { name: 'MRAP-6 "Búfalo" (casco em V)', cls: 'roda', base: 9.5, payload: 6.5, vRoad: 95, vOff: 50, contact: 0.36, crew: 3, maxArmor: 30, area: { f: 3.5, s: 7, r: 3, t: 9 }, len: 6.5, wid: 2.6, height: 2.9, recoil: 2, fuel: 350, slots: ['roof', 'sec'], hp: 140, steel: 7, vhull: true,
    note: 'Fundo em V deflete minas e IEDs. Centro de gravidade alto.' },
  btr: { name: 'BTR-90M "Lince" 8×8 anfíbio', cls: 'roda', base: 13, payload: 9, vRoad: 105, vOff: 58, contact: 0.56, crew: 3, maxArmor: 40, area: { f: 3, s: 10, r: 3, t: 14 }, len: 7.6, wid: 3.2, height: 2.4, recoil: 3, fuel: 400, slots: ['main', 'sec', 'roof'], hp: 170, steel: 9, amphib: true,
    note: 'Calibragem central de pneus; atravessa rios calmos.' },
  kraz: { name: 'Caminhão Pesado Kraz-880 "Mamute"', cls: 'roda', base: 16, payload: 24, vRoad: 80, vOff: 35, contact: 0.64, crew: 2, maxArmor: 15, area: { f: 3, s: 6, r: 2, t: 5 }, len: 9.5, wid: 2.8, height: 3.2, recoil: 5, fuel: 600, slots: ['dorsal', 'roof'], hp: 120, steel: 11,
    note: 'Plataforma para MLRS, obuseiros e radares longe da linha de frente.' },
  bmp: { name: 'BMP-4 "Vespa" (IFV leve)', cls: 'lagarta', base: 11.5, payload: 8.5, vRoad: 65, vOff: 45, contact: 2.66, crew: 3, maxArmor: 60, area: { f: 3, s: 8, r: 3, t: 12 }, len: 6.7, wid: 3.2, height: 2.3, recoil: 2, fuel: 460, slots: ['main', 'sec', 'dorsal'], hp: 180, steel: 8,
    note: 'Ágil e barato. Blindagem lateral fina.' },
  t72: { name: 'T-72B3M "Martelo" (MBT médio)', cls: 'lagarta', base: 24, payload: 21, vRoad: 62, vOff: 45, contact: 5.0, crew: 3, maxArmor: 300, area: { f: 3.2, s: 8, r: 3, t: 12 }, len: 6.9, wid: 3.5, height: 2.2, recoil: 4, fuel: 1000, slots: ['main', 'sec', 'roof'], hp: 260, steel: 17,
    note: 'Perfil ultrabaixo; carregador automático (3 tripulantes).' },
  obj640: { name: 'Obj-640 "Soberano" (MBT pesado)', cls: 'lagarta', base: 31, payload: 29, vRoad: 60, vOff: 45, contact: 6.0, crew: 4, maxArmor: 350, area: { f: 3.8, s: 8.5, r: 3.5, t: 13 }, len: 7.2, wid: 3.6, height: 2.5, recoil: 5, fuel: 1300, slots: ['main', 'sec', 'roof'], hp: 320, steel: 22,
    note: 'Suporta blindagem composta pesada e canhões de 120–130 mm. Destrói pontes leves.' },
  gm830: { name: 'GM-830 "Bastião" (superpesado)', cls: 'lagarta', base: 36, payload: 34, vRoad: 50, vOff: 35, contact: 7.2, crew: 4, maxArmor: 200, area: { f: 4, s: 10, r: 4, t: 16 }, len: 8, wid: 3.6, height: 3, recoil: 5, fuel: 1400, slots: ['dorsal', 'sec', 'roof'], hp: 340, steel: 25,
    note: 'Artilharia autopropulsada, engenharia, limpa-minas.' },
  phcp7: { name: 'Caminhante PHCP-7 "Chacal" (bípede leve)', cls: 'perna', legs: 2, base: 9, payload: 6.5, vRoad: 36, vOff: 32, contact: 0.8, crew: 1, maxArmor: 50, area: { f: 3, s: 3, r: 3, t: 2.5 }, len: 3, wid: 3, height: 5.8, recoil: 1, fuel: 500, slots: ['armR', 'roof'], hp: 150, steel: 7, hydraulic: true,
    note: 'Articulação reversa e garras. Escala escombros de 3 m e espreita por cima de muros.' },
  phcp12: { name: 'Caminhante PHCP-12 "Golias" (bípede médio)', cls: 'perna', legs: 2, base: 15.5, payload: 11.5, vRoad: 30, vOff: 27, contact: 1.2, crew: 2, maxArmor: 120, area: { f: 4.5, s: 4.5, r: 4.5, t: 3.5 }, len: 3.6, wid: 3.6, height: 7.4, recoil: 2, fuel: 800, slots: ['armL', 'armR', 'dorsal'], hp: 220, steel: 12, hydraulic: true,
    note: 'Braços modulares miram de +75° a −60°. Perfil alto: visto de longe.' },
  m80: { name: 'Plataforma Quadrúpede M-80 "Tartaruga"', cls: 'perna', legs: 4, base: 22, payload: 18, vRoad: 24, vOff: 22, contact: 2.0, crew: 3, maxArmor: 80, area: { f: 5, s: 6, r: 5, t: 7 }, len: 5.5, wid: 4.5, height: 5.5, recoil: 5, fuel: 1200, slots: ['dorsal', 'sec'], hp: 300, steel: 17, hydraulic: true, anchor: true,
    note: 'Crava estacas hidráulicas para disparar 155 mm. Continua andando com 3 pernas.' },
};

const ENGINES = {
  civil: { name: 'Motor Civil 4 cil. Turbodiesel', cv: 180, mass: 0.35, lph: 18, kWe: 3, noise: 0.6, heat: 0.8, steel: 0.3 },
  v8: { name: 'Diesel V8 Industrial Recondicionado', cv: 450, mass: 0.75, lph: 45, kWe: 6, noise: 1.2, heat: 1.0, steel: 0.6 },
  v12: { name: 'Diesel V12 Biturbo Militar', cv: 1100, mass: 1.9, lph: 115, kWe: 14, noise: 1.0, heat: 1.1, steel: 1.5, ligas: 0.2 },
  turbina: { name: 'Turbina a Gás Policombustível GTD-1250', cv: 1250, mass: 1.4, lph: 240, kWe: 12, noise: 0.9, heat: 2.4, steel: 0.6, ligas: 1.5, cold: true },
  hibrido: { name: 'Híbrido Diesel-Elétrico + Lítio', cv: 950, mass: 2.6, lph: 85, kWe: 40, noise: 1.0, heat: 1.0, steel: 1.2, electronics: 4, silent: true },
};

const ARMOR_TYPES = {
  rha: { name: 'Aço Homogêneo Laminado (RHA)', density: 7.85, ke: 1.0, heat: 1.0, res: 'rha' },
  comp: { name: 'Composta (Cerâmica B4C + Kevlar + Aço)', density: 4.2, ke: 1.3, heat: 2.4, res: 'ligas' },
};

const TURRETS = {
  none: { name: 'Sem torreta (casamata / StuG)', armorMult: 0.85, traverse: 0, crewSafe: 0, electronics: 0, kW: 0 },
  manned: { name: 'Torreta tripulada convencional', armorMult: 1, traverse: 45, crewSafe: 0, spot: 1.1, electronics: 0, kW: 0.5 },
  remote: { name: 'Torreta remota não-tripulada (RWS/Armata)', armorMult: 0.95, traverse: 70, crewSafe: 0.7, electronics: 3, kW: 1.5 },
};
const STABS = [
  { name: 'Sem estabilizador (parar para atirar)', move: 0.15, electronics: 0, kW: 0 },
  { name: 'Estabilizador de 1 eixo', move: 0.5, electronics: 1, kW: 1.5 },
  { name: 'Giroscópio de 2 eixos', move: 0.9, electronics: 2, kW: 3 },
];

const SENSORS = {
  peri: { name: 'Periscópios ópticos simples', day: 1500, night: 150, kW: 0, electronics: 0, mass: 0.05, fcs: 0 },
  nvg: { name: 'Intensificação de luz (NVG)', day: 1800, night: 700, kW: 0.3, electronics: 1, mass: 0.05, fcs: 0.03 },
  flir1: { name: 'Termografia não-refrigerada FLIR Gen-1', day: 2500, night: 1800, kW: 2, electronics: 3, mass: 0.1, fcs: 0.06, thermal: true },
  flir3: { name: 'FLIR Gen-3 refrigerada + Telêmetro + Comp. Balístico', day: 4000, night: 3500, kW: 4, electronics: 6, mass: 0.15, fcs: 0.18, thermal: true },
  mastro: { name: 'Mastro Telescópico + FLIR Gen-3 + Data-Link', day: 5500, night: 4500, kW: 6, electronics: 9, mass: 0.4, fcs: 0.18, thermal: true, mast: true },
};

// Munições: pen (mm RHA), kind: 'ke' cinético (perde pen com distância) | 'heat' | 'he'
// inf: baixas esperadas por acerto em infantaria; blast: raio tiles; bld: dano em edifícios
const WEAPONS = {
  pkt: { name: 'Metralhadora coaxial PKT 7,62 mm', mass: 0.03, recoil: 0, rof: 0.45, range: 900, acc: 0.35, slots: ['sec', 'roof'], mag: 120, perLot: 600, aa: 0.15,
    ammo: { AP: { kind: 'ke', pen: 8, inf: 0.35, blast: 0, bld: 2 } } },
  kord: { name: 'Metralhadora Pesada Kord-M 12,7 mm', mass: 0.15, recoil: 0, rof: 0.55, range: 1200, acc: 0.35, slots: ['main', 'sec', 'roof', 'armL', 'armR'], mag: 80, perLot: 400, aa: 0.35,
    ammo: { AP: { kind: 'ke', pen: 22, inf: 0.5, blast: 0, bld: 4 } } },
  '2a42': { name: 'Canhão Automático 2A42-M 30 mm', mass: 0.9, recoil: 1, rof: 0.8, range: 2000, acc: 0.5, slots: ['main', 'armL', 'armR', 'dorsal'], mag: 60, perLot: 120, aa: 0.45, kW: 0.5,
    ammo: { AP: { kind: 'ke', pen: 65, inf: 0.25, blast: 0, bld: 10, name: 'APFSDS' }, HE: { kind: 'he', pen: 12, inf: 1.0, blast: 0.5, bld: 30, name: 'HE-Frag' } } },
  cn105: { name: 'Canhão CN-105 raiado 105 mm', mass: 2.6, recoil: 3, minMass: 14, rof: 6.7, range: 2500, acc: 0.62, slots: ['main'], mag: 40, perLot: 30,
    ammo: { AP: { kind: 'ke', pen: 420, inf: 0.3, blast: 0, bld: 40, name: 'APFSDS' }, HE: { kind: 'he', pen: 40, inf: 3, blast: 1.2, bld: 220, name: 'HE' } } },
  '2a82': { name: 'Canhão 2A82-1M alma lisa 125 mm', mass: 4.6, recoil: 4, minMass: 38, rof: 7.5, range: 3000, acc: 0.65, slots: ['main'], mag: 40, perLot: 25, ligasPerLot: 0.1,
    ammo: { AP: { kind: 'ke', pen: 680, inf: 0.3, blast: 0, bld: 50, name: 'APFSDS' }, HE: { kind: 'he', pen: 50, inf: 3.5, blast: 1.4, bld: 260, name: 'HE' } } },
  kornet: { name: 'Lançador de Mísseis Kornet-EM (×4)', mass: 0.5, recoil: 0, rof: 15, range: 5000, acc: 0.9, slots: ['main', 'sec', 'dorsal', 'armL', 'armR', 'roof'], mag: 4, perLot: 6, guided: true, electronics: 4, kW: 0.5, missileSpeed: 9,
    ammo: { AP: { kind: 'heat', pen: 1100, tandem: true, inf: 1, blast: 0.6, bld: 120, name: 'Tandem HEAT' } } },
  rockets57: { name: 'Lançador duplo de foguetes 57 mm', mass: 0.35, recoil: 0, rof: 12, range: 1500, acc: 0.3, slots: ['main', 'dorsal', 'armL', 'roof'], mag: 4, perLot: 10,
    ammo: { HE: { kind: 'he', pen: 35, inf: 2, blast: 1.6, bld: 110, name: 'Salva HE' } } },
  vasilek: { name: 'Morteiro Automático Vasilek 82 mm', mass: 1.6, recoil: 2, rof: 8, range: 4000, acc: 0.4, slots: ['dorsal', 'main'], mag: 40, perLot: 30, indirect: true, burst: 4,
    ammo: { HE: { kind: 'he', pen: 20, inf: 2.5, blast: 1.6, bld: 90, name: 'HE' } } },
  howitzer: { name: 'Obuseiro Pesado Msta-K 155 mm', mass: 7.5, recoil: 5, minMass: 20, rof: 12, range: 24000, acc: 0.35, slots: ['main', 'dorsal'], mag: 30, perLot: 12, indirect: true, needAnchor: true,
    ammo: { HE: { kind: 'he', pen: 90, inf: 6, blast: 3.2, bld: 650, name: 'HE 155' } } },
  tos: { name: 'Lançador Termobárico (estilo TOS)', mass: 3.5, recoil: 2, rof: 22, range: 3500, acc: 0.35, slots: ['dorsal', 'main'], mag: 3, perLot: 4, indirect: true, volatile: true,
    ammo: { HE: { kind: 'he', pen: 60, inf: 10, blast: 4.2, bld: 520, thermo: true, name: 'Termobárico' } } },
  flame: { name: 'Lança-chamas Industrial Pressurizado', mass: 0.7, recoil: 0, rof: 1.5, range: 600, rangeTiles: 3, acc: 0.7, slots: ['main', 'sec', 'armL', 'armR'], mag: 30, perLot: 40,
    ammo: { HE: { kind: 'he', pen: 6, inf: 2.5, blast: 1, bld: 80, fire: true, name: 'Napalm' } } },
  harpoon: { name: 'Arpão Hidráulico Anti-Caminhante', mass: 0.8, recoil: 1, rof: 10, range: 450, acc: 0.6, slots: ['main', 'armL', 'armR'], mag: 6, perLot: 20,
    ammo: { AP: { kind: 'ke', pen: 40, inf: 0.2, blast: 0, bld: 10, harpoon: true, name: 'Arpão' } } },
};

const MODULES = {
  era: { name: 'Blindagem Reativa ERA (Relikt)', mass: 1.2, steel: 0.4, explosives: 0.6, desc: '−65% penetração HEAT (8 cargas). Fere infantaria aliada a <8 m!' },
  cage: { name: 'Gaiola Anti-Drone (Cope Cage)', mass: 0.4, steel: 0.4, height: 0.4, desc: 'Detona 70% dos drones FPV antes do casco.' },
  aps: { name: 'Proteção Ativa Hard-Kill Arena-K', mass: 0.9, electronics: 6, kW: 6, desc: 'Intercepta mísseis e foguetes (4 cargas).' },
  shtora: { name: 'Despistador Óptico Shtora-M', mass: 0.2, electronics: 1, kW: 1.5, desc: '50% de cegar mísseis guiados antigos.' },
  smoke: { name: 'Lançadores Fumígenos Multiespectrais', mass: 0.1, explosives: 0.05, desc: 'Nuvem que bloqueia visão, FLIR e laser (3 salvas). Tecla F.' },
  spall: { name: 'Forro Anti-Estilhaço (Spall Liner)', mass: 0.6, steel: 0.2, desc: 'Evita ferimentos por spalling sem perfuração.' },
  blowout: { name: 'Paiol com Painéis de Alívio', mass: 0.5, steel: 0.4, desc: 'Paiol atingido não mata a tripulação.' },
  halon: { name: 'Extintores Automáticos de Halon', mass: 0.1, desc: 'Apaga incêndios no motor.' },
  battery: { name: 'Banco de Baterias Auxiliar', mass: 0.4, electronics: 1, desc: '+30 kWh para sensores e jammer.' },
  jammer: { name: 'Bloqueador de RF (Jammer EW)', mass: 0.3, electronics: 5, kW: 15, desc: 'Derruba drones de rádio num raio de 250 m. Denuncia sua posição ao SIGINT.' },
  camo: { name: 'Rede de Camuflagem Térmica', mass: 0.2, steel: 0.05, desc: '−30% distância de detecção.' },
  radar: { name: 'Radar de Contrabateria embarcado', mass: 0.6, electronics: 6, kW: 5, desc: 'Revela artilharia inimiga ao disparar.' },
};

// ---------------------------------------------------------------------
// Infantaria (Quartel)
// ---------------------------------------------------------------------
const INF = {
  milicia: { name: 'Milícia Conscrita', men: 8, days: 1, cost: { money: 40, ammo: 0.2 }, acc: 0.18, morale: 40, rpg: 0, desc: 'Atiram com fuzil básico e entram em pânico sob artilharia.' },
  regulares: { name: 'Fuzileiros Regulares + RPG', men: 8, days: 4, cost: { money: 120, ammo: 0.5, explosives: 0.2 }, acc: 0.3, morale: 65, rpg: 1, desc: 'Usam cobertura, suprimem e emboscam blindados com RPG.' },
  atgm: { name: 'Equipe ATGM (Konkurs)', men: 4, days: 5, cost: { money: 150, electronics: 1, explosives: 0.6 }, acc: 0.3, morale: 60, atgm: true, desc: 'Mísseis guiados a 3 km. Vulneráveis a fumaça.' },
  exo: { name: 'Exoesqueletos EXO-4 "Quebra-Muro"', men: 2, days: 6, cost: { money: 200, steel: 3, electronics: 2 }, acc: 0.38, morale: 75, exo: true, desc: 'Metralhadora 12,7 mm e cerâmica frontal; entram em fábricas e túneis.' },
  fpv: { name: 'Operadores de Drones FPV', men: 4, days: 5, cost: { money: 150, electronics: 2, explosives: 0.3 }, acc: 0.2, morale: 55, fpv: true, desc: 'Lançam drones kamikaze no teto fino dos blindados (consome eletrônicos+explosivos).' },
  penal: { name: 'Batalhão Penal', men: 10, days: 0.5, cost: { ammo: 0.2 }, acc: 0.15, morale: 25, needLaw: 'penalmerc', usesPrisoners: true, desc: 'Prisioneiros em troca de perdão. Fogem se a coisa apertar.' },
  merc: { name: 'Mercenários Estrangeiros', men: 6, days: 0.5, cost: { money: 650 }, acc: 0.45, morale: 60, rpg: 1, needLaw: 'penalmerc', merc: true, upkeep: 30, desc: 'Elite cara (30₴/dia). Poupam seus cidadãos, mas fogem se a batalha sangrar.' },
};

// ---------------------------------------------------------------------
// Facções (Vol. II Parte IV — nomes canônicos)
// ---------------------------------------------------------------------
const FACTIONS = {
  krivoy: { name: 'Junta de Aço de Krivoy-Grad', short: 'Krivoy-Grad', edge: 'N', color: '#9b3b2e', rel: -10,
    sells: { steel: 1.0, rha: 1.1, ammo: 1.1 }, buys: { food: 1.5, medicine: 1.3, electronics: 1.2 },
    desc: 'Siderúrgicas e tanques pesados antigos. Fome crônica (importa 80% da comida). Respeitam força.' },
  rionegro: { name: 'Confederação Livre de Rio Negro', short: 'Rio Negro', edge: 'E', color: '#b07a1f', rel: 0,
    sells: { electronics: 1.3, explosives: 1.2, ammo: 1.2 }, buys: { narcotics: 1.0, food: 1.1, nafta: 1.3 },
    desc: 'Narco-oligarquia fluvial. Technicals, enxames de drones FPV, subornos. Tudo tem preço.' },
  hanse: { name: 'Protetorado Portuário de Nova Hanse', short: 'Nova Hanse', edge: 'W', color: '#3a6d8c', rel: 10,
    sells: { electronics: 1.0, ligas: 1.1, medicine: 1.1 }, buys: { steel: 1.2, rha: 1.2, coal: 1.3 },
    desc: 'Microchips, câmeras térmicas e peças de precisão a preços extorsivos. Neutros e pragmáticos.' },
  comuna: { name: 'Comuna do Novo Amanhecer', short: 'Comuna', edge: 'S', color: '#5f7a3a', rel: 5,
    sells: { food: 0.9, fertilizer: 1.0, diesel: 1.1 }, buys: { medicine: 1.4, steel: 1.1 },
    desc: 'Teocracia agrária. Odeia poluição e narcóticos. Infantaria fanática e caminhantes agrícolas.' },
  bandos: { name: 'Bandos de Ferro da Rodovia 9', short: 'Bandos de Ferro', edge: '?', color: '#7a6a5a', rel: -40,
    sells: {}, buys: {}, desc: 'Saqueadores nômades. Atacam minas e comboios à noite e fogem diante de blindados.' },
};

// Blueprints de referência (Vol. III Parte VIII) + inimigos
const REF_BP = [
  { name: 'VTR-4 "Cão de Rua"', chassis: 'hilux', engine: 'v8', armorType: 'rha', armor: { f: 12, s: 12, r: 0, t: 0 }, slope: { f: 20, s: 0 }, turret: 'none', stab: 0, sensor: 'peri',
    weapons: { main: 'rockets57', roof: 'kord' }, mods: {} },
  { name: 'BTR-K "Lince" Recon', chassis: 'btr', engine: 'v8', armorType: 'rha', armor: { f: 30, s: 14, r: 10, t: 8 }, slope: { f: 50, s: 10 }, turret: 'remote', stab: 2, sensor: 'mastro',
    weapons: { main: '2a42', sec: 'pkt' }, mods: { smoke: true, jammer: true, battery: true } },
  { name: 'T-72 "Martelo" Básico', chassis: 't72', engine: 'v12', armorType: 'rha', armor: { f: 140, s: 40, r: 20, t: 20 }, slope: { f: 60, s: 10 }, turret: 'manned', stab: 1, sensor: 'nvg',
    weapons: { main: 'cn105', sec: 'pkt', roof: 'kord' }, mods: { smoke: true, cage: true } },
  { name: 'T-99S "Muralha de Aço"', chassis: 'obj640', engine: 'v12', armorType: 'comp', armor: { f: 250, s: 40, r: 20, t: 20 }, slope: { f: 60, s: 10 }, turret: 'manned', stab: 2, sensor: 'flir3',
    weapons: { main: '2a82', sec: 'pkt', roof: 'kord' }, mods: { era: true, cage: true, aps: true, smoke: true, spall: true, blowout: true, halon: true } },
  { name: 'PHCP-12M "Espectro Urbano"', chassis: 'phcp12', engine: 'hibrido', armorType: 'comp', armor: { f: 60, s: 20, r: 0, t: 10 }, slope: { f: 40, s: 10 }, turret: 'manned', stab: 2, sensor: 'flir3',
    weapons: { armR: '2a42', armL: 'kornet' }, mods: { smoke: true, camo: true } },
  { name: 'PHCP-7 "Chacal" Batedor', chassis: 'phcp7', engine: 'v8', armorType: 'rha', armor: { f: 30, s: 15, r: 10, t: 8 }, slope: { f: 30, s: 10 }, turret: 'manned', stab: 2, sensor: 'flir1',
    weapons: { armR: '2a42', roof: 'pkt' }, mods: { smoke: true } },
  { name: 'M-80A "Trovão da Serra"', chassis: 'm80', engine: 'v12', armorType: 'rha', armor: { f: 25, s: 25, r: 25, t: 25 }, slope: { f: 20, s: 10 }, turret: 'manned', stab: 1, sensor: 'flir1',
    weapons: { dorsal: 'howitzer', sec: 'kord' }, mods: { radar: true } },
];

const ENEMY_BP = {
  technical: { name: 'Technical MK-II', chassis: 'hilux', engine: 'v8', armorType: 'rha', armor: { f: 10, s: 8, r: 0, t: 0 }, slope: { f: 15, s: 0 }, turret: 'none', stab: 0, sensor: 'peri', weapons: { main: 'kord' }, mods: {} },
  technicalATGM: { name: 'Technical ATGM', chassis: 'hilux', engine: 'v8', armorType: 'rha', armor: { f: 8, s: 6, r: 0, t: 0 }, slope: { f: 15, s: 0 }, turret: 'none', stab: 0, sensor: 'nvg', weapons: { main: 'kornet', roof: 'pkt' }, mods: {} },
  technicalRocket: { name: 'Technical Foguetes', chassis: 'hilux', engine: 'v8', armorType: 'rha', armor: { f: 8, s: 6, r: 0, t: 0 }, slope: { f: 15, s: 0 }, turret: 'none', stab: 0, sensor: 'peri', weapons: { main: 'rockets57', roof: 'pkt' }, mods: {} },
  krivoyTank: { name: 'T-72 Krivoy (antigo)', chassis: 't72', engine: 'v12', armorType: 'rha', armor: { f: 150, s: 45, r: 20, t: 20 }, slope: { f: 60, s: 10 }, turret: 'manned', stab: 1, sensor: 'nvg', weapons: { main: 'cn105', sec: 'pkt' }, mods: { era: true, smoke: true } },
  krivoyHeavy: { name: 'Obj-640 Krivoy', chassis: 'obj640', engine: 'v12', armorType: 'rha', armor: { f: 200, s: 50, r: 25, t: 20 }, slope: { f: 60, s: 10 }, turret: 'manned', stab: 1, sensor: 'nvg', weapons: { main: '2a82', sec: 'pkt' }, mods: { era: true } },
  krivoyQuad: { name: 'M-80 Krivoy Assalto', chassis: 'm80', engine: 'v12', armorType: 'rha', armor: { f: 50, s: 30, r: 20, t: 20 }, slope: { f: 20, s: 10 }, turret: 'manned', stab: 1, sensor: 'peri', weapons: { dorsal: 'vasilek', sec: 'kord' }, mods: {} },
  krivoyArty: { name: 'Kraz Obuseiro 152', chassis: 'kraz', engine: 'v8', armorType: 'rha', armor: { f: 10, s: 8, r: 5, t: 0 }, slope: { f: 10, s: 0 }, turret: 'manned', stab: 0, sensor: 'peri', weapons: { dorsal: 'howitzer' }, mods: {} },
  hanseWalker: { name: 'PHCP-12 Nova Hanse', chassis: 'phcp12', engine: 'hibrido', armorType: 'comp', armor: { f: 70, s: 25, r: 10, t: 10 }, slope: { f: 40, s: 10 }, turret: 'remote', stab: 2, sensor: 'flir3', weapons: { armR: '2a42', armL: 'kornet' }, mods: { aps: true, smoke: true } },
  hanseTank: { name: 'Obj-640 Nova Hanse', chassis: 'obj640', engine: 'turbina', armorType: 'comp', armor: { f: 240, s: 45, r: 20, t: 20 }, slope: { f: 60, s: 10 }, turret: 'remote', stab: 2, sensor: 'flir3', weapons: { main: '2a82', roof: 'kord' }, mods: { aps: true, cage: true, smoke: true, spall: true, blowout: true, halon: true, jammer: true } },
  comunaWalker: { name: 'Caminhante Agrícola Blindado', chassis: 'phcp7', engine: 'v8', armorType: 'rha', armor: { f: 30, s: 15, r: 10, t: 5 }, slope: { f: 20, s: 0 }, turret: 'manned', stab: 0, sensor: 'peri', weapons: { armR: 'flame', roof: 'pkt' }, mods: {} },
  comunaMortar: { name: 'Picape Armada da Comuna', chassis: 'hilux', engine: 'v8', armorType: 'rha', armor: { f: 6, s: 6, r: 0, t: 0 }, slope: { f: 10, s: 0 }, turret: 'none', stab: 0, sensor: 'peri', weapons: { main: 'kord' }, mods: {} },
};
