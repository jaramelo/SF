'use strict';
// =====================================================================
// TRILHA SONORA — faixas originais compostas para o jogo
// Cada faixa tem tom, andamento, progressão de acordes, melodias escritas
// nota a nota e seções (introdução, tema, ponte, retorno). Os instrumentos
// são sintetizados (cordas, violoncelo, piano, celesta, metais, coro,
// tímpanos, caixa, bumbo, pratos) com reverb de sala gerado na hora.
// A faixa acompanha a situação (calma, inverno, crise, prosperidade, guerra)
// com transição suave. Só áudio: não usa rng() da simulação.
// =====================================================================

// ---------- teoria ----------
const SCALES = { menor: [0, 2, 3, 5, 7, 8, 10], maior: [0, 2, 4, 5, 7, 9, 11], frigio: [0, 1, 3, 5, 7, 8, 10] };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
// grau da escala (1 = tônica; 8 = oitava acima; 0 = sétimo grau abaixo) + acidente (+/-)
function degSemi(d, scale) { const i = d - 1, o = Math.floor(i / 7), k = ((i % 7) + 7) % 7; return scale[k] + 12 * o; }
const DUR = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
// "5q 7+e 8h. rq" → [{deg, acc, beats}]
function parseLine(str) {
  return str.trim().split(/\s+/).map(tok => {
    const m = tok.match(/^(r|-?\d+)([+-]?)([whqes])(\.?)$/); if (!m) return null;
    const beats = DUR[m[3]] * (m[4] ? 1.5 : 1);
    return m[1] === 'r' ? { rest: true, beats } : { deg: +m[1], acc: m[2] === '+' ? 1 : m[2] === '-' ? -1 : 0, beats };
  }).filter(Boolean);
}
// acorde: "5M" (maior forçado), "6m", "2" (diatônico)
function chordTones(tok, T) {
  const m = String(tok).match(/^(\d+)([Mm]?)$/), r = +m[1], q = m[2];
  const root = degSemi(r, T.sc), third = degSemi(r + 2, T.sc), fifth = degSemi(r + 4, T.sc);
  let t3 = third - root; if (q === 'M') t3 = 4; else if (q === 'm') t3 = 3;
  return [root, root + t3, fifth];
}

// ---------- instrumentos ----------
function makeVoiceBus(c) {
  const bus = c.createGain(), verb = c.createConvolver(), wet = c.createGain(), dry = c.createGain();
  // resposta de sala: ruído estéreo com decaimento exponencial (~2,6 s)
  const len = Math.floor(c.sampleRate * 2.6), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) { const t = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (i < c.sampleRate * 0.012 ? i / (c.sampleRate * 0.012) : 1); } }
  verb.buffer = ir; wet.gain.value = 0.42; dry.gain.value = 0.85;
  bus.connect(dry); bus.connect(verb); verb.connect(wet);
  const out = c.createGain(); dry.connect(out); wet.connect(out);
  return { in: bus, out, send: verb };
}
function adsr(g, t, a, peak, hold, rel) {
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + Math.max(a, hold)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a, hold) + rel);
  return t + Math.max(a, hold) + rel + 0.05;
}
function panNode(c, p) { if (c.createStereoPanner) { const s = c.createStereoPanner(); s.pan.value = p; return s; } return c.createGain(); }
const INSTR = {
  strings(c, out, f, t, dur, v, o) {
    const g = c.createGain(), lp = c.createBiquadFilter(), pn = panNode(c, (o && o.pan) || 0);
    lp.type = 'lowpass'; lp.frequency.value = (o && o.bright) || 1700; lp.Q.value = 0.3;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 4.8 + Math.random() * 0.6; lg.gain.value = 5; lfo.connect(lg);
    const end = adsr(g, t, Math.min(0.45, dur * 0.4), v, dur, 0.9);
    for (const det of [-9, 0, 8]) { const os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.detune.value = det; lg.connect(os.detune); os.connect(lp); os.start(t); os.stop(end); }
    lfo.start(t); lfo.stop(end); lp.connect(g); g.connect(pn); pn.connect(out);
  },
  cello(c, out, f, t, dur, v) {
    const g = c.createGain(), lp = c.createBiquadFilter(), os = c.createOscillator(), sub = c.createOscillator(), sg = c.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.8; os.type = 'sawtooth'; os.frequency.value = f; sub.type = 'sine'; sub.frequency.value = f; sg.gain.value = 0.5;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.3; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(7, t + 0.5); lfo.connect(lg); lg.connect(os.detune);
    const end = adsr(g, t, 0.08, v, dur * 0.95, 0.35);
    os.connect(lp); sub.connect(sg); sg.connect(lp); lp.connect(g); g.connect(out);
    for (const n of [os, sub, lfo]) { n.start(t); n.stop(end); }
  },
  piano(c, out, f, t, dur, v, o) {
    const g = c.createGain(), lp = c.createBiquadFilter(), pn = panNode(c, (o && o.pan) || 0);
    lp.type = 'lowpass'; lp.frequency.value = 1800 + v * 9000; const decay = clamp(3.2 - Math.log2(f / 130) * 0.6, 0.8, 3.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(decay, Math.min(dur + 0.3, decay)));
    const end = t + decay + 0.1;
    [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12], [4.01, 'sine', 0.05]].forEach(([mul, ty, a]) => { const os = c.createOscillator(), og = c.createGain(); os.type = ty; os.frequency.value = f * mul; og.gain.value = a; os.connect(og); og.connect(lp); os.start(t); os.stop(end); });
    lp.connect(g); g.connect(pn); pn.connect(out);
  },
  celesta(c, out, f, t, dur, v, o) {
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain(), pn = panNode(c, (o && o.pan) || 0.2);
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.6);
    mod.connect(mg); mg.connect(car.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    car.connect(g); g.connect(pn); pn.connect(out); car.start(t); mod.start(t); car.stop(t + 1.9); mod.stop(t + 1.9);
  },
  brass(c, out, f, t, dur, v, o) {
    const g = c.createGain(), lp = c.createBiquadFilter(), pn = panNode(c, (o && o.pan) || -0.1);
    lp.type = 'lowpass'; lp.Q.value = 1.2; lp.frequency.setValueAtTime(350, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.07); lp.frequency.exponentialRampToValueAtTime(1300, t + 0.35);
    const end = adsr(g, t, 0.04, v, dur * 0.92, 0.22);
    for (const det of [-6, 5]) { const os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.detune.value = det; os.connect(lp); os.start(t); os.stop(end); }
    lp.connect(g); g.connect(pn); pn.connect(out);
  },
  choir(c, out, f, t, dur, v, o) {
    const g = c.createGain(), sum = c.createGain(), pn = panNode(c, (o && o.pan) || 0);
    const end = adsr(g, t, 0.55, v, dur, 1.1);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 5.5; lg.gain.value = 9; lfo.connect(lg);
    for (const det of [-11, 0, 10]) { const os = c.createOscillator(); os.type = 'sawtooth'; os.frequency.value = f; os.detune.value = det; lg.connect(os.detune); for (const [ff, q] of [[760, 5], [1150, 6], [2600, 8]]) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = q; os.connect(bp); bp.connect(sum); } os.start(t); os.stop(end); }
    lfo.start(t); lfo.stop(end); sum.connect(g); g.connect(pn); pn.connect(out);
  },
  timpani(c, out, f, t, dur, v) {
    const os = c.createOscillator(), g = c.createGain(); os.type = 'sine'; os.frequency.setValueAtTime(f * 1.4, t); os.frequency.exponentialRampToValueAtTime(f, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    os.connect(g); g.connect(out); os.start(t); os.stop(t + 1.5);
    perc(c, out, t, 'lowpass', 420, 0.25, v * 0.5);
  },
  kick(c, out, f, t, dur, v) { const os = c.createOscillator(), g = c.createGain(); os.frequency.setValueAtTime(90, t); os.frequency.exponentialRampToValueAtTime(42, t + 0.18); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55); os.connect(g); g.connect(out); os.start(t); os.stop(t + 0.6); },
  snare(c, out, f, t, dur, v) { perc(c, out, t, 'highpass', 1400, 0.17, v); const os = c.createOscillator(), g = c.createGain(); os.frequency.value = 190; g.gain.setValueAtTime(v * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); os.connect(g); g.connect(out); os.start(t); os.stop(t + 0.1); },
  crash(c, out, f, t, dur, v) { perc(c, out, t, 'highpass', 5200, 2.2, v); },
};
let NOISE_BUF = null;
function perc(c, out, t, type, freq, dec, v) {
  if (!NOISE_BUF || NOISE_BUF.sampleRate !== c.sampleRate) { NOISE_BUF = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = NOISE_BUF.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = NOISE_BUF; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dec + 0.05);
}

// ---------- as faixas ----------
// partes: pad (acorde sustentado), bass (padrão), arp (arpejo: índices 0 tônica,1 terça,2 quinta,3 oitava,4 terça+8),
// mel (melodia), perc (16 passos por compasso: x normal, X forte)
const TRACKS = {
  ferro: {
    name: 'Ferro e Neve', mood: 'calma', key: 62, sc: 'menor', bpm: 76,
    sections: {
      intro: { chords: [1, 6, 3, 7], pad: { ins: 'strings', oct: -1, v: 0.045 } },
      A: { chords: [1, 6, 3, 7, 1, 6, 4, '5M'], pad: { ins: 'strings', oct: -1, v: 0.04 }, arp: { ins: 'piano', oct: 0, pat: [0, 2, 3, 4, 3, 2, 1, 2], step: 0.5, v: 0.05 }, bass: { ins: 'cello', oct: -2, pat: 'whole', v: 0.07 },
        mel: { ins: 'cello', oct: -1, v: 0.1, line: '5h 4q 3q 1h. 3q 5h 7q 6q 4w 5q 8q 7q 5q 6h 5q 4q 3q 4q 6q 5q 5w' } },
      B: { chords: [6, 7, 1, 1, 6, 7, '5M', '5M'], pad: { ins: 'choir', oct: -1, v: 0.035 }, bass: { ins: 'cello', oct: -2, pat: 'whole', v: 0.06 }, arp: { ins: 'piano', oct: -1, pat: [0, 2, 3, 2], step: 1, v: 0.04 },
        mel: { ins: 'celesta', oct: 1, v: 0.07, line: '8q 10q 8h 9q 11q 9h 10h. 9q 8w 10q 13q 12q 10q 11h 9h 9h 7+h 9w' } },
      A2: { chords: [1, 6, 3, 7, 1, 6, 4, '5M'], pad: { ins: 'strings', oct: -1, v: 0.045 }, arp: { ins: 'piano', oct: 0, pat: [0, 2, 3, 4, 3, 2, 1, 2], step: 0.5, v: 0.045 }, bass: { ins: 'cello', oct: -2, pat: 'whole', v: 0.07 },
        mel: { ins: 'strings', oct: 0, v: 0.07, line: '5h 4q 3q 1h. 3q 5h 7q 6q 4w 5q 8q 7q 5q 6h 5q 4q 3q 4q 6q 5q 5w' } },
      outro: { chords: [1, 1], pad: { ins: 'strings', oct: -1, v: 0.04 }, mel: { ins: 'piano', oct: 0, v: 0.05, line: '5h 3h 1w' } },
    },
    order: ['intro', 'A', 'B', 'A2', 'outro'], loopFrom: 1,
  },
  silencio: {
    name: 'Silêncio de Inverno', mood: 'inverno', key: 69, sc: 'menor', bpm: 58,
    sections: {
      intro: { chords: [1, '5m', 6, 4], pad: { ins: 'choir', oct: -1, v: 0.06 }, arp: { ins: 'celesta', oct: 1, pat: [0, 2, 3, 2], step: 1, v: 0.04 } },
      A: { chords: [1, '5m', 6, 4, 1, '5m', 4, '5M'], pad: { ins: 'strings', oct: -1, v: 0.045, bright: 1100 }, bass: { ins: 'cello', oct: -2, pat: 'whole', v: 0.07 },
        mel: { ins: 'piano', oct: 0, v: 0.1, line: '5h rq 3q 2h 7h 8h. 7q 6w 5q 8q 10q 9q 9h 7h 8q 6q 4q 6q 5w' } },
      B: { chords: [6, 4, 1, '5m', 6, 4, '5M', '5M'], pad: { ins: 'choir', oct: -1, v: 0.04 }, arp: { ins: 'celesta', oct: 1, pat: [0, 2, 3, 2], step: 1, v: 0.035 },
        mel: { ins: 'strings', oct: 0, v: 0.05, line: '8h. 7q 6w 5h 3h 2w 3h 4h 5w 7+h. 6q 5w' } },
      outro: { chords: [1, 1], pad: { ins: 'choir', oct: -1, v: 0.035 }, mel: { ins: 'celesta', oct: 1, v: 0.04, line: '5h 3h 1w' } },
    },
    order: ['intro', 'A', 'B', 'A', 'outro'], loopFrom: 1,
  },
  fumaca: {
    name: 'Fumaça sobre o Rio', mood: 'crise', key: 64, sc: 'frigio', bpm: 60,
    sections: {
      intro: { chords: [1, 2, 1, 1], pad: { ins: 'strings', oct: -2, v: 0.05, bright: 700 }, perc: { timpani: 'X.....x.........' } },
      A: { chords: [1, 2, 1, 7, 6, 2, 1, 1], pad: { ins: 'strings', oct: -2, v: 0.04, bright: 800 }, perc: { timpani: 'X.....x.........' },
        mel: { ins: 'cello', oct: -1, v: 0.11, line: '5h 4q 3q 2h. 1q 3q 2q 1h 0w 6q 5q 6q 8q 9h 8q 7q 8h 5h 1w' } },
      A2: { chords: [1, 2, 1, 7, 6, 2, 1, 1], pad: { ins: 'choir', oct: -1, v: 0.04 }, bass: { ins: 'cello', oct: -2, pat: 'whole', v: 0.06 }, perc: { timpani: 'X.....x.....x...' },
        mel: { ins: 'strings', oct: 0, v: 0.07, line: '5h 4q 3q 2h. 1q 3q 2q 1h 0w 6q 5q 6q 8q 9h 8q 7q 8h 5h 1w' } },
      outro: { chords: [1, 2, 1, 1], pad: { ins: 'strings', oct: -2, v: 0.045, bright: 650 }, perc: { timpani: 'X...............' } },
    },
    order: ['intro', 'A', 'A2', 'outro'], loopFrom: 1,
  },
  marcha: {
    name: 'Marcha das Fundições', mood: 'prosperidade', key: 58, sc: 'maior', bpm: 104,
    sections: {
      intro: { chords: [1, 1], perc: { snare: 'x.xxx.xxx.xxx.xX', kick: 'X.......X.......' } },
      A: { chords: [1, 4, 5, 1, '6m', 4, 5, 1], pad: { ins: 'strings', oct: -1, v: 0.025 }, bass: { ins: 'cello', oct: -2, pat: 'march', v: 0.07 },
        perc: { snare: 'x..x.x.xx..x.x.x', kick: 'X.......X.......' },
        mel: { ins: 'brass', oct: 0, v: 0.08, line: '1q. 1e 3q 5q 4h 6q 4q 5q. 5e 7q 9q 8h 5h 6q. 6e 8q 6q 4q. 4e 6q 4q 5q 7q 9q 7q 8w' } },
      B: { chords: [4, 1, '2m', 5, 4, 1, 5, 1], pad: { ins: 'choir', oct: -1, v: 0.035 }, bass: { ins: 'cello', oct: -2, pat: 'whole', v: 0.06 }, arp: { ins: 'strings', oct: 0, pat: [0, 1, 2, 1], step: 1, v: 0.025 },
        perc: { kick: 'X.......X.......' }, mel: { ins: 'strings', oct: 0, v: 0.06, line: '6h 5h 3h 1h 2h 4h 5w 6h 8h 10h 8h 9h 7h 8w' } },
      A2: { chords: [1, 4, 5, 1, '6m', 4, 5, 1], pad: { ins: 'choir', oct: -1, v: 0.03 }, bass: { ins: 'cello', oct: -2, pat: 'march', v: 0.075 },
        perc: { snare: 'x..x.x.xx..x.x.x', kick: 'X.......X.......', crash: 'X...............' },
        mel: { ins: 'brass', oct: 0, v: 0.085, line: '1q. 1e 3q 5q 4h 6q 4q 5q. 5e 7q 9q 8h 5h 6q. 6e 8q 6q 4q. 4e 6q 4q 5q 7q 9q 7q 8w' } },
    },
    order: ['intro', 'A', 'B', 'A2'], loopFrom: 1,
  },
  barricadas: {
    name: 'Barricadas', mood: 'guerra', key: 60, sc: 'menor', bpm: 128,
    sections: {
      intro: { chords: [1, 1, 6, '5M'], bass: { ins: 'cello', oct: -2, pat: 'pulse', v: 0.07 }, perc: { timpani: 'X...x...X.x.x...' } },
      A: { chords: [1, 1, 6, 6, 4, 4, '5M', '5M'], bass: { ins: 'cello', oct: -2, pat: 'pulse', v: 0.07 }, stab: { ins: 'brass', oct: -1, v: 0.05, at: [0, 2.5] },
        perc: { timpani: 'X...x...X.x.x...', snare: '....x.......x...', kick: 'X..X..X.X..X..X.' } },
      B: { chords: [1, 1, 6, 6, 4, 4, '5M', '5M'], bass: { ins: 'cello', oct: -2, pat: 'pulse', v: 0.07 }, pad: { ins: 'choir', oct: -1, v: 0.035 },
        perc: { timpani: 'X...x...X.x.x...', snare: '....x.......x..x', kick: 'X..X..X.X..X..X.', crash: 'X...............' },
        mel: { ins: 'brass', oct: 0, v: 0.08, line: '5h 4q 3q 4h 5h 6h 5q 4q 3w 4h 6q 8q 7h 6h 5h 7+h 5w' } },
      A2: { chords: [1, 1, 6, 6, 4, 4, '5M', '5M'], bass: { ins: 'cello', oct: -2, pat: 'pulse', v: 0.075 }, stab: { ins: 'brass', oct: -1, v: 0.055, at: [0, 1.5, 2.5] },
        perc: { timpani: 'X.x.x...X.x.x.x.', snare: '....x.......xxxx', kick: 'X..X..X.X..X..X.' },
        mel: { ins: 'strings', oct: 1, v: 0.06, line: '5h 4q 3q 4h 5h 6h 5q 4q 3w 4h 6q 8q 7h 6h 5h 7+h 5w' } },
    },
    order: ['intro', 'A', 'B', 'A2'], loopFrom: 1,
  },
  hino: {
    name: 'Hino da Cidade-Estado', mood: 'calma', key: 65, sc: 'maior', bpm: 84,
    sections: {
      intro: { chords: [1, 1], pad: { ins: 'strings', oct: -1, v: 0.04 }, perc: { timpani: 'X.x.x.x.X.x.x.x.' } },
      A: { chords: [1, 4, 1, 5, '6m', 4, 5, 1], pad: { ins: 'strings', oct: -1, v: 0.035 }, bass: { ins: 'cello', oct: -2, pat: 'whole', v: 0.065 },
        mel: { ins: 'choir', oct: 0, v: 0.07, line: '5h 5q 6q 8h 7q 6q 5h 3h 2w 3q 4q 5q 6q 8h 6h 5q 6q 7h 8w' } },
      A2: { chords: [1, 4, 1, 5, '6m', 4, 5, 1], pad: { ins: 'choir', oct: -1, v: 0.035 }, bass: { ins: 'cello', oct: -2, pat: 'march', v: 0.07 }, perc: { timpani: 'X.......X.......', crash: 'X...............' },
        mel: { ins: 'brass', oct: 0, v: 0.08, line: '5h 5q 6q 8h 7q 6q 5h 3h 2w 3q 4q 5q 6q 8h 6h 5q 6q 7h 8w' } },
      outro: { chords: [4, 1], pad: { ins: 'strings', oct: -1, v: 0.04 }, mel: { ins: 'choir', oct: 0, v: 0.06, line: '6w 5w' } },
    },
    order: ['intro', 'A', 'A2', 'outro'], loopFrom: 1,
  },
};
const MOOD_TRACKS = { calma: ['ferro', 'hino'], inverno: ['silencio'], crise: ['fumaca'], prosperidade: ['marcha', 'hino'], guerra: ['barricadas'] };
// pré-processa melodias
for (const id in TRACKS) { const T = TRACKS[id]; T.sc = SCALES[T.sc] || T.sc; for (const s in T.sections) { const S = T.sections[s]; if (S.mel) S.mel.notes = parseLine(S.mel.line); } }

