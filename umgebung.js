'use strict';
// Alles, was man aus der Nähe sieht: feines Gelände, Bäume, Häuser, Gleise, Bahnhöfe, Tunnel und der Zug. Wird von raum.js gezeichnet.
// Maßstab wie bei einer Modellbahn: 1 Karteneinheit (10 m) gilt hier als 1 m. So passen Züge und Landschaft zusammen ins Bild.
// Höhen stehen immer als natürliche Höhe (zn, wird mit der Überhöhung malgenommen) plus Höhe über dem Boden (h).

const FELDN = 32, FELDM = 8, FELDG = FELDN * FELDM; // ein Feld: 32 x 32 Höhen im Abstand von 8, also 256 Einheiten breit

/* ---------- Formen aus Dreiecken: je Ecke x, y, z, Normale, Teil ---------- */

function formen() {
  const e = [];
  const eck = (a, b, c, teil) => { // Dreieck mit flacher Normale
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) e.push(...p, n[0] / l, n[1] / l, n[2] / l, teil);
  };
  const viereck = (a, b, c, d, teil) => { eck(a, b, c, teil); eck(a, c, d, teil); };
  const quader = (x0, y0, z0, x1, y1, z1, teil, oben = teil) => {
    viereck([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], teil); viereck([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], teil);
    viereck([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], teil); viereck([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], teil);
    viereck([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], oben);
  };
  const kegel = (r, z0, z1, n, teil, r1 = 0) => {
    for (let i = 0; i < n; i++) {
      const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI, p = [r * Math.cos(a), r * Math.sin(a), z0], q = [r * Math.cos(b), r * Math.sin(b), z0];
      if (r1) viereck(p, q, [r1 * Math.cos(b), r1 * Math.sin(b), z1], [r1 * Math.cos(a), r1 * Math.sin(a), z1], teil); else eck(p, q, [0, 0, z1], teil);
    }
  };
  const satteldach = (x, y, z0, z1, teil, giebel) => { // First längs x
    viereck([-x, -y, z0], [x, -y, z0], [x, 0, z1], [-x, 0, z1], teil); viereck([x, y, z0], [-x, y, z0], [-x, 0, z1], [x, 0, z1], teil);
    eck([x * 0.94, -y * 0.9, z0], [x * 0.94, y * 0.9, z0], [x * 0.94, 0, z1], giebel); eck([-x * 0.94, y * 0.9, z0], [-x * 0.94, -y * 0.9, z0], [-x * 0.94, 0, z1], giebel);
  };
  return { e, eck, viereck, quader, kegel, satteldach };
}
// Teile: 0 Stamm, 1 Nadeln, 2 Laub, 3 Wand mit Fenstern, 4 Dach, 5 Metall, 6 Wand ohne Fenster
const MODELLE = {
  nadel() { const f = formen(); f.kegel(0.05, 0, 0.2, 4, 0, 0.04); f.kegel(0.26, 0.12, 0.62, 7, 1); f.kegel(0.19, 0.42, 1, 7, 1); return f.e; },
  laub() { const f = formen(); f.kegel(0.045, 0, 0.35, 4, 0, 0.035); f.kegel(0.2, 0.28, 0.5, 7, 2, 0.36); f.kegel(0.36, 0.5, 0.78, 7, 2, 0.28); f.kegel(0.28, 0.78, 1, 7, 2); return f.e; },
  haus() { const f = formen(); f.quader(-6, -4.5, -3, 6, 4.5, 5.6, 3); f.satteldach(6.5, 5.1, 5.4, 9.6, 4, 6); f.quader(2.4, -0.4, 8, 3.4, 0.6, 10.6, 6); return f.e; },
  block() { const f = formen(); f.quader(-9, -6, -3, 9, 6, 20, 3, 4); f.quader(-3, -2, 20, 2, 2, 22.4, 6); return f.e; },
  kirche() { const f = formen(); f.quader(-3, -3, -3, 3, 3, 19, 6); f.kegel(4.1, 19, 34, 4, 4); f.quader(3, -4.6, -3, 21, 4.6, 8, 3); f.satteldach(9.6, 5.2, 7.9, 14, 4, 6); for (let i = f.e.length - 7 * 18; i < f.e.length; i += 7) f.e[i] += 12; return f.e; },
  mast() { const f = formen(); f.quader(-0.14, -0.14, -2, 0.14, 0.14, 7.6, 5); f.quader(-0.07, -3.4, 6.6, 0.07, 0, 6.75, 5); f.quader(-0.06, -3.4, 5.7, 0.06, -3.2, 6.7, 5); return f.e; },
};
const BILDER_ZEILEN = 8;

function imWasser(x, y, keinMeer = false) { // See oder Meer; ist ein Land geladen, zählt sein feiner Umriss
  const drin = ({ linien }) => { // von Hand statt isPointInPath: Das ginge jedes Mal alle Umrisse Europas durch, hier zählen nur die rund um den Punkt
    let innen = false;
    for (const { p, x0, y0, x1, y1 } of linien) if (x > x0 && x < x1 && y > y0 && y < y1) for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > y !== p[j + 1] > y && x < p[i] + (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1])) innen = !innen;
    return innen;
  };
  if (keinMeer || drin(umland) || laender.some(({ id, umfang: u, geo }) => x > u[0] && x < u[2] && y > u[1] && y < u[3] && drin(geladen[id]?.form ?? geo))) return drin(seen);
  return true;
}

/* ---------- Zug: Querschnitte entlang der Längsachse, vorn zur Nase zulaufend ---------- */

const WAGEN = 26, WAGENZAHL = 6;
function wagenform(nase) {
  const e = [], N = 22, schnitte = [];
  for (let x = -12.8; x < (nase ? 6 : 12.8) + 0.01; x += nase ? 3.133 : 5.12) schnitte.push([x, 1, 1, 0]);
  if (nase) for (let i = 1; i <= 12; i++) { const t = i / 12; schnitte.push([6 + 7.2 * Math.sin(t * Math.PI / 2), Math.sqrt(1 - t * t * 0.86), 1 - 0.7 * t ** 1.7, 0.1 * t]); }
  const punkt = ([x, breite, hoch, hub], i) => { // abgerundetes Rechteck, 3 breit und 3,5 hoch
    const a = i / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), r = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** 0.2;
    return [x, 1.5 * breite * c * r * (s > 0 ? 1 - 0.13 * s ** 3 : 1), 0.45 + hub + (3.55 * hoch - hub) * (0.5 + 0.5 * s * r)];
  };
  const normale = (j, i) => {
    const a = punkt(schnitte[Math.max(0, j - 1)], i), b = punkt(schnitte[Math.min(schnitte.length - 1, j + 1)], i), c = punkt(schnitte[j], i - 0.3), d = punkt(schnitte[j], i + 0.3);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    return n.map(w => -w / l);
  };
  const ecke = (j, i) => e.push(...punkt(schnitte[j], i), ...normale(j, i), 0);
  for (let j = 0; j + 1 < schnitte.length; j++) for (let i = 0; i < N; i++) { ecke(j, i); ecke(j + 1, i); ecke(j + 1, i + 1); ecke(j, i); ecke(j + 1, i + 1); ecke(j, i + 1); }
  const f = formen(), letzter = schnitte.length - 1;
  for (let i = 0; i < N; i++) { // Stirnseiten
    f.eck([schnitte[0][0], 0, 2.2], punkt(schnitte[0], i + 1), punkt(schnitte[0], i), 1);
    f.eck([schnitte[letzter][0], 0, 0.6 + 1.6 * schnitte[letzter][2]], punkt(schnitte[letzter], i), punkt(schnitte[letzter], i + 1), nase ? 0 : 1);
  }
  for (const x of [-9, 9 - (nase ? 2 : 0)]) { f.quader(x - 1.9, -1.15, 0.2, x + 1.9, 1.15, 0.8, 1); for (const r of [-1.25, 1.25]) for (const y of [-0.8, 0.66]) f.quader(x + r - 0.42, y, 0, x + r + 0.42, y + 0.14, 0.84, 1); }
  f.quader(-13.2, -0.9, 0.9, -12.7, 0.9, 3.6, 1); // Übergang zum nächsten Wagen
  if (!nase) { f.quader(-7, -0.7, 3.9, -2, 0.7, 4.25, 2); f.quader(3, -0.7, 3.9, 7, 0.7, 4.2, 2); }
  return [...e, ...f.e];
}

