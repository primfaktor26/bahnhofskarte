'use strict';
// Koordinaten: Karteneinheit = 10 m, y nach unten (siehe tools/daten-bauen.mjs).
// Kamera: Kartenpunkt (x, y) in Bildschirmmitte, k = Pixel je Einheit, r = Drehung.

const $ = id => document.getElementById(id);
const [grund, oben] = [$('karte'), $('pins')];
const [ctx, pctx] = [grund.getContext('2d', { alpha: false }), oben.getContext('2d')];
const ruhig = matchMedia('(prefers-reduced-motion: reduce)');
const klemme = (v, a, b) => Math.max(a, Math.min(b, v));
const zahl = n => n.toLocaleString('de-DE');

const MEER = '#a9dcf5', KUESTE = '#d6f3fd', TINTE = '#17324f', UMLAND = [226, 225, 215], GEDIMMT = [238, 240, 236], SCHATTEN = [104, 128, 150];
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

function geometrie(listen, zu) {
  const linien = listen.map(l => {
    const p = new Int32Array(l.length);
    let x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < l.length; i += 2) {
      p[i] = x += l[i]; p[i + 1] = y += l[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { p, x0, y0, x1, y1 };
  });
  return { linien, zu, pfad: null, fuer: null };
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
      path.lineTo(x = X, y = Y);
    }
    if (g.zu) path.closePath();
  }
  g.pfad = path; g.fuer = b;
  bauzeit += performance.now() - start;
  return path;
}
function pruefeBlick() {
  const ecken = [[0, 0], [W, 0], [0, H], [W, H]].map(e => aufKarte(...e)), xs = ecken.map(e => e[0]), ys = ecken.map(e => e[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  sicht = { x0, y0, x1, y1 };
  bauzeit = 0;
  if (x0 >= blick.x0 && x1 <= blick.x1 && y0 >= blick.y0 && y1 <= blick.y1 && kam.k < blick.k * 1.5 && kam.k > blick.k / 1.7) return;
  const rx = (x1 - x0) * 0.4, ry = (y1 - y0) * 0.4;
  blick = { x0: x0 - rx, y0: y0 - ry, x1: x1 + rx, y1: y1 + ry, k: kam.k * 1.2 };
}

const laender = EUROPA.laender.map(l => ({ ...l, geo: geometrie(l.form, true), ganz: pfad(geometrie(l.form, true), ALLES), farbe: FARBEN.find(f => f[1].includes(l.id))[0], hub: 0, vHub: 0, hell: 0 }));
const landVon = Object.fromEntries(laender.map(l => [l.id, l]));
const umland = geometrie(EUROPA.umland, true), seen = geometrie(EUROPA.seen, true);
// Meer, das zur Küste hin heller wird: einmal grob vorgezeichnet (1 Bildpunkt = 8 km) und dann nur noch vergrößert
const MEERBOX = [-840000, -408000, 1696000, 912000]; // x, y, Breite, Höhe
const meerbild = vorlage(2120, k => {
  k.fillStyle = MEER; k.fillRect(0, 0, 2120, 1140);
  k.fillStyle = k.shadowColor = KUESTE;
  for (const weich of [44, 14]) {
    k.shadowBlur = weich;
    k.setTransform(1 / 800, 0, 0, 1 / 800, -MEERBOX[0] / 800, -MEERBOX[1] / 800);
    for (const p of [pfad(geometrie(EUROPA.umland, true), ALLES), ...laender.map(l => l.ganz)]) k.fill(p, 'evenodd');
  }
}, 1140);

const geladen = {}; // je Land: Stationen, Schienen, feiner Umriss
function landGeladen(id, d) { // wird von data/<Land>.js aufgerufen
  // Typischer Abstand zum nächsten Nachbarn (Stichprobe): danach richtet sich die Größe der Punkte.
  const probe = d.s.filter((_, i) => i % Math.ceil(d.s.length / 100) === 0).map(a => {
    let nah = 1e18;
    for (const b of d.s) { const q = (a[2] - b[2]) ** 2 + (a[3] - b[3]) ** 2; if (q < nah && a !== b) nah = q; }
    return Math.sqrt(nah);
  }).sort((a, b) => a - b);
  geladen[id] = { s: d.s, abstand: probe[probe.length >> 1] ?? 1e9, schienen: geometrie(d.r), form: geometrie(d.form, true), alpha: 0 };
  if (id === offen) zeigeStand();
  if (offen) wecke();
}
const bestellt = new Set();
function lade(id) {
  if (geladen[id] || bestellt.has(id)) return;
  bestellt.add(id);
  const s = document.createElement('script');
  s.src = `data/${id}.js`;
  s.onerror = () => { s.remove(); setTimeout(() => bestellt.delete(id), 3000); if (offen === id) $('stand').textContent = 'Die Bahnhöfe konnten nicht geladen werden. Der Ordner „data“ muss neben index.html liegen.'; };
  document.head.append(s);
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
let nahtlos = false; // Land per Mausrad oder Finger gewechselt: Die Kamera läuft weiter, statt neu loszufliegen

const aufSchirm = (x, y) => {
  const c = Math.cos(kam.r), s = Math.sin(kam.r), dx = x - kam.x, dy = y - kam.y;
  return [W / 2 + kam.k * (c * dx - s * dy), H / 2 + kam.k * (s * dx + c * dy)];
};
const aufKarte = (px, py) => {
  const c = Math.cos(kam.r), s = Math.sin(kam.r), dx = (px - W / 2) / kam.k, dy = (py - H / 2) / kam.k;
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
const grenzen = () => { const k = ansicht(null).k; return [k * 0.85, Math.max(kam.k, offen ? Math.max(0.4, ansicht(offen).k * 2) : k * 7)]; };

function fliege(ziel, dauer = 1.15) {
  zoomZiel = schwung = null;
  flug = { von: { ...kam }, ziel: { ...kam, ...ziel }, t: 0, dauer: ruhig.matches ? 0.001 : dauer };
  wecke();
}
function schiebe(dx, dy) { // Karte um Bildschirmpixel verschieben, die Mitte bleibt in Europa
  const c = Math.cos(kam.r), s = Math.sin(kam.r), b = offen ? GANZ : EUROPABOX;
  // Steht die Mitte schon außerhalb, darf sie nur nicht weiter hinaus.
  kam.x = klemme(kam.x - (c * dx + s * dy) / kam.k, Math.min(b[0], kam.x), Math.max(b[2], kam.x));
  kam.y = klemme(kam.y - (-s * dx + c * dy) / kam.k, Math.min(b[1], kam.y), Math.max(b[3], kam.y));
}
function zoomeAuf(k, px, py, r = kam.r) { // der Kartenpunkt unter (px, py) bleibt stehen
  const [x, y] = aufKarte(px, py);
  kam.k = k; kam.r = r; anker = [px, py];
  const [nx, ny] = aufSchirm(x, y);
  schiebe(px - nx, py - ny);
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
  const b = landVon[offen].box;
  if (!wandert && kam.x > b[0] && kam.x < b[2] && kam.y > b[1] && kam.y < b[3]) return;
  const id = landBei(W / 2, H / 2);
  if (id && id !== offen) { nahtlos = wandert = true; location.replace('#' + id); } // replace: „Zurück“ im Browser führt nicht durch jedes gestreifte Land
}
function nordenBei(x, y) { // Drehung, bei der an diesem Ort Norden oben ist: Projektion aus tools/daten-bauen.mjs umkehren und ein Stück nach Norden gehen
  const S = Math.sin(52 * Math.PI / 180), C = Math.cos(52 * Math.PI / 180), r = Math.hypot(x, y) || 1, c = 2 * Math.asin(r / 2 / 637100), s = Math.sin(c);
  const breite = Math.asin(Math.cos(c) * S - y * s * C / r), laenge = Math.atan2(x * s, r * C * Math.cos(c) + y * S * s);
  const punkt = b => { const k = 1 / Math.sqrt(1 + S * Math.sin(b) + C * Math.cos(b) * Math.cos(laenge)); return [k * Math.cos(b) * Math.sin(laenge), k * (C * Math.sin(b) - S * Math.cos(b) * Math.cos(laenge))]; };
  const [x0, y0] = punkt(breite), [x1, y1] = punkt(breite + 1e-4);
  return -Math.atan2(x1 - x0, y1 - y0);
}
function zoome(faktor, px = W / 2, py = H / 2) {
  if (flug) return;
  const [min, max] = grenzen(), hinein = faktor > 1, alt = zoomZiel;
  zoomZiel = { k: klemme((alt?.hinein === hinein ? alt.k : kam.k) * faktor, min, max), hinein, tempo: alt?.tempo ?? 0 };
  anker = [px, py];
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
  return { id, land, name, x, y, datum, sterne, eigen, a: 0, va: 0, l: 0, vl: 0, t: flugzeit, weg: false, px: null, py: null };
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
  wecke();
  return ok;
}
function stupse(p, kraft) { if (!ruhig.matches) p.va += kraft; }

const FLUGZEIT = 0.75, PINHOEHE = 40;
const pinGroesse = () => 0.55 + 0.45 * fokus;
const hubFaktor = l => { // kleine Länder wachsen stärker, damit man sie überhaupt sieht
  const px = Math.max(l.box[2] - l.box[0], l.box[3] - l.box[1]) * kam.k;
  return 1 + l.hub * klemme(56 / px - 1, 0.13, 30);
};
function pinFuss(p) {
  const l = landVon[p.land];
  if (!l || l.hub < 0.001) return aufSchirm(p.x, p.y);
  const f = hubFaktor(l);
  return aufSchirm(l.mitte[0] + (p.x - l.mitte[0]) * f, l.mitte[1] + (p.y - l.mitte[1]) * f);
}
const wellen = [];

function bewegePins(dt) { // Feder je Pin; angetrieben davon, wie schnell sich die Karte unter ihm bewegt
  let wach = false;
  for (const p of pins) {
    const [x, y] = pinFuss(p);
    const vx = p.px === null || flug ? 0 : (x - p.px) / dt, vy = p.px === null || flug ? 0 : (y - p.py) / dt;
    p.px = x; p.py = y;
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

const kopfVon = p => { const h = PINHOEHE * pinGroesse() * (1 + p.l); return [p.px + Math.sin(p.a) * h, p.py - Math.cos(p.a) * h]; };

function zeichnePin(p) {
  let x = p.px, y = p.py, g = pinGroesse(), a = p.a, deckung = 1;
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
  } else pctx.drawImage(gold ? GOLD : ROT, x + kx - r, y + ky - r, 2 * r, 2 * r);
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
    ctx.setTransform(m[0] * f, m[1] * f, m[2] * f, m[3] * f, e + versatz * dpr * 0.6, g + versatz * dpr);
    ctx.fillStyle = '#04202a88'; ctx.fill(form, 'evenodd');
  }
  ctx.setTransform(m[0] * f, m[1] * f, m[2] * f, m[3] * f, e, g);
  ctx.fillStyle = farbe; ctx.fill(form, 'evenodd');
  return kam.k * f;
}

function zeichneKarte() {
  pruefeBlick();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = MEER; ctx.fillRect(0, 0, grund.width, grund.height);
  // Länder, deren Bahnhöfe gerade zu sehen sind; das offene zuletzt, damit sein Schatten auf die Nachbarn fällt
  const nah = fokus > 0 ? laender.filter(l => geladen[l.id]?.alpha > 0).sort((a, b) => (a.id === offen) - (b.id === offen)) : [];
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
    ctx.fillStyle = ctx.strokeStyle = l.hub > 0.01 && !fokus ? rgb(l.farbe, SCHATTEN, 0.75 * klemme(l.hub, 0, 1)) : farbe(l);
    ctx.fill(pfad(l.geo), 'evenodd'); if (fuge && l.id !== offen) ctx.stroke(pfad(l.geo));
  }
  ctx.lineWidth = 1.5 / kam.k;
  const grenze = (l, geo, t) => { ctx.strokeStyle = rgb(l.farbe.map(v => v * 0.62), l.farbe, t); ctx.stroke(pfad(geo)); }; // im dunkleren Ton des Landes
  for (const l of laender) if (!nah.includes(l)) grenze(l, l.geo, 0.5 * fokus);
  for (const l of nah) zeichneLand(l, pfad(geladen[l.id].form), farbe(l), l.id === offen || !offen ? 5 * fokus * einzeln : 0);
  ctx.setTransform(...m);
  ctx.lineWidth = 1.5 / kam.k;
  if (einzeln < 1) for (const l of nah) grenze(l, geladen[l.id].form, 0.3 + 0.7 * einzeln);
  ctx.fillStyle = KUESTE; ctx.fill(pfad(seen), 'evenodd');

  sichtbar = [];
  const belegt = [];
  for (const l of laender) if (nah.includes(l)) zeichneBahnhoefe(geladen[l.id], l, belegt);
  if (fokus < 1) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1 - fokus;
    for (const l of laender) if (l.hub < 0.01) zeichneLandname(l);
    ctx.globalAlpha = 1;
    // Angehobenes Land ganz oben, samt seinen Seen
    for (const l of laender) if (l.hub >= 0.01) {
      const k = zeichneLand(l, l.ganz, rgb(l.farbe, [255, 255, 255], 0.35 * klemme(l.hub, 0, 1)), 9 * l.hub);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * klemme(l.hub, 0, 1) / k; ctx.stroke(l.ganz);
      ctx.save(); ctx.clip(l.ganz, 'evenodd'); ctx.fillStyle = KUESTE; ctx.fill(pfad(seen), 'evenodd'); ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      zeichneLandname(l);
    }
  }
}

function text(c, t, x, y, hof) {
  c.strokeStyle = hof; c.lineWidth = 3.5; c.lineJoin = 'round';
  c.strokeText(t, x, y); c.fillText(t, x, y);
}
function zeichneLandname(l) {
  const [x, y] = aufSchirm(...l.mitte), b = (l.box[2] - l.box[0]) * kam.k, h = (l.box[3] - l.box[1]) * kam.k;
  if (b < 5 && l.hub < 0.01) { // Zwergstaaten als Punkt, damit man sie findet
    ctx.fillStyle = rgb(l.farbe); ctx.strokeStyle = TINTE; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill(); ctx.stroke();
    return;
  }
  let px = klemme(Math.sqrt(b * h) * 0.13, 11, 24);
  ctx.font = schrift(px); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = TINTE;
  px *= Math.min(1, b * 0.9 / ctx.measureText(l.name).width); // schrumpfen, bis der Name ins Land passt
  if (px < 10 && l.hub < 0.01) return;
  px = Math.max(px, 17 * klemme(l.hub, 0, 1));
  const hof = rgb(l.farbe, [255, 255, 255], 0.35 * klemme(l.hub, 0, 1));
  ctx.font = schrift(px);
  text(ctx, l.name, x, l.besucht ? y - px * 0.45 : y, hof);
  if (l.besucht) { ctx.font = schrift(Math.max(px * 0.8, 10)); text(ctx, anteil(l), x, y + px * 0.6, hof); }
}

let sichtbar = []; // [Station, x, y, Rang im Land von 0 bis 1] aller Stationen im Bild
const breiten = new Map();
function zeichneBahnhoefe(d, l, belegt) { // belegt: Rechtecke, in denen schon ein Name steht
  const n = d.s.length;
  const deckung = d.alpha * fokus;
  if (!deckung) return;
  const hier = []; // [Index, x, y], wichtigste zuerst
  const c = Math.cos(kam.r) * kam.k, s = Math.sin(kam.r) * kam.k;
  for (let i = 0; i < n; i++) {
    const dx = d.s[i][2] - kam.x, dy = d.s[i][3] - kam.y, x = W / 2 + c * dx - s * dy, y = H / 2 + s * dx + c * dy;
    if (x > -20 && x < W + 20 && y > -20 && y < H + 20) { hier.push([i, x, y]); sichtbar.push([d.s[i], x, y, i / n]); }
  }
  // Punktgröße richtet sich danach, wie dicht die Bahnhöfe auf dem Schirm liegen.
  const r0 = klemme(d.abstand * kam.k * 0.36, 1.05, 5);

  ctx.globalAlpha = deckung;
  ctx.setTransform(...matrix());
  ctx.strokeStyle = 'rgba(23,50,79,.5)'; ctx.lineWidth = klemme(r0 * 0.6, 0.7, 2.4) / kam.k; ctx.stroke(pfad(d.schienen));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const radius = i => r0 * (i < n * 0.02 ? 1.7 : i < n * 0.1 ? 1.3 : 1) * (d.s[i][4] ? 0.8 : 1);
  const kreise = (farbe, mehr, ab) => {
    ctx.fillStyle = farbe; ctx.beginPath();
    for (const [i, x, y] of hier) { const r = radius(i); if (r > ab) { ctx.moveTo(x + r + mehr, y); ctx.arc(x, y, r + mehr, 0, 7); } }
    ctx.fill();
  };
  kreise(TINTE, klemme(r0 * 0.35, 0, 1.4), 0);
  kreise('#fff', 0, 2);

  // Namen: wichtigste zuerst, nur wo Platz ist
  ctx.font = schrift(14, 500); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = TINTE;
  const hof = rgb(l.farbe);
  for (const [i, x, y] of hier.slice(0, 110)) {
    const name = d.s[i][1];
    if (!breiten.has(name)) breiten.set(name, ctx.measureText(name).width);
    const x0 = x + radius(i) + 5, x1 = x0 + breiten.get(name), y0 = y - 9, y1 = y + 9;
    if (x1 > W || belegt.some(b => x0 < b[2] + 8 && x1 > b[0] - 8 && y0 < b[3] && y1 > b[1])) continue;
    belegt.push([x0, y0, x1, y1]);
    text(ctx, name, x0, y, hof);
  }
  ctx.globalAlpha = 1;
}

function zeichneOben() {
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pctx.clearRect(0, 0, W, H);
  const d = geladen[offen], ring = zeiger.station ?? (gewaehlt && !pinVon(gewaehlt[0]) ? gewaehlt : null);
  if (d && ring && fokus > 0.5) {
    const [x, y] = aufSchirm(ring[2], ring[3]);
    pctx.fillStyle = '#fff'; pctx.strokeStyle = '#17408f'; pctx.lineWidth = 4;
    pctx.beginPath(); pctx.arc(x, y, 7, 0, 7); pctx.fill(); pctx.stroke();
  }
  for (const w of wellen) {
    const [x, y] = aufSchirm(w.x, w.y);
    pctx.strokeStyle = `rgba(${w.farbe},${1 - w.t})`; pctx.lineWidth = 4 * (1 - w.t);
    pctx.beginPath(); pctx.ellipse(x, y, 6 + 42 * w.t, 4 + 28 * w.t, 0, 0, 7); pctx.stroke();
  }
  for (const p of [...pins].sort((a, b) => a.py - b.py)) if (p.px !== null) zeichnePin(p);
}

/* ---------- Takt ---------- */

let laeuft = false, zuletzt = 0;
function wecke() { if (!laeuft) { laeuft = true; zuletzt = 0; requestAnimationFrame(takt); } }

// Gedämpfte Feder ohne Überschwingen: Das Tempo ändert sich nie sprunghaft, einzelne Radrasten verschmelzen zu einer Bewegung.
function feder(x, tempo, ziel, staerke, dt) {
  const a = x - ziel, c = tempo + staerke * a, f = Math.exp(-staerke * dt);
  return [ziel + (a + c * dt) * f, (tempo - staerke * c * dt) * f];
}
const norden = () => !offen ? 0 : wandert ? nordenBei(kam.x, kam.y) : landVon[offen].dreh;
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

function takt(t) {
  const dt = zuletzt ? klemme((t - zuletzt) / 1000, 0.001, 0.034) : 1 / 60;
  zuletzt = t;
  let wach = false;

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
  if (!flug && (zoomZiel || drehTempo || Math.abs(kam.r - norden()) > 3e-4)) {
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
  einzeln = fokus ? blende(einzeln, wandert ? 0 : 1) : 1;
  const rand = 0.1 * (sicht.x1 - sicht.x0); // kurz vor dem Bildrand schon laden
  for (const l of laender) {
    const nah = wandert && kam.k > NACHBARN_AB && l.box[0] < sicht.x1 + rand && l.box[2] > sicht.x0 - rand && l.box[1] < sicht.y1 + rand && l.box[3] > sicht.y0 - rand, d = geladen[l.id];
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
  for (const w of wellen) w.t += dt / 0.55;
  while (wellen[0]?.t >= 1) wellen.shift();
  if (wellen.length || funkelt()) wach = true;
  if (!ruhig.matches) uhr = t / 1000;

  if (karteBewegt) zeichneKarte();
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
  if (!offen) { const id = landBei(px, py); if (id) location.hash = id; return; }
  const p = pinBei(px, py), s = p ? [p.id, p.name, p.x, p.y] : stationBei(px, py, tippen ? 28 : 18);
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

oben.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  oben.setPointerCapture(e.pointerId);
  finger.set(e.pointerId, [e.clientX, e.clientY]);
  if (finger.size === 1) gezogen = 0;
  tempo = [0, 0]; schwung = zoomZiel = null;
  document.activeElement.blur();
});
oben.addEventListener('pointermove', e => {
  if (!finger.has(e.pointerId)) { if (e.pointerType === 'mouse') schaue(e.clientX, e.clientY); return; }
  const m0 = mitteFinger(), s0 = finger.size === 2 && spanne();
  finger.set(e.pointerId, [e.clientX, e.clientY]);
  if (flug) return;
  const m1 = mitteFinger(), dx = m1[0] - m0[0], dy = m1[1] - m0[1];
  gezogen += Math.hypot(dx, dy) + (s0 ? 10 : 0);
  if (gezogen < 5) return;
  oben.classList.add('zieht');
  zeiger.land = zeiger.station = null;
  anker = m1;
  schiebe(dx, dy);
  if (s0) { const [min, max] = grenzen(); zoomeAuf(klemme(kam.k * spanne() / s0, min, max), ...m1); pruefeStufe(spanne() > s0, ...m1); }
  const jetzt = performance.now(), dt = Math.max(8, jetzt - zuletztBewegt) / 1000;
  zuletztBewegt = jetzt;
  tempo = tempo.map((v, i) => v * 0.6 + 0.4 * [dx, dy][i] / dt);
  neuZeichnen = true;
  wecke();
});
function loslassen(e) {
  if (!finger.delete(e.pointerId) || finger.size) return;
  oben.classList.remove('zieht');
  if (e.type === 'pointercancel' || flug) return;
  if (gezogen >= 5 && offen && kam.k < ansicht(offen).k * 0.59) { zoome(ansicht(offen).k * 0.6 / kam.k, ...anker); return; } // kleines Land aufgezogen: ganz herangleiten
  if (gezogen < 5) klick(e.clientX, e.clientY, e.pointerType !== 'mouse');
  else if (performance.now() - zuletztBewegt < 60 && !ruhig.matches) schwung = tempo.map(v => klemme(v, -2600, 2600));
  wecke();
}
oben.addEventListener('pointerup', loslassen);
oben.addEventListener('pointercancel', loslassen);
oben.addEventListener('pointerleave', vergissZeiger);
oben.addEventListener('wheel', e => {
  e.preventDefault();
  const schritt = klemme(e.deltaY * (e.deltaMode ? 30 : 1), -180, 180);
  zoome(Math.exp(-schritt * (e.ctrlKey ? 0.01 : 0.0024)), e.clientX, e.clientY);
}, { passive: false });
$('rein').onclick = () => zoome(1.9);
$('raus').onclick = () => zoome(1 / 1.9);

addEventListener('keydown', e => {
  if (e.target === $('suche') || e.target.tagName === 'INPUT' && e.key !== 'Escape' || e.ctrlKey || e.metaKey || e.altKey) return;
  const weg = { ArrowLeft: [900, 0], ArrowRight: [-900, 0], ArrowUp: [0, 900], ArrowDown: [0, -900] }[e.key];
  if (weg && !flug) { schwung = weg; wecke(); e.preventDefault(); }
  else if (e.key === '+') zoome(1.9);
  else if (e.key === '-') zoome(1 / 1.9);
  else if (e.key === 'Escape') { if (gewaehlt) { gewaehlt = null; zeigeTafel(); wecke(); } else location.hash = ''; }
});

/* ---------- Schilder und Suche ---------- */

// Zwei Nachkommastellen: So verändert selbst in Russland (8.602 Bahnhöfe) jeder einzelne die Zahl.
const anteil = l => (l.besucht / l.n).toLocaleString('de-DE', { style: 'percent', minimumFractionDigits: l.besucht % l.n ? 2 : 0, maximumFractionDigits: 2 });
function zeigeStand() {
  zeigeListe();
  const da = pins.filter(p => !p.weg), l = landVon[offen];
  for (const x of laender) x.besucht = 0;
  for (const p of da) if (landVon[p.land]?.n) landVon[p.land].besucht++;
  neuZeichnen = true;
  $('prozent').hidden = !l?.n;
  $('prozent').textContent = l?.n ? anteil(l) : '';
  $('ort').textContent = l ? l.name : 'Europa';
  $('zurueck').hidden = !l;
  $('suche').placeholder = l ? 'Bahnhof suchen' : 'Land suchen';
  $('suche').setAttribute('aria-label', l ? `Bahnhof in ${l.name} suchen` : 'Land suchen');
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
function zeigeTafel() {
  $('tafel').hidden = !gewaehlt;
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
$('tafelZu').onclick = () => { gewaehlt = null; zeigeTafel(); wecke(); };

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
  const quelle = !q ? [] : offen ? (d?.s ?? []).map(s => ({ name: s[1], alias: s[5], s })) : laender.map(l => ({ name: l.name, l }));
  const rang = e => Math.min(...[e.name, e.alias].map(n => { const i = n ? ` ${glatt(n)}`.indexOf(q) : -1; return i < 0 ? 9 : i === 1 ? 0 : /[ \-/(]/.test(` ${glatt(n)}`[i - 1]) ? 1 : 2; }));
  treffer = quelle.map(e => ({ ...e, r: rang(e) })).filter(e => e.r < 9).sort((a, b) => a.r - b.r).slice(0, 8);
  aktiv = 0;
  const ul = $('treffer');
  ul.replaceChildren(...treffer.map((e, i) => {
    const li = document.createElement('li');
    li.id = 'treffer' + i; li.role = 'option'; li.ariaSelected = i === 0;
    li.textContent = e.name;
    const zusatz = e.s ? [e.alias, pinVon(e.s[0]) && 'besucht'].filter(Boolean).join(', ') : e.l.n ? `${zahl(e.l.n)} ${e.l.n === 1 ? 'Bahnhof' : 'Bahnhöfe'}` : 'keine Bahnhöfe';
    if (zusatz) li.append(Object.assign(document.createElement('small'), { textContent: zusatz }));
    li.onpointerdown = ev => { ev.preventDefault(); nimmTreffer(e); };
    return li;
  }));
  if (q && !treffer.length) ul.append(Object.assign(document.createElement('li'), { className: 'leer', textContent: offen ? `Kein Bahnhof in ${landVon[offen].name} heißt so.` : 'Kein Land gefunden.' }));
  markiere(!!q);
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
  const name = `bahnhofskarte-${heute()}.json`, url = URL.createObjectURL(new Blob([pinDaten()], { type: 'application/json' }));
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
  neuZeichnen = true;
}
addEventListener('resize', () => { messe(); if (offen) wecke(); else fliege(ansicht(null), 0.3); });
addEventListener('hashchange', zeige);
addEventListener('storage', e => { if (e.key === SPEICHER) { lesePins(); zeigeStand(); zeigeTafel(); wecke(); } }); // zweiter Tab

messe();
lesePins();
Object.assign(kam, ansicht(null));
zeige();
