'use strict';
// Theo, die kleine Dampflok: erklärt beim ersten Besuch alles und kommt bei 10, 25, 50 und dann alle 25 Bahnhöfe mit einem Spruch vorbei.

const LOKNAME = 'Theo';

/* ---------- Sprüche: nie zweimal derselbe ---------- */

const SPRUECHE = [ // für 10, 25, 50, 75 … Bahnhöfe
  'Zehn Bahnhöfe! Das sind schon mehr, als mancher Zug diese Woche pünktlich erreicht hat.',
  '25 Bahnhöfe. Ab jetzt grüßen dich die Tauben beim Vornamen.',
  '50! Überall war der Kaffee zu heiß und der Zug zu kalt, stimmt’s?',
  '75 Bahnhöfe. Aus deinen alten Fahrkarten könnte man inzwischen ein Zelt nähen.',
  'Hundert! Dreistellig! Nein, ich weine nicht. Das ist nur Dampf.',
  '125 Bahnhöfe. Du verstehst die Durchsagen jetzt bestimmt sogar rückwärts. Vorwärts versteht sie ja keiner.',
  '150. Dein Rollkoffer hat gerade Kilometergeld beantragt.',
  '175 Bahnhöfe, und Wagen 7 hält immer noch am anderen Ende. Das wird auch nichts mehr.',
  '200! Wenn du so weitermachst, wirst du bald selbst im Fahrplan stehen. Mit zehn Minuten Verspätung.',
  '225 Bahnhöfe. Die Bahnhofsuhr stellt sich jetzt nach dir.',
  'Ein Vierteltausend Bahnhöfe! Der Automat in Buxtehude hat dich als Notfallkontakt eingetragen.',
  '275. Andere sammeln Briefmarken. Du sammelst Gleis 3.',
  '300 Bahnhöfe! Sparta war gestern. Heute ist Schienenersatzverkehr.',
  '325. Du hast mehr Bahnsteigkanten gesehen als ich, und ich wohne da.',
  '350 Bahnhöfe. Dein Sitzfleisch steht jetzt unter Denkmalschutz.',
  '375! Irgendwo in Europa weint ein Reisebus.',
  '400 Bahnhöfe. Langsam glaube ich, du suchst einfach nur eine saubere Toilette.',
  '425. Der Schaffner fragt nicht mehr nach der Fahrkarte. Er fragt nach einem Autogramm.',
  '450 Bahnhöfe! So viele belegte Brötchen kann ein einzelner Mensch gar nicht bereuen.',
  '475. Die Weichen stellen sich schon, wenn du nur in die Nähe kommst.',
  'Fünfhundert! Ich habe extra den Schornstein geputzt.',
  '525 Bahnhöfe. Deine Zimmerpflanze hält dich inzwischen für eine Legende.',
  '550. Du könntest eine Bahnsteigkante am Geruch erkennen. Bitte mach das nicht.',
  '575 Bahnhöfe! Ein Schrankenwärter hat seine Schranke nach dir benannt. Sie klemmt.',
  '600. Das ist kein Hobby mehr, das ist ein Fahrgestell.',
  '625 Bahnhöfe. Sogar die Bordbistros haben für dich eine Kerze aufgestellt. Aus, wegen Brandschutz.',
  '650! Meine Räder qualmen schon vom Zählen.',
  '675 Bahnhöfe. Du steigst nicht mehr um. Die Züge steigen um dich herum.',
  '700. Der Fahrplan hat angerufen. Er will wissen, wo du heute hinfährst.',
  '725 Bahnhöfe! Selbst mein Kessel ist nicht so voll wie deine Liste.',
];
// Danach wird zusammengesetzt. 13, 14 und 15 haben keinen gemeinsamen Teiler, erst nach 2730 Sprüchen käme einer wieder; Europa hat Bahnhöfe für 2178.
const ANFANG = [
  '{n} Bahnhöfe!', 'Halt, Signal auf Rot: {n} Bahnhöfe?', 'Ich habe zweimal nachgezählt. Es sind wirklich {n}.', 'Achtung an Gleis 1, hier kommt Nummer {n}!', '{n}. Ich brauche mehr Finger. Und überhaupt erst mal Finger.',
  'Tuuut! {n} Bahnhöfe auf dem Kessel!', 'Meine Damen und Herren, in Kürze erreichen wir {n} Bahnhöfe.', '{n} Stück. Da fällt mir glatt die Kohle aus dem Tender.', 'Kurze Durchsage: Du stehst bei {n} Bahnhöfen.', 'Wer hat an der Uhr gedreht? Schon {n} Bahnhöfe!',
  'Eben waren es noch {v}, jetzt sind es {n}.', '{n} Bahnhöfe, und alle ohne Navi gefunden.', 'Ich zähle Schwellen zum Einschlafen. Du zählst Bahnhöfe: {n}.',
];
const MITTE = [
  'Die Tauben planen eine Parade.', 'Dein Rucksack hat jetzt einen eigenen Sitzplatz verdient.', 'Irgendwo reibt sich ein Fahrkartenautomat die Tasten.', 'Der Kioskmann legt dir die Brezel schon ungefragt hin.', 'Die Rolltreppen fahren freiwillig, wenn du kommst.',
  'Im Stellwerk hängt ein Bild von dir. Es hängt schief.', 'Gerüchten zufolge hast du am Prellbock ein eigenes Kissen.', 'Ein Güterzug wollte dich überholen und hat aufgegeben.', 'Die Lautsprecher üben schon deinen Namen. Man versteht ihn natürlich nicht.', 'Sogar der Nebel am Bahndamm macht dir Platz.',
  'Die Kaugummis unterm Sitz kennen dich persönlich.', 'Dein Schatten hat eine eigene Bahnkarte beantragt.', 'Der Prellbock hat Angst, du könntest ihn auch noch abhaken.', 'In der Fundkiste liegen drei Regenschirme, und alle sind von dir.',
];
const SCHLUSS = [
  'Weiterfahren, bitte!', 'Ich lasse zur Feier des Tages mal kräftig Dampf ab.', 'Nächster Halt: Größenwahn. Ausstieg in Fahrtrichtung links.', 'Sag Bescheid, wenn dir die Bahnhöfe ausgehen. Dann baue ich dir einen.', 'Ich öle dir schon mal die Schuhe.',
  'Bitte zurücktreten, der Stolz fährt ein.', 'Falls jemand fragt: Ich habe dich entdeckt.', 'Und immer schön hinter der weißen Linie jubeln.', 'Ab hier gibt es Applaus nur noch im Halbstundentakt.', 'Wir danken für die Reise und entschuldigen uns für nichts.',
  'Jetzt aber schnell, der Anschluss wartet nicht. Also doch, aber er gibt es nicht zu.', 'Mein Kessel platzt vor Freude. Nur im übertragenen Sinn, keine Sorge.', 'Dafür gibt es ein Fleißkärtchen, gültig in allen Zügen des Nahverkehrs.', 'Du bist verrückter als mein Heizer, und der isst Kohle.', 'Gönn dir ein Käsebrötchen. Du weißt, welches.',
];
const meilenstein = n => n < 10 ? 0 : n < 25 ? 10 : Math.floor(n / 25) * 25; // der letzte erreichte
function spruch(n) { // n ist ein Meilenstein
  const i = n === 10 ? 0 : n / 25, j = i - SPRUECHE.length;
  if (j < 0) return SPRUECHE[i];
  const z = v => v.toLocaleString('de-DE');
  return `${ANFANG[j % 13]} ${MITTE[j % 14]} ${SCHLUSS[j % 15]}`.replace('{n}', z(n)).replace('{v}', z(n - 25));
}