// ---------- motor ----------
// agenda um compasso da seção S (compasso b) no tempo t0
function scheduleBar(c, out, T, S, b, t0, beat) {
  const chordTok = S.chords[b % S.chords.length], tones = chordTones(chordTok, T), key = T.key, bar = beat * 4;
  const note = (semi, oct) => hz(key + semi + 12 * oct);
  if (S.pad) tones.forEach((s, i) => INSTR[S.pad.ins](c, out, note(s, S.pad.oct), t0, bar * 0.98, S.pad.v, { pan: (i - 1) * 0.35, bright: S.pad.bright }));
  if (S.bass) {
    const r = note(tones[0], S.bass.oct), fifth = note(tones[2], S.bass.oct), ins = INSTR[S.bass.ins], v = S.bass.v;
    if (S.bass.pat === 'whole') ins(c, out, r, t0, bar * 0.95, v);
    else if (S.bass.pat === 'march') { ins(c, out, r, t0, beat * 0.9, v); ins(c, out, fifth, t0 + beat, beat * 0.9, v * 0.8); ins(c, out, r, t0 + 2 * beat, beat * 0.9, v); ins(c, out, fifth, t0 + 3 * beat, beat * 0.9, v * 0.8); }
    else if (S.bass.pat === 'pulse') { const seq = [0, 0, 12, 0, 0, 12, 0, 7]; seq.forEach((d, i) => ins(c, out, r * Math.pow(2, d / 12), t0 + i * beat / 2, beat * 0.42, v * (i % 4 === 0 ? 1 : 0.75))); }
  }
  if (S.arp) { const n = Math.round(4 / S.arp.step); for (let i = 0; i < n; i++) { const idx = S.arp.pat[i % S.arp.pat.length], semi = idx < 3 ? tones[idx] : tones[idx - 3] + 12; INSTR[S.arp.ins](c, out, note(semi, S.arp.oct), t0 + i * S.arp.step * beat, S.arp.step * beat, S.arp.v * (i % 2 ? 0.8 : 1), { pan: (i % 4 - 1.5) * 0.15 }); } }
  if (S.stab) for (const at of S.stab.at) tones.forEach(s => INSTR[S.stab.ins](c, out, note(s, S.stab.oct + 1), t0 + at * beat, beat * 0.3, S.stab.v));
  if (S.perc) for (const ins in S.perc) { const p = S.perc[ins]; for (let i = 0; i < 16; i++) { const ch = p[i]; if (ch === 'x' || ch === 'X') INSTR[ins](c, out, ins === 'timpani' ? note(tones[0], -2) : 0, t0 + i * beat / 4, beat / 4, (ins === 'crash' ? 0.035 : ins === 'timpani' ? 0.16 : ins === 'kick' ? 0.2 : 0.07) * (ch === 'X' ? 1.25 : 0.85)); } }
  if (S.mel) {
    // melodia: toca as notas que começam dentro deste compasso
    const notes = S.mel.notes, total = notes.reduce((a, n) => a + n.beats, 0), from = (b * 4) % total;
    let pos = 0;
    for (const n of notes) { if (pos >= from && pos < from + 4 && !n.rest) INSTR[S.mel.ins](c, out, hz(key + degSemi(n.deg, T.sc) + n.acc + 12 * S.mel.oct), t0 + (pos - from) * beat, n.beats * beat * 0.97, S.mel.v); pos += n.beats; }
  }
}
// um "tocador" de faixa: percorre seções e compassos com antecedência
function makePlayer(c, dest, id) {
  const T = TRACKS[id], g = c.createGain(); g.gain.value = 0.0001; g.connect(dest);
  return { id, T, g, si: 0, bar: 0, next: c.currentTime + 0.3, cycles: 0, alive: true };
}
function playerTick(c, P, until) {
  const T = P.T, beat = 60 / T.bpm;
  while (P.alive && P.next < until) {
    const S = T.sections[T.order[P.si]], bars = Math.max(S.chords.length, S.mel ? Math.ceil(S.mel.notes.reduce((a, n) => a + n.beats, 0) / 4) : 0);
    scheduleBar(c, P.g, T, S, P.bar, P.next, beat);
    P.next += beat * 4; P.bar++;
    if (P.bar >= bars) { P.bar = 0; P.si++; if (P.si >= T.order.length) { P.si = T.loopFrom; P.cycles++; } }
  }
}

