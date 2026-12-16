'use strict';
// =====================================================================
// ÁUDIO — efeitos e música procedurais (Web Audio), sem arquivos externos.
// Só toca no navegador/exe (os testes não carregam este módulo).
// Nunca usa rng(): o áudio é visual/ambiente e não pode dessincronizar a simulação.
// =====================================================================

const AUDIO = { ctx: null, master: null, music: null, sfx: null, verb: null, noise: null, last: {}, set: { music: 0.35, sfx: 0.6, amb: 0.7, mute: false }, mus: null, amb: null, ambN: null };
try { const s = JSON.parse(localStorage.getItem('sdf_audio') || 'null'); if (s) Object.assign(AUDIO.set, s); } catch (e) { /* sem armazenamento: usa o padrão */ }
function audioSave() { try { localStorage.setItem('sdf_audio', JSON.stringify(AUDIO.set)); } catch (e) { /* ignora */ } }
function audioApply() {
  if (!AUDIO.ctx) return;
  const t = AUDIO.ctx.currentTime;
  AUDIO.master.gain.setTargetAtTime(AUDIO.set.mute ? 0 : 1, t, 0.05);
  AUDIO.music.gain.setTargetAtTime(AUDIO.set.music * 0.5, t, 0.3);
  AUDIO.sfx.gain.setTargetAtTime(AUDIO.set.sfx, t, 0.05);
  if (AUDIO.amb) AUDIO.amb.gain.setTargetAtTime(AUDIO.set.amb, t, 0.2);
}