/* ---------- Aussehen ---------- */

function lokbild() { // nach Patricks Vorlage: grüne Lok mit Laternenaugen, dahinter der Wagen mit dem Schal. Schaut nach rechts, die Räder stehen auf y = 1065
  const R = '#a92b1e', RD = '#7a1d15', G = '#419038', GD = '#2f6a33', GH = '#62ab43', T = '#4d7976', TD = '#3b5658', GELB = '#f0d43c', S = '#2a292f';
  const p = (d, f, mehr = '') => `<path d="${d}" fill="${f}" ${mehr}/>`, e = (x, y, a, b, f, mehr = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${mehr}/>`, l = (d, farbe, breit) => `<path d="${d}" fill="none" stroke="${farbe}" stroke-width="${breit}"/>`;
  const rad = (x, y, r) => e(x + 26, y - 4, r * 0.74, r, RD) + `<g transform="translate(${x} ${y}) scale(.74 1)"><g class="rad"><circle r="${r}" fill="#c23021"/><path d="M0 ${-r + 10}V${r - 10}M${-r + 10} 0H${r - 10}" stroke="#e8776a" stroke-width="7"/><circle r="${r * 0.3}" fill="#4a0f0b"/></g></g>`;
  const auge = (x, y, a, b, px) => e(x, y, a, b, '#e5a097', `stroke="${R}" stroke-width="11"`) + e(x + a * 0.1, y, a * 0.64, b * 0.72, '#fff', `stroke="${R}" stroke-width="8"`) + `<g class="pupille">${e(px, y + b * 0.2, a * 0.27, b * 0.31, '#141317')}${e(px + a * 0.06, y + b * 0.08, a * 0.08, b * 0.09, '#fff')}</g>`;
  const schal = (d, breit, start = 0) => l(d, '#5a4a1c', breit + 12) + l(d, GELB, breit) + `<path d="${d}" fill="none" stroke="#fff" stroke-width="${breit}" stroke-dasharray="52 52" stroke-dashoffset="${start}"/>`;
  const fenster = (x, y) => `<g transform="translate(${x} ${y})">${p('M0 0Q10-42 70-54T142-34L190 172L56 210Z', GELB)}${p('M14 2Q24-30 72-42T132-24L146 26L24 60Z', '#e9d291')}${p('M28 76L150 42L176 162L68 194Z', '#b0a48c', `stroke="${T}" stroke-width="7"`)}${p('M92 112L160 92L172 156L106 176Z', '#c6d4e6')}</g>`;
  const puffer = (x, y, a, b) => e(x, y, a, b, S) + e(x + a * 0.2, y, a * 0.42, b * 0.6, 'none', 'stroke="#6b6a74" stroke-width="6"');
  return `<svg class="zugbild lokbild" viewBox="40 75 2120 1005" aria-hidden="true"><g stroke="none" stroke-linejoin="round" stroke-linecap="butt">
    <g transform="translate(0 10) rotate(13.1 1120 990)" stroke="#33211d" stroke-width="6">
      ${l('M62 850L140 1100M150 810L232 1060', S, 13)}${e(460, 1172, 42, 48, '#5a1610')}${e(866, 1072, 36, 44, '#5a1610')}
      ${p('M165 800L870 575L892 1010L235 1062Z', T)}${p('M868 578Q905 555 925 505Q980 440 1046 480L1108 780L1112 1000L888 1020Z', TD)}
      ${p('M916 640Q912 585 1000 558Q1022 560 1030 620L1062 880L955 900Z', T)}${p('M948 650Q946 620 1004 616L1042 800L972 812Z', GELB)}${p('M970 660L996 652L1020 780L988 788Z', '#d3deea')}
      <g stroke="none">${fenster(222, 790)}${fenster(420, 735)}${fenster(616, 680)}</g>
      ${p('M236 1062L876 872L890 1028L284 1184Z', R)}${l([...Array(13)].map((_, i) => `M${290 + i * 45} ${1048 - i * 13.4}l${36 - i * 1.2} 112`).join(''), RD, 6)}
      ${p('M112 1106L240 1060L288 1186L172 1222Z', '#4a0f0b')}${p('M112 1106L160 1090L216 1210L172 1222Z', R)}${p('M216 1204L890 1018L1130 972V1008L890 1064L290 1216Z', '#565a6a')}
      ${p('M140 700L152 746L812 545L800 470Z', T)}${p('M6 850Q30 760 146 714L800 535Q850 510 885 465Q960 400 1062 456L1046 480Q960 440 915 520Q895 575 868 580Z', R)}
      ${p('M160 588L560 446L850 358L880 372L760 480Z', '#3a4440')}${p('M114 702Q112 612 164 584L560 474L760 480Q790 372 860 360Q940 362 946 446L922 450Q910 388 862 392Q812 404 792 492Z', R)}${p('M796 500Q806 404 862 392Q910 388 922 450Q860 480 806 528Z', T)}
      ${p('M952 852L1160 800L1152 972L957 1012Z', '#8c261b')}${l('M978 878Q1050 984 1140 836', '#e0574a', 13)}${l('M960 860V800M1086 822V770', RD, 13)}${auge(1000, 785, 33, 52, 990)}${auge(1110, 757, 33, 52, 1100)}${l('M948 748L992 706M1080 690L1132 694', R, 22)}
      ${rad(354, 1192, 48)}${rad(770, 1096, 48)}
      <g stroke="none">${schal('M812 366Q760 372 720 420', 46)}<g class="schal">${schal('M700 420C620 452 560 440 584 392C604 330 520 306 440 338C350 378 300 452 226 418C170 384 120 396 52 440', 58, 20)}</g>${schal('M694 452C610 480 540 520 532 590C520 668 420 640 262 700', 78, 10)}${l('M262 660L196 650M258 682L186 684M264 704L190 722M272 724L212 760M282 738L244 782', '#fff', 11)}
      ${schal('M690 480C664 600 684 720 712 830C736 940 762 1062 880 1064', 72)}${e(708, 436, 50, 72, '#fffdf0', 'stroke="#5a4a1c" stroke-width="7"')}${l('M676 400Q712 380 742 410M670 462Q712 440 752 470', GELB, 30)}</g>${p('M876 1024L950 1010L944 1084L868 1096Z', 'none', `stroke="${S}" stroke-width="15"`)}
    </g>
    ${l('M1090 1002H1210', S, 22)}${puffer(1128, 1000, 17, 42)}${puffer(1196, 996, 17, 42)}
    <g transform="rotate(8.2 1120 990)" stroke="#1d2a1f" stroke-width="6">
      ${e(1452, 950, 46, 62, '#5a1610')}${e(1872, 906, 54, 62, '#5a1610')}${auge(1984, 566, 46, 76, 1972)}
      ${p('M1398 788L1465 757L1880 676V792L1410 892Z', '#b53222')}${p('M1398 788L1465 757L1880 676V706L1402 804Z', '#cb5446', 'stroke="none"')}
      ${p('M1262 372C1300 300 1400 268 1482 270Q1560 276 1572 318L1580 440L1470 760L1398 788Z', GH)}${p('M1044 458L1264 370L1400 788L1412 886L1210 930L1110 580Z', G)}${p('M1106 474L1258 414L1374 846L1236 890Z', '#41762f')}
      ${p('M1122 494L1240 436L1282 580L1180 620Z', '#8fb5b5', `stroke="${GD}" stroke-width="12"`)}${p('M1122 482L1241 436Q1252 500 1222 538Q1204 498 1172 500L1130 498Z', '#e3eff0')}${p('M994 498Q1040 502 1060 468Q1112 508 1182 498Q1166 576 1138 574Q1070 556 994 498Z', '#fbfefe')}${[[1060, 474], [1046, 506], [1094, 500], [1080, 538], [1132, 550], [1152, 512], [1176, 484], [1216, 474], [1210, 516], [1240, 450]].map(([x, y]) => e(x, y, 8, 8, '#d0443a', 'stroke="none"')).join('')}
      ${p('M1168 930L1790 786L1790 876L1232 1003L1214 964L1176 963Z', R)}${l('M1174 940L1780 800', '#e8897a', 8)}${[602, 650, 702, 754, 812].map((y, i) => e([1134, 1149, 1164, 1181, 1197][i], y, 8, 9, GH, 'stroke="none"')).join('')}${e(1306, 668, 7, 26, GD, 'stroke="none"')}
      ${l('M1338 172L1316 190L1328 252M1350 190L1362 244', S, 9)}${p('M1312 120L1334 102L1356 112L1372 186L1340 196Z', '#5a5963')}${l('M1328 122L1344 190', S, 14)}
      ${p('M1033 436Q1070 330 1156 303L1380 242L1250 350Z', GD)}${p('M1033 436L1236 350L1266 376L1048 462Z', G)}${p('M1236 350C1290 270 1400 230 1500 231C1570 234 1614 272 1602 302L1580 310C1540 268 1480 264 1440 267C1360 274 1290 320 1266 376Z', '#55a855')}
      ${p('M1358 382C1358 332 1440 304 1472 304Q1512 316 1516 380L1386 462Q1360 436 1358 382Z', GD)}${p('M1378 385C1384 346 1440 324 1470 321Q1494 330 1496 366L1392 434Q1378 412 1378 385Z', '#dff0f5', 'stroke="none"')}${p('M1464 322Q1494 330 1496 366L1454 394Q1476 360 1464 322Z', '#a9ccd6', 'stroke="none"')}
      ${p('M1466 757C1424 660 1416 560 1450 500Q1490 424 1600 416L1720 404V696Z', G)}${p('M1434 524L1700 500V700L1466 757Q1424 640 1434 524Z', '#41762f', 'stroke="none"')}${l('M1466 757C1424 660 1416 560 1450 500Q1490 424 1600 416', '#235a28', 7)}
      ${p('M1598 368L1668 352L1674 414L1602 430Z', '#c0291d')}${p('M1590 366Q1600 316 1636 314Q1666 318 1676 348Z', '#c0291d')}${l('M1590 434Q1640 446 1682 412M1588 368Q1636 372 1678 348', '#c0291d', 17)}
      ${p('M1868 384C1740 386 1650 440 1634 552C1624 640 1646 704 1672 710L1880 690Z', '#242329')}${e(1868, 537, 102, 153, '#45444b')}${e(1902, 540, 27, 33, 'none', 'stroke="#8a8994" stroke-width="10"')}
      ${p('M1638 34L1786 6L1774 60L1790 330L1802 394Q1762 420 1720 412L1714 320L1690 130L1674 76Z', '#4a4952')}${p('M1638 34L1690 40L1722 130L1744 412L1720 412L1714 320L1690 130L1674 76Z', '#26252b', 'stroke="none"')}${l('M1690 130Q1734 130 1776 108M1712 324Q1752 336 1790 326M1680 60Q1730 60 1776 44', '#85848f', 9)}${p('M1638 34Q1650 8 1672 18Q1684-6 1706 6Q1726-14 1742 0Q1766-14 1786 6L1770 26L1684 42Z', '#eef2f4', 'stroke="none"')}
      ${l('M1826 350L1836 406M1828 232V212', R, 15)}${p('M1850 226H1800Q1764 236 1764 296Q1766 346 1806 354H1850Z', RD)}${e(1850, 290, 42, 66, '#f1b9b2', `stroke="${R}" stroke-width="14"`)}${l('M1846 296q-6-14 6-12q14 8 4 24q-18 10-22-14q0-32 26-26', '#fff', 7)}
      ${e(1712, 622, 22, 48, RD)}${auge(1764, 608, 62, 80, 1756)}${l('M1698 512L1716 566M1986 448V486', '#3c9552', 11)}${p('M1696 506L1720 466L1802 446L1808 470L1796 494Z', '#4aa862')}${p('M1912 430L1964 420L1998 440L1992 460L1918 470Z', '#4aa862')}
      ${p('M1746 734L1866 692L1946 654L2040 640L2054 656L1850 742Z', '#cb5446')}${p('M1746 734L2054 656V702L2018 712L1978 838L1758 880L1764 790L1748 782Z', '#861f17')}${l('M1792 798Q1896 880 1992 748', '#5a120d', 20)}${l('M1794 802Q1896 888 1990 756', '#f0695b', 11)}
      ${l('M1756 746H1810', S, 22)}${puffer(1820, 733, 42, 55)}${puffer(2074, 672, 36, 52)}${rad(1318, 985, 63)}${rad(1535, 945, 64)}${rad(1672, 925, 64)}
    </g></g></svg>`;
}

/* ---------- Fahren ---------- */

const buehne = $('lokbuehne'), lok = $('lok'), blase = $('lokblase');
const LOK = 'bahnhofskarte.lok'; // { tour: 1, gesagt: letzter Meilenstein }
let lokStand = {};
try { lokStand = { ...JSON.parse(localStorage.getItem(LOK)) }; } catch { /* dann eben noch einmal von vorn */ }
const merkeLok = neu => { Object.assign(lokStand, neu); try { localStorage.setItem(LOK, JSON.stringify(lokStand)); } catch { /* ohne Speicher kommt sie beim nächsten Mal wieder */ } };
let lokOrt = null, lokFahrt = 0; // Ort der Räder; Nummer der laufenden Fahrt, eine neue beendet die alte
const lokBreite = () => W <= 760 ? 156 : 236, lokHoehe = () => lokBreite() * 0.47;
function stelleLok(x, y, links, winkel = 0, weg = 0) {
  const b = lokBreite();
  lok.style.width = b + 'px';
  lok.style.transform = `translate(${x - b / 2}px, ${y - b * 0.467}px) rotate(${winkel}rad) scaleX(${links ? -1 : 1})`;
  lok.style.setProperty('--dreh', weg / 8 + 'rad');
  lokOrt = [x, y];
}
function qualme() {
  const [x, y] = lokOrt, links = lok.dataset.links, b = lokBreite(), p = document.createElement('i');
  p.style.left = x + (links ? -1 : 1) * b * 0.36 + 'px'; p.style.top = y - lokHoehe() + 'px';
  p.onanimationend = () => p.remove();
  buehne.append(p);
}
async function fahreLok(x, y) { // auf einem Bogen, die Gleise legt sie sich selbst
  const nr = ++lokFahrt, [ax, ay] = lokOrt ?? [-lokBreite(), y], links = x < ax, d = Math.hypot(x - ax, y - ay);
  if (links) lok.dataset.links = 1; else delete lok.dataset.links;
  if (ruhig.matches || d < 4) { stelleLok(x, y, links); return true; }
  const bx = (ax + x) / 2, by = (ay + y) / 2 + Math.min(120, d * 0.16) * (ay < H / 2 && y < H / 2 ? 1 : -1), weg = `M${ax} ${ay}Q${bx} ${by} ${x} ${y}`;
  $('lokgleis').innerHTML = `<path d="${weg}" stroke="#7a5a3c" stroke-width="11" stroke-dasharray="3.500 9"/><path d="${weg}" stroke="#5d6b76" stroke-width="3"/>`;
  $('lokgleis').classList.add('da'); lok.classList.add('faehrt');
  const start = performance.now(), dauer = klemme(d / 620, 0.7, 2.4) * 1000;
  let puff = 0;
  for (let t = 0; t < 1;) {
    const jetzt = await new Promise(r => requestAnimationFrame(r));
    if (nr !== lokFahrt) return false;
    t = klemme((jetzt - start) / dauer, 0, 1);
    const s = t * t * (3 - 2 * t), u = 1 - s, px = u * u * ax + 2 * u * s * bx + s * s * x, py = u * u * ay + 2 * u * s * by + s * s * y, dx = u * (bx - ax) + s * (x - bx), dy = u * (by - ay) + s * (y - by);
    stelleLok(px, py, links, klemme(Math.atan(dy / (Math.abs(dx) || 1)) * (links ? -1 : 1), -0.6, 0.6), s * d);
    if (jetzt - puff > 110) { puff = jetzt; qualme(); }
  }
  stelleLok(x, y, links);
  $('lokgleis').classList.remove('da'); lok.classList.remove('faehrt');
  return true;
}
function sprich(text, knoepfe, ziel) { // Sprechblase über oder unter der Lok, immer ganz im Bild und nie über dem Ziel
  const [x, y] = lokOrt, h = lokHoehe();
  $('loktext').textContent = text;
  $('lokknoepfe').replaceChildren(...knoepfe.map(([name, tu, haupt]) => Object.assign(document.createElement('button'), { type: 'button', textContent: name, onclick: tu, className: haupt ? 'haupt' : '' })));
  blase.hidden = false;
  const b = blase.offsetWidth, hoch = blase.offsetHeight, neben = ziel && y > ziel[1] && y - h < ziel[3];
  const unten = ziel && !neben ? y > ziel[3] : y - h - 16 - hoch < 10;
  const flach = ziel && !neben && hoch > (unten ? H - y - 28 : y - h - 26), l = lokBreite() / 2 + 14; // Handy quer: übereinander kein Platz, also neben die Lok
  const links = flach ? klemme(x < W / 2 ? x + l : x - l - b, 12, W - 12 - b) : klemme(x - b / 2, neben && x > ziel[2] ? ziel[2] + 14 : 12, neben && x < ziel[0] ? ziel[0] - 14 - b : W - 12 - b);
  blase.classList.toggle('unten', unten); blase.classList.toggle('flach', flach);
  blase.style.left = links + 'px';
  blase.style.top = klemme(flach ? unten ? ziel[3] + 14 : ziel[1] - 14 - hoch : unten ? y + 18 : y - h - 16 - hoch, 10, H - hoch - 10) + 'px';
  blase.style.setProperty('--spitze', klemme(x - links, 24, b - 24) + 'px');
}
function raeumeLok() { buehne.hidden = blase.hidden = $('lokring').hidden = true; buehne.classList.remove('tour'); lokOrt = null; lokFahrt++; $('lokgleis').classList.remove('da'); lok.classList.remove('faehrt'); }
async function fahreWeg() { blase.hidden = $('lokring').hidden = true; if (await fahreLok(W + lokBreite() * 1.2, klemme(lokOrt[1], H * 0.3, H * 0.8))) raeumeLok(); }

/* ---------- Rundfahrt beim ersten Besuch ---------- */

const maus = matchMedia('(hover: hover)').matches, KLICK = maus ? 'Klick' : 'Tipp';
const rahmen = id => () => { const r = $(id).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
const warteBis = async f => { for (let i = 0; i < 80 && !f(); i++) await new Promise(r => setTimeout(r, 100)); }; // höchstens 8 Sekunden
const RUNDFAHRT = [
  { text: `Tuut tuut! Ich bin ${LOKNAME}, die kleine Dampflok. Ich fahre dich kurz herum und zeige dir, was hier alles geht.` },
  { ziel: () => { const l = landVon.DE, a = aufSchirm(l.box[0], l.box[1]), b = aufSchirm(l.box[2], l.box[3]); return [a[0], a[1], b[0], b[1]].map((v, i) => klemme(v, 8, (i % 2 ? H : W) - 8)); },
    async vorher() { await warteBis(() => !offen && !flug && !raum?.lauf); zeiger.land = landVon.DE; wecke(); },
    text: maus ? 'Das ist Europa. Zeig mit der Maus auf ein Land, dann hebt es sich. Klick darauf oder zoom hinein, und du bist drin.' : 'Das ist Europa. Tipp auf ein Land oder zieh es mit zwei Fingern größer, und du bist drin.' },
  { async vorher() { location.hash = 'DE'; await warteBis(() => offen === 'DE' && !flug && fokus === 1 && geladen.DE?.alpha === 1); },
    ziel: () => { const s = geladen.DE?.s.find(s => s[1] === 'Leipzig Hbf'), [x, y] = s ? aufSchirm(s[2], s[3]) : [W / 2, H / 2]; return [x - 24, y - 24, x + 24, y + 24]; },
    text: `Jeder Punkt ist ein Bahnhof. ${KLICK} ihn an und setz einen Pin, wenn du schon mal da warst. Datum und Sterne gehen auch. Fünf Sterne glänzen golden. Bei einem Stern … lass dich überraschen.` },
  { ziel: rahmen('schild'), text: 'Hier steht, wie viel vom Land du schon geschafft hast. Der Pfeil bringt dich zurück nach Europa.' },
  { ziel: rahmen('suchform'), text: 'Du weißt schon, wohin? Tipp hier den Namen ein, dann fliegst du direkt zum Bahnhof.' },
  { ziel: rahmen('besucht'), text: 'Das ist deine Sammlung, die neuesten Besuche zuerst. Sie liegt nur in diesem Browser. Sichere sie dort ab und zu in eine Datei.' },
  { ziel: rahmen('kioskAuf'), text: `Je mehr Bahnhöfe, desto höher dein Status. Und für jeden gibt es ${LOHN} Verspätungsminuten. Damit kaufst du im Kiosk neue Züge, Pinköpfe und allerlei Unsinn.` },
  { ziel: rahmen('satellit'), text: 'Lieber echte Aufnahmen aus dem All? Dieser Knopf tauscht die gemalte Karte gegen Satellitenbilder.' },
  { ziel: rahmen('ansicht'), text: 'Mein Lieblingsknopf: Hier kippt alles in 3D, mit echten Bergen. Und auf jedem Bahnhofsschild kannst du in den Zug steigen und selbst losfahren.' },
  { ziel: rahmen('rundfahrt'), text: `Das war’s! Hier rufst du mich wieder. Bei 10, 25 und 50 Bahnhöfen und danach alle 25 schaue ich von allein vorbei. Gute Fahrt!` },
];
let tourSchritt = -1, tourVorher = null, tourLauf = 0;
function haltBei([x0, y0, x1, y1]) { // wo die Lok stehen soll: neben dem Ziel, auf schmalen Schirmen darunter oder darüber
  const b = lokBreite(), h = lokHoehe(), mitte = (y0 + y1) / 2;
  if (W > 760 && x0 > b + 60) return [x0 - b / 2 - 22, klemme(mitte + h * 0.45, h + 14, H - 24)];
  if (W > 760 && W - x1 > b + 60) return [x1 + b / 2 + 22, klemme(mitte + h * 0.45, h + 14, H - 24)];
  let x = klemme((x0 + x1) / 2, b / 2 + 14, W - b / 2 - 14);
  if (H < 500) x = x < W / 2 ? Math.max(b / 2 + 14, Math.min(x, W - 466 - b / 2)) : Math.min(W - b / 2 - 14, Math.max(x, 466 + b / 2)); // Platz für die Sprechblase daneben
  return H - y1 > y0 ? [x, y1 + h + 20] : [x, y0 - 18];
}
async function zeigeSchritt(i) {
  const s = RUNDFAHRT[i], lauf = ++tourLauf;
  tourSchritt = i;
  blase.hidden = $('lokring').hidden = true;
  await s.vorher?.();
  if (lauf !== tourLauf) return;
  const ziel = s.ziel?.(), [x, y] = ziel ? haltBei(ziel) : [W / 2, H * 0.6];
  if (!await fahreLok(x, y) || lauf !== tourLauf) return;
  if (ziel) {
    const [x0, y0, x1, y1] = s.ziel(); // nach der Fahrt noch einmal messen, die Karte kann sich bewegt haben
    Object.assign($('lokring').style, { left: x0 - 7 + 'px', top: y0 - 7 + 'px', width: x1 - x0 + 14 + 'px', height: y1 - y0 + 14 + 'px' });
    $('lokring').hidden = false;
    stelleLok(x, y, (x0 + x1) / 2 < x);
  }
  const letzter = i === RUNDFAHRT.length - 1;
  sprich(s.text, [...letzter ? [] : [[i ? 'Beenden' : 'Nein danke', beendeTour]], [letzter ? 'Alles klar!' : i ? 'Weiter' : 'Los geht’s!', letzter ? beendeTour : () => zeigeSchritt(i + 1), true]], ziel);
  $('lokzahl').textContent = i ? `${i} von ${RUNDFAHRT.length - 1}` : '';
  $('lokknoepfe').lastElementChild.focus({ preventScroll: true });
}
function starteTour() {
  if (fahrt) steigeAus();
  if (raumZiel) wechsleAnsicht();
  $('kiosk').close(); $('besucht').open = false;
  raeumeLok();
  tourVorher = location.hash;
  location.hash = '';
  buehne.hidden = false; buehne.classList.add('tour');
  buehne.setAttribute('role', 'dialog'); buehne.setAttribute('aria-modal', 'true');
  for (const e of document.body.children) if (e !== buehne) e.inert = true; // solange die Lok erklärt, reagiert sonst nichts
  zeigeSchritt(0);
}
function beendeTour() {
  tourSchritt = -1; tourLauf++;
  merkeLok({ tour: 1 });
  for (const e of document.body.children) e.inert = false;
  zeiger.land = null;
  buehne.classList.remove('tour'); buehne.removeAttribute('role'); buehne.removeAttribute('aria-modal');
  location.hash = tourVorher;
  fahreWeg();
}
buehne.onkeydown = e => { if (tourSchritt < 0) return; e.stopPropagation(); if (e.key === 'Escape') beendeTour(); };
buehne.onpointerdown = e => { if (tourSchritt >= 0 && !blase.contains(e.target)) e.preventDefault(); }; // der Knopf in der Blase behält den Fokus
addEventListener('resize', () => { if (tourSchritt >= 0) zeigeSchritt(tourSchritt); });
$('rundfahrt').onclick = starteTour;

/* ---------- Spruch bei runden Zahlen ---------- */

let spruchEnde = 0;
function pruefeMeilenstein() { // app.js ruft nach jeder Änderung; jede Zahl nur einmal, auch wenn Pins entfernt und neu gesetzt werden
  const m = meilenstein(besuchteZahl());
  if (m <= (lokStand.gesagt ?? 0)) return;
  merkeLok({ gesagt: m });
  setTimeout(() => sageSpruch(m), 1300); // erst landet der Pin
}
async function sageSpruch(m) {
  if (tourSchritt >= 0) return;
  clearTimeout(spruchEnde);
  if (buehne.hidden) raeumeLok();
  buehne.hidden = false; blase.hidden = true;
  const weg = () => { clearTimeout(spruchEnde); fahreWeg(); };
  if (!await fahreLok(W / 2, H * (W <= 760 ? 0.66 : 0.6))) return;
  sprich(spruch(m), [['Danke, ' + LOKNAME + '!', weg, true]]);
  $('lokzahl').textContent = '';
  const warte = () => { spruchEnde = setTimeout(() => blase.matches(':hover, :focus-within') ? warte() : weg(), 11000); }; // wer noch liest, wird nicht unterbrochen
  warte();
}
lok.innerHTML = lokbild();
lokStand.gesagt ??= meilenstein(besuchteZahl()); // wer schon Pins hat, bekommt die alten Sprüche nicht nachgereicht
if (!lokStand.tour && !location.hash) setTimeout(() => { if (!offen && tourSchritt < 0) starteTour(); }, 1200);
