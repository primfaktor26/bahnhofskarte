'use strict';
// Koordinaten: Karteneinheit = 10 m, y nach unten (siehe tools/daten-bauen.mjs).
// Kamera: Kartenpunkt (x, y) in Bildschirmmitte, k = Pixel je Einheit, r = Drehung. In der 3D-Ansicht kommt die Neigung kipp dazu.

const $ = id => document.getElementById(id);
let grund = $('karte');
const oben = $('pins');
let ctx = grund.getContext('2d', { alpha: false });
const pctx = oben.getContext('2d');
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
const zahl = n => n.toLocaleString('de-DE');

const TIEFSEE = '#86c4e9', MEER = '#a9dcf5', KUESTE = '#d6f3fd', SEE = '#bfe7f9', FLUSS = '#6fb4de', TINTE = '#17324f', UMLAND = [226, 225, 215], GEDIMMT = [238, 240, 236], SCHATTEN = [104, 128, 150];
const GRENZE = 'rgba(255,255,255,.7)', SCHIENE = 'rgba(255,226,150,.75)'; // auf dem Satellitenbild
// Farben einer klassischen politischen Europakarte
const FARBEN = [
  [[250, 228, 130], 'RU DE ES IE SI RS XK MC LI VA'],
  [[243, 176, 156], 'FI UA FR DK CZ HR AL FO MT IM'],
  [[193, 217, 155], 'SE GB PL CH PT BG EE CY LU AD GG JE'],
  [[184, 154, 187], 'NO LT BE SK MD IT TR ME'],
  [[237, 230, 197], 'IS BY NL HU GR SM'],
  [[188, 207, 198], 'LV AT RO BA MK'],
];
const rgb = (a, b = a, t = 0) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`;

/* ---------- Kartendaten ---------- */

// Gezeichnet wird nur, was der Ausschnitt braucht: außerhalb und unterhalb von etwa einem Pixel fallen Punkte weg.
// Ein Ausschnitt gilt, bis man ihn verlässt oder deutlich weiter hinein- oder herauszoomt.
let blick = { x0: 0, y0: 0, x1: 0, y1: 0, k: 1 };
const ALLES = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9, k: 1e9 };

function geometrie(listen, zu, mal = 1) {
  const linien = listen.map(l => {
    const p = new Int32Array(l.length);
    let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < l.length; i += 2) {
      p[i] = x += l[i] * mal; p[i + 1] = y += l[i + 1] * mal;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { p, x0, y0, x1, y1 };
  });
  return { linien, zu, pfad: null, fuer: null, rund: false };
}
let sicht = blick, bauzeit = 0; // Bildausschnitt; Millisekunden, die in diesem Bild schon für neue Pfade draufgingen
function pfad(g, b = blick) {
  if (g.fuer === b) return g.pfad;
  // Deckt der alte Pfad das Bild noch ab, kommt der neue erst in einem der nächsten Bilder: Alle auf einmal ließen das Zoomen stocken.
  const alt = g.fuer;
  if (bauzeit > 4 && alt && alt.x0 <= sicht.x0 && alt.y0 <= sicht.y0 && alt.x1 >= sicht.x1 && alt.y1 >= sicht.y1) { neuZeichnen = true; return g.pfad; }
  const start = performance.now();
  const path = new Path2D(), fein = 0.7 / b.k, grob = fein * 24;
  for (const { p, x0, y0, x1, y1 } of g.linien) {
    if (x1 < b.x0 || x0 > b.x1 || y1 < b.y0 || y0 > b.y1 || g.zu && x1 - x0 < fein && y1 - y0 < fein) continue;
    let x = p[0], y = p[1];
    path.moveTo(x, y);
    for (let i = 2, n = p.length - 2; i <= n; i += 2) {
      const X = p[i], Y = p[i + 1], weit = Math.abs(X - x) + Math.abs(Y - y);
      if (i < n && weit < (X > b.x0 && X < b.x1 && Y > b.y0 && Y < b.y1 ? fein : grob)) continue;
      if (g.rund && i < n) path.quadraticCurveTo(x, y, (x + X) / 2, (y + Y) / 2); else path.lineTo(X, Y);
      x = X; y = Y;
    }
    if (g.zu) path.lineTo(p[0], p[1]); // nicht closePath: Das misst jedes Mal die ganze bisherige Form aus, bei Tausenden Inseln stockt das Bild
  }
  g.pfad = path; g.fuer = b;
  bauzeit += performance.now() - start;
  return path;
}
function messeSicht() { // in 3D nicht bis zum Horizont, sonst gehörte halb Europa mit allen Bahnhöfen dazu
  const ecken = [[0, 0], [W, 0], [0, H], [W, H]].map(e => aufKarte(...e, 1.6)), xs = ecken.map(e => e[0]), ys = ecken.map(e => e[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  sicht = { x0, y0, x1, y1 };
}
function pruefeBlick() {
  messeSicht();
  const { x0, y0, x1, y1 } = sicht;
  bauzeit = 0;
  if (x0 >= blick.x0 && x1 <= blick.x1 && y0 >= blick.y0 && y1 <= blick.y1 && kam.k < blick.k * 1.5 && kam.k > blick.k / 1.7) return;
  const rx = (x1 - x0) * 0.4, ry = (y1 - y0) * 0.4;
  blick = { x0: x0 - rx, y0: y0 - ry, x1: x1 + rx, y1: y1 + ry, k: kam.k * 1.2 };
}

const laender = EUROPA.laender.map(l => ({ ...l, geo: geometrie(l.form, true), ganz: pfad(geometrie(l.form, true), ALLES), farbe: FARBEN.find(f => f[1].includes(l.id))[0], hub: 0, vHub: 0, hell: 0 }));
for (const l of laender) l.umfang = l.geo.linien.reduce((u, f) => [Math.min(u[0], f.x0), Math.min(u[1], f.y0), Math.max(u[2], f.x1), Math.max(u[3], f.y1)], [1e9, 1e9, -1e9, -1e9]);
// Platz für den Landesnamen: das größte Rechteck von der Form eines Schriftzugs, das in die größte Fläche des Landes passt -> Mitte und Breite
function namensplatz(l) {
  if (!l.geo.linien.length) return [...l.mitte, 0]; // Vatikan: zu klein für einen Umriss
  const groesse = f => (f.x1 - f.x0) * (f.y1 - f.y0), { p, x0, x1, y0, y1 } = l.geo.linien.reduce((a, b) => groesse(b) > groesse(a) ? b : a), N = 48, hoch = (y1 - y0) / N, form = 0.62 * l.name.length;
  const zeilen = Array.from({ length: N }, (_, j) => { // Stücke des Landes auf jeder Höhe
    const y = y0 + (j + 0.5) * hoch, x = [];
    for (let i = 0, n = p.length; i < n; i += 2) { const a = p[i + 1], X = p[(i + 2) % n], b = p[(i + 3) % n]; if (a > y !== b > y) x.push(p[i] + (X - p[i]) * (y - a) / (b - a)); }
    x.sort((a, b) => a - b);
    return Array.from({ length: x.length >> 1 }, (_, i) => [x[2 * i], x[2 * i + 1]]);
  });
  let best = [...l.mitte, 0], punkte = 0;
  zeilen.forEach((stuecke, j) => stuecke.forEach(([a, b]) => {
    for (let r = 0; ; r++) { // nach oben und unten wachsen, solange das Stück durchgeht
      for (const z of [zeilen[j - r], zeilen[j + r]]) { const s = z?.find(s => s[0] < b && s[1] > a); if (!s) return; a = Math.max(a, s[0]); b = Math.min(b, s[1]); }
      const breite = Math.min(b - a, (2 * r + 1) * hoch * form), wert = breite - 0.15 * Math.abs((a + b) / 2 - (x0 + x1) / 2) - 0.15 * Math.abs(y0 + (j + 0.5) * hoch - (y0 + y1) / 2); // im Zweifel nah an der Mitte
      if (wert > punkte) { punkte = wert; best = [(a + b) / 2, y0 + (j + 0.5) * hoch, b - a]; }
    }
  }));
  return best;
}
for (const l of laender) l.platz = namensplatz(l);
const landVon = Object.fromEntries(laender.map(l => [l.id, l]));
const umland = geometrie(EUROPA.umland, true), seen = geometrie(EUROPA.seen, true);
// Das Meer, einmal grob vorgezeichnet (1 Bildpunkt = 8 km) und dann nur noch vergrößert: die Tiefen aus data/relief.js, bis dahin ein einfacher Verlauf; zur Küste hin heller
const MEERBOX = [-840000, -408000, 1696000, 912000]; // x, y, Breite, Höhe
const LANDFORM = [pfad(geometrie(EUROPA.umland, true), ALLES), ...laender.map(l => l.ganz)];
const baueMeer = tiefen => vorlage(2120, k => {
  k.fillStyle = TIEFSEE; k.fillRect(0, 0, 2120, 1140);
  if (tiefen) k.drawImage(tiefen, 0, 0);
  k.setTransform(1 / 800, 0, 0, 1 / 800, -MEERBOX[0] / 800, -MEERBOX[1] / 800);
  for (const [weich, farbe] of [...tiefen ? [] : [[170, MEER], [44, KUESTE]], [9, KUESTE], [0, SEE]]) { // zuletzt das Land: Es scheint in 3D durch die Seen
    k.shadowBlur = weich; k.fillStyle = k.shadowColor = farbe;
    for (const p of LANDFORM) k.fill(p, 'evenodd');
  }
}, 1140);
let meerbild = baueMeer();
// Name, x, y, Schriftgröße in Karteneinheiten
const MEERE = [['Atlantischer Ozean', -197800, 13200, 11000], ['Europäisches Nordmeer', -36200, -175200, 9000], ['Nordsee', -42200, -53200, 8000], ['Ostsee', 52200, -41400, 5600], ['Mittelmeer', 75500, 185400, 9000], ['Schwarzes Meer', 195600, 64000, 7000], ['Adria', 53900, 103700, 4200], ['Golf\u00a0von Biskaya', -113100, 61100, 5600], ['Barentssee', 96400, -237100, 8000], ['Kaspisches Meer', 321600, 20700, 7000]];

// Licht und Schatten der Berge (tools/relief-bauen.mjs). Ohne die Dateien bleibt die Karte flach.
let relief = null;        // ganz Europa: [Bild, x, y, Breite, Höhe]
const feines = new Map(); // die feine Zeichnung für die Nähe, Felder von 256 km: 'x_y' -> dasselbe und die Zeiten, seit wann es da ist und wann es zuletzt gebraucht wurde; null, solange es lädt
let feineFelder = new Set(), feinStand = 0; // welche es gibt; zählt hoch, wenn alle bestellten Felder da sind
const FEIN = 25600;
// graues Bild -> warmes Licht und blauer Schatten zum Darüberlegen; Mittelgrau wird durchsichtig. Je Grauwert die fertige Farbe (Deckkraft, Blau, Grün, Rot):
const LICHTFARBEN = Uint32Array.from({ length: 256 }, (_, grau) => Math.max(0, Math.abs(grau - 128) - 2) * 2 * 2 ** 24 + (grau > 128 ? 0xe8fcff : 0x542622));
async function lichtbild(quelle) {
  const b = new Image();
  b.src = quelle; await b.decode();
  const k = Object.assign(document.createElement('canvas'), { width: b.width, height: b.height }).getContext('2d', { willReadFrequently: true }); // sonst wartet jedes Auslesen auf die Grafikkarte: beim Umschalten sekundenlang
  k.drawImage(b, 0, 0);
  const d = k.getImageData(0, 0, b.width, b.height), p = new Uint32Array(d.data.buffer);
  for (let i = 0; i < p.length; i++) p[i] = LICHTFARBEN[p[i] & 255];
  return createImageBitmap(d);
}
async function reliefGeladen(rahmen, licht, meer, felder) { // wird von data/relief.js aufgerufen
  const b = new Image();
  b.src = meer; await b.decode();
  meerbild = baueMeer(b);
  relief = [await lichtbild(licht), ...rahmen]; feineFelder = new Set(felder);
  neuZeichnen = true; wecke();
}
async function feinesRelief(name, licht) { // wird von data/relief/*.js aufgerufen
  const [x, y] = name.split('_');
  const bild = await lichtbild(licht), jetzt = performance.now();
  feines.set(name, [bild, x * FEIN, y * FEIN, FEIN, FEIN, jetzt, jetzt]);
  feinesFertig();
}
function feinesFertig() { // 3D malt den Boden erst neu, wenn nichts mehr unterwegs ist, nicht für jedes Feld einzeln
  if (![...feines.values()].includes(null)) feinStand++;
  neuZeichnen = true; wecke();
}
const feinAb = k => klemme((k - 0.006) / 0.004, 0, 1); // k = Bildpunkte je Einheit: von weitem wären es nur Krümel
function ladeFeines(b) { // was der Ausschnitt b braucht
  const jetzt = performance.now();
  for (let x = Math.floor(b.x0 / FEIN); x * FEIN < b.x1; x++) for (let y = Math.floor(b.y0 / FEIN); y * FEIN < b.y1; y++) {
    const name = `${x}_${y}`;
    if (feines.get(name)) feines.get(name)[6] = jetzt;
    if (!feineFelder.has(name) || feines.has(name)) continue;
    feines.set(name, null);
    ladeSkript(`data/relief/${name}.js`).catch(() => { feines.set(name, undefined); feinesFertig(); setTimeout(() => feines.delete(name), 10000); }); // später noch einmal versuchen
  }
  // Je Feld 1 MB. Nur wegwerfen, was länger niemand wollte: Ein großer Bildschirm braucht mehr als 80, und der 3D-Boden fragt nach einem anderen Ausschnitt als die Karte. Sonst laden sie sich ewig gegenseitig neu.
  if (feines.size > 80) for (const [n, f] of feines) if (f && jetzt - f[6] > 3000) feines.delete(n);
}
function schattiereFein(c, b, staerke) { // c rechnet gerade in Karteneinheiten
  if (staerke > 0) for (const f of feines.values()) if (f && f[1] < b.x1 && f[1] + FEIN > b.x0 && f[2] < b.y1 && f[2] + FEIN > b.y0) {
    const da = c === ctx ? Math.min(1, (performance.now() - f[5]) / 400) : 1; // weich einblenden
    if (da < 1) neuZeichnen = true;
    c.globalAlpha = staerke * da; c.drawImage(...f.slice(0, 5));
  }
  c.globalAlpha = 1;
}
function schattiere() {
  if (!relief) return;
  const k = kam.k;
  ctx.globalAlpha = klemme(1.1 - k * 11, 0, 0.9); // aus der Nähe wären es nur noch Flecken
  if (ctx.globalAlpha) ctx.drawImage(...relief);
  schattiereFein(ctx, sicht, feinAb(k * dpr) * klemme(1 - k * 5, 0, 0.8));
}

let fluesse = []; // drei Stärken, die großen zuerst
function fluesseGeladen(staerken) { fluesse = staerken.map(l => ({ ...geometrie(l, false, 5), rund: true })); neuZeichnen = true; wecke(); } // wird von data/fluesse.js aufgerufen
function zeichneFluesse(c, k, b) { // k = Bildpunkte je Einheit, b = Ausschnitt wie bei pfad
  const nah = Math.max(0, Math.log2(k / 0.002));
  c.strokeStyle = FLUSS; c.lineJoin = c.lineCap = 'round';
  fluesse.forEach((g, i) => { if (i && nah < i * 0.7) return; c.lineWidth = ([0.9, 0.6, 0.35][i] + [0.72, 0.52, 0.34][i] * nah) / k; c.stroke(pfad(g, b)); });
  c.lineCap = 'butt';
}
function zeichneSeen() {
  ctx.fillStyle = SEE; ctx.fill(pfad(seen), 'evenodd');
  ctx.strokeStyle = FLUSS; ctx.lineWidth = klemme(kam.k * 60, 0.3, 1.2) / kam.k; ctx.stroke(pfad(seen));
}

const geladen = {}; // je Land: Stationen, Schienen, feiner Umriss
function landGeladen(id, d) { // wird von data/<Land>.js aufgerufen
  // Typischer Abstand zum nächsten Nachbarn (Stichprobe): danach richtet sich die Größe der Punkte.
  const X = Float64Array.from(d.s, s => s[2]), Y = Float64Array.from(d.s, s => s[3]), probe = []; // zehnmal so schnell wie der Weg über d.s: Neue Länder kommen mitten in der Bewegung dazu
  for (let i = 0; i < X.length; i += Math.ceil(X.length / 100)) {
    let nah = 1e18;
    for (let j = 0; j < X.length; j++) { const q = (X[i] - X[j]) ** 2 + (Y[i] - Y[j]) ** 2; if (q < nah && i !== j) nah = q; }
    probe.push(Math.sqrt(nah));
  }
  probe.sort((a, b) => a - b);
  geladen[id] = { s: d.s, abstand: probe[probe.length >> 1] ?? 1e9, schienen: geometrie(d.r), form: geometrie(d.form, true), alpha: 0 };
  if (id === offen) zeigeStand();
  if (offen) wecke();
}
const bestellt = new Set();
const FASSUNG = document.currentScript.src.match(/\?.*/)?.[0] ?? ''; // hängt tools/veroeffentlichen.mjs an, damit kein Browser alte und neue Dateien mischt
const ladeSkript = src => new Promise((gut, schlecht) => {
  const s = document.createElement('script');
  s.src = src + FASSUNG; s.onload = gut;
  s.onerror = () => { s.remove(); schlecht(new Error(src + ' fehlt')); };
  document.head.append(s);
});
function lade(id) {
  if (geladen[id] || bestellt.has(id)) return;
  bestellt.add(id);
  ladeSkript(`data/${id}.js`).catch(() => { setTimeout(() => bestellt.delete(id), 3000); if (offen === id) $('stand').textContent = 'Die Bahnhöfe konnten nicht geladen werden. Der Ordner „data“ muss neben index.html liegen.'; });
}

/* ---------- Kamera ---------- */

let W = 0, H = 0, dpr = 1, kopf = 88; // kopf: Höhe der Schilder oben, auf dem Handy je nach Textlänge verschieden
let offen = null; // Kürzel des geöffneten Landes
let wandert = false; // weiter hineingezoomt oder über eine Grenze gezogen: Auch die Nachbarländer zeigen ihre Bahnhöfe
let einzeln = 1;     // 1 = das offene Land liegt erhaben da, 0 = alle Länder gleich (beim Wandern)
let fokus = 0;    // 0 = Europa, 1 = Land geöffnet
const kam = { x: 0, y: 0, k: 0.002, r: 0 };
let flug = null, zoomZiel = null, schwung = null;
let anker = [0, 0], drehTempo = 0; // Bildschirmpunkt, um den gezoomt und gedreht wird
let mitteZaehlt = false; // geschoben oder hineingezoomt: Das Land in der Bildmitte wird geöffnet; beim Herauszoomen bleibt das offene, sonst spränge die Karte
let nahtlos = false; // Land per Mausrad oder Finger gewechselt: Die Kamera läuft weiter, statt neu loszufliegen

// 3D: Die Kamera schwebt im Abstand brennweite/k vor der Bildmitte und ist um kipp geneigt. Bei kipp = 0 kommt genau das 2D-Bild heraus.
let raum = null;     // Landschaft aus raum.js, solange die 3D-Ansicht zu sehen ist
let satellit = null; // Satellitenbild aus satellit.js, solange es eingeschaltet ist
let fahrt = null;    // laufende Zugfahrt aus fahrt.js
let kipp = 0, boden = 0; // Neigung der Kamera, Geländehöhe in der Bildmitte
let neigung = 0.9, gier = 0; // Neigung und Drehung, die man selbst eingestellt hat
const brennweite = () => 1.2 * H;

const aufSchirm = (x, y, z) => { // in 3D zusätzlich: wie viel größer als in der Bildmitte
  const c = Math.cos(kam.r), s = Math.sin(kam.r), dx = x - kam.x, dy = y - kam.y, u = c * dx - s * dy, v = s * dx + c * dy;
  if (!raum) return [W / 2 + kam.k * u, H / 2 + kam.k * v];
  const F = brennweite(), S = Math.sin(kipp), C = Math.cos(kipp), h = (z ?? raum.hoehe(x, y)) - boden, tiefe = F / kam.k - v * S - h * C;
  if (tiefe < 0.03 * F / kam.k) return [-1e5, -1e5, 0]; // hinter der Kamera
  const f = F / tiefe;
  return [W / 2 + f * u, H / 2 + f * (v * C - h * S), f / kam.k];
};
const aufKarte = (px, py, weit = 5) => { // in 3D auf der Ebene durch die Bildmitte, am Horizont begrenzt
  const c = Math.cos(kam.r), s = Math.sin(kam.r);
  let dx = (px - W / 2) / kam.k, dy = (py - H / 2) / kam.k;
  if (raum) {
    const b = (py - H / 2) / brennweite(), n = Math.cos(kipp) + b * Math.sin(kipp), D = brennweite() / kam.k;
    dy = n > 0 ? Math.max(b * D / n, -weit * D) : -weit * D;
    dx *= 1 - dy / D * Math.sin(kipp);
  }
  return [kam.x + c * dx + s * dy, kam.y - s * dx + c * dy];
};
const matrix = () => {
  const c = Math.cos(kam.r) * kam.k * dpr, s = Math.sin(kam.r) * kam.k * dpr;
  return [c, s, -s, c, W / 2 * dpr - c * kam.x + s * kam.y, H / 2 * dpr - s * kam.x - c * kam.y];
};

const EUROPABOX = [-240000, -222000, 235000, 205000];
const GANZ = laender.reduce((g, { box: b }) => [Math.min(g[0], b[0]), Math.min(g[1], b[1]), Math.max(g[2], b[2]), Math.max(g[3], b[3])], EUROPABOX);
const HOCHKANT = [-178000, -222000, 158000, 205000]; // Handy: Portugal bis Ukraine füllt die Breite
function ansicht(id) { // Kamera, bei der Europa bzw. das ganze Land ins Bild passt
  const l = landVon[id], r = l ? l.dreh : 0, c = Math.cos(r), s = Math.sin(r), b = l ? l.box : H > W ? HOCHKANT : EUROPABOX;
  let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
  const nimm = (x, y) => { const X = c * x - s * y, Y = s * x + c * y; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); };
  if (l) for (const f of l.form) {
    let x = 0, y = 0;
    for (let i = 0; i < f.length; i += 2) { x += f[i]; y += f[i + 1]; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) nimm(x, y); }
  } else { nimm(b[0], b[1]); nimm(b[2], b[3]); }
  const schmal = W <= 760, randX = schmal ? 20 : 60, randO = schmal ? kopf + 117 : l ? 40 : 16, randU = l ? 50 : 16;
  const k = Math.min((W - 2 * randX) / (x1 - x0), (H - randO - randU) / (y1 - y0));
  const X = (x0 + x1) / 2, Y = (y0 + y1) / 2 - (randO - randU) / 2 / k;
  return { x: c * X + s * Y, y: -s * X + c * Y, k, r };
}
const grenzen = () => { const k = ansicht(null).k; return [k * 0.85, Math.max(kam.k, offen ? Math.max(raum ? 2 : 0.4, ansicht(offen).k * 2) : k * 7)]; };

function fliege(ziel, dauer = 1.15) {
  zoomZiel = schwung = null; mitteZaehlt = false;
  flug = { von: { ...kam }, ziel: { ...kam, ...ziel }, t: 0, dauer: ruhig.matches ? 0.001 : dauer };
  wecke();
}
function ruecke(dx, dy) { // Bildmitte verschieben, sie bleibt in Europa
  const b = offen ? GANZ : EUROPABOX;
  // Steht die Mitte schon außerhalb, darf sie nur nicht weiter hinaus.
  kam.x = klemme(kam.x + dx, Math.min(b[0], kam.x), Math.max(b[2], kam.x));
  kam.y = klemme(kam.y + dy, Math.min(b[1], kam.y), Math.max(b[3], kam.y));
}
function schiebe(dx, dy, px = W / 2, py = H / 2) { // der Kartenpunkt, der bei (px - dx, py - dy) lag, kommt nach (px, py)
  mitteZaehlt = true;
  const [x, y] = aufKarte(px - dx, py - dy), [nx, ny] = aufKarte(px, py);
  ruecke(x - nx, y - ny);
}
function zoomeAuf(k, px, py, r = kam.r) { // der Kartenpunkt unter (px, py) bleibt stehen
  const weit = 0.7; // in 3D nahe am Horizont ein näherer Punkt, sonst rutscht beim Zoomen halb Europa durchs Bild
  const [x, y] = aufKarte(px, py, weit);
  kam.k = k; kam.r = r; anker = [px, py];
  const [nx, ny] = aufKarte(px, py, weit);
  ruecke(x - nx, y - ny);
}
// Weit genug hineingezoomt öffnet das Land unter dem Zeiger, weit genug heraus führt zurück nach Europa: beides bei 60 %
// der Größe, in der das Land ins Bild passt. Dazu Grenzen, damit Russland nicht sofort und Luxemburg nicht nie aufgeht.
function pruefeStufe(hinein, px, py) {
  if (flug) return;
  const k = ansicht(null).k;
  if (offen) { if (!hinein && kam.k < Math.max(Math.min(ansicht(offen).k * 0.6, wandert ? NACHBARN_AB : 1), k)) { nahtlos = true; location.hash = ''; } return; }
  const id = hinein && kam.k > k * 1.6 && landBei(px, py);
  if (id && kam.k > klemme(ansicht(id).k * 0.6, k * 1.6, k * 3)) { nahtlos = true; location.hash = id; }
}
// Beim Wandern zählt das Land in der Bildmitte als geöffnet. Kroatiens Mitte liegt in Bosnien: Wer nur Kroatien ansieht, bleibt
// deshalb dort, bis die Mitte den ganzen Umkreis des Landes verlässt.
const NACHBARN_AB = 0.014; // Pixel je Einheit; weiter draußen wären es zu viele Bahnhöfe auf einmal
function pruefeMitte() {
  if (kam.k > ansicht(offen).k * 1.4) wandert = true;
  if (!mitteZaehlt && !fahrt) return;
  const b = landVon[offen].box;
  if (!wandert && kam.x > b[0] && kam.x < b[2] && kam.y > b[1] && kam.y < b[3]) return;
  const id = landBei(W / 2, H / 2);
  if (id && id !== offen) { nahtlos = wandert = true; location.replace('#' + id); } // replace: „Zurück“ im Browser führt nicht durch jedes gestreifte Land
}
const S52 = Math.sin(52 * Math.PI / 180), C52 = Math.cos(52 * Math.PI / 180);
function aufErde(x, y) { // Projektion aus tools/daten-bauen.mjs umgekehrt: [Breite, Länge] im Bogenmaß
  const r = Math.hypot(x, y) || 1, c = 2 * Math.asin(Math.min(1, r / 2 / 637100)), s = Math.sin(c), l = Math.atan2(x * s, r * C52 * Math.cos(c) + y * S52 * s) + Math.PI / 18;
  return [Math.asin(Math.cos(c) * S52 - y * s * C52 / r), l > Math.PI ? l - 2 * Math.PI : l];
}
function nordenBei(x, y) { // Drehung, bei der an diesem Ort Norden oben ist: ein Stück nach Norden gehen
  const [breite, l] = aufErde(x, y), laenge = l - Math.PI / 18, S = S52, C = C52;
  const punkt = b => { const k = 1 / Math.sqrt(1 + S * Math.sin(b) + C * Math.cos(b) * Math.cos(laenge)); return [k * Math.cos(b) * Math.sin(laenge), k * (C * Math.sin(b) - S * Math.cos(b) * Math.cos(laenge))]; };
  const [x0, y0] = punkt(breite), [x1, y1] = punkt(breite + 1e-4);
  return -Math.atan2(x1 - x0, y1 - y0);
}
function zoome(faktor, px = W / 2, py = H / 2) {
  if (fahrt) { fahrt.naeher(faktor); return; }
  if (flug) return;
  const [min, max] = grenzen(), hinein = faktor > 1, alt = zoomZiel;
  zoomZiel = { k: klemme((alt?.hinein === hinein ? alt.k : kam.k) * faktor, min, max), hinein, tempo: alt?.tempo ?? 0 };
  anker = [px, py];
  mitteZaehlt = hinein;
  schwung = null;
  wecke();
}

/* ---------- Pins ---------- */

const SPEICHER = 'bahnhofskarte.pins'; // { Stationskennung: [Land, Name, x, y, Datum, Sterne] }
let pins = [];
const entfernt = new Map(); // Datum und Sterne entfernter Pins, falls das Entfernen ein Versehen war

function neuerPin(id, [land, name, x, y, datum = '', sterne = 0], flugzeit) { // ältere Pins haben weder Datum noch Sterne
  // Jeder Pin schwingt etwas anders, sonst wackeln alle im Gleichschritt.
  const eigen = 0.85 + (Number(id.slice(1)) % 97) / 97 * 0.35;
  return { id, land, name, x, y, datum, sterne, eigen, a: 0, va: 0, l: 0, vl: 0, t: flugzeit, weg: false, px: null, py: null, f: 1 };
}
function lesePins() {
  let text = null;
  try {
    text = localStorage.getItem(SPEICHER);
    pins = Object.entries(JSON.parse(text) ?? {}).map(([id, d]) => neuerPin(id, d, 1));
  } catch {
    // Unlesbaren Stand aufheben statt überschreiben.
    try { if (text) localStorage.setItem(SPEICHER + '.defekt', text); } catch { /* Speicher gesperrt, speicherePins meldet es */ }
    pins = [];
  }
}
const pinDaten = () => JSON.stringify(Object.fromEntries(pins.filter(p => !p.weg).map(p => [p.id, [p.land, p.name, p.x, p.y, p.datum, p.sterne]])));
function speicherePins() {
  try {
    localStorage.setItem(SPEICHER, pinDaten());
    return true;
  } catch { return false; }
}
const pinVon = id => pins.find(p => p.id === id && !p.weg);

function setzePin(s) {
  pins = pins.filter(p => p.id !== s[0]);
  const land = Object.keys(geladen).find(id => geladen[id].s.some(t => t[0] === s[0])) ?? offen;
  pins.push(neuerPin(s[0], [land, s[1], s[2], s[3], ...entfernt.get(s[0]) ?? []], ruhig.matches ? 1 : 0));
  nachAenderung();
}
function entfernePin(id) {
  const p = pinVon(id);
  entfernt.set(id, [p.datum, p.sterne]);
  p.weg = true;
  p.t = Math.min(p.t, 1);
  if (ruhig.matches) pins = pins.filter(q => q !== p);
  nachAenderung();
}
const NICHT_GESPEICHERT = 'Achtung: Der Browser erlaubt kein Speichern. Die Änderung geht beim Schließen verloren.';
function nachAenderung() {
  const ok = speicherePins();
  zeigeStand();
  zeigeTafel();
  if (!ok) $('tafelText').textContent = NICHT_GESPEICHERT;
  pruefeMeilenstein();
  wecke();
  return ok;
}
function stupse(p, kraft) { if (!ruhig.matches) p.va += kraft; }

const FLUGZEIT = 0.75, PINHOEHE = 40;
const pinGroesse = p => (0.55 + 0.45 * fokus) * klemme(p.f, 0.3, 2.2);
const hubFaktor = l => { // kleine Länder wachsen stärker, damit man sie überhaupt sieht
  const px = Math.max(l.box[2] - l.box[0], l.box[3] - l.box[1]) * kam.k;
  return 1 + l.hub * klemme(56 / px - 1, 0.13, 30);
};
function pinFuss(p) {
  const l = landVon[p.land];
  if (raum) return aufSchirm(p.x, p.y, raum.hoehe(p.x, p.y) + (l ? raum.hebung(l) : 0));
  if (!l || l.hub < 0.001) return aufSchirm(p.x, p.y);
  const f = hubFaktor(l);
  return aufSchirm(l.mitte[0] + (p.x - l.mitte[0]) * f, l.mitte[1] + (p.y - l.mitte[1]) * f);
}
const wellen = [];

function bewegePins(dt) { // Feder je Pin; angetrieben davon, wie schnell sich die Karte unter ihm bewegt
  let wach = false;
  for (const p of pins) {
    const [x, y, f = 1] = pinFuss(p);
    const vx = p.px === null || flug ? 0 : (x - p.px) / dt, vy = p.px === null || flug ? 0 : (y - p.py) / dt;
    p.px = x; p.py = y; p.f = f;
    if (p.weg || p.t < 1) {
      p.t += (p.weg ? -1.7 : 1) * dt / FLUGZEIT;
      wach = true;
      if (!p.weg && p.t >= 1) landung(p);
      continue;
    }
    if (ruhig.matches) continue;
    const zielA = -0.95 * Math.tanh(vx / 700), zielL = 0.3 * Math.tanh(vy / 1200);
    for (let i = 0; i < 2; i++) {
      const h = dt / 2;
      p.va += (-210 * p.eigen * (p.a - zielA) - 3.6 * p.va) * h; p.a += p.va * h;
      p.vl += (-420 * p.eigen * (p.l - zielL) - 9 * p.vl) * h; p.l += p.vl * h;
    }
    p.a = klemme(p.a, -1.3, 1.3); p.l = klemme(p.l, -0.45, 0.45);
    if (Math.abs(p.a) + Math.abs(p.l) + Math.abs(p.va) / 20 + Math.abs(p.vl) / 20 > 0.003) wach = true;
    else p.a = p.va = p.l = p.vl = 0;
  }
  pins = pins.filter(p => !p.weg || p.t > 0);
  return wach;
}
function landung(p) {
  p.t = 1; p.a = 0.62; p.va = -7; p.vl = -9;
  wellen.push({ x: p.x, y: p.y, t: 0, farbe: p.sterne === 5 ? '255,210,62' : '226,35,26' });
  feierePin(p);
  for (const q of pins) { // der Einschlag lässt Nachbarn mitzittern
    const d = Math.hypot(q.px - p.px, q.py - p.py);
    if (q !== p && q.px !== null && d < 170) stupse(q, (q.px < p.px ? -1 : 1) * 9 * (1 - d / 170));
  }
}

// Pinköpfe, Strahlenkranz und Meer einmal vorzeichnen
function vorlage(breite, male, hoehe = breite) {
  const c = document.createElement('canvas');
  c.width = breite; c.height = hoehe;
  male(c.getContext('2d'));
  return c;
}
const kugel = (...toene) => vorlage(80, k => {
  const g = k.createRadialGradient(28, 24, 2, 40, 40, 39);
  [0, 0.28, 0.7, 1].forEach((s, i) => g.addColorStop(s, toene[i]));
  k.fillStyle = g; k.beginPath(); k.arc(40, 40, 38, 0, 7); k.fill();
  k.fillStyle = '#ffffffd0'; k.beginPath(); k.ellipse(27, 22, 9, 6, -0.6, 0, 7); k.fill();
});
const ROT = kugel('#ff8a7a', '#f0352a', '#d8160f', '#8f0b0a'), GOLD = kugel('#fff8d0', '#ffd23e', '#e8a40c', '#8a5600');
const HAUFEN = vorlage(96, k => { // für 1 Stern
  k.font = '72px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('💩', 48, 52);
});
const strahlen = vorlage(240, k => {
  const verlauf = (...stufen) => { const g = k.createRadialGradient(120, 120, 0, 120, 120, 120); stufen.forEach(([s, f]) => g.addColorStop(s, f)); return g; };
  k.fillStyle = verlauf([0, '#ffe05cff'], [0.32, '#ffbe1ee0'], [0.8, '#ffa60000']); k.fillRect(0, 0, 240, 240);
  k.fillStyle = verlauf([0, '#fff6c8ff'], [0.55, '#fff2b0d0'], [1, '#ffd64000']);
  for (let i = 0; i < 12; i++) { const w = i * Math.PI / 6, b = i % 2 ? 0.07 : 0.12; k.beginPath(); k.moveTo(120, 120); k.arc(120, 120, i % 2 ? 90 : 120, w - b, w + b); k.fill(); }
});
let uhr = 0; // Sekunden, treibt das Funkeln; steht still, wenn Animationen aus sind
const funkelt = () => !ruhig.matches && pins.some(p => p.sterne === 5 && p.px > -60 && p.px < W + 60 && p.py > -40 && p.py < H + 90);

function zeichneSchein(x, y, r, a, eigen) { // Strahlenkranz hinter dem Kopf
  const s = r * 3.5 * (1 + 0.09 * Math.sin(uhr * 2.6 * eigen));
  pctx.save(); pctx.translate(x, y); pctx.rotate(a + uhr * 0.35);
  pctx.drawImage(strahlen, -s, -s, 2 * s, 2 * s);
  pctx.restore();
}
function zeichneHeiligenschein(x, y, r, a, eigen) { // schwebender Ring, umlaufender Glanz und Lichtblitz auf dem Kopf
  const ring = (von, bis, farbe, dick) => { pctx.strokeStyle = farbe; pctx.lineWidth = dick * r; pctx.beginPath(); pctx.ellipse(0, -1.55 * r, 1.15 * r, 0.4 * r, 0, von, bis); pctx.stroke(); };
  pctx.save(); pctx.translate(x, y); pctx.rotate(a * 1.25);
  ring(0, 7, '#8a5600', 0.42); ring(0, 7, '#ffd23e', 0.26);
  ring(uhr * 2.4, uhr * 2.4 + 1.1, '#fffbe6', 0.26);
  const f = r * 1.1 * Math.max(0, Math.sin(uhr * 1.9 * eigen)) ** 10;
  pctx.fillStyle = '#fff'; pctx.beginPath();
  for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4, d = i % 2 ? f * 0.16 : f; pctx.lineTo(-0.35 * r + d * Math.cos(w), -0.4 * r + d * Math.sin(w)); }
  pctx.fill();
  pctx.restore();
}

const kopfVon = p => { const h = PINHOEHE * pinGroesse(p) * (1 + p.l); return [p.px + Math.sin(p.a) * h, p.py - Math.cos(p.a) * h]; };

function zeichnePin(p) {
  let x = p.px, y = p.py, g = pinGroesse(p), a = p.a, deckung = 1;
  if (p.t < 1) { // Anflug von rechts oben, die Spitze voran; beim Entfernen rückwärts
    const rest = 1 - Math.max(0, p.t) ** 1.7, dx = Math.min(W * 0.45, 520) * rest, dy = -Math.max(280, p.py + 60) * rest ** 0.85;
    x += dx; y += dy; g *= 1 + 0.9 * rest; a = 0.62;
    deckung = p.weg ? klemme(p.t * 1.6, 0, 1) : 1;
    if (!p.weg) {
      const v = pctx.createLinearGradient(x, y, x + 95, y - 135);
      v.addColorStop(0, '#ffffffb0'); v.addColorStop(1, '#ffffff00');
      pctx.strokeStyle = v; pctx.lineWidth = 5 * g; pctx.lineCap = 'round';
      pctx.beginPath(); pctx.moveTo(x + 26 * g, y - 36 * g); pctx.lineTo(x + 95 * g, y - 135 * g); pctx.stroke();
    }
  }
  if (x < -80 || x > W + 80 || y < -40 || y > H + 90) return;
  const h = PINHOEHE * g * (1 + p.l), kx = Math.sin(a) * h, ky = -Math.cos(a) * h, r = 10 * g;
  pctx.globalAlpha = deckung;
  pctx.lineCap = 'round';
  // Schatten auf der Karte
  pctx.strokeStyle = pctx.fillStyle = '#04202a55';
  pctx.lineWidth = 2.4 * g;
  const sx = x + kx * 0.5 - ky * 0.5, sy = y + ky * 0.32;
  pctx.beginPath(); pctx.moveTo(p.t < 1 ? sx : x, p.t < 1 ? sy : y); pctx.lineTo(sx, sy); pctx.stroke();
  pctx.beginPath(); pctx.ellipse(sx, sy, r * 0.95, r * 0.6, -0.4, 0, 7); pctx.fill();
  const gold = p.sterne === 5;
  if (gold) zeichneSchein(x + kx, y + ky, r, a, p.eigen);
  // Nadel: im Flug gerade; steckt sie fest, biegt sie sich nach oben hin
  const biegung = p.t < 1 ? 0.5 : 0.12;
  pctx.beginPath(); pctx.moveTo(x, y); pctx.quadraticCurveTo(x + kx * biegung, y + ky * 0.5, x + kx, y + ky);
  pctx.strokeStyle = TINTE; pctx.lineWidth = 3.4 * g; pctx.stroke();
  pctx.strokeStyle = '#dfe8ea'; pctx.lineWidth = 1.7 * g; pctx.stroke();
  if (p.sterne === 1) {
    pctx.save(); pctx.translate(x + kx, y + ky); pctx.rotate(a);
    pctx.drawImage(HAUFEN, -2.1 * r, -2.5 * r, 4.2 * r, 4.2 * r);
    pctx.restore();
  } else pctx.drawImage(gold ? GOLD : pinkopf(), x + kx - r, y + ky - r, 2 * r, 2 * r);
  if (gold) zeichneHeiligenschein(x + kx, y + ky, r, a, p.eigen);
  pctx.globalAlpha = 1;
}

/* ---------- Zeichnen ---------- */

const schrift = (px, dick = 600) => `${dick} ${px}px Bahnschrift, "DIN Alternate", "Roboto Condensed", "Arial Narrow", sans-serif`;

function zeichneLand(l, form, farbe, versatz) {
  const m = matrix(), f = hubFaktor(l);
  // Skalierung um die Landesmitte
  const [mx, my] = l.mitte, e = m[4] + (1 - f) * (m[0] * mx + m[2] * my), g = m[5] + (1 - f) * (m[1] * mx + m[3] * my);
  if (versatz > 0.2) {
    ctx.fillStyle = 'rgba(12,38,66,.15)';
    for (const t of [0.35, 0.75, 1.2, 1.7]) { // vier Lagen übereinander: nah am Land dunkel, außen zart
      ctx.setTransform(m[0] * f, m[1] * f, m[2] * f, m[3] * f, e + t * versatz * dpr * 0.6, g + t * versatz * dpr);
      ctx.fill(form, 'evenodd');
    }
  }
  ctx.setTransform(m[0] * f, m[1] * f, m[2] * f, m[3] * f, e, g);
  ctx.fillStyle = farbe; ctx.fill(form, 'evenodd');
  return kam.k * f;
}

const naheLaender = () => fokus > 0 ? laender.filter(l => geladen[l.id]?.alpha > 0) : []; // Länder, deren Bahnhöfe gerade zu sehen sind
let flachStand = ''; // was zeichneFlach während des Umschaltens zuletzt gemalt hat
function zeichneKarte(dt) {
  if (!raum) { flachStand = ''; zeichneFlach(); return; }
  messeSicht(); raum.zeichne(dt);
  const deckt = klemme(raum.lauf / 0.15, 0, 1); // am Anfang und Ende des Umschaltens liegen beide Ansichten fast genau übereinander: weich überblenden
  $('raum').style.opacity = deckt;
  const stand = [kam.x, kam.y, kam.k, kam.r, W, H, fokus, einzeln, geladen[offen]?.alpha, feinStand, satellit?.stand].join();
  if (deckt < 1 && stand !== flachStand) { const r = raum; raum = null; zeichneFlach(); raum = r; messeSicht(); flachStand = stand; }
}
// Die 2D-Karte ohne Punkte und Namen auf der Leinwand c, bis zu 1,6-mal so groß wie der Bildschirm. raum.js legt sie beim Umschalten auf den Boden:
// So geht die 3D-Landschaft samt Bergen fließend in genau das Bild über, das in 2D zu sehen ist.
function maleFlachbild(c) {
  const merk = [grund, ctx, W, H, kipp, boden, gier, kam.r, raum], rand = Math.floor(klemme(4096 / Math.max(grund.width, grund.height) - 1, 0, 0.6) / 2 * Math.min(grund.width, grund.height));
  raum = null; kipp = boden = gier = 0; kam.r = norden();
  blick.k = 0; pruefeBlick(); // ein Vorrat für beides: dieses Bild und die 2D-Karte danach
  c.width = grund.width + 2 * rand; c.height = grund.height + 2 * rand;
  grund = c; ctx = c.getContext('2d', { alpha: false }); W += 2 * rand / dpr; H += 2 * rand / dpr;
  zeichneFlach(true);
  const bild = { x: kam.x, y: kam.y, k: kam.k, r: kam.r, W, H, rand: rand / dpr };
  [grund, ctx, W, H, kipp, boden, gier, kam.r, raum] = merk;
  messeSicht();
  return bild;
}
function zeichneFlach(nurBoden) {
  pruefeBlick();
  if (satellit) { zeichneLuftbild(nurBoden); return; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = TIEFSEE; ctx.fillRect(0, 0, grund.width, grund.height);
  const nah = naheLaender().sort((a, b) => (a.id === offen) - (b.id === offen)); // das offene zuletzt, damit sein Schatten auf die Nachbarn fällt
  const m = matrix(), farbe = l => rgb(l.farbe, GEDIMMT, 0.6 * fokus * (1 - l.hell));
  ctx.setTransform(...m);
  ctx.drawImage(meerbild, ...MEERBOX);
  ctx.lineJoin = 'round';
  // Der grobe Umriss der Nachbarn liegt bis zu 1,2 km daneben: breiter Rand schließt die Lücken zum feinen Umriss.
  const fuge = 260 * fokus;
  ctx.fillStyle = ctx.strokeStyle = rgb(UMLAND); ctx.lineWidth = fuge;
  ctx.fill(pfad(umland), 'evenodd'); if (fuge) ctx.stroke(pfad(umland));
  for (const l of laender) {
    if (nah.includes(l)) continue;
    // Ein angehobenes Land hinterlässt eine dunkle Aussparung.
    ctx.fillStyle = ctx.strokeStyle = l.hub > 0.01 && !fokus && !nurBoden ? rgb(l.farbe, SCHATTEN, 0.75 * klemme(l.hub, 0, 1)) : farbe(l);
    ctx.fill(pfad(l.geo), 'evenodd'); if (fuge && l.id !== offen) ctx.stroke(pfad(l.geo));
  }
  ctx.lineWidth = 1.5 / kam.k;
  const grenze = (l, geo, t) => { ctx.strokeStyle = rgb(l.farbe.map(v => v * 0.62), l.farbe, t); ctx.stroke(pfad(geo)); }; // im dunkleren Ton des Landes
  for (const l of laender) if (!nah.includes(l)) grenze(l, l.geo, 0.5 * fokus);
  for (const l of nah) zeichneLand(l, pfad(geladen[l.id].form), farbe(l), l.id === offen || !offen ? 5 * fokus * einzeln : 0);
  ctx.setTransform(...m);
  if (!flug && !heraus() && feinAb(kam.k * dpr)) ladeFeines(sicht);
  schattiere();
  zeichneFluesse(ctx, kam.k, blick); zeichneSeen();
  ctx.lineWidth = 1.5 / kam.k;
  for (const l of nah) grenze(l, geladen[l.id].form, 0.3);
  for (const l of nah) zeichneSchienen(geladen[l.id]);
  if (nurBoden) return;

  zeichneNamen(ctx);
  if (fokus < 1) {
    // Angehobenes Land ganz oben, samt seinen Seen
    for (const l of laender) if (l.hub >= 0.01) {
      const k = zeichneLand(l, l.ganz, rgb(l.farbe, [255, 255, 255], 0.35 * klemme(l.hub, 0, 1)), 9 * l.hub);
      ctx.save(); ctx.clip(l.ganz, 'evenodd'); schattiere(); zeichneFluesse(ctx, kam.k, blick); zeichneSeen(); ctx.restore();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * klemme(l.hub, 0, 1) / k; ctx.stroke(l.ganz);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      zeichneLandname(l, ctx);
    }
  }
}
function zeichneLuftbild(nurBoden) { // Satellitenbild statt gemalter Länder
  satellit.male(ctx, matrix(), grund.width, grund.height);
  const nah = naheLaender(), form = l => pfad(nah.includes(l) ? geladen[l.id].form : l.geo);
  ctx.setTransform(...matrix());
  if (fokus * einzeln) { // rund um das offene Land wird es dunkler
    const drumherum = new Path2D();
    drumherum.rect(blick.x0, blick.y0, blick.x1 - blick.x0, blick.y1 - blick.y0);
    for (const l of laender) if (l.id === offen || !offen && l.hell) drumherum.addPath(form(l));
    ctx.fillStyle = `rgba(8,20,36,${0.5 * fokus * einzeln})`; ctx.fill(drumherum, 'evenodd');
  }
  ctx.lineJoin = 'round'; ctx.lineWidth = 1.2 / kam.k; ctx.strokeStyle = GRENZE;
  for (const l of laender) ctx.stroke(form(l));
  for (const l of nah) zeichneSchienen(geladen[l.id]);
  if (nurBoden) return;
  zeichneNamen(ctx);
  if (fokus < 1) for (const l of laender) if (l.hub >= 0.01) {
    const k = zeichneLand(l, l.ganz, '#0b1c30', 9 * l.hub), t = ctx.getTransform(), f = hubFaktor(l), [x, y] = aufSchirm(...l.mitte);
    ctx.save(); ctx.clip(l.ganz, 'evenodd');
    ctx.setTransform(f, 0, 0, f, (1 - f) * x * dpr, (1 - f) * y * dpr); ctx.drawImage(satellit.bild, 0, 0);
    ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(255,255,255,${0.7 * klemme(l.hub, 0, 1)})`; ctx.fillRect(0, 0, grund.width, grund.height);
    ctx.restore();
    ctx.setTransform(t); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * klemme(l.hub, 0, 1) / k; ctx.stroke(l.ganz);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    zeichneLandname(l, ctx);
  }
}
function zeichneNamen(c) { // Bahnhöfe und Landesnamen, in 3D auf der oberen Ebene
  sichtbar = [];
  zeichneMeere(c);
  const belegt = [];
  for (const l of naheLaender()) zeichneBahnhoefe(geladen[l.id], l, belegt, c);
  if (fokus === 1) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.globalAlpha = 1 - fokus;
  const vergeben = []; // große Länder zuerst; wo es zu eng ist, fällt der kleinere Name weg
  for (const l of nachGroesse) if (raum || l.hub < 0.01) zeichneLandname(l, c, vergeben);
  c.globalAlpha = 1;
}