// O navegador só libera áudio depois de um gesto do jogador.
function audioInit() {
  if (AUDIO.ctx) { if (AUDIO.ctx.state === 'suspended') AUDIO.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  const c = AUDIO.ctx = new AC();
  AUDIO.master = c.createGain(); AUDIO.master.connect(c.destination);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(AUDIO.master);
  AUDIO.music = c.createGain(); AUDIO.music.connect(comp);
  AUDIO.sfx = c.createGain(); AUDIO.sfx.connect(comp);
  // eco simples (delay com realimentação) para a música
  const d = c.createDelay(1.5); d.delayTime.value = 0.55; const fb = c.createGain(); fb.gain.value = 0.38; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
  d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(AUDIO.music); AUDIO.verb = d;
  const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), ch = n.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; AUDIO.noise = n;
  audioApply(); musicStart();
}
['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, audioInit, { capture: true }));

// ---------- blocos de síntese ----------
function env(g, t, a, peak, dec) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function tone(type, f0, f1, dur, vol, dest, when) {
  const c = AUDIO.ctx, t = when || c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  env(g, t, Math.min(0.01, dur / 4), vol, dur); o.connect(g); g.connect(dest || AUDIO.sfx); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
function noiseHit(ftype, freq, q, dur, vol, dest, when) {
  const c = AUDIO.ctx, t = when || c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = AUDIO.noise; s.loop = true; f.type = ftype; f.frequency.value = freq; f.Q.value = q || 0.7;
  env(g, t, 0.005, vol, dur); s.connect(f); f.connect(g); g.connect(dest || AUDIO.sfx); s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
}
// limita repetição de um mesmo som (ms)
function gate(k, ms) { const n = performance.now(); if (AUDIO.last[k] && n - AUDIO.last[k] < ms) return false; AUDIO.last[k] = n; return true; }
// volume conforme o ponto do mundo está na tela e o zoom
function spatial(x, y) {
  if (typeof w2s !== 'function' || typeof cv === 'undefined' || !cv) return 0.5;
  const [sx, sy] = w2s(x, y), m = 120, on = sx > -m && sy > -m && sx < cv.width + m && sy < cv.height + m;
  return (on ? 1 : 0.12) * clamp(0.35 + cam.z / 40, 0.35, 1);
}

// ---------- efeitos ----------
const SFX = {
  radio() { if (!gate('radio', 120)) return; const t = AUDIO.ctx.currentTime; tone('square', 1560, 1560, 0.03, 0.05, null, t); tone('square', 1180, 1180, 0.05, 0.04, null, t + 0.05); },
  click() { if (gate('click', 40)) tone('square', 1400, 1100, 0.035, 0.05); },
  place() { if (!gate('place', 120)) return; tone('sine', 110, 48, 0.32, 0.5); noiseHit('lowpass', 500, 0.8, 0.22, 0.25); },
  road() { if (gate('road', 150)) noiseHit('bandpass', 1200, 1.2, 0.25, 0.22); },
  demolish() { if (!gate('demo', 200)) return; noiseHit('lowpass', 700, 0.6, 0.7, 0.5); tone('sine', 70, 35, 0.6, 0.4); },
  good() { if (!gate('good', 400)) return; const t = AUDIO.ctx.currentTime; tone('triangle', 660, 660, 0.18, 0.06, null, t); tone('triangle', 990, 990, 0.3, 0.06, null, t + 0.11); },
  bad() { if (!gate('bad', 600)) return; const t = AUDIO.ctx.currentTime; tone('triangle', 392, 370, 0.22, 0.035, null, t); tone('sine', 294, 280, 0.35, 0.025, null, t + 0.14); },
  event() { if (!gate('event', 1200)) return; const t = AUDIO.ctx.currentTime; tone('triangle', 523.25, 523.25, 0.5, 0.045, null, t); tone('sine', 783.99, 783.99, 0.7, 0.025, null, t + 0.12); },
  siren() {
    if (!gate('siren', 4000)) return;
    const c = AUDIO.ctx, t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 1400;
    for (let i = 0; i < 2; i++) { o.frequency.setValueAtTime(420, t + i * 1.4); o.frequency.linearRampToValueAtTime(880, t + i * 1.4 + 0.9); o.frequency.linearRampToValueAtTime(420, t + i * 1.4 + 1.4); }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.3); g.gain.setValueAtTime(0.09, t + 2.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    o.connect(f); f.connect(g); g.connect(AUDIO.sfx); o.start(t); o.stop(t + 2.9);
  },
  shot(x, y, heavy) {
    if (!gate(heavy ? 'shotH' : 'shot', heavy ? 90 : 45)) return; const v = spatial(x, y); if (v < 0.05) return;
    if (heavy) { noiseHit('lowpass', 900, 0.8, 0.35, 0.35 * v); tone('sine', 140, 50, 0.25, 0.3 * v); }
    else noiseHit('highpass', 1800 + Math.random() * 900, 0.8, 0.06, 0.16 * v);
  },
  boom(x, y, r) { if (!gate('boom', 110)) return; const v = spatial(x, y) * clamp(0.5 + (r || 1) * 0.25, 0.5, 1.3); noiseHit('lowpass', 380, 0.7, 1.1, 0.6 * v); tone('sine', 85, 28, 0.9, 0.5 * v); },
  // ambiente curto do tipo de zona sob o mouse (0.14): mercado, indústria, quartel, porto, lavoura
  zoneAmb(kind) {
    if (!gate('zamb' + kind, 2500)) return;
    const t = AUDIO.ctx.currentTime;
    if (kind === 'com') { tone('triangle', 520, 500, 0.5, 0.03, null, t); tone('triangle', 780, 760, 0.4, 0.02, null, t + 0.2); }
    else if (kind === 'ind') { noiseHit('lowpass', 300, 0.7, 1.2, 0.05); tone('sine', 90, 70, 0.9, 0.04, null, t); }
    else if (kind === 'mil') { tone('square', 220, 220, 0.12, 0.03, null, t); tone('square', 180, 180, 0.16, 0.03, null, t + 0.14); }
    else if (kind === 'port') { tone('sine', 160, 140, 1.4, 0.05, null, t); noiseHit('bandpass', 900, 1.2, 0.8, 0.03); }
    else if (kind === 'agr') { tone('sine', 660, 640, 0.5, 0.02, null, t); }
    else tone('sine', 440, 430, 0.4, 0.02, null, t);
  },
};
function sfx(name, ...a) {
  if (!AUDIO.ctx || AUDIO.set.mute || AUDIO.ctx.state !== 'running' || !SFX[name]) return;
  if (AUDIO.set.notify === false && (name === 'event' || name === 'bad' || name === 'good')) return; // avisos sonoros desligados
  try { SFX[name](...a); } catch (e) { /* áudio nunca derruba o jogo */ }
}
function speakTxt(txt) {
  if (!AUDIO.set.voice || typeof speechSynthesis === 'undefined') return;
  try { const u = new SpeechSynthesisUtterance(txt); u.lang = (typeof sdfLang !== 'undefined' && sdfLang === 'en') ? 'en-US' : 'pt-BR'; u.rate = 1.15; u.pitch = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* voice is best-effort */ }
}

// ---------- música: ambiente gerado ao vivo, muda com a situação ----------
// Humores: calma (primavera/verão), inverno, crise, prosperidade e guerra.
// Cada humor tem progressão, duração do compasso, brilho do filtro e densidade de sinos.
const MIDI = m => 440 * Math.pow(2, (m - 69) / 12);
const MOODS = {
  calma:        { prog: [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]], bar: 9,  cut: 900,  bells: [62, 65, 67, 69, 72, 74, 77], bellP: 0.6,  pad: 0.022, bass: 0.08 },
  inverno:      { prog: [[50, 53, 57], [48, 52, 55], [46, 50, 53], [50, 53, 57]], bar: 12, cut: 480,  bells: [74, 77, 81, 84, 86], bellP: 0.35, pad: 0.018, bass: 0.07 },
  crise:        { prog: [[50, 53, 57], [51, 54, 58], [50, 53, 56], [48, 51, 55]], bar: 10, cut: 600,  bells: [62, 63, 66, 68, 69], bellP: 0.25, pad: 0.024, bass: 0.10 },
  prosperidade: { prog: [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]], bar: 8,  cut: 1300, bells: [65, 67, 69, 72, 74, 76, 77, 79], bellP: 0.8, pad: 0.02, bass: 0.07 },
  guerra:       { prog: [[50, 53, 57], [46, 50, 53], [48, 51, 55], [45, 49, 52]], bar: 6,  cut: 750,  bells: [62, 65, 69, 74], bellP: 0.2, pad: 0.026, bass: 0.12 },
};
function currentMood() {
  if (!G) return 'calma';
  if (typeof tacticalActive === 'function' && tacticalActive()) return 'guerra';
  if (G.raids && G.raids.some(r => r.spawned && !r.done)) return 'guerra'; // invasão em curso: trilha tensa mesmo antes do contato visual
  const foodDays = (G.res.food || 0) / Math.max(0.01, totalPop() * 0.0012 * (G.ration || 1));
  if (foodDays < 5 || G.soc.morale < 30 || (G.res.money || 0) < 0) return 'crise';
  if (seasonIdx() === 3) return 'inverno';
  if ((G.satAvg || 0) > 65 && G.soc.morale > 60) return 'prosperidade';
  return 'calma';
}
function musicStart() {
  if (AUDIO.mus) return;
  AUDIO.mus = { next: AUDIO.ctx.currentTime + 0.5, bar: 0, beat: 0, nextBeat: AUDIO.ctx.currentTime + 0.5, mood: 'calma' };
  setInterval(musicTick, 200);
  ambientStart();
}
function musicTick() {
  const c = AUDIO.ctx, M = AUDIO.mus; if (!c) return;
  if (c.state !== 'running' || AUDIO.set.mute || AUDIO.set.music <= 0) { M.next = Math.max(M.next, c.currentTime + 0.3); M.nextBeat = Math.max(M.nextBeat, c.currentTime + 0.3); return; }
  const now = c.currentTime;
  while (M.next < now + 1) {
    // o humor só troca na virada do compasso, sem cortes bruscos
    const want = currentMood(); if (want !== M.mood) { M.mood = want; M.bar = 0; }
    const P = MOODS[M.mood], chord = P.prog[M.bar % P.prog.length], t = M.next, BAR = P.bar;
    for (const m of chord) for (const det of [-6, 6]) {
      const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = MIDI(m); o.detune.value = det; f.type = 'lowpass'; f.frequency.value = P.cut; f.Q.value = 0.4;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(P.pad, t + Math.min(2.5, BAR / 3)); g.gain.setValueAtTime(P.pad, t + BAR - 1.5); g.gain.exponentialRampToValueAtTime(0.0001, t + BAR + 1.5);
      o.connect(f); f.connect(g); g.connect(AUDIO.music); o.start(t); o.stop(t + BAR + 1.6);
    }
    tone('sine', MIDI(chord[0] - 12), MIDI(chord[0] - 12), BAR, P.bass, AUDIO.music, t);
    const n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      if (Math.random() > P.bellP) continue;
      const m = P.bells[Math.random() * P.bells.length | 0], tt = t + 1 + Math.random() * (BAR - 2);
      tone('triangle', MIDI(m), MIDI(m), 1.6, 0.045, AUDIO.music, tt); tone('sine', MIDI(m), MIDI(m), 1.2, 0.03, AUDIO.verb, tt);
    }
    M.next += BAR; M.bar++;
  }
  // pulso de guerra: bumbo grave a cada 0,75 s enquanto houver combate
  while (M.nextBeat < now + 1) {
    if (M.mood === 'guerra') { tone('sine', 95, 40, 0.3, 0.22, AUDIO.music, M.nextBeat); if (M.beat % 4 === 3) noiseHit('bandpass', 260, 1.5, 0.12, 0.08, AUDIO.music, M.nextBeat + 0.375); }
    M.nextBeat += 0.75; M.beat++;
  }
}

