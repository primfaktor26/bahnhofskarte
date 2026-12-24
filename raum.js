'use strict';
// 3D-Ansicht: Europa als Landschaft mit echten Höhen (WebGL 2). Wird beim ersten Umschalten geladen.
// Kamera, Pins, Namen und Bedienung kommen aus app.js. Achsen: x Osten, y Süden, z oben, alles in Karteneinheiten (10 m).

const hoehenKacheln = new Map(); // 'x_y' -> Float32Array 128 x 128, 'europa' -> grobe Übersicht
const kachelNr = new Map();  // dasselbe mit Zahl als Schlüssel, weil jede Höhenabfrage hier durchmuss
function hoeheGeladen(name, bild) { // wird von data/hoehe/*.js aufgerufen; das PNG trägt oben die niedrigen, unten die hohen acht Bit
  const b = new Image();
  b.onload = () => {
    const c = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }), k = c.getContext('2d', { willReadFrequently: true });
    k.drawImage(b, 0, 0);
    const d = k.getImageData(0, 0, b.width, b.height).data, n = b.width * b.height / 2, h = new Float32Array(n);
    for (let i = 0; i < n; i++) h[i] = (d[i * 4] + d[(i + n) * 4] * 256) * HOEHE.stufe / 10;
    hoehenKacheln.set(name, h);
    if (!raum || kam.k > 0.1) { const [tx, ty] = name.split('_'); kachelNr.set(tx * 1000 + +ty, h); } // sonst lässt pflegeHoehen die Berge aus dem Boden wachsen
    wecke();
  };
  b.src = 'data:image/png;base64,' + bild;
}