function dampflok() { // Theo mit seinem Schalwagen, zusammen so lang wie ein Wagen; Teile: 1 schwarz, 2 Stahl, 3 grün, 4 gelb, 5 rot, 6 Fenster, 7 Laterne, 8 blaugrün, 9 weiß
  const f = formen();
  const walze = (x0, x1, z, r, teil, y = 0, r1 = r, n = 20) => { for (let i = 0; i < n; i++) { const p = (x, q, j) => [x, y + q * Math.cos(j / n * 2 * Math.PI), z + q * Math.sin(j / n * 2 * Math.PI)]; f.viereck(p(x0, r, i), p(x1, r1, i), p(x1, r1, i + 1), p(x0, r, i + 1), teil); f.eck([x1, y, z], p(x1, r1, i + 1), p(x1, r1, i), teil); f.eck([x0, y, z], p(x0, r, i), p(x0, r, i + 1), teil); } };
  const turm = (x, z0, z1, r0, r1, teil) => { const ab = f.e.length; f.kegel(r0, z0, z1, 14, teil, r1); f.kegel(r1, z1, z1 + 0.04, 14, teil); for (let i = ab; i < f.e.length; i += 7) f.e[i] += x; };
  const rad = (x, r) => { for (const y of [-1.32, 1.2]) for (let i = 0; i < 18; i++) { const p = (q, j) => [x + r * Math.cos(j / 18 * 2 * Math.PI), q, 0.05 + r + r * Math.sin(j / 18 * 2 * Math.PI)], a = y, b = y + 0.12; f.viereck(p(a, i), p(b, i), p(b, i + 1), p(a, i + 1), 2); f.eck([x, a, 0.05 + r], p(a, i), p(a, i + 1), 5); f.eck([x, b, 0.05 + r], p(b, i + 1), p(b, i), 5); } };
  const gesicht = (x, y, z, r, mund) => { // zwei Laternenaugen, ein Lächeln
    for (const s of [-1, 1]) { walze(x - 0.25, x, z, r, 5, s * y); walze(x, x + 0.03, z, r * 0.74, 9, s * y); walze(x + 0.03, x + 0.05, z - r * 0.1, r * 0.34, 1, s * y - r * 0.12); }
    for (let i = -8; i < 8; i++) { const p = (j, d) => [x + 0.15, j * 0.1, mund + 0.36 * (j / 8) ** 2 + d]; f.viereck(p(i, 0), p(i + 1, 0), p(i + 1, 0.11), p(i, 0.11), 9); }
  };
  // Lok
  f.quader(-0.8, -1.3, 0.75, 12.2, 1.3, 1.5, 5); f.quader(12.1, -1.5, 0.6, 12.55, 1.5, 1.72, 5);
  walze(4.2, 9.6, 2.7, 1.2, 3); walze(9.6, 12, 2.74, 1.32, 1); walze(12, 12.12, 2.8, 0.2, 2);
  gesicht(12.42, 1.02, 2.62, 0.56, 0.86); for (const s of [-1, 1]) f.quader(12.1, s * 1.06 - 0.5, 3.24, 12.6, s * 1.06 + 0.5, 3.4, 3);
  turm(10.8, 3.9, 5, 0.36, 0.46, 1); turm(10.8, 5, 5.4, 0.46, 0.68, 1); turm(7.2, 3.8, 4.4, 0.44, 0.44, 5); turm(7.2, 4.4, 4.75, 0.5, 0.16, 5);
  f.quader(11.7, -0.08, 3.9, 11.9, 0.08, 4.3, 5); walze(11.6, 12.1, 4.55, 0.42, 5, 0, 0.48); walze(12.1, 12.14, 4.55, 0.36, 7);
  f.quader(-0.6, -1.45, 1.5, 4.2, 1.45, 3.95, 3); f.quader(-1, -1.62, 3.95, 4.7, 1.62, 4.12, 3); f.quader(-0.8, -1.2, 4.12, 4.5, 1.2, 4.32, 3); f.quader(-0.6, -0.7, 4.32, 4.3, 0.7, 4.46, 3);
  for (const y of [-1.49, 1.45]) f.quader(1.6, y, 2.75, 3.5, y + 0.04, 3.6, 6);
  for (const y of [-1.02, 1.02]) walze(12.55, 13, 1.5, 0.2, 1, y, 0.36, 12); for (const x of [1, 5, 8.2, 11]) rad(x, 0.62);
  // Wagen
  f.quader(-13, -1.1, 0.7, -0.8, 1.1, 1, 1); f.quader(-12.6, -1.42, 1, -1.7, 1.42, 1.95, 5); f.quader(-12.2, -1.38, 1.95, -1.8, 1.38, 3.45, 8);
  f.quader(-13, -1.6, 3.45, -1.4, 1.6, 3.66, 5); f.quader(-12, -0.85, 3.66, -2.5, 0.85, 4, 8); f.quader(-12.4, -1.05, 4, -2.1, 1.05, 4.2, 5);
  for (const x of [-11.7, -9.5, -7.3]) for (const [y, g] of [[-1.44, -1.47], [1.38, 1.44]]) { f.quader(x, y, 2.1, x + 1.6, y + 0.06, 3.35, 4); f.quader(x + 0.2, g, 2.25, x + 1.4, g + 0.03, 3.1, 6); }
  gesicht(-1.55, 0.6, 2.35, 0.34, 1.2); for (const x of [-11.4, -9.6, -4.4, -2.8]) rad(x, 0.5);
  // Schal: einmal um den Wagen gewickelt, Knoten oben, ein Ende flattert nach hinten
  for (let i = 0; i < 8; i++) for (const y of [-1.7, 1.64]) f.quader(-4.6, y, 0.9 + i * 0.42, -3.7, y + 0.06, 1.32 + i * 0.42, i % 2 ? 9 : 4);
  for (let i = 0; i < 8; i++) f.quader(-4.6, -1.7 + i * 0.425, 4.2, -3.7, -1.275 + i * 0.425, 4.28, i % 2 ? 4 : 9);
  f.quader(-4.7, -0.45, 4.28, -3.6, 0.45, 4.72, 4); for (let i = 0; i < 9; i++) f.quader(-5.4 - i * 0.7, -0.32 + 0.25 * Math.sin(i), 4.5 + 0.16 * Math.sin(i * 1.3), -4.7 - i * 0.7, 0.32 + 0.25 * Math.sin(i), 4.58 + 0.16 * Math.sin(i * 1.3), i % 2 ? 4 : 9);
  return f.e;
}

/* ---------- Umgebung ---------- */

