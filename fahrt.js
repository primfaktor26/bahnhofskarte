'use strict';
// Zugfahrt in der 3D-Ansicht: Weg über die echten Gleise suchen, Strecke verlegen, fahren. Gezeichnet wird in raum.js.

/* ---------- Wegsuche ---------- */

// Netz aus den Gleislinien (Listen x, y, x, y …). Die Linien sind vereinfacht: Wo eine auf eine andere trifft, fehlt dort oft der
// gemeinsame Punkt, und an Grenzen klaffen Lücken. Deshalb bekommt jedes Ende Verbindungen zu dem, was direkt daneben liegt.
function baueNetz(gleise) {
  const xs = [], ys = [], nachbarn = [], enden = new Set(), von = [], nach = [];
  const FACH = 1 << 18, streue = (x, y) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 14; // Streutabellen aus Zahlenfeldern: viel schneller als Map
  const neuer = (x, y) => { nachbarn.push([]); ys.push(y); return xs.push(x) - 1; };
  const kopf = new Int32Array(FACH).fill(-1), naechster = [];
  const knoten = (x, y) => { const h = streue(x, y); let n = kopf[h]; while (n >= 0 && (xs[n] !== x || ys[n] !== y)) n = naechster[n]; if (n < 0) { n = neuer(x, y); naechster[n] = kopf[h]; kopf[h] = n; } return n; };
  const verbinde = (a, b, mal = 1) => { const l = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]) * mal; nachbarn[a].push(b, l); nachbarn[b].push(a, l); };
  for (const l of gleise) {
    let a = knoten(l[0], l[1]);
    enden.add(a);
    for (let i = 2; i < l.length; i += 2) {
      const b = knoten(l[i], l[i + 1]);
      if (a !== b) { verbinde(a, b); von.push(a); nach.push(b); }
      a = b;
    }
    enden.add(a);
  }
  // Raster mit 60 Einheiten je Feld: welche Gleisstücke liegen wo?
  const felder = new Int32Array(FACH).fill(-1), stueck = [], weiter = [];
  for (let k = 0; k < von.length; k++) {
    const x = xs[von[k]], y = ys[von[k]], dx = xs[nach[k]] - x, dy = ys[nach[k]] - y, n = Math.ceil(Math.hypot(dx, dy) / 30);
    for (let i = 0, zuletzt = -1; i <= n; i++) { const h = streue(Math.floor((x + dx * i / n) / 60), Math.floor((y + dy * i / n) / 60)); if (h !== zuletzt) { weiter.push(felder[h]); felder[h] = stueck.push(k) - 1; zuletzt = h; } }
  }
  const umkreis = (x, y, r, tu) => { // alle Gleisstücke näher als r, dazu der Fußpunkt (Anteil t zwischen den Enden)
    for (let i = Math.floor((x - r) / 60); i <= Math.floor((x + r) / 60); i++) for (let j = Math.floor((y - r) / 60); j <= Math.floor((y + r) / 60); j++) for (let e = felder[streue(i, j)]; e >= 0; e = weiter[e]) {
      const k = stueck[e], ax = xs[von[k]], ay = ys[von[k]], dx = xs[nach[k]] - ax, dy = ys[nach[k]] - ay, t = klemme(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1), u = ax + dx * t - x, v = ay + dy * t - y, q = u * u + v * v;
      if (q < r * r) tu(k, Math.sqrt(q), u, v, t);
    }
  };

  const teil = [], wurzel = i => { while ((teil[i] ??= i) !== i) i = teil[i] = teil[teil[i]] ?? teil[i]; return i; }; // zusammenhängende Teile
  for (let k = 0; k < von.length; k++) teil[wurzel(von[k])] = wurzel(nach[k]);
  const muendungen = new Map(); // Gleisstück -> [[t, Knoten]]: Dort wird es geteilt, damit man von Einmündung zu Einmündung fahren kann
  const muende = (k, t, n) => { const m = muendungen.get(k); if (!m) muendungen.set(k, [[t, n]]); else if (!m.some(q => q[1] === n)) m.push([t, n]); teil[wurzel(n)] = wurzel(von[k]); };
  for (const e of enden) umkreis(xs[e], ys[e], 7, (k, d, u, v, t) => { if (von[k] !== e && nach[k] !== e) muende(k, t, e); });
  for (const e of enden) { // Lücken bis 1,5 km: ein loses Ende in Fahrtrichtung verlängern, ein abgeschnittener Teil sucht rundum
    const lose = nachbarn[e].length === 2, w = wurzel(e), rx = xs[e] - xs[nachbarn[e][0]], ry = ys[e] - ys[nachbarn[e][0]], r = Math.hypot(rx, ry);
    let best = null;
    umkreis(xs[e], ys[e], 150, (k, d, u, v, t) => { if (d < (best?.[1] ?? 1e9) && von[k] !== e && nach[k] !== e && (lose && d > 7 && u * rx + v * ry > 0.5 * d * r || d < 60 && wurzel(von[k]) !== w)) best = [k, d, u, v, t]; });
    if (best) { const n = neuer(xs[e] + best[2], ys[e] + best[3]); verbinde(e, n, 3); teil[n] = w; muende(best[0], best[4], n); }
  }
  for (const [k, m] of muendungen) { let a = von[k]; for (const [, n] of m.sort((p, q) => p[0] - q[0])) { verbinde(a, n); a = n; } verbinde(a, nach[k]); }
  return { xs, ys, nachbarn, wurzel, beiBahnhof(x, y) { // Teilnetz -> [Knoten, Abstand] in Bahnhofsnähe
    const da = new Map();
    umkreis(x, y, 200, (k, d) => { const w = wurzel(von[k]), m = da.get(w) ?? da.set(w, new Map()).get(w); for (const n of [von[k], nach[k], ...(muendungen.get(k) ?? []).map(q => q[1])]) m.set(n, Math.min(m.get(n) ?? 1e9, d + 0.3 * Math.hypot(xs[n] - x, ys[n] - y))); });
    return da;
  } };
}