const GLSL_HOEHE = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D grob, fenster;
uniform vec4 fensterRand; uniform float fensterAn, hoch;
uniform vec2 kamera; uniform float bodenhoehe;
uniform highp sampler2D nahfeld; uniform vec4 nahRand; uniform float nahAn;
float innen(vec2 p, vec4 r, float rand) { vec2 a = min(p - r.xy, r.zw - p); return clamp(min(a.x, a.y) / rand, 0., 1.); }
vec2 nahwert(vec2 p) { // Höhe und Ortsnähe rund um den Zug; von Hand gemittelt, denn Grafikkarten mitteln nur auf 1/256 genau
  vec2 q = p / 8. - .5, i = floor(q), a = q - i; ivec2 k = ivec2(i);
  return mix(mix(texelFetch(nahfeld, k & 511, 0).rg, texelFetch(nahfeld, (k + ivec2(1, 0)) & 511, 0).rg, a.x), mix(texelFetch(nahfeld, (k + ivec2(0, 1)) & 511, 0).rg, texelFetch(nahfeld, (k + 1) & 511, 0).rg, a.x), a.y);
}
float weit(vec2 p) {
  float w = fensterAn * innen(p, fensterRand, 6000.);
  float h = w < 1. ? textureLod(grob, ((p - vec2(-432000., -300000.)) / 800. + .5) / vec2(1080., 704.), 0.).r * innen(p, vec4(-432000., -300000., 431000., 262000.), 9000.) : 0.;
  return w > 0. ? mix(h, textureLod(fenster, (p / 100. + .5) / 1024., 0.).r, w) : h;
}
float hoehe(vec2 p) { // Geländehöhe in Karteneinheiten, nicht überhöht
  float w = nahAn * innen(p, nahRand, 250.);
  return w == 0. ? weit(p) : w == 1. ? nahwert(p).r : mix(weit(p), nahwert(p).r, w);
}
`;
const GLSL_DUNST = `
uniform vec3 himmelUnten, himmelOben, sonne, tag; uniform float sichtweite, dunst; // tag = Farbe des Lichts
vec3 himmel(vec3 r) {
  vec3 f = mix(himmelUnten, himmelOben, pow(clamp(r.z * 1.6, 0., 1.), .6));
  float s = max(dot(normalize(r), sonne), 0.);
  return f + vec3(1., .85, .55) * (pow(s, 900.) * 1.5 + pow(s, 12.) * .12);
}
vec3 imDunst(vec3 f, vec3 weg) { float d = length(weg) / sichtweite; return mix(f * tag, himmelUnten, dunst * (1. - exp(-d * d))); }
`;

// Zufall aus dem Ort: derselbe hier und auf der Grafikkarte, damit Bäume dort stehen, wo der Boden Wald zeigt.
function streu(x, y) { let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) & 65535) / 65535; }
function rausch(x, y) { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (streu(i, j) * (1 - u) + streu(i + 1, j) * u) * (1 - v) + (streu(i, j + 1) * (1 - u) + streu(i + 1, j + 1) * u) * v; }
const wald = (x, y) => 0.6 * rausch(x / 420, y / 420) + 0.28 * rausch(x / 130, y / 130) + 0.12 * rausch(x / 45, y / 45); // ab 0,53 steht Wald
const GLSL_RAUSCHEN = `
float streu(ivec2 p) { uint h = uint(p.x) * 73856093u ^ uint(p.y) * 19349663u; h = (h ^ h >> 13u) * 1274126177u; return float((h ^ h >> 16u) & 65535u) / 65535.; }
float rausch(vec2 p) { vec2 i = floor(p), a = p - i, u = a * a * (3. - 2. * a); ivec2 k = ivec2(i); return mix(mix(streu(k), streu(k + ivec2(1, 0)), u.x), mix(streu(k + ivec2(0, 1)), streu(k + 1), u.x), u.y); }
vec3 rauschG(vec2 p) { // rausch und seine Steigung
  vec2 i = floor(p), a = p - i, u = a * a * (3. - 2. * a), d = 6. * a * (1. - a); ivec2 k = ivec2(i); float A = streu(k), B = streu(k + ivec2(1, 0)), C = streu(k + ivec2(0, 1)), m = A - B - C + streu(k + 1);
  return vec3(A + (B - A) * u.x + (C - A) * u.y + m * u.x * u.y, d * (vec2(B - A, C - A) + m * u.yx));
}
float wald(vec2 p) { return .6 * rausch(p / 420.) + .28 * rausch(p / 130.) + .12 * rausch(p / 45.); }
`;
const GLSL_SCHATTEN = `
uniform highp sampler2DShadow schatten; uniform mat4 schattenSicht; uniform float schattenAn;
float imLicht(vec3 weg, vec3 n) { // 0 = im Schatten
  if (schattenAn == 0.) return 1.;
  vec3 p = (schattenSicht * vec4(weg + n * .35, 1)).xyz * .5 + .5; vec2 a = min(p.xy, 1. - p.xy);
  float rand = clamp(min(a.x, a.y) * 12., 0., 1.) * schattenAn, l = 0.; if (rand <= 0.) return 1.;
  for (int i = 0; i < 4; i++) l += texture(schatten, vec3(p.xy + (vec2(i & 1, i >> 1) - .5) / 1600., p.z - .0006));
  return mix(1., l / 4., rand);
}
`;
const HOCH = 2.4; // Überhöhung der Berge aus der Nähe; aus der Ferne mehr, sonst wäre Europa platt

async function baueRaum() {
  const flaeche = $('raum'), gl = flaeche.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const klein = matchMedia('(pointer: coarse)').matches, SONNE = [-0.5, 0.46, 0.733]; // aus der Nähe steht die Sonne im Südwesten, auf der Karte im Nordwesten wie auf Reliefkarten

  /* ---------- Werkzeug ---------- */
  const nebenher = gl.getExtension('KHR_parallel_shader_compile'), programme = [];
  function programm(vs, fs) { // übersetzt nebenher; brauchbar nach pruefeProgramme
    const p = gl.createProgram(), felder = {}, teile = [vs, fs].map((quelle, i) => { const s = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(s, quelle); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p);
    programme.push([p, felder, teile]);
    const setzer = { [gl.FLOAT]: 'uniform1f', [gl.INT]: 'uniform1i', [gl.FLOAT_VEC2]: 'uniform2fv', [gl.FLOAT_VEC3]: 'uniform3fv', [gl.FLOAT_VEC4]: 'uniform4fv', [gl.SAMPLER_2D]: 'uniform1i', [gl.SAMPLER_2D_SHADOW]: 'uniform1i' };
    return { p, benutze: werte => {
      gl.useProgram(p);
      for (const [n, v] of Object.entries(werte)) { const f = felder[n]; if (!f) continue; if (f[1] === gl.FLOAT_MAT4) gl.uniformMatrix4fv(f[0], false, v); else if (f[1] === gl.FLOAT && v.length) gl.uniform1fv(f[0], v); else gl[setzer[f[1]]](f[0], v); }
    } };
  }
  async function pruefeProgramme() { // Jede Frage nach dem Ergebnis hielte die Seite an, bis es da ist: gut 2 Sekunden. Deshalb erst fragen, wenn alles fertig ist.
    for (const [p, felder, teile] of programme) {
      while (nebenher && !gl.isContextLost() && !gl.getProgramParameter(p, nebenher.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 15));
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(teile.map(s => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p));
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const u = gl.getActiveUniform(p, i); felder[u.name] = [gl.getUniformLocation(p, u.name), u.type]; }
    }
  }
  // Jede Textur hat ihren festen Platz, dann muss vor dem Zeichnen nichts neu gebunden werden.
  const PLATZ = { grob: 0, fenster: 1, maske: 2, boden3: 3, boden0: 4, boden1: 5, boden2: 6, meer: 7, schatten: 8, nahfeld: 9, bilder: 10, leer: 11, flachbild: 12 };
  function textur(name, filter = gl.LINEAR, rand = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + PLATZ[name]); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rand); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, rand);
    return t;
  }
  const waehle = name => gl.activeTexture(gl.TEXTURE0 + PLATZ[name]);
  const schaerfe = gl.getExtension('EXT_texture_filter_anisotropic');

  /* ---------- Höhen ---------- */
  if (!hoehenKacheln.has('europa')) await ladeSkript('data/hoehe/europa.js');
  while (!hoehenKacheln.has('europa')) await new Promise(r => setTimeout(r, 10));
  const [gx, gy, gs, gb, gh] = HOEHE.grob, uebersicht = hoehenKacheln.get('europa'), N = HOEHE.n, gibt = new Set(HOEHE.da);
  textur('grob');
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, gb, gh, 0, gl.RED, gl.FLOAT, uebersicht);
  // Das Fenster zeigt 8 x 8 Kacheln (1.024 km) um die Bildmitte. Es läuft im Kreis: Jede Kachel hat ihren festen Platz, neue überschreiben alte.
  textur('fenster', gl.LINEAR, gl.REPEAT);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R16F, 8 * N, 8 * N);
  const plaetze = new Array(64).fill(''), leer = new Float32Array(N * N);
  let fensterMitte = [0, 0], fensterAn = 0;
  function grobeHoehe(x, y) {
    const u = klemme((x - gx) / gs, 0, gb - 1.001), v = klemme((y - gy) / gs, 0, gh - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * gb + i;
    return (uebersicht[o] * (1 - a) + uebersicht[o + 1] * a) * (1 - b) + (uebersicht[o + gb] * (1 - a) + uebersicht[o + gb + 1] * a) * b;
  }
  function grobeKachel(tx, ty) { // grobeHoehe für alle 128 x 128 Punkte einer Kachel
    const h = new Float32Array(N * N), spalten = Array.from({ length: N }, (_, i) => klemme(((tx * N + i) * 100 - gx) / gs, 0, gb - 1.001));
    for (let j = 0, z = 0; j < N; j++) {
      const v = klemme(((ty * N + j) * 100 - gy) / gs, 0, gh - 1.001), b = v % 1, reihe = (v | 0) * gb;
      for (let i = 0; i < N; i++) { const u = spalten[i], a = u % 1, o = reihe + (u | 0); h[z++] = (uebersicht[o] * (1 - a) + uebersicht[o + 1] * a) * (1 - b) + (uebersicht[o + gb] * (1 - a) + uebersicht[o + gb + 1] * a) * b; }
    }
    return h;
  }
  let letzteNr = NaN, letzteKachel = null;
  function km(p, q) { // Höhe am Rasterpunkt; p und q in km
    const nr = (p >> 7) * 1000 + (q >> 7);
    if (nr !== letzteNr) { letzteNr = nr; letzteKachel = kachelNr.get(nr); if (!letzteKachel) letzteNr = NaN; }
    return letzteKachel ? letzteKachel[(q & 127) * N + (p & 127)] : grobeHoehe(p * 100, q * 100);
  }
  function gelaende(x, y) { // wie im Shader, nicht überhöht
    const u = x / 100, v = y / 100, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    return (km(i, j) * (1 - a) + km(i + 1, j) * a) * (1 - b) + (km(i, j + 1) * (1 - a) + km(i + 1, j + 1) * a) * b;
  }
  const stuetzen = { i: NaN, j: NaN, w: new Array(16).fill(0), rau: 0 }; // die 16 Werte rund um das letzte Kilometerfeld: Die nächste Frage gilt fast immer demselben
  function wildnis(x, y) { // dasselbe ohne Knicke (B-Spline), für das Gelände aus der Nähe
    const u = x / 100, v = y / 100, i = Math.floor(u), j = Math.floor(v), g = a => [(1 - a) ** 3 / 6, (3 * a ** 3 - 6 * a * a + 4) / 6, (-3 * a ** 3 + 3 * a * a + 3 * a + 1) / 6, a ** 3 / 6], gu = g(u - i), gv = g(v - j), { w } = stuetzen;
    if (i !== stuetzen.i || j !== stuetzen.j) {
      for (let k = 0; k < 16; k++) w[k] = km(i + (k & 3) - 1, j + (k >> 2) - 1);
      Object.assign(stuetzen, { i, j, rau: Math.max(...w) - Math.min(...w) });
    }
    let h = 0;
    for (let k = 0; k < 16; k++) h += gu[k & 3] * gv[k >> 2] * w[k];
    // Je rauer das Gebirge, desto mehr Grate: Die Daten haben nur einen Wert je Kilometer.
    const { rau } = stuetzen, grat = (l, f) => 1 - Math.abs(2 * rausch(x / l + f, y / l) - 1);
    return rau < 12 ? h : h + (rau - 12) * (0.2 * (grat(88, 0) - 0.5) + 0.1 * (grat(37, 9) - 0.5) + 0.045 * (grat(16, 4) - 0.5));
  }
  const holeKachel = name => { gibt.add('!' + name); return ladeSkript(`data/hoehe/${name}.js`).catch(() => gibt.delete('!' + name)); };
  async function ladeHoehen(punkte) { // alle Kacheln entlang einer Strecke, bevor sie verlegt wird
    const namen = new Set(punkte.flatMap(([x, y]) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => `${Math.floor((x / 100 + i * 9) / N)}_${Math.floor((y / 100 + j * 9) / N)}`)).filter(n => gibt.has(n) && !hoehenKacheln.has(n)));
    await Promise.all([...namen].map(n => gibt.has('!' + n) ? null : holeKachel(n)));
    for (const ende = performance.now() + 20000; [...namen].some(n => !hoehenKacheln.has(n)) && performance.now() < ende;) await new Promise(r => setTimeout(r, 20));
    for (const w of wachsend) w.seit = -1e9; // die Strecke braucht die fertigen Höhen
    lasseWachsen();
    for (const [n, h] of hoehenKacheln) { const [tx, ty] = n.split('_'); kachelNr.set(tx * 1000 + +ty, h); }
    letzteNr = stuetzen.i = NaN;
  }
  const wachsend = new Set(); // Kacheln, die von der groben zur genauen Höhe übergehen, damit Berge nicht aufspringen
  const schreibeFenster = (tx, ty, h) => { waehle('fenster'); gl.texSubImage2D(gl.TEXTURE_2D, 0, (tx & 7) * N, (ty & 7) * N, N, N, gl.RED, gl.FLOAT, h); };
  function lasseWachsen() {
    for (const w of wachsend) {
      const t = klemme((performance.now() - w.seit) / 800, 0, 1), u = t * t * (3 - 2 * t), h = w.jetzt;
      for (let i = 0; i < h.length; i++) h[i] = w.grob[i] + (w.ziel[i] - w.grob[i]) * u;
      if (plaetze[(w.tx & 7) + (w.ty & 7) * 8] === `${w.tx}_${w.ty}+`) schreibeFenster(w.tx, w.ty, h);
      if (t === 1) wachsend.delete(w); else neuZeichnen = true;
    }
  }
  function pflegeHoehen() {
    stuetzen.i = NaN; // seit dem letzten Bild können neue Höhen da sein
    const nah = kam.k > 0.006;
    fensterAn = klemme(fensterAn + (nah ? 0.04 : -0.04), 0, 1);
    if (!nah) return;
    const G = N * 100, x0 = Math.round(kam.x / G) - 4, y0 = Math.round(kam.y / G) - 4;
    fensterMitte = [(x0 + 4) * G, (y0 + 4) * G];
    // Von innen nach außen, höchstens sechs je Bild
    const liste = Array.from({ length: 64 }, (_, i) => [x0 + (i & 7), y0 + (i >> 3)]).sort((a, b) => Math.hypot(a[0] - x0 - 3.5, a[1] - y0 - 3.5) - Math.hypot(b[0] - x0 - 3.5, b[1] - y0 - 3.5));
    let anzahl = 0;
    for (const [tx, ty] of liste) {
      const name = `${tx}_${ty}`, platz = (tx & 7) + (ty & 7) * 8, da = hoehenKacheln.get(name);
      if (gibt.has(name) && !da && !gibt.has('!' + name) && Math.hypot(tx - x0 - 3.5, ty - y0 - 3.5) * G < 0.75 * W / kam.k + G) holeKachel(name);
      const soll = name + (da ? '+' : '');
      if (plaetze[platz] === soll) continue;
      if (++anzahl > 6) { neuZeichnen = true; break; }
      const nr = tx * 1000 + ty;
      if (da && !kachelNr.has(nr)) { const g = grobeKachel(tx, ty), jetzt = g.slice(); kachelNr.set(nr, jetzt); letzteNr = NaN; wachsend.add({ tx, ty, grob: g, ziel: da, jetzt, seit: performance.now() }); }
      schreibeFenster(tx, ty, da ? kachelNr.get(nr) : gibt.has(name) ? grobeKachel(tx, ty) : leer);
      plaetze[platz] = soll;
    }
    lasseWachsen();
  }

  /* ---------- Boden: malt die 2D-Karte in drei Schärfen ---------- */
  const GROSS = Math.min(klein ? 2048 : 4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)); // schärfer als der Schirm, sonst verwaschen die Grenzen
  const boeden = [0, 1, 2].map(i => {
    const c = Object.assign(document.createElement('canvas'), { width: 2048, height: i < 2 ? 2048 : 1101 });
    const t = textur('boden' + i, gl.LINEAR_MIPMAP_LINEAR);
    if (schaerfe) gl.texParameterf(gl.TEXTURE_2D, schaerfe.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return { c, k: c.getContext('2d'), t, name: 'boden' + i, rand: [0, 0, 0, 0], schluessel: '' };
  });
  const vorher = { t: textur('boden3', gl.LINEAR_MIPMAP_LINEAR), rand: [0, 0, 0, 0], seit: 0, dauer: 1 }; // das vorige Bild 0: Das neue blendet darüber ein
  if (schaerfe) gl.texParameterf(gl.TEXTURE_2D, schaerfe.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  let meerDa = null, stand = '', feinGemalt = 0, ruhtSeit = 0, wecker = 0, gemalt = 0;
  const luftbild = () => satellit && !(fahrt && brennweite() / kam.k < 2500); // dicht am Zug wären die Aufnahmen (10 m je Bildpunkt) nur noch Matsch
  function male(b, x0, y0, einheiten, laenderDa, strecke) { // einheiten je Bildpunkt; Wasser bleibt durchsichtig
    const k = b.k, B = b.c.width, h = b.c.height, stift = einheiten * B / 2048, bereich = { x0, y0, x1: x0 + B * einheiten, y1: y0 + h * einheiten, k: 1 / einheiten };
    k.setTransform(1, 0, 0, 1, 0, 0); k.clearRect(0, 0, B, h);
    k.setTransform(1 / einheiten, 0, 0, 1 / einheiten, -x0 / einheiten, -y0 / einheiten);
    k.lineJoin = 'round';
    bauzeit = -1e9; // alles jetzt bauen
    const sichtbare = laender.filter(l => l.umfang[0] < bereich.x1 && l.umfang[2] > bereich.x0 && l.umfang[1] < bereich.y1 && l.umfang[3] > bereich.y0);
    const form = l => laenderDa.includes(l) ? geladen[l.id].form : l.geo;
    if (luftbild()) {
      const t = k.getTransform();
      b.stand = satellit.stand; b.fehlt = satellit.male(k, [t.a, 0, 0, t.d, t.e, t.f], B, h, B > 2048 ? 0.8 : 1);
      k.setTransform(t); k.lineWidth = 1.3 * stift; k.strokeStyle = GRENZE;
      for (const l of sichtbare) k.stroke(pfad(form(l), bereich));
    } else {
    b.fehlt = false;
    k.fillStyle = k.strokeStyle = rgb(UMLAND); k.lineWidth = 260;
    k.fill(pfad(umland, bereich), 'evenodd'); if (stift < 200) k.stroke(pfad(umland, bereich));
    for (const l of sichtbare) { k.fillStyle = k.strokeStyle = rgb(l.farbe); if (stift < 200 && !laenderDa.includes(l)) k.stroke(pfad(l.geo, bereich)); }
    for (const l of sichtbare) { k.fillStyle = rgb(l.farbe); k.fill(pfad(form(l), bereich), 'evenodd'); }
    // Die großen Formen beleuchtet der Shader. Dicht am Boden steht seine Sonne woanders, dann tritt die feine Zeichnung zurück.
    if (b === boeden[0] && feinAb(bereich.k)) ladeFeines(bereich);
    schattiereFein(k, bereich, feinAb(bereich.k) * 0.8 * klemme((brennweite() / kam.k - 3000) / 6000, 0, 1));
    zeichneFluesse(k, bereich.k, bereich);
    k.lineWidth = 1.6 * stift;
    for (const l of sichtbare) { k.strokeStyle = rgb(l.farbe.map(v => v * 0.62)); k.stroke(pfad(form(l), bereich)); }
    k.globalCompositeOperation = 'destination-out'; k.fill(pfad(seen, bereich), 'evenodd'); k.globalCompositeOperation = 'source-over';
    }
    k.strokeStyle = luftbild() ? SCHIENE : 'rgba(23,50,79,.5)';
    for (const l of laenderDa) if (sichtbare.includes(l)) { k.lineWidth = Math.max(1.1 * stift, 5); k.stroke(pfad(geladen[l.id].schienen, bereich)); }
    if (strecke) {
      k.beginPath(); for (let i = 0; i < strecke.n; i += 4) k.lineTo(strecke.x[i], strecke.y[i]);
      k.strokeStyle = '#fff'; k.lineWidth = 7 * stift; k.stroke(); k.strokeStyle = '#e2231a'; k.lineWidth = 4 * stift; k.stroke();
    }
    bauzeit = 0;
    if (b === boeden[0]) {
      [b.t, vorher.t] = [vorher.t, b.t]; Object.assign(vorher, { rand: b.rand, seit: performance.now(), dauer: B > 2048 ? 300 : 140 });
      waehle('boden3'); gl.bindTexture(gl.TEXTURE_2D, vorher.t); waehle('boden0'); gl.bindTexture(gl.TEXTURE_2D, b.t);
    }
    waehle(b.name);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b.c);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    b.rand = [x0, y0, x0 + B * einheiten, y0 + h * einheiten];
  }
  const flachgrund = document.createElement('canvas');
  let flach = null; // die 2D-Karte als Bodenbild für das Umschalten, siehe maleFlachbild
  function pflegeFlach() {
    if (raum.lauf === 1) { flach = null; return; }
    const art = [satellit?.stand, fluesse.length, offen, !fokus || fokus === 1, naheLaender().length].join(), dauert = flach && performance.now() - flach.seit < 200;
    if (dauert || flach?.art === art && (fahrt || Math.abs(Math.log(kam.k / flach.k)) < 0.4 && Math.hypot(kam.x - flach.x, kam.y - flach.y) * kam.k < 0.2 * Math.min(W, H))) return;
    flach = { ...maleFlachbild(flachgrund), art, seit: performance.now() };
    waehle('flachbild'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, flachgrund); gl.generateMipmap(gl.TEXTURE_2D);
  }
  function pflegeBoden() {
    const da = laender.filter(l => geladen[l.id]?.alpha > 0), breite = 1.5 * Math.max(W, H) / kam.k, fern = fahrt?.abstand > 3000 ? '+' : ''; // von weit weg ist die Strecke als rote Linie zu sehen
    if (meerDa !== meerbild) { waehle('meer'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, meerDa = meerbild); }
    const art = luftbild() ? 'Luftbild' : 'gemalt' + fluesse.length, neueKacheln = b => b.fehlt && b.stand !== satellit?.stand;
    if (boeden[2].schluessel !== art || neueKacheln(boeden[2])) { male(boeden[2], MEERBOX[0], MEERBOX[1], MEERBOX[2] / 2048, []); boeden[2].schluessel = art; }
    // Mit geladenen Gleisen dauert das große Bild zu lange für flüssiges Zoomen und Fahren: erst schärfen, wenn die Karte steht.
    const jetztStand = [kam.x, kam.y, kam.k, kam.r, kipp.toFixed(3)].join();
    if (stand !== jetztStand) { stand = jetztStand; ruhtSeit = performance.now(); clearTimeout(wecker); wecker = setTimeout(() => { neuZeichnen = true; wecke(); }, 260); }
    const fein = !da.length || performance.now() - ruhtSeit > 250 && raum.lauf === 1;
    if (fein && !fahrt && feinAb(kam.k * dpr)) { const r = Math.hypot(W, H) / 2 / kam.k; ladeFeines({ x0: kam.x - r, y0: kam.y - r, x1: kam.x + r, y1: kam.y + r }); } // 2D braucht sie schon, wenn man zurückschaltet
    if (fein || !boeden[0].schluessel) feinGemalt = feinStand; // wegen neuer Reliefs nicht mitten in der Bewegung neu malen
    for (const [i, mal] of [[0, 1], [1, 6]]) {
      const b = boeden[i], stufe = Math.round(Math.log(Math.max(breite * mal, [6000, 40000][i])) / Math.log(1.6)), g = 1.6 ** stufe, schluessel = art + stufe + fern + (luftbild() ? '' : feinGemalt) + da.map(l => l.id).join();
      if (i && g > 700000) { b.rand = [0, 0, 0, 0]; b.schluessel = ''; continue; }
      // Die Kamera schaut nach vorn: Der Ausschnitt liegt etwas in Blickrichtung.
      const vor = 0.16 * g * Math.sin(kipp), x = kam.x - Math.sin(kam.r) * vor, y = kam.y - Math.cos(kam.r) * vor;
      if (b.schluessel === schluessel && !neueKacheln(b) && (i || !fein || b.c.width === GROSS) && Math.hypot(x - (b.rand[0] + b.rand[2]) / 2, y - (b.rand[1] + b.rand[3]) / 2) < 0.14 * g) continue;
      if (b.schluessel && performance.now() - gemalt < 150) { neuZeichnen = true; return; } // in Bewegung nicht jedes Bild neu malen, das alte deckt noch
      const breit = !i && fein ? GROSS : 2048;
      if (b.c.width !== breit) b.c.width = b.c.height = breit;
      male(b, x - g / 2, y - g / 2, g / breit, da, fern && fahrt.strecke);
      b.schluessel = schluessel; gemalt = performance.now();
      neuZeichnen = true;
      return; // höchstens einer je Bild
    }
  }

  /* ---------- Platten: das Land unter dem Zeiger und das offene Land heben sich an ---------- */
  // Jede Platte ist das Gelände noch einmal, nach dem Umriss ausgeschnitten (Maske), dazu eine Wand entlang der Grenze.
  const platten = new Map(); // je Land eine, sie bleibt: Unter einer schnellen Maus heben sich viele Länder gleichzeitig
  const maskenbild = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
  const hebung = l => (l.id === offen || !offen && fokus && l.hell ? fokus * einzeln * 0.007 : 0) + klemme(l.hub, 0, 1.2) * 0.016; // Anteil am Kameraabstand
  function pflegePlatten() {
    for (const l of laender) {
      const form = geladen[l.id]?.alpha > 0 ? geladen[l.id].form : l.geo; // derselbe Umriss wie auf dem Boden
      if (!hebung(l) || platten.get(l)?.form === form) continue;
      const m = platten.get(l) ?? { t: textur('maske'), feld: gl.createVertexArray(), b: gl.createBuffer() }, [x0, y0, x1, y1] = l.umfang, rand = 0.04 * Math.max(x1 - x0, y1 - y0) + 300, g = [x0 - rand, y0 - rand, x1 + rand, y1 + rand];
      const k = maskenbild.getContext('2d'), sx = 1024 / (g[2] - g[0]), sy = 1024 / (g[3] - g[1]), wand = [];
      k.setTransform(1, 0, 0, 1, 0, 0); k.fillStyle = '#000'; k.fillRect(0, 0, 1024, 1024);
      k.setTransform(sx, 0, 0, sy, -g[0] * sx, -g[1] * sy); k.fillStyle = '#fff';
      k.beginPath();
      for (const { p } of form.linien) {
        for (let i = 0; i < p.length; i += 2) {
          k[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]);
          const ax = p[i], ay = p[i + 1], dx = p[(i + 2) % p.length] - ax, dy = p[(i + 3) % p.length] - ay, l = Math.hypot(dx, dy), n = Math.ceil(l / 2500); // kurze Stücke, damit die Wand dem Gelände folgt
          for (let j = 0; j < n; j++) for (const [t, oben] of [[j, 0], [j + 1, 0], [j + 1, 1], [j, 0], [j + 1, 1], [j, 1]]) wand.push(ax + dx * t / n, ay + dy * t / n, oben, dy / l, -dx / l);
        }
        k.lineTo(p[0], p[1]);
      }
      k.fill('evenodd');
      waehle('maske'); gl.bindTexture(gl.TEXTURE_2D, m.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, maskenbild);
      gl.bindVertexArray(m.feld); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(wand), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      platten.set(l, Object.assign(m, { form, ecken: wand.length / 5, rand: [g[0], g[1], 1 / (g[2] - g[0]), 1 / (g[3] - g[1])] }));
    }
  }
  textur('meer'); textur('flachbild', gl.LINEAR_MIPMAP_LINEAR);

  /* ---------- Gelände: ineinanderliegende Gitter, außen immer gröber ---------- */
  const ZELLEN = 128;
  const gitter = gl.createVertexArray();
  gl.bindVertexArray(gitter);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: 2 * (ZELLEN + 1) ** 2 }, (_, i) => i & 1 ? (i >> 1) / (ZELLEN + 1) | 0 : (i >> 1) % (ZELLEN + 1)), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from({ length: 6 * ZELLEN * ZELLEN }, (_, i) => { const z = i / 6 | 0, x = z % ZELLEN, y = z / ZELLEN | 0, e = [0, 1, 2, 2, 1, 3][i % 6]; return (y + (e >> 1)) * (ZELLEN + 1) + x + (e & 1); }), gl.STATIC_DRAW);

  const land = programm(GLSL_HOEHE.replace('precision highp sampler2D;', 'precision highp sampler2D; precision highp int;') + `
    layout(location = 0) in vec2 g; uniform vec2 mitte, mitteWeg; uniform float schritt, platte; uniform mat4 sicht;
    out vec2 ort; out vec3 weg;
    void main() {
      vec2 i = g - ${ZELLEN / 2}., r = abs(i) / ${ZELLEN / 2}.;
      i -= mod(i, 2.) * smoothstep(.72, .95, max(r.x, r.y)); // am Rand in das nächstgröbere Gitter übergehen, sonst klaffen Risse
      vec2 p = mitte + i * schritt;
      ort = p;
      weg = vec3(mitteWeg + i * schritt, hoehe(p) * hoch + platte - bodenhoehe);
      gl_Position = sicht * vec4(weg, 1);
    }`, GLSL_HOEHE.replace('precision highp sampler2D;', 'precision highp sampler2D; precision highp int;') + GLSL_DUNST + GLSL_SCHATTEN + GLSL_RAUSCHEN + `
    in vec2 ort; in vec3 weg; out vec4 aus;
    uniform sampler2D boden0, boden1, boden2, boden3, meer, flachbild; uniform vec4 bodenRand0, bodenRand1, bodenRand2, bodenRand3, loch, meerRand, flachAchse; uniform vec3 flachOrt; uniform float frisch, flach;
    uniform sampler2D maske; uniform vec4 maskenRand; uniform float platte, heller;
    uniform float schritt, relief, blende, gedimmt, zeit, naehe, luftbild; uniform vec3 auge; uniform vec4 portal[4]; uniform float portalHoehe[4];
    vec3 landschaft(vec2 p, float h, float steil, float stadt, float fern) { // Wiesen, Felder, Wald, Fels: aus dem Ort errechnet
      float gross = rausch(p / 700.), mittel = rausch(p / 90.), fein = mix(rausch(p / 3.1), .5, smoothstep(150., 900., fern));
      vec3 f = mix(vec3(.50, .67, .30), vec3(.66, .77, .40), mittel);
      vec2 q = mat2(.87, .49, -.49, .87) * p; float reihe = floor(q.y / 88.); q.x += streu(ivec2(int(reihe), 7)) * 300.;
      vec2 z = vec2(q.x / (62. + 40. * streu(ivec2(int(reihe), 3))), q.y / 88.); ivec2 feld = ivec2(floor(z)); float art = streu(feld); vec2 saum = min(fract(z), 1. - fract(z));
      vec3 acker = art < .24 ? vec3(.89, .79, .45) : art < .36 ? vec3(.80, .70, .42) : art < .45 ? vec3(.95, .87, .28) : art < .62 ? vec3(.60, .47, .34) : art < .82 ? vec3(.45, .63, .26) : vec3(.62, .75, .36);
      acker *= 1. - .10 * step(.5, fract(q.x * .32)) * (1. - smoothstep(120., 500., fern));
      acker = mix(vec3(.42, .56, .26), acker, smoothstep(.0, .035, min(saum.x, saum.y)));
      f = mix(f, acker, smoothstep(.40, .47, gross) * smoothstep(.12, .07, steil) * smoothstep(85., 65., h) * smoothstep(.25, .1, stadt));
      float grenze = 200. + p.y * .0004;
      f = mix(f, vec3(.60, .64, .42), smoothstep(grenze - 40., grenze + 20., h));
      f = mix(f, vec3(.66, .64, .60) * (.85 + .3 * rausch(p / 11.)), smoothstep(grenze + 5., grenze + 45., h + 40. * (rausch(p / 60.) - .5)) * .8); // Geröll über den Almen
      f = mix(f, mix(vec3(.17, .32, .16), vec3(.29, .43, .20), rausch(p / 17.)), smoothstep(.515, .54, wald(p) + steil * .25 - stadt * .6) * smoothstep(grenze + 12., grenze - 12., h) * smoothstep(.95, .7, steil));
      f = mix(f, vec3(.62, .60, .56) * (.8 + .35 * rausch(p / vec2(14., 9.))), smoothstep(.40, .50, steil + .22 * (rausch(p / 31.) - .5) + .12 * (rausch(p / 8.) - .5)));
      float ort = smoothstep(.12, .5, stadt);
      f = mix(f, mix(vec3(.55, .68, .36), vec3(.72, .73, .58), rausch(p / 26.)), ort * .75);
      vec2 g = abs(fract(p / 85.3333 + .5) - .5) * 85.3333; float weg = min(g.x, g.y), k = fwidth(p.x) + fwidth(p.y); // Straßen zwischen den Häuserreihen, siehe bepflanze
      vec3 strasse = mix(vec3(.56, .56, .57), vec3(.80, .78, .73), smoothstep(2.3, 2.3 + k, weg)); // Asphalt mit hellem Gehweg
      f = mix(f, strasse, (1. - smoothstep(3.2, 3.2 + k, weg)) * smoothstep(.25, .4, stadt) * smoothstep(.2, .12, steil) * (1. - smoothstep(1200., 2600., fern)));
      fein = mix(fein, rausch(p / .8), .4 * smoothstep(260., 60., fern));
      return f * (.86 + .28 * fein);
    }
    vec4 aus1(sampler2D t, vec4 r, vec2 dx, vec2 dy) { vec2 g = 1. / (r.zw - r.xy); return textureGrad(t, (ort - r.xy) * g, dx * g, dy * g); }
    void main() {
      if (all(greaterThan(ort, loch.xy)) && all(lessThan(ort, loch.zw))) discard;
      for (int i = 0; i < 4; i++) { // Öffnung im Hang, wo ein Tunnel beginnt
        vec2 q = ort - portal[i].xy, r = portal[i].zw; float l = dot(q, r), hoch1 = weg.z + bodenhoehe - portalHoehe[i];
        if (l > -3. && l < 46. && abs(q.x * r.y - q.y * r.x) < 6.6 && hoch1 < 9.5) discard;
      }
      vec2 dx = dFdx(ort), dy = dFdy(ort);
      float drin = texture(maske, (ort - maskenRand.xy) * maskenRand.zw).r, deckt = platte > 0. ? clamp((drin - .5) / max(fwidth(drin), .001) + .5, 0., 1.) : 1.; // scharfe Kante, geglättet über einen Bildpunkt
      if (deckt < .02) discard;
      float a0 = innen(ort, bodenRand0, (bodenRand0.z - bodenRand0.x) * .04 + 1.) * frisch, a3 = frisch < 1. ? innen(ort, bodenRand3, (bodenRand3.z - bodenRand3.x) * .04 + 1.) : 0., a1 = innen(ort, bodenRand1, (bodenRand1.z - bodenRand1.x) * .04 + 1.);
      vec4 f = vec4(0); // was ein schärferes Bild ganz verdeckt, wird gar nicht erst gelesen
      if (a0 < 1. && a3 < 1. && a1 < 1. && innen(ort, bodenRand2, 1.) > 0.) f = aus1(boden2, bodenRand2, dx, dy);
      if (a0 < 1. && a3 < 1. && a1 > 0.) f = mix(f, aus1(boden1, bodenRand1, dx, dy), a1);
      if (a0 < 1. && a3 > 0.) f = mix(f, aus1(boden3, bodenRand3, dx, dy), a3);
      if (a0 > 0.) f = mix(f, aus1(boden0, bodenRand0, dx, dy), a0);
      vec3 wasser = textureLod(meer, (ort - meerRand.xy) / meerRand.zw, 0.).rgb;
      vec3 landfarbe = f.a > .01 ? f.rgb / f.a : vec3(0); mat2 dreh = mat2(.8, .6, -.6, .8);
      // Neigung aus vier Nachbarhöhen, Licht von Nordwesten wie auf Reliefkarten
      float nah = nahAn * innen(ort, nahRand, 250.), e = mix(clamp(max(length(dx), length(dy)), 60., 2500.), 7., nah), h = hoehe(ort), fern = length(weg - auge);
      vec2 hang = vec2(hoehe(ort + vec2(e, 0)) - hoehe(ort - vec2(e, 0)), hoehe(ort + vec2(0, e)) - hoehe(ort - vec2(0, e))) / (2. * e);
      float steil = length(hang), pixel = max(length(dx), length(dy));
      if (luftbild == 0.) for (float l = 160.; l > 15.; l *= .36, dreh = dreh * dreh) { // Grate und Rinnen, feiner als die Höhendaten: je steiler, desto schroffer
        vec3 r = rauschG(dreh * ort / l + l); hang -= sign(r.x - .5) * (r.yz * dreh) * steil * .55 * smoothstep(l * .3, l * .08, pixel);
      }
      vec3 n = normalize(vec3(-hang * relief, 1));
      if (naehe > 0.) { float hell = dot(landfarbe, vec3(.3, .5, .2)); landfarbe = mix(landfarbe, landschaft(ort, h, steil, nah > 0. ? nahwert(ort).g * nah : 0., fern), naehe * mix(.35, .82, smoothstep(.45, .66, hell))); }
      if (luftbild == 0.) {
        float zufall = rausch(ort / 47.) + .5 * rausch(ort / 13.) - .75;
        landfarbe = mix(landfarbe, vec3(.66, .64, .62), smoothstep(.34, .6, steil + .25 * zufall) * smoothstep(90., 170., h) * .6 * (1. - naehe) * blende); // Fels
        landfarbe = mix(landfarbe, vec3(.965, .98, 1), smoothstep(-1., 1., (h + 50. * (n.z - .8) - 262. - steil * mix(10., 90., naehe) + zufall * 34.) / mix(26., 9., naehe)) * .94 * blende); // Schnee, mit klarem Rand
      }
      float hell0 = dot(n, sonne) - sonne.z, licht = (hell0 < 0. ? -.62 * (1. - exp(hell0 * 1.7)) : .3 * (1. - exp(-hell0 * 3.2))) * blende; // läuft weich aus, sonst wären ganze Schattenhänge eine einzige Fläche
      float w0 = e * 5., tal = ((hoehe(ort + vec2(w0, w0)) + hoehe(ort - vec2(w0, w0)) + hoehe(ort + vec2(w0, -w0)) + hoehe(ort + vec2(-w0, w0))) * .25 - h) * relief / w0 * 2.4 * blende;
      landfarbe *= tal > 0. ? mix(vec3(1), vec3(.70, .76, .86), min(tal, 1.)) : vec3(1. + .10 * min(-tal, 1.)); // Täler liegen im blauen Halbschatten, Grate fangen Licht
      licht = mix(-.55, licht, imLicht(weg, n));
      landfarbe = licht < 0. ? mix(landfarbe, landfarbe * vec3(.3, .4, .62), -licht) : landfarbe * (1. + licht);
      landfarbe = mix(landfarbe, vec3(1), heller * .3 * (1. - gedimmt));
      if (platte == 0.) landfarbe = luftbild > 0. ? landfarbe * mix(vec3(1), vec3(.5, .55, .62), gedimmt) : mix(landfarbe, vec3(.93, .94, .925), .6 * gedimmt);
      vec3 blick = normalize(weg - auge);
      vec2 w = ort / 40.;
      float glanz = pow(max(dot(reflect(blick, normalize(vec3(sin(w.x + zeit) * .05 + sin(w.y * 1.7 - zeit * .8) * .04, cos(w.y * 1.3 + zeit * .9) * .05, 1))), sonne), 0.), 60.);
      wasser += glanz * .3 * blende * smoothstep(9000., 1500., length(weg - auge));
      vec3 farbe = mix(wasser, landfarbe, f.a);
      farbe = mix(himmelUnten, farbe, mix(1., innen(ort, vec4(meerRand.xy, meerRand.xy + meerRand.zw), 160000.), blende)); // der Rand der Welt löst sich in Dunst auf
      if (flach > 0.) { // beim Umschalten geht alles in die fertige 2D-Karte über
        vec2 q = ort - flachOrt.xy, u = mat2(flachAchse.x, flachAchse.y, -flachAchse.y, flachAchse.x) * q, r = flachAchse.zw - abs(u);
        farbe = mix(farbe, texture(flachbild, u / flachAchse.zw * .5 + .5).rgb, flach * clamp(min(r.x, r.y) / flachOrt.z, 0., 1.));
      }
      aus = vec4(imDunst(farbe, weg - auge), deckt);
    }`);
  const wand = programm(GLSL_HOEHE + `
    layout(location = 0) in vec3 p; layout(location = 1) in vec2 n; uniform float platte, feinstes; uniform mat4 sicht; out vec3 weg; flat out vec2 seite;
    void main() { // Höhe wie auf dem Gittergelände, sonst klafft die Oberkante
      vec2 d = abs(p.xy - kamera); float w = feinstes * exp2(max(0., ceil(log2(max(d.x, d.y) / (62. * feinstes)))));
      vec2 i = floor(p.xy / w) * w, a = p.xy / w - floor(p.xy / w); float h1 = hoehe(i + vec2(w, 0)), h2 = hoehe(i + vec2(0, w)), h;
      if (a.x + a.y < 1.) { float h0 = hoehe(i); h = h0 + a.x * (h1 - h0) + a.y * (h2 - h0); } else { float h3 = hoehe(i + w); h = h3 + (1. - a.x) * (h2 - h3) + (1. - a.y) * (h1 - h3); }
      weg = vec3(p.xy - kamera, h * hoch + p.z * platte - bodenhoehe); seite = n; gl_Position = sicht * vec4(weg, 1);
    }`, `#version 300 es
    precision highp float; ${GLSL_DUNST} in vec3 weg; flat in vec2 seite; uniform vec3 auge, farbe; out vec4 aus;
    void main() { aus = vec4(imDunst(farbe * (.62 + .16 * abs(dot(normalize(seite), normalize(vec2(-.6, .8))))), weg - auge), 1); }`);
  const himmel = programm(`#version 300 es
    precision highp float; uniform vec4 strahl; uniform vec2 neigung; uniform float drehung; out vec3 r;
    void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; vec2 a = p * strahl.xy;
      float v = -neigung.x + a.y * neigung.y * -1., u = a.x; // Kamerarichtung -> Welt
      r = vec3(cos(drehung) * u + sin(drehung) * v, -sin(drehung) * u + cos(drehung) * v, -neigung.y + a.y * neigung.x);
      gl_Position = vec4(p, .99999, 1); }`, `#version 300 es
    precision highp float; ${GLSL_DUNST}
    precision highp int; ${GLSL_RAUSCHEN} uniform float zeit;
    in vec3 r; out vec4 aus; void main() {
      vec3 n = normalize(r); vec2 p = n.xy / max(n.z + .06, .02) * 1.6 + zeit * .004;
      float w = .5 * rausch(p) + .25 * rausch(p * 2.1 + 5.) + .15 * rausch(p * 4.3) + .1 * rausch(p * 9.1);
      aus = vec4(mix(himmel(n), vec3(1), smoothstep(.5, .78, w) * .8 * smoothstep(.02, .22, n.z)), 1);
    }`);

  /* ---------- Bahnhöfe als Punkte ---------- */
  const punkte = programm(GLSL_HOEHE + `
    layout(location = 0) in vec3 s; uniform mat4 sicht; uniform vec3 auge; uniform float r0, rand, brennweite, abstand, dpr, erhaben, luftbild; out float innenteil; flat out float gross, hell;
    void main() {
      vec3 weg = vec3(s.xy - kamera, hoehe(s.xy) * hoch + erhaben - bodenhoehe);
      gl_Position = sicht * vec4(weg, 1);
      float r = r0 * s.z * min(abstand / gl_Position.w, 1.6), R = r + max(rand, step(1.5, s.z));
      vec4 vorn = sicht * vec4(weg + normalize(auge - weg) * 5. * R * gl_Position.w / brennweite, 1); // etwas vor dem Boden, sonst steckt der halbe Punkt im Hang
      gl_Position.z = vorn.z / vorn.w * gl_Position.w;
      if (abstand / gl_Position.w < .22) { gl_Position = vec4(2, 2, 2, 1); return; } // am Horizont wären sie nur noch Gewimmel
      gl_PointSize = 2. * R * dpr + 1.; gross = step(1.5, s.z); innenteil = r / (R + .5 / dpr); hell = max(gross + luftbild, clamp((r / s.z - 1.5) * 2., 0., 1.)); // weiße Mitte wie in zeichneBahnhoefe
    }`, `#version 300 es
    precision highp float; in float innenteil; flat in float gross, hell; uniform float deckung, blass; out vec4 aus;
    void main() {
      float d = length(gl_PointCoord * 2. - 1.), w = fwidth(d);
      float a = 1. - smoothstep(1. - w, 1., d); if (a * deckung < .01) discard;
      aus = vec4(mix(vec3(1), vec3(${TINTE.match(/\w\w/g).map(h => (parseInt(h, 16) / 255).toFixed(3))}), max(smoothstep(innenteil - w, innenteil + w, d), 1. - hell)), a * deckung * max(gross, blass));
    }`);
  const punktfelder = new Map();
  function zeichnePunkte(werte) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const l of naheLaender()) {
      const d = geladen[l.id], n = d.s.length;
      if (!punktfelder.has(l.id)) {
        const feld = gl.createVertexArray();
        gl.bindVertexArray(feld); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from(d.s.map((s, i) => [s[2], s[3], punktgroesse(d, i)]).reverse().flat()), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        punktfelder.set(l.id, feld);
      }
      const r0 = grundgroesse(d);
      gl.bindVertexArray(punktfelder.get(l.id));
      punkte.benutze({ ...werte, r0, luftbild: +!!satellit, blass: punktdeckung(r0), rand: klemme(r0 * 0.35, satellit ? 0.6 : 0, 1.4), deckung: d.alpha * fokus * (fahrt ? klemme((werte.abstand - 2500) / 2500, 0, 1) : 1), erhaben: raum.hebung(l) });
      gl.drawArrays(gl.POINTS, 0, n);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  /* ---------- Bild ---------- */
  let zeit = 0, nahAn = 0;
  let punkte60 = 4e6, traege = 0; // so viele Bildpunkte in Bewegung; kommen die Bilder trotzdem zu langsam, werden es weniger
  const umgebung = baueUmgebung({ gl, programm, waehle, textur, klein, wildnis, SONNE });
  const seltsam = [1e9, 1e9, 1, 0];
  const raum = {
    steht: false, // die Kamera ruht: alles in voller Schärfe
    lauf: 0, // wie weit das Umschalten ist, gleichmäßig von 0 (2D) bis 1 (3D)
    get blende() { const u = raum.lauf; return u * u * u * (u * (6 * u - 15) + 10); }, // dasselbe mit weichem Anfang und Ende
    get ueberhoehung() { return raum.blende * HOCH * Math.max(1, brennweite() / kam.k / 3000) ** 0.42; },
    nahNeu() { nahAn = 0; }, // Gelände in der Nähe neu berechnen, weil Gleise dazugekommen oder weggefallen sind
    hoehe: (x, y) => (nahAn && umgebung.nahHoehe(x, y) || gelaende(x, y)) * raum.ueberhoehung,
    wildnis, ladeHoehen, umgebung,
    hebung: l => hebung(l) * Math.max(raum.blende, 0.02) * brennweite() / kam.k, // nie ganz flach, sonst flimmert die Platte mit dem Boden
    groesse() { flach = null; },
    zeichne(dt) {
      // In Bewegung genügen weniger Bildpunkte, sonst schafft die Grafikkarte auf einem 4K-Schirm keine 60 Bilder je Sekunde; steht die Karte, wird sie ganz scharf.
      if ((traege = Math.max(0, traege + (dt > 0.022 ? 2 : -1))) > 40) { punkte60 = Math.max(W * H / 2, punkte60 * 0.7); traege = 0; }
      raum.steht = raum.lauf === 1 && !fahrt && performance.now() - ruhtSeit > 250;
      const punktdichte = raum.steht ? dpr : Math.min(dpr, Math.sqrt(punkte60 / W / H)), breite = Math.round(W * punktdichte), hoehe = Math.round(H * punktdichte);
      if (flaeche.width !== breite || flaeche.height !== hoehe) { flaeche.width = breite; flaeche.height = hoehe; }
      pflegeHoehen(); pflegeFlach(); pflegeBoden(); pflegePlatten();
      zeit = performance.now() / 1000;
      const F = brennweite(), D = F / kam.k, nah = D < 5000, zug = fahrt?.zug ?? null;
      let nochmal = false, luecken = false;
      if (nah) { luecken = umgebung.pflegeFelder(kam.x, kam.y, HOCH, nahAn ? 6 : 12); nochmal = luecken | umgebung.pflegeGruen(kam.x, kam.y); if (zug) nochmal |= umgebung.pflegeStrecke(zug.s, 1600, 3600); }
      if (nahAn || !luecken) nahAn = klemme(nahAn + (nah ? 0.05 : -0.1), 0, 1) * +nah; // erst zeigen, wenn alle Felder da sind
      if (nochmal || nahAn && nahAn < 1) neuZeichnen = true;
      const S = Math.sin(kipp), C = Math.cos(kipp), c = Math.cos(kam.r), s = Math.sin(kam.r);
      // Kartenpunkt (x, y, z) von der Bildmitte aus -> rechts, unten, Tiefe; siehe aufSchirm
      const nahe = Math.max(D * 0.02, 0.5), fern = Math.max(D * 40, 60000), q = (fern + nahe) / (fern - nahe), a = 2 * F / W, b = 2 * F / H;
      const sicht = [a * c, -b * C * s, -q * S * s, -S * s, -a * s, -b * C * c, -q * S * c, -S * c, 0, b * S, -q * C, -C, 0, 0, q * D - 2 * fern * nahe / (fern - nahe), D];
      const auge = [s * D * S, c * D * S, D * C];
      const naehe = klemme((9000 - D) / 6000, 0, 1);
      const abend = hat('abend') ? raum.blende : 0, misch = (a, b) => a.map((v, i) => v + (b[i] - v) * abend); // Zubehör aus dem Kiosk
      const luft = { himmelUnten: misch([0.87, 0.945, 0.98], [1, 0.74, 0.5]), himmelOben: misch([0.33, 0.6, 0.86], [0.36, 0.36, 0.66]), tag: misch([1, 1, 1], [1.04, 0.84, 0.7]), sonne: [SONNE[0], SONNE[1] * (2 * naehe - 1), SONNE[2]], sichtweite: Math.max(D * 7, 14000), dunst: raum.blende };
      const fm = fensterMitte, halb = 4 * N * 100, nx = Math.round(kam.x / FELDG) * FELDG, ny = Math.round(kam.y / FELDG) * FELDG, zuege = zug?.zuege ?? [];
      const alles = { ...PLATZ, ...luft, sicht, auge, kamera: [kam.x, kam.y], bodenhoehe: boden, hoch: raum.ueberhoehung, zeit, abstand: D, ducken: +(!!fahrt && !fahrt.innen && !fahrt.anflug && D < 400), schattenAn: 0, vorwaerts: [-s, -c],
        nahAn, nahRand: [nx - 1750, ny - 1750, nx + 1750, ny + 1750], fensterRand: [fm[0] - halb, fm[1] - halb, fm[0] + halb, fm[1] + halb], fensterAn };
      if (nahAn && D < 1100) { const r = klemme(D * 1.5, 130, 1100); alles.schattenSicht = umgebung.schatten(alles, r, [-s * r * 0.55, -c * r * 0.55], zuege); alles.schattenAn = klemme((1100 - D) / 300, 0, 1); }
      gl.viewport(0, 0, flaeche.width, flaeche.height);
      gl.enable(gl.DEPTH_TEST); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.bindVertexArray(gitter);

      const portale = zug?.portale ?? [], frisch = klemme((performance.now() - vorher.seit) / vorher.dauer, 0, 1);
      if (frisch < 1) neuZeichnen = true;
      land.benutze({ ...alles, relief: raum.ueberhoehung * (luftbild() ? 0.25 : 0.45), blende: raum.blende, naehe: luftbild() ? 0 : naehe * raum.blende, flach: flach ? 1 - raum.blende : 0, frisch,
        flachOrt: flach ? [flach.x, flach.y, Math.max(flach.rand, 1) / flach.k] : [0, 0, 1], flachAchse: flach ? [Math.cos(flach.r), Math.sin(flach.r), flach.W / 2 / flach.k, flach.H / 2 / flach.k] : [1, 0, 1, 1], luftbild: +!!luftbild(),
        'portal[0]': [0, 1, 2, 3].flatMap(i => portale[i]?.slice(0, 4) ?? seltsam), 'portalHoehe[0]': [0, 1, 2, 3].map(i => portale[i]?.[4] ?? 0),
        gedimmt: fokus * einzeln * klemme((D - 3000) / 9000, 0, 1),
        bodenRand0: boeden[0].rand, bodenRand1: boeden[1].rand, bodenRand2: boeden[2].rand, bodenRand3: vorher.rand, meerRand: MEERBOX });
      const s0 = Math.max(4, 2 ** Math.round(Math.log2(D / 110)));
      const gelaendeRinge = () => {
        let loch = [0, 0, 0, 0];
        for (let w = s0; ; w *= 2) {
          const m = [Math.round(kam.x / w / 2) * w * 2, Math.round(kam.y / w / 2) * w * 2], r = w * ZELLEN / 2;
          land.benutze({ mitte: m, mitteWeg: [m[0] - kam.x, m[1] - kam.y], schritt: w, loch });
          gl.drawElements(gl.TRIANGLES, 6 * ZELLEN * ZELLEN, gl.UNSIGNED_SHORT, 0);
          loch = [m[0] - r + w / 4, m[1] - r + w / 4, m[0] + r - w / 4, m[1] + r - w / 4]; // etwas überlappen, sonst blitzt die Naht durch
          if (r > Math.min(fern / 3, 900000)) break;
        }
      };
      land.benutze({ platte: 0, heller: 0 });
      gelaendeRinge();
      for (const [l, m] of platten) {
        const hoch = raum.hebung(l) / D;
        if (hoch < 1e-5) continue;
        wand.benutze({ ...alles, platte: hoch * D, feinstes: s0, farbe: l.farbe.map(v => v / 255) });
        gl.bindVertexArray(m.feld); gl.drawArrays(gl.TRIANGLES, 0, m.ecken);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        waehle('maske'); gl.bindTexture(gl.TEXTURE_2D, m.t);
        gl.bindVertexArray(gitter); land.benutze({ platte: hoch * D, heller: klemme(hoch / 0.016, 0, 1), maskenRand: m.rand });
        gelaendeRinge();
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      himmel.benutze({ ...luft, zeit, strahl: [W / 2 / F, H / 2 / F, 0, 0], neigung: [S, C], drehung: kam.r }); // nur wo kein Gelände steht
      gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 3); gl.depthMask(true);
      if (nahAn && !(luftbild() && !fahrt)) umgebung.zeichne(alles, zuege); // erfundene Bäume und Häuser passen nicht auf echte Aufnahmen
      zeichnePunkte({ ...alles, brennweite: F, dpr: punktdichte });
      gl.bindVertexArray(null);
    },
    verdeckt(x, y, z) { // steht ein Berg zwischen Kamera und Punkt?
      const D = brennweite() / kam.k, ax = kam.x + Math.sin(kam.r) * D * Math.sin(kipp), ay = kam.y + Math.cos(kam.r) * D * Math.sin(kipp), az = boden + D * Math.cos(kipp);
      for (let t = 0.012; t < 0.8; t *= 1.45) if (raum.hoehe(x + (ax - x) * t, y + (ay - y) * t) > z + (az - z) * t + 0.004 * D) return true;
      return false;
    },
  };
  flaeche.addEventListener('webglcontextlost', () => { // Grafikkarte überlastet oder Treiber neu gestartet: zurück zur 2D-Karte statt schwarzem Bild
    if (fahrt) steigeAus();
    if (raumZiel) wechsleAnsicht();
    raumFertig = null; raumWeg();
    flaeche.replaceWith(flaeche.cloneNode()); // auf der alten Leinwand ginge 3D nie wieder
  });
  await pruefeProgramme();
  return raum;
}