function zeichneMeere(c) {
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = satellit ? 'rgba(200,226,246,.75)' : '#3d84b8'; c.letterSpacing = '0.12em';
  for (const [name, X, Y, gross] of MEERE) {
    const [x, y, f = 1] = aufSchirm(X, Y, 0), px = Math.min(gross * kam.k * f, 34);
    if (px < 8 || x < -200 || x > W + 200 || y < -50 || y > H + 50) continue;
    c.font = 'italic ' + schrift(px, 400);
    name.split(' ').forEach((wort, i, w) => text(c, wort, x, y + (i - (w.length - 1) / 2) * px * 1.15));
  }
  c.letterSpacing = '0px';
}
const schriftzuege = new Map();
function text(c, t, x, y, hof) {
  if (satellit && hof) { hof = '#0b1c30'; c.fillStyle = '#fff'; }
  const schreibe = (k, x, y, rand) => { if (hof) { k.strokeStyle = hof; k.lineWidth = rand; k.lineJoin = 'round'; k.strokeText(t, x, y); } k.fillText(t, x, y); };
  if (!raum || raum.steht || c.textAlign === 'left') { schreibe(c, x, y, 3.5); return; } // Bahnhofsnamen (linksbündig) haben eine feste Größe
  // In 3D ändert jeder andere Name in jedem Bild seine Größe. Die Buchstaben immer neu zu zeichnen kostet auf einem 4K-Schirm mehr als die ganze Landschaft: einmal vorzeichnen, dann nur noch verschieben.
  const px = +c.font.match(/[\d.]+(?=px)/)[0], gross = Math.ceil(px * dpr / 2) * 2, art = c.font.replace(/[\d.]+px/, gross + 'px'), name = [t, art, c.fillStyle, hof, dpr].join('|'), f = px / gross;
  let zug = schriftzuege.get(name);
  if (!zug) {
    if (schriftzuege.size > 400) schriftzuege.clear();
    zug = vorlage(Math.ceil(c.measureText(t).width / f + 0.6 * gross + 8 * dpr), k => {
      k.font = art; k.letterSpacing = c.letterSpacing; k.fillStyle = c.fillStyle; k.textAlign = 'center'; k.textBaseline = 'middle';
      schreibe(k, k.canvas.width / 2, gross, 3.5 * dpr);
    }, 2 * gross);
    schriftzuege.set(name, zug);
  }
  c.drawImage(zug, x - f * zug.width / 2, y - px, f * zug.width, 2 * px);
}
const nachGroesse = [...laender].sort((a, b) => b.platz[2] - a.platz[2]);
function zeichneLandname(l, ctx, vergeben = []) { // vergeben: Rechtecke, in denen schon ein Name steht
  const wo = raum || !l.hub ? l.platz : l.platz.map((v, i) => i < 2 ? l.mitte[i] + (v - l.mitte[i]) * hubFaktor(l) : v); // in 2D wächst das Land um seine Mitte, der Name wandert mit
  const auf = ([x, y]) => aufSchirm(x, y, raum && raum.hoehe(x, y) + raum.hebung(l));
  if ((l.box[2] - l.box[0]) * kam.k < 5 && l.hub < 0.01) { // Zwergstaaten als Punkt, damit man sie findet
    const [x, y] = auf(l.mitte);
    ctx.fillStyle = rgb(l.farbe); ctx.strokeStyle = TINTE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); ctx.stroke();
    return;
  }
  const [x, y, f = 1] = auf(wo), hub = klemme(l.hub, 0, 1);
  ctx.font = schrift(20); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = TINTE;
  const breit = ctx.measureText(l.name).width / 20; // je Pixel Schriftgröße
  const platz = l.platz[2] * kam.k * f;
  let px = Math.min(platz * 1.12 / breit, 10 + 0.07 * platz, 26); // darf ein wenig über den Rand ragen
  if (px < 10.5 && l.hub < 0.01) { px = 10.5; if (px * breit > 0.95 * (l.box[2] - l.box[0]) * kam.k * f) return; } // schmales Land mit Inseln: klein über alles hinweg
  px = Math.max(px, 17 * hub);
  const h = px * (l.besucht ? 1.15 : 0.6), kasten = [x - px * breit / 2, y - h, x + px * breit / 2, y + h];
  if (l.hub < 0.01 && vergeben.some(b => kasten[0] < b[2] + 3 && kasten[2] > b[0] - 3 && kasten[1] < b[3] && kasten[3] > b[1])) return;
  vergeben.push(kasten);
  const hof = rgb(l.farbe, [255, 255, 255], 0.35 * hub);
  ctx.font = schrift(px);
  text(ctx, l.name, x, l.besucht ? y - px * 0.45 : y, hof);
  if (l.besucht) { ctx.font = schrift(Math.max(px * 0.8, 10)); text(ctx, anteil(l), x, y + px * 0.6, hof); }
}

const punktdeckung = r0 => satellit ? 1 : klemme(0.36 + (r0 - 0.9) * 0.55, 0.36, 1); // von weitem treten die kleinen zurück, sonst ist das Land schwarz vor Punkten
let sichtbar = []; // [Station, x, y, Rang im Land von 0 bis 1] aller Stationen im Bild
const breiten = new Map();
// Punktgröße richtet sich danach, wie dicht die Bahnhöfe auf dem Schirm liegen; wichtige sind größer, stillgelegte und kleine Halte kleiner.
const grundgroesse = d => klemme(d.abstand * kam.k * 0.36, 0.9, 5);
const wichtig = (d, i) => i < d.s.length * 0.02;
const punktgroesse = (d, i) => (wichtig(d, i) ? 1.9 : i < d.s.length * 0.1 ? 1.3 : 1) * (d.s[i][4] ? 0.8 : 1);
function zeichneSchienen(d) {
  ctx.setTransform(...matrix()); ctx.globalAlpha = d.alpha * fokus;
  const nah = klemme((kam.k - 0.065) / 0.025, 0, 1); // aus der Nähe schwarz-weiß gestrichelt wie Eisenbahnen auf Wanderkarten; weiter weg wären es zu viele Striche für flüssiges Schieben
  ctx.strokeStyle = satellit ? SCHIENE : `rgba(23,50,79,${0.42 + 0.4 * nah})`; ctx.lineWidth = (klemme(grundgroesse(d) * 0.6, 0.7, 2.4) + 1.2 * nah) / kam.k; ctx.stroke(pfad(d.schienen));
  if (nah && !satellit) {
    ctx.setLineDash([9 / kam.k, 9 / kam.k]); ctx.strokeStyle = `rgba(255,255,255,${nah})`; ctx.lineWidth = 1.7 / kam.k; ctx.stroke(pfad(d.schienen)); ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}
function zeichneBahnhoefe(d, l, belegt, ctx) { // belegt: Rechtecke, in denen schon ein Name steht
  const n = d.s.length;
  const deckung = d.alpha * fokus;
  if (!deckung) return;
  const hier = []; // [Index, x, y, Vergrößerung], wichtigste zuerst
  const c = Math.cos(kam.r) * kam.k, s = Math.sin(kam.r) * kam.k, hub = raum?.hebung(l), eilig = raum && (raum.lauf < 1 || zoomZiel || flug || schwung || gezogen >= 5 && finger.size);
  for (let i = 0; i < n; i++) {
    if (eilig && hier.length === 110) break; // so viele kommen für Namen infrage; anklicken lässt sich ohnehin erst, wenn die Karte steht
    const X = d.s[i][2], Y = d.s[i][3], dx = X - kam.x, dy = Y - kam.y;
    let x = W / 2 + c * dx - s * dy, y = H / 2 + s * dx + c * dy, f = 1;
    if (raum) {
      if (X < sicht.x0 || X > sicht.x1 || Y < sicht.y0 || Y > sicht.y1) continue;
      [x, y, f] = aufSchirm(X, Y, boden); // erst grob, die Höhe kostet Zeit: Läge selbst ein Fünftausender dort nicht im Bild (oder zu weit weg für einen Namen), weiter
      const rand = 20 + 500 * raum.ueberhoehung * kam.k * f;
      if (x < -rand || x > W + rand || y < -rand || y > H + rand || eilig && f < 0.3) continue;
      [x, y, f] = aufSchirm(X, Y, raum.hoehe(X, Y) + hub);
    }
    if (x > -20 && x < W + 20 && y > -20 && y < H + 20) { hier.push([i, x, y, f]); sichtbar.push([d.s[i], x, y, i / n]); }
  }
  const r0 = grundgroesse(d);

  ctx.globalAlpha = deckung;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const radius = i => r0 * punktgroesse(d, i);
  const kreise = (farbe, mehr, welche) => {
    ctx.fillStyle = farbe; ctx.beginPath();
    for (const [i, x, y] of welche) { const r = radius(i); ctx.moveTo(x + r + mehr, y); ctx.arc(x, y, r + mehr, 0, 7); }
    ctx.fill();
  };
  if (!raum) { // in 3D malt raum.js die Punkte
    const rand = klemme(r0 * 0.35, satellit ? 0.6 : 0, 1.4), hell = satellit ? 1 : klemme((r0 - 1.5) / 0.5, 0, 1);
    // Mit weißer Mitte in sechs Schüben, die wichtigen zuletzt: So behält jeder Punkt seinen Rand, auch wenn sich viele überdecken.
    const schuebe = Array.from({ length: 12 }, () => []);
    for (const h of hier) schuebe[wichtig(d, h[0]) ? 6 + h[0] % 6 : hell ? h[0] % 6 : 0].push(h);
    schuebe.forEach((dran, i) => {
      const gross = i > 5;
      ctx.globalAlpha = deckung * (gross ? 1 : punktdeckung(r0)); kreise(TINTE, gross ? Math.max(rand, 1.1) : rand, dran);
      if (gross || hell) { ctx.globalAlpha = deckung * (gross ? 1 : hell); kreise('#fff', 0, dran); }
    });
    ctx.globalAlpha = deckung;
  }

  // Namen: wichtigste zuerst, nur wo Platz ist
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = TINTE;
  const hof = rgb(l.farbe);
  let zuletztGross = null;
  for (const [i, x, y, f] of hier.slice(0, 110)) {
    if (f < 0.35) continue; // am Horizont wird es zu eng
    const name = d.s[i][1], gross = wichtig(d, i);
    if (gross !== zuletztGross) ctx.font = (zuletztGross = gross) ? schrift(15) : schrift(13.5, 500);
    if (!breiten.has(name + gross)) breiten.set(name + gross, ctx.measureText(name).width);
    const x0 = x + radius(i) + 5, x1 = x0 + breiten.get(name + gross), y0 = y - 9, y1 = y + 9;
    if (x1 > W || belegt.some(b => x0 < b[2] + 8 && x1 > b[0] - 8 && y0 < b[3] && y1 > b[1])) continue;
    if (raum?.verdeckt(d.s[i][2], d.s[i][3], raum.hoehe(d.s[i][2], d.s[i][3]) + hub)) continue;
    belegt.push([x0, y0, x1, y1]);
    text(ctx, name, x0, y, hof);
  }
  ctx.globalAlpha = 1;
}

function zeichneOben() {
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pctx.clearRect(0, 0, W, H);
  if (raum && !(fahrt?.abstand < 3000)) zeichneNamen(pctx);
  if (fahrt) zeichneFahrt(pctx);
  const d = geladen[offen], ring = zeiger.station ?? (gewaehlt && !pinVon(gewaehlt[0]) ? gewaehlt : null);
  if (d && ring && fokus > 0.5) {
    const [x, y] = aufSchirm(ring[2], ring[3]);
    pctx.fillStyle = '#fff'; pctx.strokeStyle = '#17408f'; pctx.lineWidth = 4;
    pctx.beginPath(); pctx.arc(x, y, 7, 0, 7); pctx.fill(); pctx.stroke();
  }
  for (const w of wellen) if (!w.konfetti) {
    const [x, y] = aufSchirm(w.x, w.y);
    pctx.strokeStyle = `rgba(${w.farbe},${1 - w.t})`; pctx.lineWidth = 4 * (1 - w.t);
    pctx.beginPath(); pctx.ellipse(x, y, 6 + 42 * w.t, 4 + 28 * w.t, 0, 0, 7); pctx.stroke();
  }
  for (const p of [...pins].sort((a, b) => a.py - b.py)) if (p.px !== null && p.f > 0.06) zeichnePin(p);
  for (const w of wellen) if (w.konfetti) zeichneKonfetti(w);
}

/* ---------- Takt ---------- */

let laeuft = false, zuletzt = 0;
function wecke() { if (!laeuft) { laeuft = true; zuletzt = 0; requestAnimationFrame(takt); } }

// Gedämpfte Feder ohne Überschwingen: Das Tempo ändert sich nie sprunghaft, einzelne Radrasten verschmelzen zu einer Bewegung.
function feder(x, tempo, ziel, staerke, dt) {
  const a = x - ziel, c = tempo + staerke * a, f = Math.exp(-staerke * dt);
  return [ziel + (a + c * dt) * f, (tempo - staerke * c * dt) * f];
}
const norden = () => (!offen ? 0 : wandert ? nordenBei(kam.x, kam.y) : landVon[offen].dreh) + gier;
function gleite(dt) { // Zoom und Drehung zum Ziel; danach ist zoomZiel wieder leer
  const z = zoomZiel, nord = norden();
  let k = kam.k, r;
  if (z) { [k, z.tempo] = feder(Math.log(k), z.tempo, Math.log(z.k), 8.5, dt); k = Math.exp(k); }
  [r, drehTempo] = feder(kam.r, drehTempo, nord, 5, dt);
  if (Math.abs(r - nord) < 3e-4 && Math.abs(drehTempo) < 3e-3) { if (!wandert) r = nord; drehTempo = 0; }
  zoomeAuf(k, ...anker, r);
  if (!z) return;
  let weg = 0;
  if (!offen && !z.hinein) { // beim Herauszoomen wandert Europa zurück in die Bildmitte
    const a = ansicht(null), frei = Math.max(0, 1 - a.k / kam.k), zug = 1 - Math.exp(-6 * dt);
    const dx = klemme(kam.x, a.x - 240000 * frei, a.x + 240000 * frei) - kam.x, dy = klemme(kam.y, a.y - 215000 * frei, a.y + 215000 * frei) - kam.y;
    kam.x += dx * zug; kam.y += dy * zug;
    weg = Math.hypot(dx, dy) * (1 - zug) * kam.k;
  }
  if (Math.abs(Math.log(z.k / kam.k)) < 0.001 && Math.abs(z.tempo) < 0.01 && weg < 0.5) zoomZiel = null;
  pruefeStufe(z.hinein, ...anker);
}

function raumWeg() { raum = null; kipp = boden = gier = 0; $('raum').hidden = true; neuZeichnen = true; wecke(); }
const WECHSEL = 0.9; // Sekunden zwischen 2D und 3D
function kippe(dt) { // Übergang zwischen 2D und 3D; meldet, ob sich noch etwas bewegt
  const vorher = [raum.blende, kipp, boden];
  raum.lauf = ruhig.matches ? raumZiel : klemme(raum.lauf + Math.sign(raumZiel - raum.lauf) * dt / WECHSEL, 0, 1);
  const u = raum.lauf;
  kipp += (neigung * raum.blende - kipp) * (u < 1 ? 1 : 1 - Math.exp(-12 * dt));
  boden += (raum.hoehe(kam.x, kam.y) - boden) * (u < 1 ? 1 : 1 - Math.exp(-10 * dt));
  if (!u && !raumZiel) { raumWeg(); return true; }
  return raum.blende !== vorher[0] || Math.abs(kipp - vorher[1]) > 1e-4 || Math.abs(boden - vorher[2]) * kam.k > 0.05;
}
let raumZiel = 0, raumFertig = null;
const ladeRaum = () => raumFertig ??= (typeof baueFahrt === 'function' ? Promise.resolve() : Promise.all(['raum.js', 'umgebung.js', 'fahrt.js'].map(ladeSkript))).then(() => baueRaum());
// Am Rechner in einer ruhigen Minute vorbereiten, dann beginnt das Umschalten sofort. Am Handy erst bei Bedarf, das spart Datenvolumen und Speicher.
const ladeRaumVorab = () => { if (laeuft) setTimeout(ladeRaumVorab, 500); else ladeRaum().catch(() => { raumFertig = null; }); };
if (matchMedia('(pointer: fine)').matches) setTimeout(ladeRaumVorab, 1500);
async function wechsleAnsicht() {
  if (fahrt) steigeAus();
  const zeige = () => { $('ansicht').lastElementChild.textContent = raumZiel ? raum || da ? '2D' : '…' : '3D'; $('ansicht').ariaLabel = `Zur ${raumZiel ? '2D' : '3D'}-Ansicht wechseln`; };
  let da = null;
  raumZiel = raumZiel ? 0 : 1;
  if (!raumZiel) gier = 0; // schon beim Kippen nach Norden drehen, nicht erst in 2D
  zeige();
  if (raumZiel) {
    let grund = 'Dein Browser kann die 3D-Ansicht leider nicht anzeigen.';
    try { da = await ladeRaum(); } catch (e) { console.warn(e); raumFertig = null; grund = 'Die 3D-Ansicht konnte nicht geladen werden. Prüfe die Internetverbindung und versuche es noch einmal.'; }
    if (!da) { raumZiel = 0; zeige(); $('stand').textContent = grund; return; }
    if (!raumZiel) return; // inzwischen zurückgeschaltet
    raum = da; raum.groesse(); zeige();
    $('raum').hidden = false;
  }
  neuZeichnen = true;
  wecke();
}

let satFertig = null;
function wechsleBild() { // gemalte Karte oder Satellitenbild, in 2D und 3D
  const melde = grund => { satellit?.aus(); satellit = null; zeige(); if (grund) $('stand').textContent = grund; };
  const zeige = () => {
    $('satellit').lastElementChild.textContent = satellit ? 'Karte' : 'Satellit'; $('satellit').ariaLabel = satellit ? 'Zur gemalten Karte wechseln' : 'Zum Satellitenbild wechseln';
    $('bildquelle').hidden = !satellit; document.body.classList.toggle('luftbild', !!satellit);
    neuZeichnen = true; wecke();
  };
  if (satellit) return melde();
  const ohneNetz = () => { satFertig = null; melde('Die Satellitenbilder konnten nicht geladen werden. Prüfe die Internetverbindung und versuche es noch einmal.'); };
  satFertig ??= ladeSkript('satellit.js').then(() => baueSatellit(ohneNetz));
  return satFertig.then(s => { satellit = s; s ? zeige() : melde('Dein Browser kann Satellitenbilder leider nicht anzeigen.'); }, ohneNetz);
}

const heraus = () => zoomZiel && !zoomZiel.hinein;
function takt(t) {
  const dt = zuletzt ? klemme((t - zuletzt) / 1000, 0.001, 0.034) : 1 / 60;
  zuletzt = t;
  let wach = false;

  if (fahrt) { fahrt.bewege(dt); zeigeAnzeige(); wach = true; }
  if (flug) {
    const f = flug;
    f.t = Math.min(1, f.t + dt / f.dauer);
    const u = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (2 - 2 * f.t) ** 3 / 2, a = f.von, b = f.ziel;
    const k = a.k * (b.k / a.k) ** u;
    // Verschiebung an den Zoom koppeln: so geht die Fahrt geradlinig auf das Ziel zu.
    const s = Math.abs(Math.log(b.k / a.k)) > 0.05 ? (1 / k - 1 / a.k) / (1 / b.k - 1 / a.k) : u;
    // Liegt das Ziel weit außerhalb des Bildes, steigt die Kamera unterwegs auf.
    kam.k = k * Math.max(1, Math.hypot(b.x - a.x, b.y - a.y) * Math.min(a.k, b.k) / W) ** -Math.sin(Math.PI * u);
    kam.x = a.x + (b.x - a.x) * s; kam.y = a.y + (b.y - a.y) * s; kam.r = a.r + (b.r - a.r) * u;
    if (f.t === 1) { Object.assign(kam, b); flug = null; }
    wach = true;
  }
  if (raum && !fahrt && kippe(dt)) wach = true;
  if (!flug && !fahrt && (zoomZiel || drehTempo || Math.abs(kam.r - norden()) > 3e-4)) {
    gleite(ruhig.matches ? 1e3 : dt);
    wach = true;
  }
  if (schwung) {
    schiebe(schwung[0] * dt, schwung[1] * dt);
    const b = Math.exp(-4.2 * dt);
    schwung = Math.hypot(...schwung) < 12 ? null : [schwung[0] * b, schwung[1] * b];
    wach = true;
  }

  const zielFokus = offen ? 1 : 0;
  if (fokus !== zielFokus) {
    fokus = ruhig.matches ? zielFokus : klemme(fokus + Math.sign(zielFokus - fokus) * dt / 0.8, 0, 1);
    wach = true;
  }
  if (offen && !flug && (wach || neuZeichnen)) pruefeMitte();
  const blende = (v, ziel) => { if (v === ziel) return v; wach = true; return ruhig.matches ? ziel : klemme(v + Math.sign(ziel - v) * dt / 0.5, 0, 1); };
  if (offen || !fokus) einzeln = fokus ? blende(einzeln, wandert ? 0 : 1) : 1; // auf dem Rückweg nach Europa heben sich die Nachbarn nicht noch einmal
  const rand = 0.1 * (sicht.x1 - sicht.x0), hinaus = heraus(); // kurz vor dem Bildrand schon laden; beim Herauszoomen kommt kein Land mehr dazu
  for (const l of laender) {
    const nah = wandert && kam.k > NACHBARN_AB && (!hinaus || l.hell) && l.box[0] < sicht.x1 + rand && l.box[2] > sicht.x0 - rand && l.box[1] < sicht.y1 + rand && l.box[3] > sicht.y0 - rand, d = geladen[l.id];
    if (nah) lade(l.id);
    if (offen) { l.hell = blende(l.hell, l.id === offen || nah ? 1 : 0); if (d) d.alpha = blende(d.alpha, l.id === offen || nah ? 1 : 0); }
    else if (!fokus) { l.hell = 0; if (d) d.alpha = 0; } // auf dem Rückweg nach Europa blendet fokus alles aus
    const ziel = !offen && zeiger.land === l.id ? 1 : 0;
    if (l.hub === ziel && !l.vHub) continue;
    if (ruhig.matches) { l.hub = ziel; wach = true; continue; }
    l.vHub += (320 * (ziel - l.hub) - 24 * l.vHub) * dt; l.hub += l.vHub * dt;
    if (Math.abs(ziel - l.hub) < 0.002 && Math.abs(l.vHub) < 0.02) { l.hub = ziel; l.vHub = 0; }
    wach = true;
  }
  const karteBewegt = wach || neuZeichnen;
  neuZeichnen = false;
  if (bewegePins(dt)) wach = true;
  for (const w of wellen) w.t += dt / (w.dauer ?? 0.55);
  for (let i = wellen.length - 1; i >= 0; i--) if (wellen[i].t >= 1) wellen.splice(i, 1);
  if (wellen.length || funkelt()) wach = true;
  if (!ruhig.matches) uhr = t / 1000;

  if (karteBewegt) zeichneKarte(dt);
  zeichneOben();
  zeigeHinweis();
  if (wach || neuZeichnen) requestAnimationFrame(takt); else laeuft = false;
}
let neuZeichnen = true;

/* ---------- Bedienung ---------- */

const zeiger = { x: 0, y: 0, land: null, station: null }; // worauf der Mauszeiger steht
let gewaehlt = null; // Station auf der Tafel
const finger = new Map();
let gezogen = 0, tempo = [0, 0], zuletztBewegt = 0, vorab = 0;

function landBei(px, py) {
  const [x, y] = aufKarte(px, py);
  if (!offen) {
    const klein = laender.find(l => { // Zwergstaaten: Punkt statt Umriss treffen
      const [lx, ly] = aufSchirm(...l.mitte);
      return (l.box[2] - l.box[0]) * kam.k < 5 && Math.hypot(lx - px, ly - py) < 9;
    });
    if (klein) return klein.id;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return laender.findLast(l => ctx.isPointInPath(l.ganz, x, y, 'evenodd'))?.id ?? null;
}
function stationBei(px, py, max) { // nächste Station; bei Gedränge gewinnt die bekanntere
  let best = max, treffer = null;
  for (const [s, x, y, rang] of sichtbar) {
    const a = Math.hypot(x - px, y - py) + 5 * rang;
    if (a < best) { best = a; treffer = s; }
  }
  return treffer;
}
const pinBei = (px, py) => pins.filter(p => !p.weg && geladen[p.land]?.alpha > 0 && p.px !== null)
  .sort((a, b) => b.py - a.py).find(p => { const [x, y] = kopfVon(p); return Math.hypot(x - px, y - py) < 14; });

function schaue(px, py) { // Zeiger neu auswerten
  zeiger.x = px; zeiger.y = py;
  const p = offen && pinBei(px, py);
  zeiger.station = p ? [p.id, p.name, p.x, p.y] : offen ? stationBei(px, py, 18) : null;
  zeiger.land = zeiger.station || wandert ? null : landBei(px, py);
  // Ruht der Zeiger auf einem Land, schon einmal laden: Sonst stockt das Bild beim Öffnen.
  clearTimeout(vorab);
  if (!offen) vorab = setTimeout(() => { if (!offen && zeiger.land) lade(zeiger.land); }, 300);
  oben.classList.toggle('zeigt', !!zeiger.station || !!zeiger.land && zeiger.land !== offen);
  wecke();
}
function vergissZeiger() { zeiger.land = zeiger.station = null; wecke(); }

function klick(px, py, tippen) {
  if (fahrt) return;
  if (!offen) { const id = landBei(px, py); if (id) location.hash = id; return; }
  const p = pinBei(px, py), s = p ? [p.id, p.name, p.x, p.y] : stationBei(px, py, tippen ? 28 : 18);
  if (s && einsteigen()) { fahreNach([...s.slice(0, 4), landVonStation(s[0])]); return; }
  if (s) {
    const da = pinVon(s[0]);
    gewaehlt = s;
    if (da) { stupse(da, da.a > 0 ? -13 : 13); zeigeTafel(); wecke(); } else setzePin(s);
    return;
  }
  const id = landBei(px, py);
  if (id && id !== offen && !wandert) location.hash = id;
  else { gewaehlt = null; zeigeTafel(); wecke(); }
}

const mitteFinger = () => { const f = [...finger.values()]; return [f.reduce((s, p) => s + p[0], 0) / f.length, f.reduce((s, p) => s + p[1], 0) / f.length]; };
const spanne = () => { const [a, b] = [...finger.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };

let dreht = false; // rechte Maustaste: Kamera drehen und neigen (nur 3D)
oben.addEventListener('contextmenu', e => { if (raum) e.preventDefault(); });
oben.addEventListener('pointerdown', e => {
  dreht = raum && (e.button === 2 || e.button === 0 && e.shiftKey);
  if (e.button > 0 && !dreht) return;
  oben.setPointerCapture(e.pointerId);
  finger.set(e.pointerId, [e.clientX, e.clientY]);
  if (finger.size === 1) gezogen = 0;
  tempo = [0, 0]; schwung = zoomZiel = null;
  document.activeElement.blur();
});
oben.addEventListener('pointermove', e => {
  if (!finger.has(e.pointerId)) { if (e.pointerType === 'mouse' && !fahrt) schaue(e.clientX, e.clientY); return; }
  const m0 = mitteFinger(), s0 = finger.size === 2 && spanne();
  finger.set(e.pointerId, [e.clientX, e.clientY]);
  if (flug) return;
  const m1 = mitteFinger(), dx = m1[0] - m0[0], dy = m1[1] - m0[1];
  gezogen += Math.hypot(dx, dy) + (s0 ? 10 : 0);
  if (gezogen < 5) return;
  oben.classList.add('zieht');
  zeiger.land = zeiger.station = null;
  if (fahrt) { if (s0) fahrt.naeher(spanne() / s0); fahrt.innen ? (fahrt.blickGier -= dx * 0.003, fahrt.blickNeigung = klemme(fahrt.blickNeigung + dy * 0.002, -0.3, 0.3)) : fahrt.schwenke(dx, dy); return; }
  if (dreht) { anker = [W / 2, H / 2]; gier += dx * 0.005; neigung = klemme(neigung - dy * 0.004, 0.15, 1.3); neuZeichnen = true; wecke(); return; }
  anker = m1;
  schiebe(dx, dy, ...m1);
  if (s0) { const [min, max] = grenzen(); zoomeAuf(klemme(kam.k * spanne() / s0, min, max), ...m1); mitteZaehlt = spanne() > s0; pruefeStufe(mitteZaehlt, ...m1); }
  const jetzt = performance.now(), dt = Math.max(8, jetzt - zuletztBewegt) / 1000;
  zuletztBewegt = jetzt;
  tempo = tempo.map((v, i) => v * 0.6 + 0.4 * [dx, dy][i] / dt);
  neuZeichnen = true;
  wecke();
});
function loslassen(e) {
  if (!finger.delete(e.pointerId) || finger.size) return;
  oben.classList.remove('zieht');
  if (e.type === 'pointercancel' || flug || fahrt) return;
  if (gezogen >= 5 && offen && kam.k < ansicht(offen).k * 0.59) { zoome(ansicht(offen).k * 0.6 / kam.k, ...anker); return; } // kleines Land aufgezogen: ganz herangleiten
  if (gezogen < 5) klick(e.clientX, e.clientY, e.pointerType !== 'mouse');
  else if (performance.now() - zuletztBewegt < 60 && !ruhig.matches) schwung = tempo.map(v => klemme(v, -2600, 2600));
  wecke();
}
oben.addEventListener('pointerup', loslassen);
oben.addEventListener('pointercancel', loslassen);
oben.addEventListener('pointerleave', vergissZeiger);
oben.addEventListener('touchend', e => e.preventDefault(), { passive: false }); // sonst schickt das Handy einen Mausklick hinterher, und der träfe die Tafel, die gerade unter dem Finger erschienen ist
oben.addEventListener('wheel', e => {
  e.preventDefault();
  const schritt = klemme(e.deltaY * (e.deltaMode ? 30 : 1), -180, 180);
  zoome(Math.exp(-schritt * (e.ctrlKey ? 0.01 : 0.0024)), e.clientX, e.clientY);
}, { passive: false });
$('ansicht').onclick = wechsleAnsicht;
$('satellit').onclick = wechsleBild;
$('rein').onclick = () => zoome(1.9);
$('raus').onclick = () => zoome(1 / 1.9);

addEventListener('keydown', e => {
  if (e.target === $('suche') || e.target.tagName === 'INPUT' && e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (fahrt && ['ArrowUp', 'ArrowDown'].includes(e.key)) { fahrt.soll = klemme(fahrt.soll + (e.key === 'ArrowUp' ? 10 : -10), 0, 300); $('tempo').value = fahrt.soll; e.preventDefault(); return; }
  if (fahrt && e.key.startsWith('Arrow')) { fahrt.schwenke(e.key === 'ArrowLeft' ? 20 : -20, 0); e.preventDefault(); return; }
  const weg = { ArrowLeft: [900, 0], ArrowRight: [-900, 0], ArrowUp: [0, 900], ArrowDown: [0, -900] }[e.key];
  if (weg && !flug) { schwung = weg; wecke(); e.preventDefault(); }
  else if (e.key === '+') zoome(1.9);
  else if (e.key === '-') zoome(1 / 1.9);
  else if (e.key === 'Escape') { if (fahrt) steigeAus(); else if (einsteigen()) brichAb(); else if (gewaehlt) { gewaehlt = null; zeigeTafel(); wecke(); } else location.hash = ''; }
});

/* ---------- Schilder und Suche ---------- */

// Zwei Nachkommastellen: So verändert selbst in Russland (8.602 Bahnhöfe) jeder einzelne die Zahl.
const anteil = l => (l.besucht / l.n).toLocaleString('de-DE', { style: 'percent', minimumFractionDigits: l.besucht % l.n ? 2 : 0, maximumFractionDigits: 2 });
function zeigeStand() {
  zeigeListe(); zeigeKiosk();
  const da = pins.filter(p => !p.weg), l = landVon[offen];
  for (const x of laender) x.besucht = 0;
  for (const p of da) if (landVon[p.land]?.n) landVon[p.land].besucht++;
  neuZeichnen = true;
  $('prozent').hidden = !l?.n;
  $('prozent').firstElementChild.textContent = l?.n ? anteil(l) : '';
  if (l?.n) $('prozent').style.setProperty('--anteil', l.besucht / l.n);
  $('ort').textContent = l ? l.name : 'Europa';
  $('zurueck').hidden = !l;
  $('suche').placeholder = einsteigen() ? 'Ziel suchen' : l ? 'Bahnhof suchen' : 'Land suchen';
  $('suche').setAttribute('aria-label', einsteigen() ? 'Zielbahnhof suchen' : l ? `Bahnhof in ${l.name} suchen` : 'Land suchen');
  const staaten = new Set(da.map(p => p.land)).size;
  $('stand').textContent = l
    ? !l.n ? 'Hier gibt es keine Bahnhöfe.' : geladen[offen] ? `${zahl(l.besucht)} von ${zahl(l.n)} Bahnhöfen besucht` : 'Bahnhöfe werden geladen …'
    : da.length ? `${zahl(da.length)} ${da.length === 1 ? 'Bahnhof' : 'Bahnhöfe'} in ${staaten} ${staaten === 1 ? 'Land' : 'Ländern'} besucht` : 'Wähle ein Land, um seine Bahnhöfe zu sehen.';
  kopf = document.querySelector('header').offsetHeight;
  $('rechts').style.setProperty('--kopf', kopf + 'px');
}
const heute = () => new Date().toLocaleDateString('sv'); // schwedisch = JJJJ-MM-TT in Ortszeit
function zeigeListe() { // neueste Besuche zuerst, danach die ohne Datum nach Namen
  const da = pins.filter(p => !p.weg).sort((a, b) => b.datum.localeCompare(a.datum) || a.name.localeCompare(b.name, 'de'));
  const neu = (art, text, mehr) => Object.assign(document.createElement(art), { textContent: text }, mehr);
  $('besuchtZahl').textContent = zahl(da.length);
  $('sichern').disabled = !da.length;
  $('besuchte').replaceChildren(...da.map(p => {
    const b = neu('button', '', { type: 'button', onclick: () => { if (W <= 760) $('besucht').open = false; geheZu([p.id, p.name, p.x, p.y], p.land); } });
    const tag = p.datum && new Date(p.datum + 'T00:00').toLocaleDateString('de-DE', { dateStyle: 'medium' });
    b.append(neu('span', p.name), neu('small', p.sterne ? '★'.repeat(p.sterne) : '', { className: p.sterne === 5 ? 'gold' : '', ariaLabel: p.sterne ? `${p.sterne} von 5 Sternen` : null }),
      neu('small', [landVon[p.land]?.name, tag].filter(Boolean).join(', ')));
    const li = neu('li', '');
    li.append(b);
    return li;
  }));
  if (!da.length) $('besuchte').append(neu('li', 'Noch keine. Öffne ein Land und klicke auf einen Bahnhof.'));
}
const einsteigen = () => typeof einstieg !== 'undefined' && einstieg; // Startbahnhof, während man das Ziel aussucht; fahrt.js kommt erst mit der 3D-Ansicht
const landVonStation = id => Object.keys(geladen).find(l => geladen[l].s.some(s => s[0] === id)) ?? offen;
function zeigeTafel() {
  const von = einsteigen();
  $('tafel').hidden = !gewaehlt && !von;
  $('tafelPin').hidden = !!von;
  $('einsteigen').textContent = von ? 'Abbrechen' : 'Hier in den Zug steigen';
  if (von) {
    $('tafelName').textContent = `Ab ${von[1]}`;
    $('tafelText').textContent = 'Wohin soll es gehen? Such ein Ziel oder klicke auf einen Bahnhof.';
    $('besuch').hidden = true;
    return;
  }
  if (!gewaehlt) return;
  const da = pinVon(gewaehlt[0]);
  $('tafelName').textContent = gewaehlt[1];
  $('tafelText').textContent = da ? '' : 'Noch nicht besucht';
  $('besuch').hidden = !da;
  if (da) {
    $('datum').max = heute();
    $('datum').value = da.datum;
    for (const s of document.getElementsByName('sterne')) s.checked = +s.value === da.sterne;
  }
  $('tafelPin').textContent = da ? 'Pin entfernen' : 'Pin setzen';
  $('tafelPin').classList.toggle('setzen', !da);
}
$('tafelPin').onclick = () => pinVon(gewaehlt[0]) ? entfernePin(gewaehlt[0]) : setzePin(gewaehlt);
$('datum').onchange = e => { // feuert schon beim Tippen: nur gültige Tage übernehmen und das Feld nicht anfassen
  if (!e.target.validity.valid) return;
  pinVon(gewaehlt[0]).datum = e.target.value;
  $('tafelText').textContent = speicherePins() ? '' : NICHT_GESPEICHERT;
  zeigeListe();
};
$('datum').onblur = e => {
  if (gewaehlt && !e.target.validity.valid) $('tafelText').textContent = 'Datum nicht gespeichert: Es muss vollständig sein und darf nicht in der Zukunft liegen.';
};
$('sterne').innerHTML = [1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="sterne" id="sterne${n}" value="${n}" aria-label="${n} ${n === 1 ? 'Stern' : 'Sterne'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.6 1.3 6.7-6-3.3-6 3.3 1.3-6.7-5-4.6 6.8-.8z"/></svg></label>`).join('');
$('sterne').onclick = e => {
  if (e.target.name !== 'sterne') return;
  const p = pinVon(gewaehlt[0]), n = +e.target.value;
  p.sterne = n === p.sterne ? 0 : n; // derselbe Stern noch einmal nimmt die Bewertung zurück
  stupse(p, p.a > 0 ? -9 : 9);
  if (p.sterne === 5 && !ruhig.matches) wellen.push({ x: p.x, y: p.y, t: 0, farbe: '255,210,62' });
  nachAenderung();
};
$('tafelZu').onclick = () => { gewaehlt = null; if (einsteigen()) brichAb(); else { zeigeTafel(); wecke(); } };
$('einsteigen').onclick = async () => {
  if (einsteigen()) { brichAb(); return; }
  const s = gewaehlt;
  if (!raumZiel) await wechsleAnsicht();
  if (raum && s) waehleZiel([...s.slice(0, 4), landVonStation(s[0])]);
};

function zeigeHinweis() { // Namensschild am Zeiger
  const h = $('hinweis'), s = zeiger.station, name = flug ? null : s ? s[1] : offen && zeiger.land !== offen ? landVon[zeiger.land]?.name : null;
  h.hidden = !name;
  if (!name) return;
  if (h.textContent !== name) h.textContent = name;
  const [x, y] = s ? aufSchirm(s[2], s[3]) : [zeiger.x, zeiger.y];
  h.style.transform = `translate(${Math.round(klemme(x + 16, 8, W - h.offsetWidth - 8))}px, ${Math.round(klemme(y + 14, 8, H - h.offsetHeight - 8))}px)`;
}

const glatt = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/\bhbf?\b/g, 'hauptbahnhof');
let treffer = [], aktiv = 0;
function suche() {
  const q = glatt($('suche').value.trim()), d = geladen[offen];
  const start = einsteigen();
  const quelle = start ? ziele(q, start) : !q ? [] : offen ? (d?.s ?? []).map(s => ({ name: s[1], alias: s[5], s })) : laender.map(l => ({ name: l.name, l }));
  const rang = e => !q ? 0 : Math.min(...[e.name, e.alias].map(n => { const i = n ? ` ${glatt(n)}`.indexOf(q) : -1; return i < 0 ? 9 : i === 1 ? 0 : /[ \-/(]/.test(` ${glatt(n)}`[i - 1]) ? 1 : 2; }));
  treffer = quelle.map(e => ({ ...e, r: rang(e) })).filter(e => e.r < 9 && !(start && e.s[0] === start[0])).sort((a, b) => a.r - b.r).slice(0, 8);
  aktiv = 0;
  const ul = $('treffer');
  ul.replaceChildren(...treffer.map((e, i) => {
    const li = document.createElement('li');
    li.id = 'treffer' + i; li.role = 'option'; li.ariaSelected = i === 0;
    li.textContent = e.name;
    const zusatz = start ? landVon[e.land].name : e.s ? [e.alias, pinVon(e.s[0]) && 'besucht'].filter(Boolean).join(', ') : e.l.n ? `${zahl(e.l.n)} ${e.l.n === 1 ? 'Bahnhof' : 'Bahnhöfe'}` : 'keine Bahnhöfe';
    if (zusatz) li.append(Object.assign(document.createElement('small'), { textContent: zusatz }));
    li.onpointerdown = ev => { ev.preventDefault(); nimmTreffer(e); };
    return li;
  }));
  if (q && !treffer.length) ul.append(Object.assign(document.createElement('li'), { className: 'leer', textContent: start ? 'Kein Bahnhof gefunden.' : offen ? `Kein Bahnhof in ${landVon[offen].name} heißt so.` : 'Kein Land gefunden.' }));
  markiere(!!q || !!start);
}
function ziele(q, von) { // für die Zugfahrt: große Bahnhöfe in ganz Europa, dazu alle aus den geladenen Ländern; ohne Eingabe ein paar Vorschläge
  const fern = z => Math.hypot(z[2] - von[2], z[3] - von[3]), da = new Set();
  const gross = Object.entries(ZIELE).flatMap(([land, l]) => l.map((z, i) => ({ name: z[1], alias: z[4], s: z, land, i })));
  if (!q) { // nah und bekannt; in Ländern mit wenigen Bahnhöfen ist auch der erste nicht groß
    const rang = e => fern(e.s) + e.i * 6000 + 2e5 * (e.i + 1) / landVon[e.land].n;
    return gross.filter(e => e.i < 6 && fern(e.s) > 6000 && fern(e.s) < 90000).sort((a, b) => rang(a) - rang(b)).slice(0, 8);
  }
  const alle = [...gross, ...Object.entries(geladen).flatMap(([land, d]) => d.s.map(s => ({ name: s[1], alias: s[5], s, land })))];
  return alle.filter(e => !da.has(e.s[0]) && da.add(e.s[0]));
}
function markiere(auf) {
  $('treffer').hidden = !auf;
  $('suche').ariaExpanded = auf;
  [...$('treffer').children].forEach((li, i) => { li.ariaSelected = i === aktiv; });
  if (auf && treffer.length) { $('suche').setAttribute('aria-activedescendant', 'treffer' + aktiv); $('treffer').children[aktiv].scrollIntoView({ block: 'nearest' }); }
  else $('suche').removeAttribute('aria-activedescendant');
}
function nimmTreffer(e) {
  if (!e) return;
  $('suche').value = '';
  suche();
  if (einsteigen()) { fahreNach([...e.s.slice(0, 4), e.land]); return; }
  if (e.l) { location.hash = e.l.id; return; }
  geheZu(e.s, offen);
  $('tafelPin').focus();
}
let wunsch = null; // Station, die gezeigt wird, sobald ihr Land offen ist
function geheZu(s, land) {
  if (land !== offen) { wunsch = s; location.hash = land; return; }
  gewaehlt = s;
  zeigeTafel();
  fliege({ x: s[2], y: s[3], k: Math.min(Math.max(kam.k, 0.09), grenzen()[1]), r: nordenBei(s[2], s[3]) });
}
$('suche').addEventListener('input', suche);
$('suche').addEventListener('focus', suche);
$('suche').addEventListener('blur', () => markiere(false));
$('suche').addEventListener('keydown', e => {
  const schritt = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (schritt && treffer.length) { aktiv = (aktiv + schritt + treffer.length) % treffer.length; markiere(true); e.preventDefault(); }
  if (e.key === 'Escape') { $('suche').value = ''; $('suche').blur(); }
});
$('suchform').addEventListener('submit', e => { e.preventDefault(); nimmTreffer(treffer[aktiv]); });

/* ---------- Sicherung als Datei ---------- */

$('sichern').onclick = () => {
  const name = `bahnhofskarte-${heute()}.json`, url = URL.createObjectURL(new Blob([kiosk.gekauft.length ? JSON.stringify({ ...JSON.parse(pinDaten()), kiosk }) : pinDaten()], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  $('sicherText').textContent = `„${name}“ wird heruntergeladen. Du findest die Datei bei deinen Downloads.`;
};
function istPin([id, d]) { // die Datei kann verändert oder eine ganz andere sein
  if (!/^[nwr]\d+$/.test(id) || !Array.isArray(d)) return false;
  const [land, name, x, y, datum = '', sterne = 0] = d;
  return Object.hasOwn(landVon, land) && typeof name === 'string' && Number.isInteger(x) && Number.isInteger(y)
    && typeof datum === 'string' && (!datum || /^\d{4}-\d\d-\d\d$/.test(datum) && !isNaN(Date.parse(datum)))
    && [0, 1, 2, 3, 4, 5].includes(sterne);
}
$('laden').onclick = () => $('ladeDatei').click();
$('ladeDatei').onchange = async e => { // führt zusammen: löscht nichts, überschreibt nichts, füllt nur Lücken
  const datei = e.target.files[0];
  if (!datei) return;
  let alle = [];
  try { alle = Object.entries(JSON.parse(await datei.text()) ?? {}); } catch { /* keine JSON-Datei: gilt unten als leer */ }
  const regal = pruefeKiosk(alle.find(([id]) => id === 'kiosk')?.[1]);
  alle = alle.filter(([id]) => id !== 'kiosk');
  e.target.value = ''; // sonst löst dieselbe Datei beim nächsten Mal nichts aus
  const gut = alle.filter(istPin);
  if (!gut.length) { $('sicherText').textContent = `In „${datei.name}“ sind keine Bahnhofs-Pins. Es wurde nichts geändert.`; return; }
  let neue = 0;
  for (const [id, d] of gut) {
    const da = pinVon(id);
    if (da) { da.datum ||= d[4] ?? ''; da.sterne ||= d[5] ?? 0; continue; }
    pins = pins.filter(p => p.id !== id);
    pins.push(neuerPin(id, d, ruhig.matches ? 1 : 0));
    neue++;
  }
  if (regal.gekauft.length) { // Einkäufe zusammenlegen; was hier gerade ausgewählt ist, bleibt
    kiosk.gekauft = [...new Set([...kiosk.gekauft, ...regal.gekauft])];
    if (kiosk.pin === 'rot') kiosk.pin = regal.pin;
    if (kiosk.zug === 'ice') kiosk.zug = regal.zug;
    speichereKiosk();
  }
  const doppelt = gut.length - neue, schlecht = alle.length - gut.length;
  $('sicherText').textContent = [`${zahl(neue)} ${neue === 1 ? 'neuer Pin' : 'neue Pins'} geladen`, doppelt && `${zahl(doppelt)} ${doppelt === 1 ? 'war' : 'waren'} schon da`,
    schlecht && `${zahl(schlecht)} ${schlecht === 1 ? 'Eintrag war' : 'Einträge waren'} unlesbar`].filter(Boolean).join(', ') + '.';
  if (!nachAenderung()) $('sicherText').textContent += ' ' + NICHT_GESPEICHERT;
};

/* ---------- Start ---------- */

function zeige() { // Adresse #DE öffnet Deutschland, leer zeigt Europa; so funktioniert auch „Zurück“ im Browser
  const id = landVon[location.hash.slice(1)] ? location.hash.slice(1) : null;
  const war = offen, weiter = nahtlos;
  nahtlos = false;
  if (!weiter && fahrt) steigeAus(); // „Europa“ oder „Zurück“ im Browser: erst aussteigen
  if (id !== offen) { offen = id; if (!id || !weiter || !war) gewaehlt = null; }
  if (!id || !weiter) wandert = false;
  if (id) lade(id);
  zeiger.land = zeiger.station = null;
  $('suche').value = '';
  zeigeStand();
  zeigeTafel();
  const s = wunsch;
  wunsch = null;
  if (s && id) geheZu(s, id);
  else if (!weiter) fliege(ansicht(id));
  else { if (id && !war && zoomZiel) zoomZiel.k = Math.max(zoomZiel.k, ansicht(id).k * 0.6); wecke(); }
}
function messe() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  for (const c of [grund, oben]) { c.width = W * dpr; c.height = H * dpr; }
  raum?.groesse();
  neuZeichnen = true;
}
new ResizeObserver(() => document.body.style.setProperty('--fuss', document.querySelector('footer').offsetHeight + 'px')).observe(document.querySelector('footer')); // mit Bildquelle wird die Fußzeile höher
addEventListener('resize', () => { messe(); if (offen || fahrt) wecke(); else fliege(ansicht(null), 0.3); });
addEventListener('hashchange', () => { if ((landVon[location.hash.slice(1)]?.id ?? null) !== offen) zeige(); }); // zwei Wechsel kurz nacheinander melden sich zweimal mit derselben Adresse
addEventListener('storage', e => { if (e.key === SPEICHER || e.key === KIOSK) { lesePins(); leseKiosk(); zeigeStand(); zeigeTafel(); wecke(); } }); // zweiter Tab

messe();
lesePins();
starteKiosk();
Object.assign(kam, ansicht(null));
zeige();
for (const f of ['relief', 'fluesse']) ladeSkript(`data/${f}.js`).catch(() => {}); // fehlen sie, bleibt die Karte flach und ohne Flüsse
