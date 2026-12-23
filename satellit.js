'use strict';
// Satellitenbilder von EOxCloudless (Sentinel-2, 10 m je Bildpunkt), passend auf die Kartenprojektion verzerrt.
// 2D-Karte und 3D-Gelände malen damit ihren Untergrund. Wird beim ersten Einschalten geladen.

function baueSatellit(beiFehler) {
  const bild = document.createElement('canvas'), gl = bild.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  const NETZ = 16, HOECHSTENS = matchMedia('(pointer: coarse)').matches ? 320 : 560; // Teilstücke je Kachelkante; Kacheln im Speicher: mehr, als alle drei Bodenbilder der 3D-Ansicht zusammen brauchen
  const p = gl.createProgram();
  for (const [art, quelle] of [[gl.VERTEX_SHADER, `#version 300 es
    layout(location = 0) in vec2 p; uniform vec4 dreh; uniform vec4 lage; out vec2 uv;
    void main() {
      uv = vec2(gl_VertexID % ${NETZ + 1}, gl_VertexID / ${NETZ + 1}) / ${NETZ}.;
      gl_Position = vec4((vec2(dreh.x * p.x + dreh.z * p.y, dreh.y * p.x + dreh.w * p.y) + lage.xy) / lage.zw * vec2(2, -2) + vec2(-1, 1), 0, 1);
    }`], [gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float; uniform sampler2D bild; in vec2 uv; out vec4 aus;
    void main() { aus = vec4(pow(texture(bild, uv).rgb, vec3(.82)) * 1.06, 1); } // die Aufnahmen sind recht dunkel`]]) {
    const s = gl.createShader(art);
    gl.shaderSource(s, quelle); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p); gl.useProgram(p);
  const [dreh, lage] = ['dreh', 'lage'].map(n => gl.getUniformLocation(p, n)), schaerfe = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, Uint16Array.from({ length: 6 * NETZ * NETZ }, (_, i) => { const z = i / 6 | 0, e = [0, 1, 2, 2, 1, 3][i % 6]; return ((z / NETZ | 0) + (e >> 1)) * (NETZ + 1) + z % NETZ + (e & 1); }), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.clearColor(0.11, 0.16, 0.25, 1); // wie das offene Meer auf den Aufnahmen
  bild.addEventListener('webglcontextlost', beiFehler);

  // Kachel z/y/x der üblichen Weltkarte (Mercator) -> Karteneinheiten; dieselbe Projektion wie in tools/daten-bauen.mjs
  const S = Math.sin(52 * Math.PI / 180), C = Math.cos(52 * Math.PI / 180);
  const ort = (z, x, y) => {
    const n = 2 ** z, l = (x / n * 2 - 1) * Math.PI - Math.PI / 18, b = Math.atan(Math.sinh((1 - 2 * y / n) * Math.PI)), s = Math.sin(b), c = Math.cos(b), nenner = 1 + S * s + C * c * Math.cos(l);
    const k = 637100 * Math.sqrt(2 / Math.max(nenner, 1e-9));
    return [k * c * Math.sin(l), -k * (C * s - S * c * Math.cos(l)), nenner];
  };

  const kacheln = new Map(); // 'z/y/x' -> { z, t: Textur (fehlt, solange sie lädt), puffer, x, y, zuletzt }
  const wuensche = new Map(); // je Zeichenfläche: was dort noch fehlt, das Wichtigste zuerst
  let unterwegs = 0, letzterStand = 0, je = false;
  function hole() {
    for (const liste of wuensche.values()) while (unterwegs < 12 && liste.length) {
      const name = liste.shift();
      if (kacheln.has(name)) continue;
      const [z, y, x] = name.split('/').map(Number), k = { z, zuletzt: performance.now() }, b = new Image();
      kacheln.set(name, k); unterwegs++;
      const fertig = () => {
        unterwegs--; hole();
        if (!unterwegs || performance.now() - letzterStand > 400) { satellit.stand++; letzterStand = performance.now(); }
        neuZeichnen = true; wecke();
      };
      b.crossOrigin = 'anonymous';
      b.onload = () => {
        je = true;
        k.t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, k.t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (schaerfe) gl.texParameterf(gl.TEXTURE_2D, schaerfe.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        [k.x, k.y] = ort(z, x + 0.5, y + 0.5);
        const ecken = new Float32Array(2 * (NETZ + 1) ** 2);
        for (let i = 0; i < ecken.length; i += 2) { const o = ort(z, x + (i / 2 % (NETZ + 1)) / NETZ, y + (i / 2 / (NETZ + 1) | 0) / NETZ); ecken[i] = o[0] - k.x; ecken[i + 1] = o[1] - k.y; }
        k.puffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, k.puffer); gl.bufferData(gl.ARRAY_BUFFER, ecken, gl.STATIC_DRAW);
        fertig();
      };
      b.onerror = () => { setTimeout(() => { kacheln.delete(name); if (wuensche.size) { satellit.stand++; neuZeichnen = true; wecke(); } }, 10000); fertig(); if (!je && !unterwegs) beiFehler(); }; // später noch einmal versuchen
      b.src = `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2025_3857/default/g/${name}.jpg`;
    }
  }

  const satellit = {
    bild, stand: 0, // stand zählt hoch, wenn neue Kacheln da sind
    aus() { wuensche.clear(); },
    // Malt den Ausschnitt auf k; m ist die Abbildung Karte -> Bildpunkte wie bei setTransform. Meldet, ob noch Kacheln fehlen.
    male(k, m, w, h, dichte = 1) {
      const [a, b, c, d, e, f] = m, det = a * d - b * c, jetzt = performance.now();
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0, mitte = 0;
      for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
        const X = w * i / 12 - e, Y = h * j / 12 - f, [breite, laenge] = aufErde((d * X - c * Y) / det, (a * Y - b * X) / det);
        const u = klemme(laenge / 2 / Math.PI + 0.5, 0, 1), v = klemme(0.5 - Math.asinh(Math.tan(breite)) / 2 / Math.PI, 0, 1);
        x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v);
        if (i === 6 && j === 6) mitte = breite;
      }
      let z = klemme(Math.round(Math.log2(15654.3 * Math.cos(mitte) * Math.sqrt(det) * dichte)), 2, 14);
      const reicht = () => [x0, y0, x1, y1].map(v => Math.min(Math.floor(v * 2 ** z), 2 ** z - 1));
      while (z > 2 && (g => (g[2] - g[0] + 1) * (g[3] - g[1] + 1) > 500)(reicht())) z--;
      const [tx0, ty0, tx1, ty1] = reicht(), malen = new Map(), fehlend = [];
      const nimm = (z, x, y) => { const name = `${z}/${y}/${x}`, k = kacheln.get(name); if (k?.t) malen.set(name, k); return !!k?.t; };
      for (let x = tx0; x <= tx1; x++) for (let y = ty0; y <= ty1; y++) {
        let l = 1e9, r = -1e9, o = 1e9, u = -1e9, hinten = false;
        for (let i = 0; i < 9; i++) {
          const [X, Y, n] = ort(z, x + i % 3 / 2, y + (i / 3 | 0) / 2), px = a * X + c * Y + e, py = b * X + d * Y + f;
          hinten ||= n < 0.5; // fast auf der anderen Seite der Erde
          l = Math.min(l, px); r = Math.max(r, px); o = Math.min(o, py); u = Math.max(u, py);
        }
        if (hinten || r < 0 || l > w || u < 0 || o > h || nimm(z, x, y)) continue;
        fehlend.push([Math.hypot((l + r) / 2 - w / 2, (o + u) / 2 - h / 2), x, y]);
        // Bis die Kachel da ist: das gröbere Bild darunter, dazu die feineren, falls man gerade herauszoomt
        for (let t = 1; z - t >= 2 && !nimm(z - t, x >> t, y >> t);) t++;
        for (let i = 0; i < 4; i++) nimm(z + 1, 2 * x + (i & 1), 2 * y + (i >> 1));
      }
      fehlend.sort((a, b) => a[0] - b[0]);
      const grob = z > 5 ? [...new Set(fehlend.map(([, x, y]) => `${z - 3}/${y >> 3}/${x >> 3}`))] : []; // zuerst schnell ein grobes Bild
      wuensche.set(k, [...grob, ...fehlend.map(([, x, y]) => `${z}/${y}/${x}`)].filter(n => !kacheln.has(n)));
      hole();

      if (bild.width !== w || bild.height !== h) { bild.width = w; bild.height = h; }
      gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(dreh, a, b, c, d);
      for (const t of [...malen.values()].sort((a, b) => a.z - b.z)) {
        t.zuletzt = jetzt;
        gl.bindTexture(gl.TEXTURE_2D, t.t); gl.bindBuffer(gl.ARRAY_BUFFER, t.puffer); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.uniform4f(lage, a * t.x + c * t.y + e, b * t.x + d * t.y + f, w, h);
        gl.drawElements(gl.TRIANGLES, 6 * NETZ * NETZ, gl.UNSIGNED_SHORT, 0);
      }
      if (kacheln.size > HOECHSTENS) for (const [name, t] of [...kacheln].filter(e => e[1].t && e[1].zuletzt < jetzt).sort((a, b) => a[1].zuletzt - b[1].zuletzt).slice(0, kacheln.size - HOECHSTENS)) { gl.deleteTexture(t.t); gl.deleteBuffer(t.puffer); kacheln.delete(name); }
      k.setTransform(1, 0, 0, 1, 0, 0); k.drawImage(bild, 0, 0);
      return fehlend.length > 0;
    },
  };
  return satellit;
}