// ---------- ambiente vivo: vento, indústria, multidão, trânsito e trens conforme o que está na tela ----------
function loopNoise(type, freq, q) {
  const c = AUDIO.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = AUDIO.noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7; g.gain.value = 0;
  s.connect(f); f.connect(g); g.connect(AUDIO.amb); s.start(); return { g, f };
}
function ambientStart() {
  const c = AUDIO.ctx;
  AUDIO.amb = c.createGain(); AUDIO.amb.gain.value = AUDIO.set.amb; AUDIO.amb.connect(AUDIO.sfx);
  const A = AUDIO.ambN = {};
  A.wind = loopNoise('bandpass', 420, 0.6);
  A.crowd = loopNoise('bandpass', 950, 1.4);
  A.traffic = loopNoise('lowpass', 160, 0.7);
  A.ind = loopNoise('lowpass', 220, 1.2);
  A.air = loopNoise('lowpass', 420, 0.9);
  const hum = c.createOscillator(), hf = c.createBiquadFilter(), hg = c.createGain();
  hum.type = 'sawtooth'; hum.frequency.value = 50; hf.type = 'lowpass'; hf.frequency.value = 140; hg.gain.value = 0;
  hum.connect(hf); hf.connect(hg); hg.connect(AUDIO.amb); hum.start(); A.hum = { g: hg };
  setInterval(ambientTick, 500);
}
function ambientTick() {
  const c = AUDIO.ctx, A = AUDIO.ambN; if (!c || !A || !G || typeof cv === 'undefined' || !cv) return;
  const t = c.currentTime, set = (n, v) => A[n].g.gain.setTargetAtTime(clamp(v, 0, 0.5), t, 0.6);
  const x0 = cam.x, y0 = cam.y, x1 = cam.x + cv.width / cam.z, y1 = cam.y + cv.height / cam.z;
  const inView = (x, y) => x >= x0 && y >= y0 && x <= x1 && y <= y1;
  let ind = 0, homes = 0;
  for (const b of G.buildings) {
    if (!b.built || !inView(b.x + b.w / 2, b.y + b.h / 2)) continue; const d = B[b.type];
    if (d.out && d.workers && (b.eff || 0) > 0.05) ind += (b.eff || 0) * Math.sqrt(b.w * b.h);
    else if (d.housing) homes += d.housing;
  }
  let traffic = 0; for (const tr of (G.trucks || [])) if (inView(tr.x, tr.y)) traffic++;
  for (const bs of (G.buses || [])) if (inView(bs.x, bs.y)) traffic++;
  const close = clamp((cam.z - 4) / 30, 0, 1), far = 1 - close; // perto = cidade; longe = vento
  const winter = seasonIdx() === 3, night = isNight();
  set('wind', 0.012 + far * 0.03 + (winter ? 0.045 : 0) + (G.rain ? 0.02 : 0));
  A.wind.f.frequency.setTargetAtTime(380 + Math.random() * 160, t, 1.5);
  set('ind', Math.min(1, ind / 60) * (0.02 + close * 0.06));
  set('hum', Math.min(1, ind / 60) * (0.01 + close * 0.04));
  set('crowd', night ? 0 : Math.min(1, homes / 2500) * close * 0.035 * (0.6 + Math.random() * 0.8));
  set('traffic', Math.min(1, traffic / 8) * (0.02 + close * 0.05));
  // aeronaves: ronco de turbina / batida de rotor, mais alto quanto mais perto do centro da tela
  let airL = 0; const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  for (const a of (G.aircraft || [])) { if (a.state === 'wait') continue; const d = Math.hypot(a.x - mx, a.y - my); airL += clamp(1 - d / 120, 0, 1) * (a.type === 'jato' ? 1.4 : 1); if (a.type === 'helo' && d < 80 && gate('rotor', 160)) noiseHit('lowpass', 180, 1, 0.08, 0.05 * clamp(1 - d / 80, 0, 1), AUDIO.amb); }
  set('air', Math.min(1, airL) * 0.12);
  A.air.f.frequency.setTargetAtTime(airL > 1 ? 900 : 420, t, 0.8);
  // trem passando na tela: apito ocasional
  for (const tr of (G.trains || [])) if (inView(tr.x, tr.y) && gate('horn', 25000)) { const tt = c.currentTime; tone('square', 311, 311, 0.9, 0.025, AUDIO.amb, tt); tone('square', 370, 370, 0.9, 0.02, AUDIO.amb, tt); tone('square', 311, 311, 1.3, 0.025, AUDIO.amb, tt + 1.1); break; }
  // sirene de fábrica no começo do turno (7h)
  const hr = Math.floor((G.time % 1) * 24);
  if (hr === 7 && close > 0.2 && ind > 5 && gate('shift', 60000)) {
    const tt = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(330, tt); o.frequency.linearRampToValueAtTime(440, tt + 1.2);
    g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.03, tt + 0.6); g.gain.setValueAtTime(0.03, tt + 2.5); g.gain.exponentialRampToValueAtTime(0.0001, tt + 3.5);
    o.connect(g); g.connect(AUDIO.amb); o.start(tt); o.stop(tt + 3.6);
  }
}