// ---------- integração com o áudio do jogo ----------
const TRILHA = { bus: null, cur: null, old: [], mood: null, auto: true, forced: null, recent: [] };
try { const s = JSON.parse(localStorage.getItem('sdf_trilha') || 'null'); if (s) { TRILHA.auto = s.auto !== false; TRILHA.mode = s.mode || 'faixas'; } } catch (e) { /* padrão */ }
TRILHA.mode = TRILHA.mode || 'faixas';
function trilhaSave() { try { localStorage.setItem('sdf_trilha', JSON.stringify({ auto: TRILHA.auto, mode: TRILHA.mode })); } catch (e) { /* ignora */ } }
function pickTrack(mood) {
  const list = MOOD_TRACKS[mood] || MOOD_TRACKS.calma;
  return list.find(id => !TRILHA.recent.includes(id)) || list[0];
}
function startTrack(id, fade) {
  const c = AUDIO.ctx; if (!c || !TRACKS[id]) return;
  if (!TRILHA.bus) { const vb = makeVoiceBus(c); vb.out.connect(AUDIO.music); TRILHA.bus = vb; }
  if (TRILHA.cur) { const o = TRILHA.cur; o.alive = false; o.g.gain.cancelScheduledValues(c.currentTime); o.g.gain.setValueAtTime(o.g.gain.value, c.currentTime); o.g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + (fade || 3)); setTimeout(() => { try { o.g.disconnect(); } catch (e) { /* já */ } }, ((fade || 3) + 6) * 1000); }
  const P = makePlayer(c, TRILHA.bus.in, id); P.g.gain.setValueAtTime(0.0001, c.currentTime); P.g.gain.exponentialRampToValueAtTime(1, c.currentTime + (fade || 3));
  TRILHA.cur = P; TRILHA.recent = [id].concat(TRILHA.recent.filter(x => x !== id)).slice(0, 2);
  if (typeof trackToast === 'function') trackToast(TRACKS[id].name);
}
// substitui o gerador de música antigo quando o modo "faixas" está ativo
(function hookTrilha() {
  const mt = musicTick;
  musicTick = function () {
    if (TRILHA.mode !== 'faixas') return mt.apply(this, arguments);
    const c = AUDIO.ctx; if (!c || c.state !== 'running') return;
    if (AUDIO.set.mute || AUDIO.set.music <= 0) { if (TRILHA.cur) TRILHA.cur.next = Math.max(TRILHA.cur.next, c.currentTime + 0.3); return; }
    const mood = typeof currentMood === 'function' ? currentMood() : 'calma';
    if (AUDIO.mus) { AUDIO.mus.mood = mood; AUDIO.mus.next = AUDIO.mus.nextBeat = c.currentTime + 0.3; }
    const want = TRILHA.forced || (TRILHA.auto ? null : (TRILHA.cur && TRILHA.cur.id));
    if (!TRILHA.cur) startTrack(want || pickTrack(mood), 2);
    else if (!TRILHA.forced && TRILHA.auto) {
      const cur = TRILHA.cur, fits = (MOOD_TRACKS[mood] || []).includes(cur.id);
      if (!fits) startTrack(pickTrack(mood), mood === 'guerra' ? 1.5 : 4);          // a situação mudou
      else if (cur.cycles >= 2 && cur.si === cur.T.loopFrom && cur.bar === 0 && (MOOD_TRACKS[mood] || []).length > 1) startTrack(pickTrack(mood), 4); // variedade
    }
    if (TRILHA.cur) playerTick(c, TRILHA.cur, c.currentTime + 1.2);
  };
})();
function trilhaSet(mode) { TRILHA.mode = mode; trilhaSave(); if (mode !== 'faixas' && TRILHA.cur && AUDIO.ctx) { TRILHA.cur.alive = false; TRILHA.cur.g.gain.setTargetAtTime(0.0001, AUDIO.ctx.currentTime, 0.8); TRILHA.cur = null; } }
function trilhaPlay(id) { TRILHA.forced = id || null; if (id) startTrack(id, 2.5); else if (TRILHA.cur) TRILHA.cur.cycles = 99; }

// verificação: renderiza alguns segundos de uma faixa fora de tempo real (picos e sinal válido)
async function trilhaCheck(id, secs) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return null;
  const c = new OC(2, 44100 * secs, 44100), vb = makeVoiceBus(c); vb.out.connect(c.destination);
  const P = makePlayer(c, vb.in, id); P.next = 0.05; P.g.gain.value = 1; playerTick(c, P, secs);
  const buf = await c.startRendering(); let peak = 0, sum = 0, bad = 0; const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) { const v = d[i]; if (!isFinite(v)) bad++; else { const a = Math.abs(v); if (a > peak) peak = a; sum += v * v; } }
  return { id, name: TRACKS[id].name, peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), bad };
}

// ---------- interface: aviso "tocando agora" e jukebox no painel de som ----------
function trackToast(name) {
  let el = document.getElementById('trackToast');
  if (!el) { el = document.createElement('div'); el.id = 'trackToast'; document.body.appendChild(el); }
  el.innerHTML = `<span class="emo">♪</span> <b>${esc(name)}</b><small>trilha original</small>`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 5000);
}
window.addEventListener('load', () => {
  const pop = document.getElementById('soundPop'); if (!pop) return;
  const box = document.createElement('div');
  box.innerHTML = `<h4 style="margin-top:8px">Trilha sonora</h4>
    <label class="chk"><input type="radio" name="trMode" value="faixas"> Faixas compostas</label>
    <label class="chk"><input type="radio" name="trMode" value="gerativa"> Ambiente gerativo</label>
    <label class="chk"><input type="checkbox" id="trAuto"> Trocar faixa conforme a situação</label>
    <div id="trList" class="trlist"></div>`;
  pop.appendChild(box);
  const sync = () => {
    box.querySelectorAll('input[name=trMode]').forEach(r => { r.checked = r.value === TRILHA.mode; });
    box.querySelector('#trAuto').checked = TRILHA.auto;
    box.querySelector('#trList').innerHTML = Object.keys(TRACKS).map(id => `<button data-tr="${id}" class="${TRILHA.cur && TRILHA.cur.id === id ? 'on' : ''}" title="${esc(TRACKS[id].mood)}">${TRILHA.cur && TRILHA.cur.id === id ? '♪ ' : ''}${esc(TRACKS[id].name)}</button>`).join('');
  };
  sync(); setInterval(sync, 1500);
  box.addEventListener('change', e => { if (e.target.name === 'trMode') trilhaSet(e.target.value); if (e.target.id === 'trAuto') { TRILHA.auto = e.target.checked; TRILHA.forced = null; trilhaSave(); } sync(); });
  box.addEventListener('click', e => { const b = e.target.closest('[data-tr]'); if (!b) return; TRILHA.auto = false; trilhaSave(); trilhaPlay(b.dataset.tr); sync(); });
});