// Kürzester Weg (A*). Gemerkt wird je Knoten mit Fahrtrichtung, denn ein Zug kann an einer Weiche nicht spitz abbiegen.
function sucheStrecke(netz, von, nach) {
  const { xs, ys, nachbarn } = netz, luft = n => Math.hypot(xs[n] - nach[0], ys[n] - nach[1]);
  const starts = netz.beiBahnhof(...von), ziele = netz.beiBahnhof(...nach), naechster = m => Math.min(...m.values());
  // Bahnhöfe liegen oft an mehreren getrennten Netzen (Fernbahn, U-Bahn): eins nehmen, das beide berührt.
  const w = [...starts.keys()].filter(w => ziele.has(w)).sort((a, b) => naechster(starts.get(a)) + naechster(ziele.get(a)) - naechster(starts.get(b)) - naechster(ziele.get(b)))[0];
  if (w === undefined) return null;
  const nur = m => new Map([...m].filter(([, d]) => d < naechster(m) + 25)), start = nur(starts.get(w)), ziel = nur(ziele.get(w));
  const besucht = new Set(), zustaende = [], haufen = []; // Zustand: [Knoten, Länge, Richtung x, Richtung y, Vorgänger, letzter Knoten, an dem die Richtung gemessen wurde]
  const rein = (z, f) => { zustaende.push(z); let i = haufen.push([f, zustaende.length - 1]) - 1; while (i && haufen[(i - 1) >> 1][0] > haufen[i][0]) { const o = (i - 1) >> 1; [haufen[o], haufen[i]] = [haufen[i], haufen[o]]; i = o; } };
  const raus = () => {
    const oben = haufen[0], letzter = haufen.pop();
    if (haufen.length) { haufen[0] = letzter; for (let i = 0; ;) { let k = 2 * i + 1; if (k >= haufen.length) break; if (k + 1 < haufen.length && haufen[k + 1][0] < haufen[k][0]) k++; if (haufen[i][0] <= haufen[k][0]) break; [haufen[i], haufen[k]] = [haufen[k], haufen[i]]; i = k; } }
    return oben[1];
  };
  for (const [n, d] of start) rein([n, d * 3, 0, 0, -1, n], d * 3 + luft(n));
  while (haufen.length) {
    const nr = raus(), [n, l, rx, ry, vor, anker] = zustaende[nr], sx = Math.round(rx * 1.5), sy = Math.round(ry * 1.5), marke = n * 9 + (sx + 1) * 3 + sy + 1;
    if (n === -1) { // angekommen
      const weg = [];
      for (let z = vor; z >= 0; z = zustaende[z][4]) weg.push([xs[zustaende[z][0]], ys[zustaende[z][0]]]);
      return weg.reverse();
    }
    if (besucht.has(marke)) continue;
    besucht.add(marke);
    if (ziel.has(n)) rein([-1, l + ziel.get(n) * 3, 0, 0, nr, n], l + ziel.get(n) * 3);
    const kante = nachbarn[n];
    for (let i = 0; i < kante.length; i += 2) {
      const m = kante[i], dx = xs[m] - xs[anker], dy = ys[m] - ys[anker], d = Math.hypot(dx, dy);
      let x = rx, y = ry, fest = anker, kosten = kante[i + 1];
      if (d > 12) { // Richtung erst über 120 m messen: Weichen springen seitlich, enge Kurven bestehen aus vielen kurzen Stücken
        x = dx / d; y = dy / d; fest = m;
        if (x * rx + y * ry < -0.05) kosten += 10000; // Wenden (Kopf machen) zählt wie 100 km Umweg
      }
      rein([m, l + kosten, x, y, nr, fest], l + kosten + luft(m));
    }
  }
  return null;
}

/* ---------- Strecke verlegen ---------- */

const ZUGLAENGE = 156, GLEIS = 2.4, VORLAUF = 260; // Vorlauf: Gleis hinter Start und Ziel, damit der Zug ganz am Bahnsteig steht
const mittle = (a, weite, runden) => { for (let r = 0; r < runden; r++) { const n = a.length, b = Float64Array.from(a); let summe = 0; for (let i = -weite; i <= weite; i++) summe += b[klemme(i, 0, n - 1)]; for (let i = 0; i < n; i++) { a[i] = summe / (2 * weite + 1); summe += b[Math.min(n - 1, i + weite + 1)] - b[Math.max(0, i - weite)]; } } return a; };

function teileEin(punkte, ds) { // gleichmäßig alle ds Einheiten ein Punkt
  const x = [punkte[0][0]], y = [punkte[0][1]];
  let rest = ds;
  for (let i = 1; i < punkte.length; i++) {
    const [ax, ay] = punkte[i - 1], [bx, by] = punkte[i], l = Math.hypot(bx - ax, by - ay);
    let t = rest;
    for (; t <= l; t += ds) { x.push(ax + (bx - ax) * t / l); y.push(ay + (by - ay) * t / l); }
    rest = t - l;
  }
  return [x, y];
}
function rundeKurven(x, y, ds) { // so lange glätten, bis keine Kurve enger ist, als ein Zug fahren kann
  mittle(x, 6, 3); mittle(y, 6, 3);
  for (let runde = 0; ; runde++) {
    [x, y] = teileEin(x.map((v, i) => [v, y[i]]), ds);
    const n = x.length, eng = new Uint8Array(n);
    let da = false;
    for (let i = 1; i < n - 1; i++) {
      const ax = x[i] - x[i - 1], ay = y[i] - y[i - 1], bx = x[i + 1] - x[i], by = y[i + 1] - y[i];
      if (Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) > ds / 75) { da = true; eng.fill(1, Math.max(1, i - 14), Math.min(n - 1, i + 15)); }
    }
    if (!da || runde === 60) return [x, y];
    const gx = mittle(Array.from(x), 4, 2), gy = mittle(Array.from(y), 4, 2);
    for (let i = 0; i < n; i++) if (eng[i]) { x[i] = gx[i]; y[i] = gy[i]; }
  }
}
function verlaengere(p, um) { // am Ende geradeaus weiter
  const n = p.length - 1, a = p[Math.max(0, n - 1)], b = p[n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [...p, [b[0] + (b[0] - a[0]) / l * um, b[1] + (b[1] - a[1]) / l * um]];
}

// Höhenplan: Das Gleis darf nur sanft steigen. Dazwischen liegt es im Einschnitt, auf dem Damm, im Tunnel oder auf einer Brücke.
function planeHoehen(boden, wasser, frei, ds, hoch) {
  const n = boden.length, g = 0.045 / hoch * ds, tief = Float64Array.from(boden), oben = Float64Array.from(boden);
  for (let i = 1; i < n; i++) { tief[i] = Math.min(tief[i], tief[i - 1] + g); oben[i] = Math.max(oben[i], oben[i - 1] - g); }
  for (let i = n - 2; i >= 0; i--) { tief[i] = Math.min(tief[i], tief[i + 1] + g); oben[i] = Math.max(oben[i], oben[i + 1] - g); }
  const z = mittle(tief.map((t, i) => t * 0.65 + oben[i] * 0.35), 8, 2);
  for (let i = 0; i < n; i++) z[i] = Math.max(z[i], wasser[i] ? boden[i] + 4 / hoch : -1e9, i ? z[i - 1] - g : -1e9); // über Wasser hoch genug, mit sanfter Rampe davor und dahinter
  for (let i = n - 2; i >= 0; i--) z[i] = Math.max(z[i], z[i + 1] - g);
  mittle(z, 6, 1);
  const tunnel = Uint8Array.from(z, (h, i) => !frei[i] && !wasser[i] && (boden[i] - h) * hoch > 13 ? 1 : 0), bruecke = Uint8Array.from(z, (h, i) => wasser[i] || (h - boden[i]) * hoch > 7 ? 1 : 0);
  const glaette = (a, wert, kurz) => { for (let i = 0; i < n;) { let j = i; while (j < n && a[j] === a[i]) j++; if (a[i] === wert && j - i < kurz && i > 0 && j < n) a.fill(1 - wert, i, j); i = j; } };
  glaette(tunnel, 0, 12); glaette(tunnel, 1, 9); glaette(bruecke, 1, 3);
  for (let i = 0; i < n; i++) if (tunnel[i]) bruecke[i] = frei[i] ? (tunnel[i] = 0) : 0;
  return { z, tunnel, bruecke };
}

async function verlege(weg, von, nach) {
  const ds = 10;
  let [x, y] = teileEin(verlaengere(verlaengere(weg, VORLAUF).reverse(), VORLAUF).reverse(), ds);
  [x, y] = rundeKurven(x, y, ds);
  const n = x.length, laenge = (n - 1) * ds, raster = new Map();
  await raum.ladeHoehen(x.filter((_, i) => i % 40 === 0).map((v, i) => [v, y[i * 40]]));
  for (let i = 0; i < n; i++) { const k = Math.floor(x[i] / 60) * 20011 + Math.floor(y[i] / 60), da = raster.get(k); if (da) da.push(i); else raster.set(k, [i]); }
  const beiGleis = (px, py) => { // [Abstand, Strecke] des nächsten Punkts, höchstens 60 entfernt
    let best = 3600, s = -1;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const k of raster.get((Math.floor(px / 60) + i) * 20011 + Math.floor(py / 60) + j) ?? []) { const d = (x[k] - px) ** 2 + (y[k] - py) ** 2; if (d < best) { best = d; s = k * ds; } }
    return s < 0 ? null : [Math.sqrt(best), s];
  };
  // Bahnhöfe an der Strecke; stehen zwei dicht beieinander, bleibt der wichtigere
  const start = VORLAUF, ende = laenge - VORLAUF, kandidaten = [];
  for (const [land, d] of Object.entries(geladen)) d.s.forEach((s, i) => { const b = beiGleis(s[2], s[3]); if (b && b[0] < 45 && b[1] > start + 200 && b[1] < ende - 200) kandidaten.push({ s: b[1], rang: i / d.s.length + (s[4] ? 0.5 : 0), id: s[0], name: s[1], land }); });
  const halte = [{ s: start, rang: 0, name: von[1] }, { s: ende, rang: 0, name: nach[1] }];
  for (const k of kandidaten.sort((a, b) => a.rang - b.rang)) if (halte.every(h => Math.abs(h.s - k.s) > 260)) halte.push(k);
  halte.sort((a, b) => a.s - b.s);
  for (const h of halte) { h.halle = h.rang < 0.012; h.gross = h.rang < 0.12; h.lang = h.gross ? 190 : 110; }

  const frei = new Uint8Array(n);
  for (const h of halte) frei.fill(1, Math.max(0, Math.round((h.s - h.lang / 2) / ds) - 3), Math.round((h.s + h.lang / 2) / ds) + 4);
  const boden = Float64Array.from(x, (v, i) => raum.wildnis(v, y[i])), wasser = new Uint8Array(n);
  for (let i = 0; i < n; i += 2) wasser[i] = wasser[i + 1] = +imWasser(x[i], y[i], boden[i] > 0.5); // höher als 5 m ist sicher kein Meer
  const { z, tunnel, bruecke } = planeHoehen(boden, wasser, frei, ds, HOCH);
  const portale = [], schnitt = Uint8Array.from(tunnel, (t, i) => t && tunnel[i - 2] && tunnel[i + 2] ? 0 : 1); // Der Einschnitt reicht ein Stück hinter das Portal
  for (let i = 1; i < n; i++) if (tunnel[i] !== tunnel[i - 1]) portale.push([(i - 0.5) * ds, tunnel[i] ? 1 : -1]);
  return { n, ds, laenge, x, y, z, tunnel, bruecke, schnitt, portale, halte, start, ende };
}

/* ---------- Fahren ---------- */

const KMH = 3.6, VMAX = 300; // Modellmeter je Sekunde in km/h
function baueFahrt(strecke, von, nach) {
  const u = raum.umgebung;
  u.legeStrecke(strecke);
  const kopfziel = strecke.ende + ZUGLAENGE / 2, tunnel = [];
  strecke.portale.forEach(([s, r]) => { if (r > 0) tunnel.push([s, strecke.laenge]); else if (tunnel.length) tunnel.at(-1)[1] = s; else tunnel.push([0, s]); });
  const f = {
    strecke, von, nach, s: strecke.start + ZUGLAENGE / 2, v: 0, soll: 230, raffer: 1, innen: false, da: false,
    gier: 0.42, neigung: 1.17, abstand: 135, zielAbstand: 135, kipp: 1.17, warte: 4.2,
    gegenzug: null, zug: { s: 0, zuege: [], portale: [] }, qualm: [], qualmZeit: 0,
    anflug: ruhig.matches ? null : { ...kam, kipp, boden, t: 0 }, // Kamera beim Einsteigen: gleitet von der Karte zum Bahnsteig
    get rest() { return Math.max(0, kopfziel - f.s); },
    naechster: () => strecke.halte.find(h => h.s + ZUGLAENGE / 2 > f.s + 1) ?? strecke.halte.at(-1),
    schwenke(dx, dy) { f.gier += dx * 0.006; f.neigung = klemme(f.neigung - dy * 0.005, 0.1, 1.5); },
    naeher(faktor) { f.zielAbstand = klemme(f.zielAbstand / faktor, 34, 60000); if (f.innen && faktor < 1) zeigeInnen(false); },
    bewege(dt) {
      // Fahren: anfahren, Regler halten, rechtzeitig bremsen. Der Zeitraffer lässt kurz vor dem Ziel nach.
      f.warte = Math.max(0, f.warte - dt);
      const grenze = Math.min(f.soll / KMH, Math.sqrt(2 * 7 * Math.max(0, f.rest - 0.3))), a = f.v < grenze ? 6.5 : -16, eile = 1 + (f.raffer - 1) * klemme(f.rest / 1400, 0, 1);
      if (!f.da && !f.warte) { f.v = a > 0 ? Math.min(grenze, f.v + a * dt) : Math.max(grenze, f.v + a * dt); f.s = Math.min(kopfziel, f.s + f.v * eile * dt); }
      if (!f.da && f.rest < 0.6) { f.da = true; f.v = 0; f.s = kopfziel; ankunft(); }
      if (f.gegenzug === null && f.v > 25 && Math.random() < dt * 0.09) f.gegenzug = f.s + 2600;
      if (f.gegenzug !== null) { f.gegenzug -= 62 * Math.min(eile, 4) * dt; if (f.gegenzug < f.s - 1500 || f.gegenzug < 300) f.gegenzug = null; }
      f.zug.s = f.s;
      if (kiosk.zug === 'dampf' && (f.qualmZeit -= dt) < 0) { // Wolken aus dem Schornstein der Dampflok, gezeichnet in zeichneFahrt
        f.qualmZeit = f.v > 1 ? 0.13 : 0.45;
        const [x, y, z, hx, hy] = u.an(f.s - 2.4);
        if (!u.tunnelBei(f.s)) f.qualm.push([x - hy * GLEIS, y + hx * GLEIS, z, 0, Math.random()]);
        if (f.qualm.length > 34) f.qualm.shift();
      }
      for (const q of f.qualm) q[3] += dt;
      f.zug.zuege = [[f.s, GLEIS, 1], ...f.gegenzug !== null && f.gegenzug < strecke.laenge - 200 ? [[f.gegenzug, -GLEIS, -1]] : []];
      f.zug.portale = strecke.portale.map(p => [Math.abs(p[0] - f.s), p]).sort((p, q) => p[0] - q[0]).slice(0, 4).map(([, [s, r]]) => { const [x, y, z, hx, hy] = u.an(s); return [x, y, hx * r, hy * r, z * raum.ueberhoehung]; });
      raum.lauf = Math.min(1, raum.lauf + dt / WECHSEL);
      f.richteKamera(dt);
      const von = f.anflug;
      if (!von) return;
      von.t = Math.min(1, von.t + dt / 3.4);
      const w = von.t * von.t * (3 - 2 * von.t), k = von.k * (kam.k / von.k) ** w, s = Math.abs(Math.log(kam.k / von.k)) > 0.05 ? (1 / k - 1 / von.k) / (1 / kam.k - 1 / von.k) : w, dreh = Math.atan2(Math.sin(kam.r - von.r), Math.cos(kam.r - von.r));
      kam.x = von.x + (kam.x - von.x) * s; kam.y = von.y + (kam.y - von.y) * s; kam.k = k; kam.r = von.r + dreh * w; kipp = von.kipp + (kipp - von.kipp) * w;
      boden += (raum.hoehe(kam.x, kam.y) - boden) * (1 - w);
      if (von.t === 1) f.anflug = null;
    },
    richteKamera(dt) {
      f.abstand *= Math.exp((Math.log(f.zielAbstand) - Math.log(f.abstand)) * (1 - Math.exp(-7 * dt)));
      const quer = (s, q) => { const [x, y, z, hx, hy] = u.an(s); return [x - hy * q, y + hx * q, z]; };
      if (f.innen) { // Blick aus dem Führerstand: Die Bildmitte liegt 50 Einheiten vor der Nase
        const e = quer(f.s + 0.6, GLEIS), a = quer(f.s + 45, GLEIS), l = Math.hypot(a[0] - e[0], a[1] - e[1]) || 1, w = Math.atan2(a[1] - e[1], a[0] - e[0]) + f.blickGier, steigung = klemme((a[2] - e[2]) * HOCH / l, -0.1, 0.1), D = 50;
        kam.k = brennweite() / D; kipp = Math.PI / 2 - 0.05 + steigung + f.blickNeigung;
        kam.x = e[0] + Math.cos(w) * D * Math.sin(kipp); kam.y = e[1] + Math.sin(w) * D * Math.sin(kipp); kam.r = Math.atan2(-Math.cos(w), -Math.sin(w));
        boden = e[2] * HOCH + 3.1 - D * Math.cos(kipp);
        return;
      }
      // Im Tunnel rückt die Kamera dicht hinter den Zug, davor und danach gleitet sie hinein und heraus.
      const m = Math.max(20, f.s - 40);
      let enge = 0;
      if (f.abstand < 700) for (const [a, b] of tunnel) enge = Math.max(enge, 1 - klemme(Math.max(a - 70 - m, m - b - 70) / 260, 0, 1));
      enge = enge * enge * (3 - 2 * enge);
      const D = f.abstand * (f.abstand > 46 ? (46 / f.abstand) ** enge : 1), p = quer(m, GLEIS), vorn = quer(m + 26 * (1 - enge), 0), hinten = quer(m - 95 + 49 * enge, 0);
      const w = Math.atan2(vorn[1] - hinten[1], vorn[0] - hinten[0]);
      let ziel = f.neigung + (1.49 - f.neigung) * enge;
      kam.k = brennweite() / D; kam.x = p[0]; kam.y = p[1]; kam.r = Math.atan2(-Math.cos(w), -Math.sin(w)) + f.gier * (1 - enge);
      boden = p[2] * raum.ueberhoehung + 2.6 - 0.13 * D * (1 - enge); // etwas tiefer zielen: Dann steht der Zug über der Anzeige
      if (enge < 0.5) for (; ziel > 0.2; ziel -= 0.06) { // nicht im Berg stecken: steiler schauen, bis die Sicht frei ist
        const q = D * Math.sin(ziel), h = D * Math.cos(ziel), frei = t => boden + h * t > raum.hoehe(kam.x + Math.sin(kam.r) * q * t, kam.y + Math.cos(kam.r) * q * t) + 2.2;
        if (frei(1) && frei(0.75) && frei(0.5)) break;
      }
      f.kipp += (ziel - f.kipp) * (1 - Math.exp(-(ziel < f.kipp ? 7 : 2.5) * dt));
      kipp = f.kipp;
    },
    blickGier: 0, blickNeigung: 0,
  };
  return f;
}

/* ---------- Einsteigen, Ziel wählen, aussteigen ---------- */

let einstieg = null; // Startbahnhof, solange das Ziel gesucht wird
let netz = null, netzVon = '';
function waehleZiel(von) {
  if (fahrt) steigeAus();
  einstieg = von;
  zeigeTafel(); zeigeStand();
  $('suche').value = '';
  $('suche').focus();
  suche();
}
function brichAb() { einstieg = null; $('suche').value = ''; markiere(false); zeigeTafel(); zeigeStand(); wecke(); }

// Welche Länder braucht die Strecke? Alles in einem Streifen um die Luftlinie.
function laenderAufDemWeg(a, b, breite) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, da = new Set();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i <= 24; i++) for (let j = -2; j <= 2; j++) {
    const q = j / 2 * breite * Math.max(l, 8000) * Math.sin(Math.PI * klemme(i / 24, 0.12, 0.88)), x = a[0] + dx * i / 24 - dy / l * q, y = a[1] + dy * i / 24 + dx / l * q;
    for (const t of laender) if (t.n && !da.has(t.id) && x > t.umfang[0] && x < t.umfang[2] && y > t.umfang[1] && y < t.umfang[3] && ctx.isPointInPath(t.ganz, x, y, 'evenodd')) da.add(t.id);
  }
  return da;
}
async function findeWeg(von, nach) {
  for (const breite of [0.12, 0.4]) {
    const ids = [...new Set([...laenderAufDemWeg(von.slice(2, 4), nach.slice(2, 4), breite), von[4], nach[4]].filter(Boolean))].sort();
    ids.forEach(lade);
    for (const ende = performance.now() + 45000; !ids.every(id => geladen[id]);) { if (performance.now() > ende) throw new Error('Laden dauert zu lange'); await new Promise(r => setTimeout(r, 50)); }
    if (netzVon !== ids.join()) { netz = baueNetz(ids.flatMap(id => geladen[id].schienen.linien.map(l => l.p))); netzVon = ids.join(); }
    const weg = sucheStrecke(netz, von.slice(2, 4), nach.slice(2, 4));
    if (weg) return weg;
  }
  return null;
}
async function fahreNach(nach) {
  const von = einstieg;
  if (!von || von[0] === nach[0]) return;
  einstieg = null;
  gewaehlt = null; zeigeTafel(); $('suche').blur(); markiere(false); zeigeStand();
  melde(`Die Strecke nach ${nach[1]} wird gelegt …`);
  await new Promise(r => setTimeout(r, 60)); // erst die Meldung zeigen, dann rechnen
  let weg = null, grund = `Von ${von[1]} nach ${nach[1]} habe ich keine durchgehenden Gleise gefunden. Wähle ein anderes Ziel.`;
  try {
    weg = await findeWeg(von, nach);
    if (weg && raum) {
      const strecke = await verlege(weg, von, nach);
      flug = zoomZiel = schwung = null; drehTempo = 0;
      wandert = true;
      fahrt = baueFahrt(strecke, von, nach);
      raum.nahNeu();
      melde('');
      zeigeFahrt();
      wecke();
      return;
    }
  } catch (e) { console.warn(e); grund = 'Die Strecke konnte nicht geladen werden. Prüfe die Internetverbindung und versuche es noch einmal.'; }
  melde('');
  if (!raum) return;
  gewaehlt = von.slice(0, 4);
  waehleZiel(von);
  $('tafelText').textContent = grund;
}
function steigeAus() { // zurück zur Karte, dort, wo der Zug steht
  const f = fahrt;
  if (!f) return;
  fahrt = null;
  raum?.umgebung.legeStrecke(null); raum?.nahNeu();
  $('fahrt').hidden = true;
  document.body.classList.remove('faehrt');
  gier = 0;
  const r = nordenBei(kam.x, kam.y);
  kam.r = r + Math.atan2(Math.sin(kam.r - r), Math.cos(kam.r - r));
  if (f.da) gewaehlt = f.nach.slice(0, 4);
  zeigeTafel(); zeigeStand();
  fliege({ x: kam.x, y: kam.y, k: 0.06, r }, 1.8);
}
function melde(text) { $('meldung').hidden = !text; $('meldung').textContent = text; }

/* ---------- Anzeige während der Fahrt ---------- */

const km = s => { const k = s / 100; return k < 10 ? k.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : zahl(Math.round(k)); };
function setze(id, text) { if ($(id).textContent !== text) $(id).textContent = text; }
function zeigeFahrt() {
  $('fahrt').hidden = false;
  document.body.classList.add('faehrt');
  $('fahrt').classList.remove('da');
  setze('fahrtVon', fahrt.von[1]); setze('fahrtNach', fahrt.nach[1]);
  $('tempo').value = fahrt.soll;
  zeigeInnen(false); zeigeRaffer(1);
  if (hat('pfeife')) pfeife();
}
function zeigeInnen(an) { fahrt.innen = an; fahrt.blickGier = fahrt.blickNeigung = 0; $('fuehrerstand').textContent = an ? 'Außenansicht' : 'Führerstand'; $('dackel').hidden = !an || !hat('dackel'); }
function zeigeRaffer(n) { fahrt.raffer = n; for (const b of $('raffer').children) b.ariaPressed = +b.value === n; }
function zeigeAnzeige() { // jedes Bild, schreibt nur bei Änderung
  const f = fahrt, h = f.naechster(), ziel = h === f.strecke.halte.at(-1), gesamt = f.strecke.ende - f.strecke.start;
  if (f.da) return;
  setze('fahrtHalt', f.warte ? 'Bitte einsteigen, die Türen schließen.' : ziel ? `Nächster Halt: ${h.name}` : `Nächster Bahnhof: ${h.name}`);
  setze('fahrtRest', `Noch ${km(f.rest)} km`);
  setze('fahrtTempo', `${Math.round(f.v * KMH)} km/h`);
  $('dackel').classList.toggle('steht', f.v < 1);
  $('fahrtBalken').style.transform = `scaleX(${klemme(1 - f.rest / gesamt, 0, 1).toFixed(4)})`;
}
function ankunft() {
  $('fahrt').classList.add('da');
  setze('fahrtHalt', `Willkommen in ${fahrt.nach[1]}!`);
  setze('fahrtRest', `${km(fahrt.strecke.ende - fahrt.strecke.start)} km gefahren`);
  setze('fahrtTempo', '');
  $('fahrtBalken').style.transform = 'scaleX(1)';
  $('fahrtPin').hidden = !!pinVon(fahrt.nach[0]);
  zeigeInnen(false);
  fahrt.zielAbstand = 150;
}
const WOLKE = vorlage(96, k => { // ein paar weiche Bäusche
  for (const [x, y, r] of [[48, 48, 40], [32, 54, 26], [62, 56, 28], [52, 32, 26]]) { const g = k.createRadialGradient(x - r * 0.2, y - r * 0.3, 0, x, y, r); g.addColorStop(0, '#ffffffd9'); g.addColorStop(0.55, '#eef1f48c'); g.addColorStop(1, '#dfe5ea00'); k.fillStyle = g; k.fillRect(0, 0, 96, 96); }
});
function zeichneFahrt(c) { // Namen der nächsten Bahnhöfe über der Landschaft; von weit weg der Zug als Marke
  const f = fahrt, u = raum.umgebung;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (!f.innen && f.abstand < 900) for (const [x, y, z, alt, zufall] of f.qualm) if (alt < 3.2) {
    const [px, py, g] = aufSchirm(x + alt * (zufall - 0.5) * 1.6, y - alt * 0.7, z * raum.ueberhoehung + 5.4 + alt * 2.6);
    if (!g) continue;
    const r = (1 + alt * 1.7) * kam.k * g;
    c.globalAlpha = 0.9 * (1 - alt / 3.2) ** 1.2; c.drawImage(WOLKE, px - r, py - r, 2 * r, 2 * r);
  }
  c.globalAlpha = 1;
  const belegt = [];
  if (f.abstand < 1500) for (const h of f.strecke.halte.toSorted((a, b) => Math.abs(a.s - f.s) - Math.abs(b.s - f.s))) { // nahe zuerst, ferne nur, wo Platz ist
    const d = h.s - f.s + ZUGLAENGE / 2;
    if (d < -300 || d > 2600) continue;
    const [x, y, z] = u.an(h.s), hoehe = z * raum.ueberhoehung + (h.halle ? 24 : 13), [px, py, g] = aufSchirm(x, y, hoehe);
    if (!g || px < -50 || px > W + 50 || py < 0 || raum.verdeckt(x, y, hoehe)) continue;
    const deckung = klemme((2600 - d) / 500, 0, 1) * klemme((d + 300) / 150, 0, 1);
    c.globalAlpha = deckung; c.font = schrift(15);
    const b = c.measureText(h.name).width + 20, r = [px - b / 2 - 4, py - 38, px + b / 2 + 4, py - 4];
    if (belegt.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])) continue;
    belegt.push(r);
    c.fillStyle = '#17408f'; c.beginPath(); c.roundRect(px - b / 2, py - 34, b, 26, 4); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(px - b / 2 + 2.5, py - 31.5, b - 5, 21, 2.5); c.stroke();
    c.beginPath(); c.moveTo(px, py - 8); c.lineTo(px, py); c.stroke();
    c.fillStyle = '#fff'; c.fillText(h.name, px, py - 20.5);
  }
  c.globalAlpha = 1;
  if (f.abstand > 700) {
    const [x, y, z] = u.an(f.s), [px, py] = aufSchirm(x, y, z * raum.ueberhoehung);
    c.fillStyle = '#17408f'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(px, py, 17, 0, 7); c.fill(); c.stroke();
    c.font = '18px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'; c.fillStyle = '#fff'; c.fillText(kiosk.zug === 'dampf' ? '🚂' : kiosk.zug === 'banane' ? '🍌' : '🚄', px, py + 1);
  }
}

$('fuehrerstand').onclick = () => zeigeInnen(!fahrt.innen);
$('raffer').onclick = e => { if (e.target.value) zeigeRaffer(+e.target.value); };
$('tempo').oninput = e => { fahrt.soll = +e.target.value; };
$('aussteigen').onclick = steigeAus;
$('weiterfahren').onclick = () => { const n = fahrt.nach; steigeAus(); flug = null; gewaehlt = n.slice(0, 4); waehleZiel(n); };
$('fahrtPin').onclick = () => { setzePin(fahrt.nach); $('fahrtPin').hidden = true; };