// ---------- ganchos nos eventos do jogo (embrulha funções globais) ----------
(function hook() {
  const wrap = (name, after) => { const f = window[name]; if (typeof f !== 'function') return; window[name] = function (...a) { const r = f.apply(this, a); try { after(r, a); } catch (e) { /* nada */ } return r; }; };
  wrap('log', (r, [msg, type]) => { if (type === 'good') sfx('good'); else if (type === 'bad') sfx('bad'); else if (type === 'event') sfx('event'); });
  wrap('uiAlert', () => sfx('siren'));
  wrap('tryPlace', r => { if (r) sfx('place'); });
  wrap('demolish', r => { if (r !== false) sfx('demolish'); });
  wrap('demolishArea', () => sfx('demolish'));
  wrap('addStreet', r => { if (r && r.ok && G && G.time > 0.01) sfx('road'); });
  wrap('fxTracer', (r, [x1, y1]) => sfx('shot', x1, y1, false));
  wrap('spawnBoom', (r, [x, y, rr]) => sfx(rr > 0.8 ? 'boom' : 'shot', x, y, true));
  wrap('uiShowEvent', () => sfx('event'));
  wrap('orderMove', (r, a) => { sfx('radio'); speakTxt(a && a[3] ? 'Avançar atacando' : 'Movendo'); });
  wrap('orderAttack', () => { sfx('radio'); speakTxt('Atacar'); });
  document.addEventListener('click', e => { if (e.target.closest('button, .bitem, .pill, .law, .evopt')) sfx('click'); }, true);
})();

