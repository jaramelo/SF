'use strict';
// =====================================================================
// GL — camadas aceleradas por GPU (WebGL2)
//   glUnder: terreno (textura do cache de terreno)
//   glOver : fumaça, partículas, explosões (instanciado), névoa de guerra,
//            noite e luzes (aditivo)
// Se WebGL2 não existir, GLR fica null e render.js usa o caminho Canvas 2D.
// =====================================================================

let GLR = null;

function glMakeLayer(canvas) {
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
  // quad em coordenadas de mundo (tiles) → tela
  const quad = prog(`#version 300 es
    in vec2 a; uniform vec4 rect; uniform vec3 cam; uniform vec2 view; out vec2 uv;
    void main(){ vec2 w = rect.xy + a * rect.zw; vec2 s = (w - cam.xy) * cam.z; uv = a;
      gl_Position = vec4(s.x / view.x * 2.0 - 1.0, 1.0 - s.y / view.y * 2.0, 0.0, 1.0); }`,
  `#version 300 es
    precision mediump float; in vec2 uv; uniform sampler2D tex; uniform int mode; uniform vec4 tint; out vec4 o;
    void main(){
      if (mode == 0) { o = texture(tex, uv); }
      else if (mode == 1) { float a = texture(tex, uv).r; o = vec4(0.039, 0.047, 0.063, 1.0) * a; }
      else { o = tint; }
    }`);
  // discos suaves instanciados: x, y, raio (tiles), r, g, b, a, modo (0 macio, 1 núcleo quente)
  const disc = prog(`#version 300 es
    in vec2 a; in vec4 inst0; in vec4 inst1; uniform vec3 cam; uniform vec2 view; out vec2 p; out vec4 col; out float md;
    void main(){ p = a * 2.0 - 1.0; col = inst1; md = inst0.w;
      vec2 w = inst0.xy + p * inst0.z; vec2 s = (w - cam.xy) * cam.z;
      gl_Position = vec4(s.x / view.x * 2.0 - 1.0, 1.0 - s.y / view.y * 2.0, 0.0, 1.0); }`,
  `#version 300 es
    precision mediump float; in vec2 p; in vec4 col; in float md; out vec4 o;
    void main(){ float d = length(p); if (d > 1.0) discard;
      float f = md > 0.5 ? (1.0 - d) * (1.0 - d) : smoothstep(1.0, 0.0, d);
      vec3 c = md > 0.5 ? mix(col.rgb, vec3(1.0, 0.95, 0.8), (1.0 - d) * 0.8) : col.rgb;
      float al = col.a * f; o = vec4(c * al, al); }`);
  const qbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qbuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const vaoQ = gl.createVertexArray(); gl.bindVertexArray(vaoQ);
  const la = gl.getAttribLocation(quad, 'a'); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
  const vaoD = gl.createVertexArray(); gl.bindVertexArray(vaoD);
  const da = gl.getAttribLocation(disc, 'a'); gl.bindBuffer(gl.ARRAY_BUFFER, qbuf); gl.enableVertexAttribArray(da); gl.vertexAttribPointer(da, 2, gl.FLOAT, false, 0, 0);
  const ibuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf);
  const i0 = gl.getAttribLocation(disc, 'inst0'), i1 = gl.getAttribLocation(disc, 'inst1');
  gl.enableVertexAttribArray(i0); gl.vertexAttribPointer(i0, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(i0, 1);
  gl.enableVertexAttribArray(i1); gl.vertexAttribPointer(i1, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(i1, 1);
  gl.bindVertexArray(null);
  // terreno procedural: paleta por tipo de tile, textura por hash, neve e relevo
  const terr = prog(`#version 300 es
    in vec2 a; uniform vec4 rect; uniform vec3 cam; uniform vec2 view; out vec2 wp;
    void main(){ vec2 w = rect.xy + a * rect.zw; vec2 s = (w - cam.xy) * cam.z; wp = w;
      gl_Position = vec4(s.x / view.x * 2.0 - 1.0, 1.0 - s.y / view.y * 2.0, 0.0, 1.0); }`,
  `#version 300 es
    precision highp float; in vec2 wp; uniform sampler2D ttype; uniform sampler2D theight;
    uniform vec2 mapSize; uniform float winter; uniform float wet;
    out vec4 o;
    float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    vec3 pal(float t){
      if(t<0.5) return vec3(0.34,0.43,0.25);
      if(t<1.5) return vec3(0.18,0.27,0.16);
      if(t<2.5) return vec3(0.19,0.31,0.37);
      if(t<3.5) return vec3(0.17,0.16,0.16);
      if(t<4.5) return vec3(0.39,0.26,0.19);
      if(t<5.5) return vec3(0.15,0.16,0.18);
      if(t<6.5) return vec3(0.35,0.34,0.32);
      return vec3(0.42,0.44,0.24);
    }
    void main(){
      vec2 w = wp, t = floor(w), f = fract(w);
      float type = texture(ttype, (t+0.5)/mapSize).r * 255.0;
      float h = texture(theight, (t+0.5)/mapSize).r;
      vec3 c = pal(type);
      float n = h21(t*3.1)*0.55 + h21(floor(w*4.0))*0.45;
      c *= 0.88 + n*0.22;
      if(type>1.5 && type<2.5){ // água: ondas
        float wave = sin((w.x*2.0+w.y*1.2)*3.0)*0.5+0.5;
        c += vec3(0.03,0.05,0.06)*wave; c *= 0.92 + h21(floor(w*6.0))*0.1;
      }
      if(type>0.5 && type<1.5){ // floresta: copas
        float d = length(f-vec2(h21(t*7.1),h21(t*11.3))*0.7-0.15);
        if(d<0.32) c *= 0.68; else c *= 1.05;
      }
      if(type>6.5){ // lavoura: sulcos
        c *= 0.9 + 0.1*sin(f.y*45.0);
      }
      if(winter>0.5 && type<2.5) c = mix(c, vec3(0.82,0.86,0.88), 0.45+0.3*h21(t*5.0));
      if(wet>0.5 && type<2.5){ // rain: ground darkens, puddles shine in the hollows
        c *= 0.82;
        if(h<0.4 && h21(t*9.0)>0.72) c = mix(c, vec3(0.42,0.5,0.58), 0.45);
      }
      if(type<1.5 && h>0.55) c *= 1.02;
      // sombra de relevo: compara com o tile ao sul
      float hn = texture(theight, (t+vec2(0.0,1.0)+0.5)/mapSize).r;
      if(h>hn+0.06) c *= 0.82;
      o = vec4(c,1.0);
    }`);
  const U = (p, n) => gl.getUniformLocation(p, n);
  return { gl, canvas, quad, disc, terr, vaoQ, vaoD, ibuf, inst: new Float32Array(8 * 4096), n: 0, tex: {},
    ut: { rect: U(terr, 'rect'), cam: U(terr, 'cam'), view: U(terr, 'view'), ttype: U(terr, 'ttype'), theight: U(terr, 'theight'), mapSize: U(terr, 'mapSize'), winter: U(terr, 'winter'), wet: U(terr, 'wet') },
    uq: { rect: U(quad, 'rect'), cam: U(quad, 'cam'), view: U(quad, 'view'), tex: U(quad, 'tex'), mode: U(quad, 'mode'), tint: U(quad, 'tint') },
    ud: { cam: U(disc, 'cam'), view: U(disc, 'view') } };
}

function glInit(under, over) {
  try {
    const a = glMakeLayer(under), b = glMakeLayer(over);
    if (!a || !b) return null;
    GLR = { under: a, over: b };
    return GLR;
  } catch (e) { console.warn('WebGL indisponível, usando Canvas 2D:', e); GLR = null; return null; }
}

function glResize(W, H) {
  if (!GLR) return;
  for (const L of [GLR.under, GLR.over]) { L.canvas.width = W; L.canvas.height = H; L.gl.viewport(0, 0, W, H); }
}

function glTexture(L, name, src, linear, single) {
  const gl = L.gl; let t = L.tex[name];
  if (!t) { t = L.tex[name] = gl.createTexture(); }
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  if (single) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, single.w, single.h, 0, gl.RED, gl.UNSIGNED_BYTE, src);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  const f = linear ? gl.LINEAR : gl.NEAREST;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// Texturas R8 de terreno e altura (MAP_W × MAP_H) — atualizadas quando a simulação muda o terreno.
function glTerrainUpdate() {
  if (!GLR || !G) return;
  const L = GLR.under, gl = L.gl;
  const u8 = a => a instanceof Uint8Array ? a : Uint8Array.from(a || new Uint8Array(MAP_W * MAP_H));
  glTexture(L, 'ttype', u8(G.terrain), false, { w: MAP_W, h: MAP_H });
  glTexture(L, 'theight', u8(G.height), false, { w: MAP_W, h: MAP_H });
  L.terrReady = true;
}
function glTerrainDraw() {
  if (!GLR || !GLR.under.terrReady) return;
  const L = GLR.under, gl = L.gl;
  gl.useProgram(L.terr); gl.bindVertexArray(L.vaoQ);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, L.tex.ttype); gl.uniform1i(L.ut.ttype, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, L.tex.theight); gl.uniform1i(L.ut.theight, 1);
  gl.uniform2f(L.ut.mapSize, MAP_W, MAP_H); gl.uniform3f(L.ut.cam, cam.x, cam.y, cam.z); gl.uniform4f(L.ut.rect, 0, 0, MAP_W, MAP_H);
  gl.uniform2f(L.ut.view, L.canvas.width, L.canvas.height); gl.uniform1f(L.ut.winter, seasonIdx() === 3 ? 1 : 0); gl.uniform1f(L.ut.wet, G.rain ? 1 : 0);
  gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND);
}
function glBegin(L) {
  const gl = L.gl;
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  L.n = 0;
}
function glQuad(L, texName, mode, x, y, w, h, tint) {
  const gl = L.gl;
  gl.useProgram(L.quad); gl.bindVertexArray(L.vaoQ);
  gl.uniform4f(L.uq.rect, x, y, w, h); gl.uniform3f(L.uq.cam, cam.x, cam.y, cam.z); gl.uniform2f(L.uq.view, L.canvas.width, L.canvas.height);
  gl.uniform1i(L.uq.mode, mode);
  if (tint) gl.uniform4f(L.uq.tint, tint[0] * tint[3], tint[1] * tint[3], tint[2] * tint[3], tint[3]);
  if (texName) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, L.tex[texName]); gl.uniform1i(L.uq.tex, 0); }
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
// disco: posição/raio em tiles, cor 0..1
function glDisc(L, x, y, r, cr, cg, cb, a, hot) {
  if (L.n * 8 >= L.inst.length) glFlush(L);
  const o = L.n++ * 8, I = L.inst;
  I[o] = x; I[o + 1] = y; I[o + 2] = r; I[o + 3] = hot ? 1 : 0; I[o + 4] = cr; I[o + 5] = cg; I[o + 6] = cb; I[o + 7] = a;
}
function glFlush(L, additive) {
  if (!L.n) return;
  const gl = L.gl;
  gl.useProgram(L.disc); gl.bindVertexArray(L.vaoD);
  gl.uniform3f(L.ud.cam, cam.x, cam.y, cam.z); gl.uniform2f(L.ud.view, L.canvas.width, L.canvas.height);
  gl.bindBuffer(gl.ARRAY_BUFFER, L.ibuf); gl.bufferData(gl.ARRAY_BUFFER, L.inst.subarray(0, L.n * 8), gl.STREAM_DRAW);
  if (additive) gl.blendFunc(gl.ONE, gl.ONE);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, L.n);
  if (additive) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  L.n = 0;
}
function hexRGB(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }
