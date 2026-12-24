'use strict';
// Status, Verspätungsminuten und Bahnhofskiosk. Wird vor app.js geladen, deshalb stehen hier außerhalb der Funktionen nur Daten.
// Der Kontostand wird nie gespeichert, sondern ausgerechnet: besuchte Bahnhöfe mal LOHN minus Gekauftes. So kann er nicht falsch werden.

const LOHN = 10; // Verspätungsminuten je besuchtem Bahnhof
const STUFEN = [[0, 'Handdraisine'], [5, 'Bimmelbahn'], [15, 'Schienenbus'], [30, 'Regionalbahn'], [60, 'Eilzug'], [100, 'Schnellzug'], [200, 'Fernschnellzug'], [400, 'Nachtexpress'], [700, 'Orient-Express'], [1000, 'Magnetschwebebahn']];
// Farben der Züge als Rot, Grün, Blau von 0 bis 1; gezeichnet wird in umgebung.js. leucht = helle Fenster, glanz = spiegelndes Metall, krumm = gebogene Wagen
const WAREN = {
  pin: { titel: 'Pinköpfe', liste: [
    { id: 'rot', preis: 0, name: 'Der rote Klassiker', text: 'Rund, rot, zuverlässig. Also nicht wie die Bahn.' },
    { id: 'kaefer', preis: 50, name: 'Marienkäfer', text: 'Bringt Glück beim Umsteigen.' },
    { id: 'donut', preis: 100, name: 'Donut', text: 'Hat ein Loch, wie der Fahrplan.' },
    { id: 'ball', preis: 150, name: 'Fußball', text: 'Das Runde muss auf die Karte.' },
    { id: 'uhr', preis: 250, name: 'Bahnhofsuhr', text: 'Zeigt die echte Uhrzeit. Bringt nur nichts.' },
    { id: 'disko', preis: 400, name: 'Diskokugel', text: 'Für alle, die in Hannover die Nacht verbracht haben.' },
  ] },
  zug: { titel: 'Züge für die 3D-Fahrt', liste: [
    { id: 'ice', preis: 0, name: 'Weißer Schnellzug', text: 'Klimaanlage nicht garantiert.', wand: [0.93, 0.94, 0.95], streif: [0.82, 0.06, 0.1], sockel: [0.42, 0.45, 0.48], dach: [0.62, 0.65, 0.68] },
    { id: 'regio', preis: 100, name: 'Roter Regionalzug', text: 'Hält an jeder Milchkanne. Manchmal auch dazwischen.', wand: [0.8, 0.07, 0.09], streif: [0.94, 0.94, 0.93], sockel: [0.3, 0.32, 0.35], dach: [0.5, 0.53, 0.56] },
    { id: 'banane', preis: 250, name: 'Bananenzug', text: 'Krumm, gelb und nach drei Tagen braun.', wand: [0.98, 0.83, 0.2], streif: [0.93, 0.74, 0.12], sockel: [0.66, 0.6, 0.16], dach: [0.98, 0.86, 0.3], krumm: 1 },
    { id: 'nacht', preis: 400, name: 'Nachtzug', text: 'Alle Fenster hell, weil sowieso keiner schläft.', wand: [0.07, 0.11, 0.27], streif: [0.78, 0.68, 0.42], sockel: [0.05, 0.07, 0.15], dach: [0.13, 0.17, 0.33], leucht: 1 },
    { id: 'dampf', preis: 600, name: 'Dampflok', text: 'Theo höchstpersönlich, mit Schal und echtem Qualm.', wand: [0.28, 0.46, 0.45], streif: [0.93, 0.78, 0.2], sockel: [0.62, 0.14, 0.09], dach: [0.62, 0.14, 0.09] },
    { id: 'gold', preis: 1000, name: 'Goldexpress', text: 'Unpünktlich, aber mit Stil.', wand: [0.95, 0.72, 0.24], streif: [0.45, 0.28, 0.05], sockel: [0.6, 0.42, 0.12], dach: [0.98, 0.82, 0.42], glanz: 1 },
  ] },
  extra: { titel: 'Zubehör', liste: [
    { id: 'pfeife', preis: 80, zeichen: '📯', name: 'Dampfpfeife', text: 'Pfeift bei jedem neuen Pin und vor der Abfahrt.' },
    { id: 'konfetti', preis: 120, zeichen: '🎉', name: 'Konfettikanone', text: 'Feiert jeden neuen Pin. Auch Bielefeld.' },
    { id: 'dackel', preis: 200, zeichen: '🐶', name: 'Wackeldackel', text: 'Sitzt im Führerstand und nickt zu allem.' },
    { id: 'abend', preis: 300, zeichen: '🌇', name: 'Abendsonne', text: 'Taucht die 3D-Welt in goldenes Licht.' },
  ] },
};
const ware = id => Object.values(WAREN).flatMap(w => w.liste).find(w => w.id === id);

/* ---------- Stand ---------- */

const KIOSK = 'bahnhofskarte.kiosk'; // { gekauft: [Kennungen], pin, zug, aus: [ausgeschaltetes Zubehör] }
let kiosk = null;
function pruefeKiosk(k) { // aus dem Speicher oder aus einer Datei: nur behalten, was es gibt
  const liste = l => Array.isArray(l) ? [...new Set(l)].filter(id => typeof id === 'string' && ware(id)?.preis) : [], gekauft = liste(k?.gekauft);
  const wahl = (art, id, sonst) => gekauft.includes(id) && WAREN[art].liste.some(w => w.id === id) ? id : sonst;
  return { gekauft, pin: wahl('pin', k?.pin, 'rot'), zug: wahl('zug', k?.zug, 'ice'), aus: liste(k?.aus) };
}
function leseKiosk() {
  let k = null;
  try { k = JSON.parse(localStorage.getItem(KIOSK)); } catch { /* gesperrt oder unlesbar: Der Kiosk fängt leer an */ }
  kiosk = pruefeKiosk(k);
}
function speichereKiosk() { try { localStorage.setItem(KIOSK, JSON.stringify(kiosk)); } catch { $('kioskText').textContent = NICHT_GESPEICHERT; } }
const hat = id => kiosk.gekauft.includes(id) && !kiosk.aus.includes(id); // Zubehör gekauft und eingeschaltet
const besuchteZahl = () => pins.filter(p => !p.weg).length;
const konto = () => besuchteZahl() * LOHN - kiosk.gekauft.reduce((s, id) => s + ware(id).preis, 0);
const stufeBei = n => STUFEN.findLastIndex(([ab]) => n >= ab);

/* ---------- Bilder ---------- */

const METALL = [['#c9d3da', '#5d6b76'], ['#eaa67e', '#8f4a22'], ['#f2f6f9', '#77889a'], ['#ffe07a', '#a87400']]; // Eisen, Kupfer, Silber, Gold
function abzeichen(stufe) { // Flügelrad, das alte Zeichen der Eisenbahn: Mit jeder Stufe wächst ein Federpaar, nach drei Paaren kommt das nächste Metall
  const [hell, dunkel] = METALL[Math.ceil(stufe / 3)], federn = stufe ? (stufe - 1) % 3 + 1 : 0;
  let s = '';
  for (const seite of [-1, 1]) for (let j = federn - 1; j >= 0; j--) {
    const x = d => 32 + seite * d;
    s += `<path d="M${x(7)} ${19 + j * 3}Q${x(15)} ${5 + j * 7} ${x(31 - j * 5)} ${5 + j * 8}Q${x(25 - j * 4)} ${17 + j * 6} ${x(7)} ${25 + j * 3}Z"/>`;
  }
  for (let i = 0; i < 3; i++) s += `<path d="M${32 + 9 * Math.cos(i * 1.047)} ${23 + 9 * Math.sin(i * 1.047)}L${32 - 9 * Math.cos(i * 1.047)} ${23 - 9 * Math.sin(i * 1.047)}" fill="none"/>`;
  return `<svg class="abzeichen" viewBox="0 0 64 42" aria-hidden="true"><g fill="${hell}" stroke="${dunkel}" stroke-width="1.6" stroke-linejoin="round"><circle cx="32" cy="23" r="11"/>${s}<circle cx="32" cy="23" r="11" fill="none" stroke-width="3.4"/><circle cx="32" cy="23" r="3.2"/>${stufe === STUFEN.length - 1 ? '<path d="M32 1l2 4.4 4.8.5-3.6 3.2 1 4.7-4.2-2.4-4.2 2.4 1-4.7-3.6-3.2 4.8-.5z"/>' : ''}</g></svg>`;
}

const glanzpunkt = k => { k.fillStyle = '#ffffffc8'; k.beginPath(); k.ellipse(27, 21, 9, 6, -0.6, 0, 7); k.fill(); };
const KOEPFE = { // malen auf 80 × 80 Bildpunkte, Kugel mit Radius 38 um die Mitte
  rot: k => k.drawImage(ROT, 0, 0),
  kaefer(k) {
    k.drawImage(ROT, 0, 0);
    k.save(); k.beginPath(); k.arc(40, 40, 38, 0, 7); k.clip();
    k.fillStyle = '#1d1512'; k.fillRect(38, 20, 4, 60); k.beginPath(); k.ellipse(40, 6, 28, 17, 0, 0, 7); k.fill();
    for (const [x, y, r] of [[22, 36, 7], [58, 36, 7], [16, 56, 6], [64, 56, 6], [30, 64, 6], [50, 64, 6]]) { k.beginPath(); k.arc(x, y, r, 0, 7); k.fill(); }
    k.fillStyle = '#fff'; for (const x of [27, 53]) { k.beginPath(); k.arc(x, 14, 5, 0, 7); k.fill(); }
    k.fillStyle = '#111'; for (const x of [28, 52]) { k.beginPath(); k.arc(x, 15, 2.4, 0, 7); k.fill(); }
    k.restore();
  },
  donut(k) {
    k.fillStyle = '#c98a45'; k.beginPath(); k.arc(40, 40, 38, 0, 7); k.arc(40, 40, 11, 0, 7, true); k.fill('evenodd');
    k.fillStyle = '#f27fb2'; k.beginPath(); for (let i = 0; i < 24; i++) { const w = i / 24 * 2 * Math.PI, r = i % 2 ? 34 : 30.5; k.lineTo(40 + r * Math.cos(w), 40 + r * Math.sin(w)); } k.closePath(); k.arc(40, 40, 14, 0, 7, true); k.fill('evenodd');
    ['#fff', '#ffd23e', '#5cc8f0', '#8ee07a', '#fff', '#7a5bd0', '#ffd23e', '#5cc8f0', '#fff', '#8ee07a'].forEach((f, i) => { k.save(); k.translate(40 + 23 * Math.cos(i * 0.63), 40 + 23 * Math.sin(i * 0.63)); k.rotate(i * 1.9); k.fillStyle = f; k.fillRect(-4.5, -1.6, 9, 3.2); k.restore(); });
  },
  ball(k) {
    k.save(); k.beginPath(); k.arc(40, 40, 38, 0, 7); k.clip();
    const g = k.createRadialGradient(28, 24, 4, 40, 40, 40); g.addColorStop(0, '#fff'); g.addColorStop(0.7, '#eceff2'); g.addColorStop(1, '#97a3ad'); k.fillStyle = g; k.fillRect(0, 0, 80, 80);
    const fuenfeck = (x, y, r, w) => { k.beginPath(); for (let i = 0; i < 5; i++) k.lineTo(x + r * Math.cos(w + i * 1.2566), y + r * Math.sin(w + i * 1.2566)); k.closePath(); k.fill(); };
    k.fillStyle = '#1b2530'; k.strokeStyle = '#1b2530'; k.lineWidth = 2.6; fuenfeck(40, 40, 13, -Math.PI / 2);
    for (let i = 0; i < 5; i++) { const w = -Math.PI / 2 + i * 1.2566; k.beginPath(); k.moveTo(40 + 13 * Math.cos(w), 40 + 13 * Math.sin(w)); k.lineTo(40 + 27 * Math.cos(w), 40 + 27 * Math.sin(w)); k.stroke(); fuenfeck(40 + 36 * Math.cos(w), 40 + 36 * Math.sin(w), 12, w + Math.PI); }
    k.restore();
  },
  uhr(k) {
    k.fillStyle = '#17324f'; k.beginPath(); k.arc(40, 40, 38, 0, 7); k.fill(); k.fillStyle = '#fff'; k.beginPath(); k.arc(40, 40, 32, 0, 7); k.fill();
    const strich = (w, von, bis, dick, farbe) => { k.strokeStyle = farbe; k.lineWidth = dick; k.beginPath(); k.moveTo(40 + von * Math.sin(w), 40 - von * Math.cos(w)); k.lineTo(40 + bis * Math.sin(w), 40 - bis * Math.cos(w)); k.stroke(); };
    for (let i = 0; i < 12; i++) strich(i * Math.PI / 6, i % 3 ? 26 : 22, 30, i % 3 ? 2.5 : 5, '#17324f');
    const t = new Date(), m = t.getMinutes() / 60;
    strich((t.getHours() % 12 + m) * Math.PI / 6, -6, 17, 7, '#17324f'); strich(m * 2 * Math.PI, -7, 26, 5, '#17324f');
    k.fillStyle = '#e2231a'; k.beginPath(); k.arc(40, 40, 5, 0, 7); k.fill();
  },
  disko(k) {
    k.save(); k.beginPath(); k.arc(40, 40, 38, 0, 7); k.clip();
    for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { // Spiegel: am Rand schmaler, als säßen sie auf einer Kugel
      const u = Math.sin((i - 4.5) / 9 * Math.PI), o = Math.sin((i - 3.5) / 9 * Math.PI), a = Math.sin((j - 4.5) / 9 * Math.PI), b = Math.sin((j - 3.5) / 9 * Math.PI), t = (i * 7 + j * 13 + i * j * 5) % 11;
      k.fillStyle = `hsl(${[215, 200, 285, 330, 190][t % 5]} ${t % 3 ? 22 : 70}% ${46 + t * 4.4 - 14 * Math.hypot(i - 3, j - 2.5) / 4}%)`;
      k.fillRect(40 + 38 * u + 0.6, 40 + 38 * a + 0.6, 38 * (o - u) - 1.2, 38 * (b - a) - 1.2);
    }
    k.restore();
    k.fillStyle = '#fff'; for (const [x, y, r] of [[26, 22, 13], [54, 48, 8]]) { k.beginPath(); for (let i = 0; i < 8; i++) { const d = i % 2 ? r * 0.16 : r; k.lineTo(x + d * Math.cos(i * Math.PI / 4), y + d * Math.sin(i * Math.PI / 4)); } k.fill(); }
  },
};
const kopfbilder = new Map();
function kopfbild(id) { // die Uhr wird jede Minute neu gemalt
  const zeit = id === 'uhr' ? Math.floor(Date.now() / 60000) : 0, da = kopfbilder.get(id);
  if (da?.zeit === zeit) return da.bild;
  const bild = vorlage(80, k => { KOEPFE[id](k); if (id !== 'rot' && id !== 'uhr' && id !== 'disko') glanzpunkt(k); });
  kopfbilder.set(id, { bild, zeit });
  return bild;
}
const pinkopf = () => kopfbild(kiosk.pin);

const css = f => `rgb(${f.map(v => Math.round(v * 255))})`;
function zugbild(z) { // kleines Seitenbild fürs Regal
  if (z.id === 'dampf') return lokbild();
  const fenster = z.leucht ? '#ffe39a' : '#1c2a38', form = z.krumm ? 'M4 7Q38 27 86 8Q93 7 93 13Q90 18 84 20Q38 42 4 23Z' : 'M4 8Q4 5 8 5H58Q76 6 91 19Q95 25 88 26H4Z';
  return `<svg class="zugbild" viewBox="0 0 97 34" aria-hidden="true"><g stroke="none"><circle cx="16" cy="28" r="4" fill="#2a333c"/><circle cx="26" cy="28" r="4" fill="#2a333c"/><circle cx="68" cy="28" r="4" fill="#2a333c"/><circle cx="78" cy="28" r="4" fill="#2a333c"/>
    <path d="${form}" fill="${css(z.wand)}" stroke="${css(z.sockel)}" stroke-width="1.4"/>${z.krumm ? '<path d="M86 8Q93 7 93 13Q90 18 84 20Q83 13 86 8Z" fill="#6b4a1e"/><path d="M12 15Q40 31 78 17" fill="none" stroke="#c79a18" stroke-width="1.6"/>' : `<path d="M4 20H91.500L93 23H4Z" fill="${css(z.streif)}"/>${[9, 20, 31, 42].map(x => `<rect x="${x}" y="10" width="8.500" height="6" rx="1" fill="${fenster}"/>`).join('')}<path d="M62 9Q74 11 82 17H64Z" fill="${fenster}"/>`}</g></svg>`;
}

/* ---------- Schild und Kiosk ---------- */

let kioskWar = null; // Zahl der Bahnhöfe beim letzten Mal, um Neues zu feiern
function zeigeKiosk() {
  const n = besuchteZahl(), stufe = stufeBei(n), rang = STUFEN[stufe][1], minuten = Math.max(0, konto()), neu = kioskWar !== null && n > kioskWar;
  $('kioskAuf').innerHTML = `${abzeichen(stufe)}<span>${rang}</span><b>${zahl(minuten)} Min.</b>`;
  $('kioskAuf').ariaLabel = `Bahnhofskiosk öffnen. Dein Status: ${rang}. Du hast ${zahl(minuten)} Verspätungsminuten.`;
  if (neu) {
    const plus = Object.assign(document.createElement('i'), { textContent: `+${zahl((n - kioskWar) * LOHN)}`, onanimationend: () => plus.remove() });
    $('kioskAuf').append(plus);
    if (stufe > stufeBei(kioskWar)) feiereAufstieg(stufe);
  }
  kioskWar = n;
  if ($('kiosk').open) fuelleKiosk();
}
let aufstiegEnde = 0;
function feiereAufstieg(stufe) {
  $('aufstieg').innerHTML = `${abzeichen(stufe)}<div>Aufgestiegen!<strong>${STUFEN[stufe][1]}</strong></div>`;
  $('aufstieg').hidden = false;
  clearTimeout(aufstiegEnde);
  aufstiegEnde = setTimeout(() => { $('aufstieg').hidden = true; }, 5500);
}
function fuelleKiosk() {
  const n = besuchteZahl(), stufe = stufeBei(n), [ab, rang] = STUFEN[stufe], naechste = STUFEN[stufe + 1], geld = konto();
  $('kioskZeichen').innerHTML = abzeichen(stufe);
  $('kioskRang').textContent = rang;
  $('kioskWeiter').textContent = naechste ? `Noch ${zahl(naechste[0] - n)} ${naechste[0] - n === 1 ? 'Bahnhof' : 'Bahnhöfe'} bis „${naechste[1]}“` : 'Höher geht es nicht. Du schwebst.';
  $('kioskLinie').style.setProperty('--anteil', naechste ? (n - ab) / (naechste[0] - ab) : 1);
  $('kioskKonto').textContent = zahl(Math.max(0, geld));
  const neu = (art, mehr, ...kinder) => { const e = Object.assign(document.createElement(art), mehr); e.append(...kinder); return e; };
  const hier = document.activeElement?.dataset?.ware;
  $('waren').replaceChildren(...Object.entries(WAREN).flatMap(([art, { titel, liste }]) => [neu('h3', { textContent: titel }), neu('ul', {}, ...liste.map(w => {
    const da = !w.preis || kiosk.gekauft.includes(w.id), an = art === 'extra' ? hat(w.id) : kiosk[art] === w.id, fehlt = Math.ceil((w.preis - geld) / LOHN);
    const bild = neu('span', { className: 'bild' });
    if (art === 'pin') bild.append(vorlage(112, k => { k.strokeStyle = '#17324f'; k.lineWidth = 7; k.lineCap = 'round'; k.beginPath(); k.moveTo(56, 106); k.lineTo(56, 60); k.stroke(); k.strokeStyle = '#dfe8ea'; k.lineWidth = 3.4; k.stroke(); k.drawImage(kopfbild(w.id), 16, 2); }));
    else if (art === 'zug') bild.innerHTML = zugbild(w); else bild.textContent = w.zeichen;
    const knopf = neu('button', { type: 'button', textContent: da ? an ? (art === 'extra' ? 'An' : 'In Betrieb') : art === 'extra' ? 'Aus' : 'Benutzen' : fehlt > 0 ? `${zahl(w.preis)} Min.` : `Für ${zahl(w.preis)} Min. kaufen`, disabled: !da && fehlt > 0, onclick: () => waehleWare(art, w) });
    knopf.dataset.ware = w.id;
    knopf.ariaLabel = `${w.name}: ${knopf.textContent}`;
    if (da) knopf.ariaPressed = an;
    return neu('li', { className: da ? 'da' : '' }, bild, neu('div', {}, neu('strong', { textContent: w.name }), neu('p', { textContent: w.text })), neu('div', { className: 'kauf' }, knopf, ...!da && fehlt > 0 ? [neu('small', { textContent: `noch ${zahl(fehlt)} ${fehlt === 1 ? 'Bahnhof' : 'Bahnhöfe'}` })] : []));
  }))]));
  if (hier) document.querySelector(`[data-ware="${hier}"]`)?.focus();
}
function waehleWare(art, w) {
  const neu = w.preis && !kiosk.gekauft.includes(w.id);
  $('kioskText').textContent = neu ? `${w.name} gekauft. Viel Spaß damit!` : '';
  if (neu) { if (konto() < w.preis) return; kiosk.gekauft.push(w.id); }
  if (art !== 'extra') kiosk[art] = w.id;
  else kiosk.aus = neu || kiosk.aus.includes(w.id) ? kiosk.aus.filter(id => id !== w.id) : [...kiosk.aus, w.id];
  speichereKiosk();
  if (w.id === 'pfeife' && hat('pfeife')) pfeife();
  zeigeKiosk();
  neuZeichnen = true; wecke();
}
function starteKiosk() { // von app.js aufgerufen, wenn die Seite steht
  leseKiosk();
  $('kioskAuf').onclick = () => { $('kioskText').textContent = ''; $('kiosk').showModal(); fuelleKiosk(); };
  $('kioskZu').onclick = () => $('kiosk').close();
  $('kiosk').onclick = e => { if (e.target === $('kiosk')) $('kiosk').close(); }; // Klick daneben
  $('kiosk').onkeydown = e => e.stopPropagation(); // Pfeiltasten gehören hier nicht der Karte
}

/* ---------- Zubehör ---------- */

let klang = null, gepfiffen = 0;
function pfeife() { // Dreiklang einer Dampfpfeife, dazu etwas Zischen
  if (performance.now() - gepfiffen < 900) return; // beim Laden vieler Pins nur einmal
  gepfiffen = performance.now();
  try {
    klang ??= new AudioContext();
    klang.resume();
    const t = klang.currentTime, laut = klang.createGain(); laut.connect(klang.destination);
    laut.gain.setValueAtTime(0, t); laut.gain.linearRampToValueAtTime(0.09, t + 0.06); laut.gain.setValueAtTime(0.09, t + 0.5); laut.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    for (const hz of [622, 740, 932]) { const o = klang.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(hz * 0.93, t); o.frequency.linearRampToValueAtTime(hz, t + 0.1); o.frequency.setValueAtTime(hz, t + 0.55); o.frequency.linearRampToValueAtTime(hz * 0.9, t + 0.85); o.connect(laut); o.start(t); o.stop(t + 0.9); }
    const luft = klang.createBuffer(1, klang.sampleRate * 0.9, klang.sampleRate), d = luft.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() - 0.5) * 0.35;
    const zisch = klang.createBufferSource(); zisch.buffer = luft; zisch.connect(laut); zisch.start(t);
  } catch { /* ohne Ton geht es auch */ }
}
function feierePin(p) { // app.js: Ein neuer Pin ist gelandet
  if (hat('pfeife')) pfeife();
  if (hat('konfetti') && !ruhig.matches) wellen.push({ x: p.x, y: p.y, t: 0, dauer: 1.7, konfetti: Array.from({ length: 46 }, (_, i) => { const w = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 210 + Math.random() * 330; return [Math.cos(w) * v, Math.sin(w) * v, ['#e2231a', '#ffd23e', '#2f80d8', '#3fae6a', '#f27fb2', '#fff'][i % 6], Math.random() * 6]; }) });
}
function zeichneKonfetti(w) {
  const [x, y] = aufSchirm(w.x, w.y), t = w.t * w.dauer, bremse = (1 - Math.exp(-2.2 * t)) / 2.2;
  pctx.globalAlpha = klemme((1 - w.t) * 3, 0, 1);
  for (const [vx, vy, farbe, dreh] of w.konfetti) {
    pctx.save(); pctx.translate(x + vx * bremse + 7 * Math.sin(t * 7 + dreh), y - 30 + vy * bremse + 150 * t * t); pctx.rotate(dreh + t * 5); pctx.scale(1, Math.cos(t * 11 + dreh));
    pctx.fillStyle = farbe; pctx.fillRect(-4, -2.5, 8, 5); pctx.restore();
  }
  pctx.globalAlpha = 1;
}