// ---------- painel de volume ----------
window.addEventListener('load', () => {
  const pop = $('soundPop'), btn = $('btnSound'); if (!pop || !btn) return;
  const vm = $('volMusic'), vs = $('volSfx'), va = $('volAmb'), mu = $('chkMute'), mood = $('moodTag');
  const sync = () => { vm.value = Math.round(AUDIO.set.music * 100); vs.value = Math.round(AUDIO.set.sfx * 100); va.value = Math.round(AUDIO.set.amb * 100); mu.checked = AUDIO.set.mute; btn.textContent = AUDIO.set.mute ? '🔇' : '🔊'; const vc = $('chkVoice'); if (vc) vc.checked = !!AUDIO.set.voice; };
  sync();
  btn.onclick = e => { e.stopPropagation(); pop.classList.toggle('show'); };
  document.addEventListener('pointerdown', e => { if (!pop.contains(e.target) && e.target !== btn) pop.classList.remove('show'); });
  vm.oninput = () => { AUDIO.set.music = vm.value / 100; audioApply(); audioSave(); };
  vs.oninput = () => { AUDIO.set.sfx = vs.value / 100; audioApply(); audioSave(); sfx('click'); };
  va.oninput = () => { AUDIO.set.amb = va.value / 100; audioApply(); audioSave(); };
  setInterval(() => { if (mood) mood.textContent = AUDIO.mus ? 'Trilha agora: ' + AUDIO.mus.mood : 'Clique no jogo para ligar o som.'; }, 1000);
  mu.onchange = () => { AUDIO.set.mute = mu.checked; audioApply(); audioSave(); sync(); };
  const vcEl = $('chkVoice'); if (vcEl) vcEl.onchange = () => { AUDIO.set.voice = vcEl.checked; audioSave(); if (vcEl.checked) speakTxt('Ordens faladas ligadas'); };
  const ntEl = $('chkNotify'); if (ntEl) { ntEl.checked = AUDIO.set.notify !== false; ntEl.onchange = () => { AUDIO.set.notify = ntEl.checked; audioSave(); if (ntEl.checked) sfx('event'); }; }
});