function baueUmgebung({ gl, programm, waehle, textur, klein, wildnis, SONNE }) {
  const REICHWEITE = klein ? 900 : 1500;
  const puffer = daten => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, daten, gl.STATIC_DRAW); return b; };
  const felderSetzen = (groessen, start = 0, teiler = 0) => { const breite = groessen.reduce((a, b) => a + b) * 4; let o = 0; groessen.forEach((g, i) => { gl.enableVertexAttribArray(start + i); gl.vertexAttribPointer(start + i, g, gl.FLOAT, false, breite, o); gl.vertexAttribDivisor(start + i, teiler); o += g * 4; }); };

  /* ----- Orte: wo Häuser stehen ----- */
  let orte = new Map();
  function sammleOrte() { // Bahnhöfe aller geladenen Länder in ein Raster; wichtige Bahnhöfe haben größere Orte
    orte = new Map();
    for (const d of Object.values(geladen)) d.s.forEach((s, i) => {
      const rang = i / d.s.length, r = s[4] ? 130 : rang < 0.01 ? 900 : rang < 0.03 ? 620 : rang < 0.12 ? 400 : 230, k = Math.floor(s[2] / 1000) * 4001 + Math.floor(s[3] / 1000);
      const o = [s[2], s[3], r, rang < 0.03]; const da = orte.get(k); if (da) da.push(o); else orte.set(k, [o]);
    });
  }
  let orteVon = 0;
  function orteBei(x0, y0, x1, y1) {
    const anzahl = Object.keys(geladen).length;
    if (anzahl !== orteVon) { sammleOrte(); orteVon = anzahl; }
    const l = [];
    for (let i = Math.floor((x0 - 900) / 1000); i <= Math.floor((x1 + 900) / 1000); i++) for (let j = Math.floor((y0 - 900) / 1000); j <= Math.floor((y1 + 900) / 1000); j++)
      for (const o of orte.get(i * 4001 + j) ?? []) if (o[0] > x0 - o[2] && o[0] < x1 + o[2] && o[1] > y0 - o[2] && o[1] < y1 + o[2]) l.push(o);
    return l;
  }

  /* ----- Nahfeld: Gelände auf 8 Einheiten genau, mit Einschnitten und Dämmen für die Strecke ----- */
  textur('nahfeld', gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, 512, 512);
  let strecke = null, gleisraster = new Map();
  const felder = new Array(256).fill(null);
  const an = s => { // Ort auf der Strecke: x, y, natürliche Höhe, Richtung
    // B-Spline durch die Stützpunkte: Schienen, Zug und Kamera folgen einer Kurve ohne Knicke
    const q = strecke, u = klemme(s / q.ds, 0, q.n - 1.001), i = u | 0, a = u - i, b = 1 - a, v = Math.max(0, i - 1), n = Math.min(q.n - 1, i + 2);
    const g = [b * b * b / 6, (3 * a * a * a - 6 * a * a + 4) / 6, (3 * b * b * b - 6 * b * b + 4) / 6, a * a * a / 6], d = [-b * b / 2, (3 * a * a - 4 * a) / 2, (4 * b - 3 * b * b) / 2, a * a / 2];
    const misch = (w, g) => w[v] * g[0] + w[i] * g[1] + w[i + 1] * g[2] + w[n] * g[3], dx = misch(q.x, d), dy = misch(q.y, d), l = Math.hypot(dx, dy) || 1;
    return [misch(q.x, g), misch(q.y, g), misch(q.z, g), dx / l, dy / l];
  };
  function legeStrecke(q) {
    strecke = q; gleisraster = new Map();
    felder.fill(null);
    for (const t of teile.values()) t.weg(); teile.clear();
    if (q) for (let i = 0; i < q.n; i += 2) { const k = Math.floor(q.x[i] / 128) * 8009 + Math.floor(q.y[i] / 128), da = gleisraster.get(k); if (da) da.push(i); else gleisraster.set(k, [i]); }
  }
  const baumgrenze = y => 200 + y * 0.0004;
  function baueFeld(bx, by, hoch) {
    const x0 = bx * FELDG, y0 = by * FELDG, daten = new Float32Array(FELDN * FELDN * 2), abstand = new Float32Array(FELDN * FELDN).fill(999), nah = [], staedte = orteBei(x0, y0, x0 + FELDG, y0 + FELDG);
    if (strecke) for (let i = Math.floor((x0 - 130) / 128); i <= Math.floor((x0 + FELDG + 130) / 128); i++) for (let j = Math.floor((y0 - 130) / 128); j <= Math.floor((y0 + FELDG + 130) / 128); j++) nah.push(...gleisraster.get(i * 8009 + j) ?? []);
    for (let j = 0, o = 0; j < FELDN; j++) for (let i = 0; i < FELDN; i++, o++) {
      const x = x0 + (i + 0.5) * FELDM, y = y0 + (j + 0.5) * FELDM;
      let ort = 0;
      for (const [ox, oy, r] of staedte) ort = Math.max(ort, 1 - Math.hypot(x - ox, y - oy) / r);
      let h = wildnis(x, y);
      if (h > 0.05) h += ((rausch(x / 70, y / 70) - 0.5) * 1.6 + (rausch(x / 19, y / 19) - 0.5) * 0.5) * (1 - Math.min(1, ort * 1.4)) / hoch;
      if (nah.length) {
        let best = 1e9, k = 0;
        for (const p of nah) { const d = (strecke.x[p] - x) ** 2 + (strecke.y[p] - y) ** 2; if (d < best) { best = d; k = p; } }
        const m = Math.min(k + 1, strecke.n - 1), v = Math.max(0, m - 2), tx = strecke.x[m] - strecke.x[v], ty = strecke.y[m] - strecke.y[v], l = Math.hypot(tx, ty) || 1, dx = x - strecke.x[k], dy = y - strecke.y[k], laengs = (dx * tx + dy * ty) / l;
        const quer = Math.abs(dx * ty - dy * tx) / l, d = k < 2 || k > strecke.n - 3 ? Math.hypot(quer, Math.max(0, Math.abs(laengs) - 10)) : quer;
        abstand[o] = Math.min(d, Math.sqrt(best));
        if (strecke.schnitt[k] && !strecke.bruecke[k]) {
          const soll = strecke.z[k] + (strecke.z[m] - strecke.z[v]) / l * laengs - 0.75 / hoch, t = klemme((d - 11) / (16 + Math.abs(h - soll) * hoch * 1.2), 0, 1);
          h = soll + (h - soll) * t * t * (3 - 2 * t);
        }
      }
      daten[o * 2] = h; daten[o * 2 + 1] = Math.max(0, ort);
    }
    return { bx, by, daten, abstand, staedte };
  }
  function pflegeFelder(x, y, hoch, hoechstens) {
    const mx = Math.round(x / FELDG), my = Math.round(y / FELDG), offen = [];
    for (let i = -8; i < 8; i++) for (let j = -8; j < 8; j++) { const f = felder[(mx + i & 15) + (my + j & 15) * 16]; if (f?.bx !== mx + i || f?.by !== my + j) offen.push([mx + i, my + j, Math.hypot(i + 0.5, j + 0.5)]); }
    offen.sort((a, b) => a[2] - b[2]);
    waehle('nahfeld');
    for (const [bx, by] of offen.slice(0, hoechstens)) {
      const f = felder[(bx & 15) + (by & 15) * 16] = baueFeld(bx, by, hoch);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (bx & 15) * FELDN, (by & 15) * FELDN, FELDN, FELDN, gl.RG, gl.FLOAT, f.daten);
    }
    return offen.length > hoechstens;
  }
  function nahHoehe(x, y) { // null, wenn dort kein Nahfeld liegt
    const u = x / FELDM - 0.5, v = y / FELDM - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const w = (p, q) => { const f = felder[(p >> 5 & 15) + (q >> 5 & 15) * 16]; return f && f.bx === p >> 5 && f.by === q >> 5 ? f.daten[((q & 31) * FELDN + (p & 31)) * 2] : NaN; };
    const h = (w(i, j) * (1 - a) + w(i + 1, j) * a) * (1 - b) + (w(i, j + 1) * (1 - a) + w(i + 1, j + 1) * a) * b;
    return h === h ? h : null;
  }

  /* ----- Bäume und Häuser: je Feld eine Liste ----- */
  const LICHT = `
    vec3 beleuchte(vec3 f, vec3 n, float schatten) { // warme Sonne, blauer Himmel von oben, vom Boden zurückgeworfenes Licht von unten
      return f * (mix(vec3(.62, .58, .52), vec3(.68, .73, .82), n.z * .5 + .5) + vec3(.56, .48, .33) * max(dot(n, sonne), 0.) * schatten);
    }`;
  const modell = programm(`#version 300 es
    precision highp float; precision highp int;
    layout(location = 0) in vec3 p; layout(location = 1) in vec3 n; layout(location = 2) in float t; layout(location = 3) in vec3 ort; layout(location = 4) in vec3 art;
    uniform mat4 sicht; uniform vec3 versatz, auge; uniform float hoch, bodenhoehe, reichweite, ducken; out vec3 weg, normale, lokal; flat out float teil, farbe; out float tief;
    void main() {
      float c = cos(art.y), s = sin(art.y), wuchs = reichweite > 0. ? smoothstep(reichweite, reichweite * .84, length(ort.xy + versatz.xy)) : 1.;
      if (ducken > 0.) { // was zwischen Kamera und Zug in die Sichtlinie ragt, schrumpft weg
        vec2 b = ort.xy + versatz.xy; float u = clamp(dot(b, auge.xy) / dot(auge.xy, auge.xy), 0., 1.), ragt = ort.z * hoch - bodenhoehe + ducken * abs(art.x) - auge.z * u;
        float rest = mix(1., smoothstep(22., 24., length(b - auge.xy * u)), smoothstep(-2., 0., ragt)); wuchs *= rest * step(.5, rest); // ganz weg statt winzig, sonst steht ein Puppenhaus am Gleis
      }
      vec3 q = p * abs(art.x) * wuchs; lokal = p; teil = t; farbe = art.z;
      weg = vec3(ort.xy + versatz.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y), ort.z * hoch - bodenhoehe + q.z);
      normale = vec3(c * n.x - s * n.y, s * n.x + c * n.y, n.z); tief = p.z;
      gl_Position = sicht * vec4(weg, 1);
    }`, `#version 300 es
    precision highp float; precision highp int; ${GLSL_DUNST} ${GLSL_SCHATTEN} ${LICHT}
    in vec3 weg, normale, lokal; in float tief; flat in float teil, farbe; uniform vec3 auge; out vec4 aus;
    void main() {
      vec3 n = normalize(normale), f = vec3(.36, .27, .2); float r = farbe, e = fract(farbe * 7.13);
      if (teil == 1.) { f = mix(vec3(.13, .29, .17), vec3(.22, .38, .2), r) * (.72 + .45 * tief); n = normalize(n + vec3(0, 0, .5)); }
      else if (teil == 2.) { f = mix(mix(vec3(.27, .45, .16), vec3(.42, .56, .2), r), vec3(.62, .6, .22), step(.9, e) * .6) * (.66 + .5 * tief); n = normalize(n + vec3(0, 0, .6)); }
      else if (teil == 3. || teil == 6.) {
        f = r < .35 ? vec3(.95, .93, .88) : r < .55 ? vec3(.94, .86, .68) : r < .7 ? vec3(.86, .74, .6) : r < .76 ? vec3(.78, .53, .43) : vec3(.90, .91, .89);
        if (teil == 3.) { // Fensterraster auf den Wänden
          vec2 w = vec2(abs(dot(dFdx(lokal), vec3(1, 0, 0))) + abs(dot(dFdy(lokal), vec3(1, 0, 0))) < 1e-4 ? lokal.y : lokal.x, lokal.z) / vec2(2.4, 2.8), g = abs(fract(w) - .5), k = fwidth(w);
          float fenster = (1. - smoothstep(.2 - k.x, .2 + k.x, g.x)) * (1. - smoothstep(.27 - k.y, .27 + k.y, g.y)) * step(.2, lokal.z);
          f = mix(f, vec3(.25, .32, .4), fenster * (1. - smoothstep(.3, .8, max(k.x, k.y))));
        }
      }
      else if (teil == 4.) f = e < .5 ? vec3(.7, .33, .24) : e < .75 ? vec3(.52, .27, .22) : vec3(.38, .4, .44);
      else if (teil == 5.) f = vec3(.48, .53, .55);
      aus = vec4(imDunst(beleuchte(f, n, imLicht(weg, n)), weg - auge), 1);
    }`);
  const netze = {};
  for (const [name, baue] of Object.entries(MODELLE)) { const d = Float32Array.from(baue()); netze[name] = { p: puffer(d), n: d.length / 7, gipfel: d.reduce((m, v, i) => i % 7 === 2 ? Math.max(m, v) : m, 0) }; }
  function bepflanze(f) {
    const listen = Object.fromEntries(Object.keys(MODELLE).map(m => [m, []])), x0 = f.bx * FELDG, y0 = f.by * FELDG;
    const feld = (x, y) => { const i = klemme(x / FELDM | 0, 0, FELDN - 1), j = klemme(y / FELDM | 0, 0, FELDN - 1), o = j * FELDN + i, r = i < FELDN - 1 ? o + 1 : o - 1, u = j < FELDN - 1 ? o + FELDN : o - FELDN, h = f.daten[o * 2]; return [h, f.daten[o * 2 + 1], f.abstand[o], Math.hypot(f.daten[r * 2] - h, f.daten[u * 2] - h) / FELDM]; };
    const wasserNah = [[128, 128], [0, 0], [256, 0], [0, 256], [256, 256]].some(([x, y]) => imWasser(x0 + x, y0 + y));
    const belegt = [];
    if (f.staedte.length) for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { // Häuser
      const weg = n => 0.13 * (1 - n % 3); // jede dritte Reihe grenzt an eine Straße (landschaft in raum.js): etwas abrücken
      const g = streu(f.bx * 9 + i, f.by * 9 + j), x = (i + 0.2 + weg(i) + 0.6 * streu(f.bx * 9 + i, f.by * 9 + j + 5000)) * FELDG / 9, y = (j + 0.2 + weg(j) + 0.6 * g) * FELDG / 9, [h, ort, d, steil] = feld(x, y), wurf = streu(f.bx * 9 + i + 777, f.by * 9 + j);
      if (h < 0.1 || h > baumgrenze(y0) || steil > 0.16 || ort <= 0 || wurf > 0.25 + ort * 1.1 || d < 24 || wasserNah && imWasser(x0 + x, y0 + y)) continue;
      const gross = f.staedte.some(o => o[3] && Math.hypot(o[0] - x0 - x, o[1] - y0 - y) < o[2] * 0.55), art = gross && g < 0.6 && d > 75 ? 'block' : 'haus';
      listen[art].push(x, y, h, art === 'block' ? 0.75 + 0.6 * wurf : 0.95 + 0.5 * wurf, (g - 0.5) * 0.24 + (wurf > 0.5 ? 1.57 : 0), streu(f.bx * 9 + i, f.by * 9 + j + 99));
      belegt.push([x, y]);
    }
    for (const [ox, oy, r] of f.staedte) { // jeder kleinere Ort hat eine Kirche
      const w = streu(ox, oy) * 6.28, x = ox + Math.cos(w) * 62 - x0, y = oy + Math.sin(w) * 62 - y0;
      if (r < 200 || x < 0 || y < 0 || x >= FELDG || y >= FELDG) continue;
      const [h, , d, steil] = feld(x, y);
      if (d > 34 && steil < 0.2 && h > 0.1) { listen.kirche.push(x, y, h, 1, w, 0.1); belegt.push([x, y]); }
    }
    const reihen = klein ? 13 : 18;
    for (let i = 0; i < reihen; i++) for (let j = 0; j < reihen; j++) { // Bäume
      const g = streu(f.bx * 18 + i, f.by * 18 + j + 31), k = streu(f.bx * 18 + i + 13, f.by * 18 + j), x = (i + g) * FELDG / reihen, y = (j + k) * FELDG / reihen, [h, ort, d, steil] = feld(x, y);
      if (h < 0.08 || d < 15 || h > baumgrenze(y0) || steil > 0.7) continue;
      const w = wald(x0 + x, y0 + y) + steil * 0.25 - ort * 0.6;
      if (w > 0.53 ? k > 0.93 : g > 0.03 + 0.1 * Math.max(0, ort)) continue;
      if (belegt.some(b => Math.abs(b[0] - x) + Math.abs(b[1] - y) < 13) || wasserNah && imWasser(x0 + x, y0 + y)) continue;
      const nadel = streu(f.bx * 18 + i, f.by * 18 + j) < 0.25 + h / 90 + (y0 < -70000 ? 0.4 : 0);
      listen[nadel ? 'nadel' : 'laub'].push(x, y, h, (nadel ? 13 : 10.5) * (0.7 + 0.6 * k), g * 6.28, streu(f.bx + i, f.by + j));
    }
    const alle = Object.values(listen).flat(), b = puffer(Float32Array.from(alle)), teile = [];
    let o = 0;
    for (const [m, l] of Object.entries(listen)) if (l.length) { teile.push(modellfeld(m, b, o, l.length / 6)); o += l.length * 4; }
    f.gruen = { teile, weg() { gl.deleteBuffer(b); teile.forEach(t => gl.deleteVertexArray(t.feld)); } };
  }
  function modellfeld(name, b, versatz, anzahl) {
    const feld = gl.createVertexArray();
    gl.bindVertexArray(feld);
    gl.bindBuffer(gl.ARRAY_BUFFER, netze[name].p); felderSetzen([3, 3, 1]);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for (const [ort, o] of [[3, 0], [4, 12]]) { gl.enableVertexAttribArray(ort); gl.vertexAttribPointer(ort, 3, gl.FLOAT, false, 24, versatz + o); gl.vertexAttribDivisor(ort, 1); }
    gl.bindVertexArray(null);
    return { feld, ecken: netze[name].n, gipfel: netze[name].gipfel, anzahl };
  }
  const gruene = new Set();
  function pflegeGruen(x, y) { // höchstens zwei Felder je Bild bepflanzen
    for (const f of gruene) if (felder[(f.bx & 15) + (f.by & 15) * 16] !== f) { f.gruen.weg(); gruene.delete(f); }
    const fehlt = felder.filter(f => f && !f.gruen && Math.hypot((f.bx + 0.5) * FELDG - x, (f.by + 0.5) * FELDG - y) < REICHWEITE + 190);
    fehlt.sort((a, b) => Math.hypot((a.bx + 0.5) * FELDG - x, (a.by + 0.5) * FELDG - y) - Math.hypot((b.bx + 0.5) * FELDG - x, (b.by + 0.5) * FELDG - y));
    for (const f of fehlt.slice(0, 2)) { bepflanze(f); gruene.add(f); }
    return fehlt.length > 2;
  }

  /* ----- Gleis, Brücken, Tunnel, Bahnsteige ----- */
  // Je Ecke: x, y, natürliche Höhe, Höhe darüber | Normale | Querlage, Strecke, Art (0 Schotter mit Schwellen, 1 Schiene, 2 Tunnelwand, 3 Beton, 4 Draht, 5 Schild, 6 Bahnsteigdach, 7 Portal)
  const bau = programm(`#version 300 es
    precision highp float; layout(location = 0) in vec4 p; layout(location = 1) in vec3 n; layout(location = 2) in vec3 m;
    uniform mat4 sicht; uniform vec3 versatz; uniform float hoch, bodenhoehe; out vec3 weg, normale, mass;
    void main() { weg = vec3(p.xy + versatz.xy, p.z * hoch - bodenhoehe + p.w); normale = n; mass = m; gl_Position = sicht * vec4(weg, 1); }`, `#version 300 es
    precision highp float; precision highp int; ${GLSL_DUNST} ${GLSL_SCHATTEN} ${LICHT} ${GLSL_RAUSCHEN}
    in vec3 weg, normale, mass; uniform vec3 auge; uniform sampler2D bilder; out vec4 aus;
    void main() {
      vec3 n = normalize(normale), f = vec3(.6); float art = floor(mass.z + .5), licht = art == 2. ? 0. : imLicht(weg, n);
      if (art == 0.) {
        float gl1 = abs(abs(mass.x) - 2.4), k = fwidth(mass.y) * 1.5, korn = rausch(vec2(mass.x, mass.y) * 7.) * step(k, .3);
        f = mix(vec3(.56, .52, .48), vec3(.68, .64, .59), korn);
        float schwelle = mix(1. - smoothstep(.18, .22 + k, abs(fract(mass.y / 1.3) - .5) * 1.3), .31, smoothstep(.3, 1.1, k)) * step(gl1, 1.3);
        f = mix(f, vec3(.78, .77, .74), schwelle * .85);
        f *= mix(1., .8, smoothstep(.55, .1, abs(gl1 - .74)));
      } else if (art == 1.) f = mix(vec3(.42, .33, .28), vec3(.86, .89, .92), step(.9, n.z));
      else if (art == 2.) { f = vec3(.47, .45, .43) * (.8 + .25 * rausch(mass.xy * vec2(.6, .25)));
        float lampe = mix(smoothstep(16., 0., abs(mod(mass.y, 40.) - 20.)), .35, smoothstep(2., 10., fwidth(mass.y))); aus = vec4(f * (.28 + 1.1 * lampe * vec3(1., .86, .6)) + vec3(1., .9, .7) * step(abs(mod(mass.y, 40.) - 20.), 1.6) * step(abs(mass.x - 5.), .22) * step(fwidth(mass.y), 3.), 1); return; }
      else if (art == 3.) f = vec3(.79, .78, .75) - .3 * step(abs(mass.x - 5.35), .14) * step(.9, n.z) * vec3(-.6, -.6, -.6);
      else if (art == 4.) f = vec3(.2, .24, .28);
      else if (art == 5.) { bool hinten = dot(n, auge - weg) < 0.; f = texture(bilder, vec2(hinten ? 1. - mass.x : mass.x, mass.y)).rgb; if (hinten) n = -n; }
      else if (art == 6.) f = vec3(.86, .89, .91);
      else if (art == 7.) { vec2 w = vec2(mass.x, mass.y) / vec2(2.2, 1.1); w.x += .5 * floor(mod(w.y, 2.)); vec2 g = abs(fract(w) - .5); f = vec3(.66, .61, .54) * (.86 + .24 * streu(ivec2(floor(w)))) * (1. - .25 * step(.46, max(g.x, g.y))); }
      else if (art == 8.) { aus = vec4(imDunst(vec3(.78, .9, .95), weg - auge), .3); return; }
      aus = vec4(imDunst(beleuchte(f, n, licht), weg - auge), 1);
    }`);
  textur('bilder', gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1024, 128 * BILDER_ZEILEN, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const STUECK = 200, teile = new Map(), schildbild = Object.assign(document.createElement('canvas'), { width: 1024, height: 128 });
  function baugrund(s) { // Sammler für die Ecken eines Streckenstücks; Orte relativ zum Anfang des Stücks, sonst reicht die Genauigkeit nicht
    const [ox, oy] = an(s), e = [], draht = [], glas = [], orte = new Map(), quer = (t, q) => { let o = orte.get(t); if (!o) orte.set(t, o = an(t)); const [x, y, z, hx, hy] = o; return [x - hy * q - ox, y + hx * q - oy, z, hx, hy]; }; // q nach rechts in Fahrtrichtung
    const punkt = (ziel, t, q, h, n, art, u = q, v = t) => { const [x, y, z, hx, hy] = quer(t, q); ziel.push(x, y, z, h, -hy * n[1] + hx * n[0], hx * n[1] + hy * n[0], n[2], u, v, art); };
    const band = (t0, t1, q0, h0, q1, h1, art, schritt = 2.5) => { // Streifen längs der Strecke zwischen zwei Linien (Querlage, Höhe)
      const l = Math.hypot(q1 - q0, h1 - h0) || 1, n = [0, -(h1 - h0) / l, (q1 - q0) / l], m = Math.max(1, Math.ceil((t1 - t0) / schritt));
      for (let i = 0; i < m; i++) { const a = t0 + (t1 - t0) * i / m, b = t0 + (t1 - t0) * (i + 1) / m; for (const [t, k] of [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]]) punkt(art === 8 ? glas : e, t, k ? q1 : q0, k ? h1 : h0, n, art); }
    };
    const kasten = (t0, t1, q0, q1, h0, h1, art, schritt) => {
      band(t0, t1, q0, h1, q1, h1, art, schritt); band(t0, t1, q0, h0, q0, h1, art, schritt); band(t0, t1, q1, h1, q1, h0, art, schritt);
      for (const [t, r] of [[t0, -1], [t1, 1]]) for (const [q, h] of [[q0, h0], [q1, h0], [q1, h1], [q0, h0], [q1, h1], [q0, h1]]) punkt(e, t, q, h, [r, 0, 0], art);
    };
    const wand = (t, q, h, n, art, u, v) => punkt(e, t, q, h, n, art, u, v);
    return { e, draht, glas, punkt, band, kasten, wand, ox, oy };
  }
  function fertig(g, instanzen, tu) {
    const feld = gl.createVertexArray(), b = puffer(Float32Array.from(g.e.concat(g.draht, g.glas)));
    gl.bindVertexArray(feld); gl.bindBuffer(gl.ARRAY_BUFFER, b); felderSetzen([4, 3, 3]); gl.bindVertexArray(null);
    const mb = instanzen?.length && puffer(Float32Array.from(instanzen)), mast = mb && modellfeld('mast', mb, 0, instanzen.length / 6);
    return { feld, ox: g.ox, oy: g.oy, flaechen: g.e.length / 10, linien: g.draht.length / 10, glas: g.glas.length / 10, mast, tu, weg() { gl.deleteVertexArray(feld); gl.deleteBuffer(b); if (mast) { gl.deleteVertexArray(mast.feld); gl.deleteBuffer(mb); } } };
  }
  const tunnelBei = s => strecke.tunnel[klemme(Math.round(s / strecke.ds), 0, strecke.n - 1)], brueckeBei = s => strecke.bruecke[klemme(Math.round(s / strecke.ds), 0, strecke.n - 1)];
  function baueGleis(s0) {
    const s1 = Math.min(s0 + STUECK, strecke.laenge), g = baugrund(s0), masten = [];
    g.band(s0, s1, -5.6, 0, 5.6, 0, 0); g.band(s0, s1, -8.6, -1.6, -5.6, 0, 0); g.band(s0, s1, 5.6, 0, 8.6, -1.6, 0);
    for (const gleis of [-2.4, 2.4]) for (const q of [-0.74, 0.74]) { const m = gleis + q; g.band(s0, s1, m - 0.07, 0.2, m + 0.07, 0.2, 1); g.band(s0, s1, m - 0.07, 0, m - 0.07, 0.2, 1); g.band(s0, s1, m + 0.07, 0.2, m + 0.07, 0, 1); }
    for (let s = s0; s < s1; s += 10) { // Tunnelröhre und Brückendeck abschnittsweise
      const e = Math.min(s + 10, s1);
      if (tunnelBei(s + 5)) {
        const bogen = [[-6.6, -0.4], [-6.6, 4]]; for (let i = 1; i < 9; i++) { const a = Math.PI * (1 - i / 9); bogen.push([6.6 * Math.cos(a), 4 + 5.2 * Math.sin(a)]); } bogen.push([6.6, 4], [6.6, -0.4]);
        let u = 0; // von innen gesehen: Normale zeigt zur Mitte
        for (let i = 0; i + 1 < bogen.length; i++) { const [q0, h0] = bogen[i], [q1, h1] = bogen[i + 1], l = Math.hypot(q1 - q0, h1 - h0), n = [0, (h1 - h0) / l, -(q1 - q0) / l]; for (const [t, k] of [[s, 0], [e, 0], [e, 1], [s, 0], [e, 1], [s, 1]]) g.punkt(g.e, t, k ? q1 : q0, k ? h1 : h0, n, 2, u + k * l, t); u += l; }
      }
      if (brueckeBei(s + 5)) { g.kasten(s, e, -7.4, 7.4, -2.2, -0.05, 3, 10); g.band(s, e, -7.4, 0, -7.4, 1.2, 3, 10); g.band(s, e, 7.4, 1.2, 7.4, 0, 3, 10); if (Math.round(s / 10) % 5 === 0) g.kasten(s, s + 3.4, -4, 4, -60, -2.2, 3, 4); }
    }
    for (let s = Math.ceil(s0 / 55) * 55; s < s1; s += 55) if (!tunnelBei(s)) for (const r of [-1, 1]) { const [x, y, z, hx, hy] = an(s), q = r * 5.6; masten.push(x - hy * q - g.ox, y + hx * q - g.oy, z, 1, Math.atan2(hy, hx) + (r > 0 ? 0 : Math.PI), 0.5); }
    for (const q of [-2.4, 2.4]) for (let s = Math.floor(s0 / 55) * 55; s < s1; s += 55) for (let i = 0; i < 8; i++) { // Fahrdraht und durchhängendes Tragseil
      const a = s + i * 6.875, b = a + 6.875, h = t => { const u = (t - s) / 55 * 2 - 1; return 5.9 + 0.85 * u * u; };
      if (a < s0 || a >= s1 || b > strecke.laenge || tunnelBei(a) || tunnelBei(b)) continue;
      for (const [t, v] of [[a, 5.7], [b, 5.7], [a, h(a)], [b, h(b)]]) g.punkt(g.draht, t, q, v, [0, 0, 1], 4);
      if (i === 2 || i === 5) for (const v of [5.7, h(a)]) g.punkt(g.draht, a, q, v, [0, 0, 1], 4);
    }
    for (const [s, r] of strecke.portale) if (s >= s0 && s < s1) { // Steinportal, r = 1: Einfahrt in Fahrtrichtung
      const aussen = [], innen = [];
      for (let i = 0; i <= 14; i++) { const a = Math.PI * (1 - i / 14), c = Math.cos(a), h = Math.sin(a); innen.push(i === 0 ? [-6.6, -1] : i === 14 ? [6.6, -1] : [6.6 * c, 4 + 5.2 * h]); aussen.push(i === 0 ? [-26, -6] : i === 14 ? [26, -6] : [klemme(40 * c, -26, 26), Math.min(16, 6 + 22 * h)]); }
      for (let i = 0; i < 14; i++) for (const [p, k] of [[innen, i], [innen, i + 1], [aussen, i + 1], [innen, i], [aussen, i + 1], [aussen, i]]) g.wand(s - r * 0.6, p[k][0], p[k][1], [-r, 0, 0], 7, p[k][0], p[k][1]);
      g.kasten(Math.min(s - r * 1.4, s + r * 34), Math.max(s - r * 1.4, s + r * 34), -27, 27, 16, 17.4, 3, 5);
    }
    return fertig(g, masten);
  }
  function baueHalt(h, nr) {
    const L = h.lang / 2, g = baugrund(h.s), zeile = nr % BILDER_ZEILEN, k = schildbild.getContext('2d');
    k.fillStyle = '#17408f'; k.fillRect(0, 0, 1024, 128); k.strokeStyle = '#fff'; k.lineWidth = 6; k.strokeRect(9, 9, 1006, 110);
    k.fillStyle = '#fff'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = schrift(72); k.fillText(h.name, 512, 68, 960);
    waehle('bilder'); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, zeile * 128, gl.RGBA, gl.UNSIGNED_BYTE, schildbild); gl.generateMipmap(gl.TEXTURE_2D);
    for (const r of [-1, 1]) {
      const [a, b] = r > 0 ? [4.55, 9.6] : [-9.6, -4.55];
      g.kasten(h.s - L, h.s + L, a, b, -1.6, 0.76, 3);
      for (let s = h.s - L + 14; s < h.s + L - 4; s += 34) { // Schilder quer und längs lesbar
        const q = r * 8.6;
        for (const [t, u] of [[s - 4, 0], [s + 4, 1]]) g.kasten(t - 0.09, t + 0.09, q - 0.09, q + 0.09, 0.76, 3.6, 6, 1);
        const v0 = zeile / BILDER_ZEILEN, v1 = (zeile + 1) / BILDER_ZEILEN;
        for (const [dt, dh] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) g.wand(s + dt * 4.4, q - r * 0.12, 2.5 + dh * 1.1, [0, -r, 0], 5, r > 0 ? (1 - dt) / 2 : (dt + 1) / 2, dh ? v0 + 0.002 : v1 - 0.002);
      }
      if (h.gross && !h.halle) { const m = L * 0.25; // kurz, damit der Zug zu sehen bleibt
        g.kasten(h.s - m, h.s + m, Math.min(r * 4.9, r * 9.4), Math.max(r * 4.9, r * 9.4), 4.5, 4.75, 6); for (let s = h.s - m + 5; s < h.s + m; s += 14) g.kasten(s - 0.14, s + 0.14, r * 7.4 - 0.14, r * 7.4 + 0.14, 0.76, 4.5, 6, 1); }
    }
    if (h.halle) { // Bahnhofshalle: Stahlbögen und Glas dazwischen
      const bogen = i => { const a = Math.PI * i / 16; return [-13 * Math.cos(a), 0.8 + 15 * Math.sin(a) ** 0.8]; }, m = L * 0.7;
      for (let s = h.s - m; s <= h.s + m + 0.1; s += m / 5) for (let i = 0; i < 16; i++) { const [q0, h0] = bogen(i), [q1, h1] = bogen(i + 1); g.band(s - 0.35, s + 0.35, q0, h0 + 0.12, q1, h1 + 0.12, 6, 1); g.band(s - 0.35, s + 0.35, q1, h1 - 0.3, q0, h0 - 0.3, 6, 1); }
      for (let i = 2; i < 14; i++) { const [q0, h0] = bogen(i), [q1, h1] = bogen(i + 1); g.band(h.s - m, h.s + m, q0, h0, q1, h1, 8, 10); }
    }
    return fertig(g);
  }
  function pflegeStrecke(s, zurueck, vor) {
    const da = new Set();
    let neu = 0, fehlt = false;
    for (let i = Math.max(0, Math.floor((s - zurueck) / STUECK)); i * STUECK < Math.min(strecke.laenge, s + vor); i++) { da.add('g' + i); if (!teile.has('g' + i)) { if (neu++ < 2) teile.set('g' + i, baueGleis(i * STUECK)); else fehlt = true; } }
    strecke.halte.forEach((h, i) => { if (h.s > s - zurueck - 100 && h.s < s + vor) { da.add('h' + i); if (!teile.has('h' + i)) teile.set('h' + i, baueHalt(h, i)); } });
    for (const [k, t] of teile) if (!da.has(k)) { t.weg(); teile.delete(k); }
    return fehlt;
  }

  /* ----- Zug ----- */
  const wagenprogramm = programm(`#version 300 es
    precision highp float; layout(location = 0) in vec3 p; layout(location = 1) in vec3 n; layout(location = 2) in float t;
    uniform mat4 sicht; uniform vec3 mitte, laengs, seite, auf; uniform float krumm; out vec3 weg, normale, lokal; flat out float teil;
    void main() { weg = mitte + laengs * p.x + seite * p.y + auf * (p.z + (p.z > .9 ? krumm * (p.x * p.x / 90. - .5) : 0.)); normale = laengs * n.x + seite * n.y + auf * n.z; lokal = p; teil = t; gl_Position = sicht * vec4(weg, 1); }`, `#version 300 es
    precision highp float; ${GLSL_DUNST} ${GLSL_SCHATTEN} ${LICHT}
    in vec3 weg, normale, lokal; flat in float teil; uniform vec3 auge, wand, streif, sockel, dach; uniform float nase, vorn, finster, krumm, leucht, glanz; out vec4 aus;
    float kante(float a, float x) { float w = fwidth(x) * .7 + .004; return smoothstep(a - w, a + w, x); }
    void main() {
      vec3 n = normalize(normale), b = normalize(weg - auge), f = wand; float glas = 0., glut = 0.;
      if (teil == 1.) f = vec3(.16, .17, .19);
      else if (teil == 2.) f = vec3(.55, .58, .6);
      else if (teil > 2.) { f = teil == 3. ? vec3(.30, .58, .22) : teil == 4. ? vec3(.93, .78, .20) : teil == 5. ? vec3(.68, .15, .10) : teil == 8. ? vec3(.28, .46, .45) : vec3(.95); if (teil == 6.) glas = 1.; if (teil == 7.) glut = 1.; } // Dampflok
      else {
        float x = lokal.x, z = lokal.z, seite = step(.55, abs(lokal.y));
        f = mix(sockel, f, kante(.85, z)); f = mix(f, dach, kante(3.72, z));
        f = mix(f, streif, kante(1.32, z) * (1. - kante(1.62, z)));
        float band = kante(2.12, z) * (1. - kante(3.1, z)) * seite * (1. - kante(nase > 0. ? 5.2 : 12., x)) * kante(-12., x);
        float steg = nase > 0. && x > 3.4 ? 0. : 1. - kante(.92, abs(fract(x / 2.4) - .5) * 2.);
        glas = band * mix(1., steg, .75);
        float tuer = nase > 0. ? abs(x + 11.) : abs(abs(x) - 11.);
        f = mix(f, wand * .82, (1. - kante(.62, tuer)) * seite * kante(.95, z) * (1. - kante(3.3, z)) * (.4 + .6 * kante(.52, tuer)));
        if (nase > 0.) {
          float scheibe = kante(7.4, x) * (1. - kante(10.2, x)) * kante(2.05 + (10.2 - x) * .22, z) * (1. - kante(1.18, abs(lokal.y)));
          glas = max(glas, scheibe);
          float lampe = kante(11.6, x) * kante(.95, z) * (1. - kante(1.3, z)) * kante(.42, abs(lokal.y)) * (1. - kante(.9, abs(lokal.y)));
          glut = lampe; if (krumm > 0.) { f = mix(f, vec3(.36, .24, .10), kante(11.2, x)); glas *= 1. - kante(11.2, x); }
        }
      }
      f = mix(f, vec3(.07, .1, .14), glas);
      vec3 s = reflect(b, n); float rand = pow(1. - max(dot(-b, n), 0.), 4.), schatten = finster > .5 ? 0. : imLicht(weg, n);
      vec3 c = beleuchte(f, n, schatten) * mix(1., .55, finster);
      if (teil == 0.) c = mix(c, himmel(normalize(vec3(s.xy, abs(s.z)))) * mix(1., .2, finster), (.02 + .4 * glas + .28 * glanz + .25 * rand * (1. - .8 * max(n.z, 0.))) * (.45 + .55 * schatten));
      c = mix(c, vec3(.98, .83, .5), glas * step(abs(fract(lokal.x / 2.4) - .5), .4) * step(lokal.x, 5.) * (.12 + .6 * max(finster, leucht)));
      c = mix(c, vorn > 0. ? vec3(1., .98, .88) * 1.2 : vec3(.95, .1, .08), glut);
      aus = vec4(imDunst(c, weg - auge), 1);
    }`);
  const wagen = [wagenform(false), wagenform(true), dampflok()].map(form => { const d = Float32Array.from(form), feld = gl.createVertexArray(); gl.bindVertexArray(feld); puffer(d); felderSetzen([3, 3, 1]); gl.bindVertexArray(null); return { feld, ecken: d.length / 7 }; });
  function zeichneZug(w, s, quer, richtung, laenge = WAGENZAHL) { // s = Zugspitze, richtung -1 = Gegenzug
    const { id, wand, streif, sockel, dach, krumm = 0, leucht = 0, glanz = 0 } = ware(richtung > 0 ? kiosk.zug : 'ice'), dampf = id === 'dampf';
    wagenprogramm.benutze({ wand, streif, sockel, dach, krumm, leucht, glanz });
    for (let i = 0; i < laenge; i++) {
      const m = s - richtung * (i + 0.5) * WAGEN - richtung * 0.3;
      if (m < 14 || m > strecke.laenge - 14) continue;
      const ende = i === laenge - 1 && !dampf, dreh = ende ? -richtung : richtung, ort = t => { const [x, y, z, hx, hy] = an(t); return [x - hy * quer - w.kamera[0], y + hx * quer - w.kamera[1], z * w.hoch - w.bodenhoehe + 0.2]; };
      const a = ort(m + dreh * 9), b = ort(m - dreh * 9), d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l = Math.hypot(...d), x = d.map(v => v / l), e = Math.hypot(x[0], x[1]), y = [-x[1] / e, x[0] / e, 0], z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
      const nase = (i === 0 || ende) && !dampf, f = wagen[dampf && !i ? 2 : +nase];
      wagenprogramm.benutze({ ...w, mitte: a.map((v, j) => (v + b[j]) / 2), laengs: x, seite: y, auf: z, nase: +nase, vorn: ende ? 0 : 1, finster: +tunnelBei(m) });
      gl.bindVertexArray(f.feld); gl.drawArrays(gl.TRIANGLES, 0, f.ecken);
    }
  }

  /* ----- Schatten: das Bild noch einmal aus Sicht der Sonne ----- */
  const SG = klein ? 1024 : 2048;
  textur('schatten');
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SG, SG);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const schattenbild = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, schattenbild);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
  gl.drawBuffers([gl.NONE]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const el = Math.hypot(SONNE[0], SONNE[1]), RE = [-SONNE[1] / el, SONNE[0] / el, 0], HO = [RE[1] * SONNE[2], -RE[0] * SONNE[2], RE[0] * SONNE[1] - RE[1] * SONNE[0]].map(v => -v), leeresBild = { schatten: 11 };
  function schattenmatrix(kamera, bodenhoehe, r, vor) { // Ausschnitt rastet auf Bildpunkte der Schattenkarte ein, sonst flimmern die Ränder
    const p = 2 * r / SG, raste = a => { const w = a[0] * (kamera[0] + vor[0]) + a[1] * (kamera[1] + vor[1]) + a[2] * bodenhoehe, fest = Math.round(w / p) * p; return fest - (a[0] * kamera[0] + a[1] * kamera[1] + a[2] * bodenhoehe); };
    const x = raste(RE), y = raste(HO), T = 4 * r;
    return [RE[0] / r, HO[0] / r, -SONNE[0] / T, 0, RE[1] / r, HO[1] / r, -SONNE[1] / T, 0, RE[2] / r, HO[2] / r, -SONNE[2] / T, 0, -x / r, -y / r, 0, 1];
  }
  textur('leer'); // Ersatz, während die Schattenkarte selbst das Ziel ist
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);

  function male(w, reichweite, zuege) {
    modell.benutze({ ...w, reichweite: reichweite < REICHWEITE ? 0 : REICHWEITE });
    for (const f of gruene) {
      const x = (f.bx) * FELDG - w.kamera[0], y = f.by * FELDG - w.kamera[1], mx = x + FELDG / 2, my = y + FELDG / 2;
      if (Math.hypot(mx, my) > reichweite + 190 || w.vorwaerts && mx * w.vorwaerts[0] + my * w.vorwaerts[1] < -w.abstand * 1.5 - 200) continue;
      modell.benutze({ versatz: [x, y, 0] });
      for (const t of f.gruen.teile) { modell.benutze({ ducken: w.ducken ? t.gipfel : 0 }); gl.bindVertexArray(t.feld); gl.drawArraysInstanced(gl.TRIANGLES, 0, t.ecken, t.anzahl); }
    }
    if (!strecke) return;
    for (const t of teile.values()) if (t.mast) { modell.benutze({ versatz: [t.ox - w.kamera[0], t.oy - w.kamera[1], 0], reichweite: 0, ducken: 0 }); gl.bindVertexArray(t.mast.feld); gl.drawArraysInstanced(gl.TRIANGLES, 0, t.mast.ecken, t.mast.anzahl); }
    bau.benutze(w);
    for (const t of teile.values()) {
      bau.benutze({ versatz: [t.ox - w.kamera[0], t.oy - w.kamera[1], 0] });
      gl.bindVertexArray(t.feld); gl.drawArrays(gl.TRIANGLES, 0, t.flaechen); if (t.linien) gl.drawArrays(gl.LINES, t.flaechen, t.linien);
    }
    for (const z of zuege) zeichneZug(w, ...z);
    if (!w.vorwaerts) return; // Glas wirft keinen Schatten
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const t of teile.values()) if (t.glas) { bau.benutze({ versatz: [t.ox - w.kamera[0], t.oy - w.kamera[1], 0] }); gl.bindVertexArray(t.feld); gl.drawArrays(gl.TRIANGLES, t.flaechen + t.linien, t.glas); }
    gl.disable(gl.BLEND); gl.depthMask(true);
  }
  return {
    nahHoehe, legeStrecke, pflegeStrecke, an, tunnelBei, pflegeFelder, pflegeGruen,
    schatten(werte, r, vor, zuege) {
      const m = schattenmatrix(werte.kamera, werte.bodenhoehe, r, vor);
      gl.bindFramebuffer(gl.FRAMEBUFFER, schattenbild); gl.viewport(0, 0, SG, SG); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
      male({ ...werte, ...leeresBild, sicht: m, schattenAn: 0, vorwaerts: null }, Math.min(r * 1.5, REICHWEITE - 1), zuege);
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return m;
    },
    zeichne(werte, zuege) { male(werte, REICHWEITE, zuege); },
  };
}
