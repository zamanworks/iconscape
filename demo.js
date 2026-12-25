// Iconscape live demo: Lagoon, Cloud Meadow and Metro grown around draggable icons, ported from the app's
// renderer (same distance field, noise, colours, move morph and artwork). Everything is in the app's points
// on a virtual 1470×956 screen; the canvases are scaled to fit.
(() => {
  const root = document.getElementById("demo");
  if (!root) return;
  const VW = 1470, VH = 956, STEP = 3;
  const nf = root.dataset.preset === "404";   // the 404 page: Lagoon only, with 4 0 4 for icons
  const GX = 104, GY = 112, OX = nf ? 63 : 20, IW = 96, IH = 100;   // (the 404's grid is shifted so 4 0 4 sits dead center)
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- Noise (same as the app's Math.swift) ----------
  const imul = Math.imul;
  function hash2(x, y, s) {
    let h = (imul(x, 374761393) + imul(y, 668265263) + imul(s, 1442695041)) | 0;
    h = imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
  }
  const hashF = (x, y, s) => (hash2(x, y, s) & 0xffffff) / 0xffffff;
  function valueNoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = hashF(xi, yi, seed), b = hashF(xi + 1, yi, seed), c = hashF(xi, yi + 1, seed), d = hashF(xi + 1, yi + 1, seed);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }
  function fbm(x, y, oct, seed) {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) { sum += amp * valueNoise(x * f, y * f, seed + o * 31); norm += amp; amp *= 0.5; f *= 2.03; }
    return sum / norm;
  }
  const sst = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

  // ---------- Scenes (field settings from Themes.swift) ----------
  const SCENES = {
    // Moves: `moveTime` is the app's groundMorphTime × morphPace, `delay` its moveGroundDelay (ms).
    // Lagoon is a beach: a move's coast flows from the old shape to the new one (Field morph `flow`, BeachGround).
    lagoon: { mode: 0, seed: 11, warp: 16, roundness: 0.8, blend: 34, cell: 18, jitter: true, moon: 0,   // (its moonlight is in the ground and sprites already, as the app multiplies it once)
             
              clouds: 0.04, birds: "gull", flow: true, moveTime: 1400, delay: 120, sea: true,
              // Lagoon2.walkers: kayaks (home by dark), turtles, a ray, jellyfish (two groups after dark).
              walkers: [{ kind: "fkayak", n: 2, minV: 122, step: 46, clearance: 24 }, { kind: "turtle", n: 2, minV: 102, step: 30, clearance: 20 },
                        { kind: "ray", n: 1, minV: 152, step: 46, clearance: 30 }, { kind: "jelly", n: 1, nightN: 2, minV: 142, step: 46, clearance: 75 }] },
    meadow: { mode: 1, seed: 23, warp: 30, roundness: 0.8, blend: 34, moon: 0, bg: "meadow", moveTime: 800, delay: 120,
              moonLit: true, drift: true, birds: "songbird", flutter: true,
              walkers: [{ kind: "kiteKid", minV: 70, step: 55, clearance: 30 }, { kind: "cat", minV: 50, step: 40, clearance: 20 }] },
    metro: { mode: 2, seed: 83, warp: 0, roundness: 0.12, blend: 6, cell: 30, jitter: false, moon: 0, bg: "metro",
             moveTime: 800, delay: 120, tint: true, clouds: 0.08, birds: "crow", cars: true },
    // Arcs (Minimal.swift): no warp, wider padding; a move crossfades the arcs' pockets outward from where icons
    // moved (TileMorph), with a ripple from each place that changed.
    arcs: { mode: 3, seed: 11, warp: 0, pad: 10, roundness: 0.6, blend: 40, moon: 0, moveTime: 1440, delay: 144, tiles: true }
  };
  let sceneId = "lagoon", sc = SCENES.lagoon;

  // ---------- Field grid ----------
  const cols = Math.ceil(VW / STEP) + 2, rows = Math.ceil(VH / STEP) + 2, N = cols * rows;
  const warps = {};
  function warpGrid(s) {
    if (!warps[s.seed]) {
      const g = new Float32Array(N);
      if (s.warp) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++)
        g[j * cols + i] = fbm(i * STEP / 115, j * STEP / 115, 4, s.seed + 3) * s.warp * 1.6;
      warps[s.seed] = g;
    }
    return warps[s.seed];
  }
  const empty = () => new Float32Array(N).fill(2000);
  // The smooth union of the icons' rounded boxes; `base` continues an earlier union (so a move only adds the
  // icons that moved to the ones that stayed, instead of starting over).
  const boxesOf = (icons, s) => icons.map(r => {
    const pad = s.pad ?? 6, hx = r.w / 2 + pad, hy = r.h / 2 + pad;
    return { cx: r.x + r.w / 2, cy: r.y + r.h / 2, hx, hy, r: Math.min(hx, hy) * s.roundness };
  });
  function rawField(icons, base = null, s = sc) {
    const out = base ? base.slice() : new Float32Array(N).fill(2000);
    if (icons.length) rawRows(boxesOf(icons, s), out, 0, rows, s.blend);
    return out;
  }
  function rawRows(boxes, out, j0, j1, k) {   // rows j0..<j1 of the union, continuing from what's in `out`
    for (let j = j0; j < j1; j++) {
      const y = j * STEP;
      for (let i = 0; i < cols; i++) {
        const x = i * STEP;
        const idx = j * cols + i;
        let d = out[idx];
        for (const b of boxes) {
          const qx = Math.abs(x - b.cx) - b.hx + b.r, qy = Math.abs(y - b.cy) - b.hy + b.r;
          const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
          const sd = Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0) - b.r;
          const hh = Math.max(k - Math.abs(d - sd), 0) / k;
          d = Math.min(d, sd) - hh * hh * k * 0.25;
        }
        out[idx] = d;
      }
    }
  }
  function warped(raw, s = sc, out = new Float32Array(N)) {
    const wg = warpGrid(s);
    for (let i = 0; i < N; i++) {
      const d = raw[i], t = Math.max(0, Math.min(1, (d + 6) / 42));
      out[i] = d + wg[i] * t * t * (3 - 2 * t);
    }
    return out;
  }
  const field = (icons, s = sc) => icons.length ? warped(rawField(icons, null, s), s) : empty();

  // ---------- Moves (SceneTransition.frame / Field.chain, BeachRun, TileMorph) ----------
  // Every move is a leg on its own clock; moves made while others still play join them, so each island keeps
  // going at its own pace. Legs hold the layouts as fields; `ts` is each leg's progress (0…1), oldest first.
  const smooth = t => t * t * (3 - 2 * t);
  const same = (a, b) => Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1;
  const shared = (x, y) => x.filter(r => y.some(q => same(q, r))).length;
  const meets = (x, y) => x.some(r => y.some(q => same(q, r)));
  // Whether moves can play on together: each begins where the one before ends, and a group that moves again moves whole.
  function canChain(legs) {
    for (let k = 1; k < legs.length; k++) {
      const a = legs[k - 1], b = legs[k];
      const prior = b.newR.filter(r => !b.arrivedR.some(q => same(q, r))).concat(b.leftR);
      if (prior.length !== a.newR.length || shared(prior, a.newR) !== prior.length) return false;
    }
    for (let i = 0; i < legs.length; i++) for (let j = i + 1; j < legs.length; j++)
      for (const [x, y] of [[legs[i].arrivedR, legs[j].leftR], [legs[i].leftR, legs[j].arrivedR]]) {
        const n = shared(x, y);
        if (n && (n !== x.length || n !== y.length)) return false;
      }
    return true;
  }
  // Clouds and rooftops: each moving icon's clearing rises or sinks on its own move's clock, held between every
  // layout along the way, starting from the oldest layout and settling onto the newest.
  function riseField(legs, ts, out) {
    const R = 520, K = 140, n = legs.length, es = ts.map(smooth);
    const sink = es.map(e => R * Math.pow(e, 1.4)), rise = es.map(e => R * Math.pow(1 - e, 2.3)), terms = [];
    legs.forEach((leg, i) => {
      if (leg.arrivedR.length && !legs.slice(0, i).some(o => meets(o.leftR, leg.arrivedR))) {
        let off = rise[i];
        for (let j = i + 1; j < n; j++) if (meets(legs[j].leftR, leg.arrivedR)) off = Math.max(off, sink[j]);
        terms.push([leg.arrived, off]);
      }
      if (leg.leftR.length && !legs.slice(0, i).some(o => meets(o.arrivedR, leg.leftR))) {
        let off = sink[i];
        for (let j = i + 1; j < n; j++) if (meets(legs[j].arrivedR, leg.leftR)) off = Math.min(off, rise[j]);
        terms.push([leg.left, off]);
      }
    });
    const a = legs[0].from, b = legs[n - 1].to, wa = 1 - sst(0, 0.12, es[0]), wb = sst(0.72, 1, es[n - 1]);
    for (let i = 0; i < N; i++) {
      let m = legs[0].kept[i];
      for (let k = 1; k < n; k++) if (legs[k].kept[i] > m) m = legs[k].kept[i];
      for (const [f, off] of terms) if (f[i] + off < m) m = f[i] + off;
      let hi = a[i], lo = hi;
      for (const l of legs) { const q = l.to[i]; if (q > hi) hi = q; if (q < lo) lo = q; }
      const hb = Math.max(K - (hi - lo), 0) / K, sm = hb * hb * K * 0.25;
      const v = Math.max(Math.min(m, hi + sm), lo - sm);
      out[i] = v + (a[i] - v) * wa + (b[i] - v) * wb;
    }
    return out;
  }
  // A beach: the first shoreline plus each move's change, eased by how far that move has come.
  function flowField(legs, ts, out) {
    out.set(legs[0].from);
    legs.forEach((l, k) => { const e = smooth(ts[k]); if (e > 0) for (let i = 0; i < N; i++) out[i] += (l.to[i] - l.from[i]) * e; });
    return out;
  }
  // Arcs reads three values of the field (how hard the arcs part, the calm pocket, the lit rims), crossfaded per
  // move from the places that changed outward: nearest first, 420 pt away or more 35% of the move later.
  function arcsOf(v, out = new Float32Array(N * 4)) {
    for (let i = 0; i < N; i++) { const d = v[i], o = i * 4; out[o] = 1 - sst(-30, 260, d); out[o + 1] = sst(-10, 60, d); out[o + 2] = 1 - sst(0, 180, d); }
    return out;
  }
  function tilesField(legs, ts, out) {
    out.set(legs[0].fromF);
    legs.forEach((l, k) => {
      const t = ts[k], { fromF: a, toF: b, dd } = l;
      if (t <= 0) return;
      for (let i = 0; i < N; i++) {
        let u = (t - dd[i]) / 0.65;
        if (u <= 0) continue;
        if (u > 1) u = 1;
        const w = u * u * (3 - 2 * u), o = i * 4;
        out[o] += (b[o] - a[o]) * w; out[o + 1] += (b[o + 1] - a[o + 1]) * w; out[o + 2] += (b[o + 2] - a[o + 2]) * w;
      }
    });
    return out;
  }
  // Where a move's changes start from: the middle of each island among the icons that left or arrived.
  function originsOf(rs) {
    let groups = [];
    for (const r of rs) {
      const near = groups.filter(g => g.some(q => q.x - 40 < r.x + r.w && r.x < q.x + q.w + 40 && q.y - 40 < r.y + r.h && r.y < q.y + q.h + 40));
      groups = groups.filter(g => !near.includes(g)).concat([near.flat().concat(r)]);
    }
    return groups.map(g => [g.reduce((t, r) => t + r.x + r.w / 2, 0) / g.length, g.reduce((t, r) => t + r.y + r.h / 2, 0) / g.length]);
  }
  function lagOf(origins) {
    const dd = new Float32Array(N);
    if (origins.length) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let d2 = Infinity;
      for (const [ox, oy] of origins) { const dx = ox - i * STEP, dy = oy - j * STEP; d2 = Math.min(d2, dx * dx + dy * dy); }
      dd[j * cols + i] = Math.min(Math.sqrt(d2) / 420, 1) * 0.35;
    }
    return dd;
  }

  function sampleV(f, x, y) {
    const gx = Math.max(0, Math.min(cols - 1.001, x / STEP)), gy = Math.max(0, Math.min(rows - 1.001, y / STEP));
    const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, o = j * cols + i;
    return mix(mix(f[o], f[o + 1], fx), mix(f[o + cols], f[o + cols + 1], fx), fy);
  }

  // ---------- Ground: drawn on the graphics card (WebGL2); without it, a lower-resolution Lagoon ----------
  const stage = root.querySelector(".demo-stage");
  const groundCv = root.querySelector(".demo-ground"), puffCv = root.querySelector(".demo-puffs");
  const surfCv = root.querySelector(".demo-surf");
  const shadeCv = root.querySelector(".demo-shade"), lifeCv = root.querySelector(".demo-life"), oldCv = root.querySelector(".demo-old"), skyCv = root.querySelector(".demo-sky");

  const LP = 62, moonC = hex(0x8EA6D8);   // (moonC: Cloud Meadow's MoonGrade)
  // Lagoon (Lagoon2.swift): cream sand, golden wet sand, coral ink, and the water by depth (0…420 pt offshore).
  const LAG = { sand: 0xEDE2D0, wet: 0xD9CDB7, reefInk: 0x095957,
                ramp: [0xDFDECA, 0xC6DCCA, 0x9DD3BF, 0x65CCC0, 0x31C1BC, 0x1BAFBA, 0x149DB7, 0x1185B3] };
  // The water's broad, position-only noise (Lagoon2's lagoon2Broad pass), one texel per 4 pt from (-8, -8); made once.
  const BW = Math.ceil((VW + 16) / 4) + 2, BH = Math.ceil((VH + 16) / 4) + 2;
  let broad = null;
  function broadMaps() {
    if (broad) return broad;
    const A = new Float32Array(BW * BH * 4), B = new Float32Array(BW * BH * 4), n01 = v => Math.min(1, Math.max(0, v + 0.5));
    for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
      const x = i * 4 - 8, y = j * 4 - 8, o = (j * BW + i) * 4;
      const bx = x + fbm(x / 230, y / 230, 2, 116) * 130, by = y + fbm(x / 230 + 4.1, y / 230, 2, 117) * 130;
      A[o] = 0.60 * n01(fbm(bx / 420, by / 420, 2, 118)) + 0.28 * n01(fbm(bx / 190, by / 190, 2, 119)) + 0.12 * n01(fbm(bx / 70, by / 70, 2, 120));
      A[o + 1] = fbm(x / 320, y / 320, 3, 90); A[o + 2] = fbm(x / 210, y / 210, 3, 96); A[o + 3] = fbm(x / 420, y / 420, 2, 89);
      B[o] = fbm(x / 260, y / 260, 2, 99); B[o + 1] = fbm(x / 150, y / 150, 2, 106); B[o + 2] = fbm(x / 65, y / 65, 2, 112); B[o + 3] = fbm(x / 70, y / 70, 2, 82);
    }
    return broad = { A, B };
  }
  const grade = (c, desat, exposure) => {   // MoonGrade.apply
    const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;
    return c.map((x, i) => mix(x, l * moonC[i], desat) * exposure);
  };
  const AURA = 60;   // how broadly neighbouring islands' shallows merge (pt), as the app's auraBlend
  const grain = (x, y, s) => hashF(Math.floor(x * 1.56), Math.floor(y * 1.56), s);
  // The CPU fallback (no WebGL 2): Lagoon's look without the finest water detail (caustics, ripples, the lit
  // night shelf). Everything that depends only on the spot is worked out once per size (`pre`).
  const rampJS = (() => {
    const X = [0, 25, 55, 90, 140, 210, 300, 420], C = LAG.ramp.map(hex);
    return (x, out) => {
      if (x <= 0) { out.set(C[0]); return out; }
      let i = 1; while (i < 8 && X[i] <= x) i++;
      if (i >= 8) { out.set(C[7]); return out; }
      const a = i - 1, t = (x - X[a]) / (X[i] - X[a]), t2 = t * t, t3 = t2 * t;
      const p0 = C[Math.max(0, a - 1)], p1 = C[a], p2 = C[i], p3 = C[Math.min(7, i + 1)];
      for (let e = 0; e < 3; e++) out[e] = Math.max(0, 0.5 * (2 * p1[e] + (p2[e] - p0[e]) * t + (2 * p0[e] - 5 * p1[e] + 4 * p2[e] - p3[e]) * t2 + (3 * p1[e] - p0[e] - 3 * p2[e] + p3[e]) * t3));
      return out;
    };
  })();
  const SAND = hex(LAG.sand), WETS = hex(LAG.wet), INK = hex(LAG.reefInk), MOON = hex(0x9AAAE0);
  const NG = [0x040C20, 0x071633, 0x0C2550, 0x103264, 0x0B2650, 0x121726, 0x192B48, 0x1D4070].map(hex);
  function nightGradeJS(c, out) {   // Lagoon2's nightGrade (0–255), before the moonlight
    const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255, isLand = sst(-0.06, 0.05, (c[0] - c[2]) / 255);
    const w1 = 0.6 * sst(0.62, 0.5, l), w2 = 1 - sst(0.36, 0.52, l), w3 = 1 - sst(0.3, 0.42, l), w4 = sst(0.62, 0.8, l) * 0.7;
    const k = l < 0.75 ? 5 : 6, lt = l < 0.75 ? sst(0.5, 0.75, l) : sst(0.75, 0.9, l);
    for (let e = 0; e < 3; e++) {
      const water = mix(mix(mix(mix(NG[0][e], NG[1][e], w1), NG[2][e], w2), NG[3][e], w3), NG[4][e], w4);
      out[e] = Math.min(255, mix(water, mix(NG[k][e], NG[k + 1][e], lt), isLand) / MOON[e] * 255);
    }
    return out;
  }

  // Where the shallows of two islands meet, the water between should read as one shallow sea, not a deeper
  // seam along the line halfway between them (the colour ramp by distance draws one there, and one island's
  // shallows seem to bend around the other's as it moves). A broad blur of the distance dips along that seam
  // while a lone shore only blurs outward, so the smaller of the two keeps every single shore exact. Same as
  // the app's Field.blendAuras (at half the grid's resolution, three box blurs each way).
  const BC = (cols + 1) >> 1, BR = (rows + 1) >> 1;
  const auraG = new Float32Array(BC * BR), auraT = new Float32Array(BC * BR), depthF = new Float32Array(cols * rows * 2);   // depth, soft
  function auraPass(a, b, count, lines, along, across, h) {
    const w = 2 * h + 1;
    for (let l = 0; l < lines; l++) {
      const base = l * across, at = k => a[base + (k < 0 ? 0 : k >= count ? count - 1 : k) * along];
      let sum = 0;
      for (let k = -h; k <= h; k++) sum += at(k);
      for (let k = 0; k < count; k++) { b[base + k * along] = sum / w; sum += at(k + h + 1) - at(k - h); }
    }
  }
  function auraDepth(f, sigma) {
    for (let j = 0; j < BR; j++) for (let i = 0; i < BC; i++)
      auraG[j * BC + i] = Math.min(f[Math.min(j * 2, rows - 1) * cols + Math.min(i * 2, cols - 1)], 420);
    const h = Math.max(1, Math.round(sigma / (STEP * 2)));
    for (let k = 0; k < 3; k++) {
      auraPass(auraG, auraT, BC, BR, 1, BC, h);
      auraPass(auraT, auraG, BR, BC, BC, 1, h);
    }
    for (let j = 0; j < rows; j++) {
      const gy = Math.min(j / 2, BR - 1), j0 = Math.min(gy | 0, BR - 2), ty = gy - j0;
      for (let i = 0; i < cols; i++) {
        const gx = Math.min(i / 2, BC - 1), i0 = Math.min(gx | 0, BC - 2), tx = gx - i0, a = j0 * BC + i0;
        const top = auraG[a] + (auraG[a + 1] - auraG[a]) * tx, bot = auraG[a + BC] + (auraG[a + BC + 1] - auraG[a + BC]) * tx;
        const o = j * cols + i, b = top + (bot - top) * ty;
        depthF[o * 2] = f[o] < b ? f[o] : b; depthF[o * 2 + 1] = b;
      }
    }
    return depthF;
  }

  function gpuGround(cv) {
    const gl = cv.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) return null;
    const vA = c => `vec3(${(c[0] / 255).toFixed(4)}, ${(c[1] / 255).toFixed(4)}, ${(c[2] / 255).toFixed(4)})`, v3 = h => vA(hex(h));
    const vs = `#version 300 es
      in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
    const fs = `#version 300 es
      precision highp float; precision highp int;
      uniform sampler2D field, depth, bgDay, bgNight, arcs, reef, caus, broadA, broadB; uniform vec2 res, reefDims, broadDims; uniform float night;
      uniform int mode; uniform vec4 rips[8];
      out vec4 o;
      const vec2 dims = vec2(${cols}.0, ${rows}.0);
      uint hash2(int x, int y, int s) {
        uint h = uint(x) * 374761393u + uint(y) * 668265263u + uint(s) * 1442695041u;
        h = (h ^ (h >> 13u)) * 1274126177u; return h ^ (h >> 16u);
      }
      float hashF(int x, int y, int s) { return float(hash2(x, y, s) & 0xffffffu) / 16777215.0; }
      float vnoise(vec2 q, int seed) {
        vec2 i = floor(q), f = q - i; int ix = int(i.x), iy = int(i.y);
        float a = hashF(ix, iy, seed), b = hashF(ix + 1, iy, seed), c = hashF(ix, iy + 1, seed), d = hashF(ix + 1, iy + 1, seed);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return (a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y) * 2.0 - 1.0;
      }
      float fbm4(vec2 q, int seed) {
        float s = 0.0, amp = 0.5, fr = 1.0, nrm = 0.0;
        for (int k = 0; k < 4; k++) { s += amp * vnoise(q * fr, seed + k * 31); nrm += amp; amp *= 0.5; fr *= 2.03; }
        return s / nrm;
      }
      float grain(vec2 p, int s) { return hashF(int(floor(p.x * 1.56)), int(floor(p.y * 1.56)), s); }
      float ss(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
      float fbmN(vec2 q, int oct, int seed) {
        float s = 0.0, amp = 0.5, fr = 1.0, nrm = 0.0;
        for (int k = 0; k < 3; k++) { if (k >= oct) break; s += amp * vnoise(q * fr, seed + k * 31); nrm += amp; amp *= 0.5; fr *= 2.03; }
        return s / nrm;
      }
      // Lagoon (Lagoon2.swift): the water's colour by depth, Catmull-Rom between the stops.
      const float RX[8] = float[8](0.0, 25.0, 55.0, 90.0, 140.0, 210.0, 300.0, 420.0);
      const vec3 RC[8] = vec3[8](${LAG.ramp.map(v3).join(", ")});
      vec3 rampAt(float x) {
        if (x <= RX[0]) return RC[0];
        int i = 1;
        while (i < 8 && RX[i] <= x) i++;
        if (i >= 8) return RC[7];
        int a = i - 1, b = i;
        float t = (x - RX[a]) / (RX[b] - RX[a]), t2 = t * t, t3 = t2 * t;
        vec3 p0 = RC[max(0, a - 1)], p1 = RC[a], p2 = RC[b], p3 = RC[min(7, b + 1)];
        return max(vec3(0.0), 0.5 * (2.0 * p1 + (p2 - p0) * t + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 + (3.0 * p1 - p0 - 3.0 * p2 + p3) * t3));
      }
      vec2 reefAt(vec2 p) {                              // (the map's two channels side by side, gray)
        vec2 g = clamp(p / 2.0 + 16.0, vec2(0.0), reefDims - 2.0), sz = vec2(reefDims.x * 2.0, reefDims.y);
        return vec2(texture(reef, (g + 0.5) / sz).r, texture(reef, (g + vec2(reefDims.x, 0.0) + 0.5) / sz).r) * 1.5;
      }
      float causAt(float x, float y) { return texture(caus, (fract(vec2(x, y) / 300.0) * 256.0 + 0.5) / 256.0).r; }
      // After dark (Lagoon2's nightGrade): the coral stays as cobalt patches, the sand by how far inland it is.
      vec3 nightGrade(vec3 c) {
        float l = dot(c, vec3(0.3, 0.59, 0.11));
        vec3 water = mix(${v3(0x040C20)}, ${v3(0x071633)}, 0.6 * ss(0.62, 0.5, l));
        water = mix(water, ${v3(0x0C2550)}, 1.0 - ss(0.36, 0.52, l));
        water = mix(water, ${v3(0x103264)}, 1.0 - ss(0.3, 0.42, l));
        water = mix(water, ${v3(0x0B2650)}, ss(0.62, 0.8, l) * 0.7);
        vec3 land = l < 0.75 ? mix(${v3(0x121726)}, ${v3(0x192B48)}, ss(0.5, 0.75, l)) : mix(${v3(0x192B48)}, ${v3(0x1D4070)}, ss(0.75, 0.9, l));
        return min(vec3(1.0), mix(water, land, ss(-0.06, 0.05, c.r - c.b)) / ${v3(0x9AAAE0)});
      }
      // Lagoon2.nightShore: the shore as a shallow, lit shelf under the water.
      vec3 nightShore(vec3 g, float x, float y, float d, float gd, float gd2) {
        if (d < -32.0 || d > 100.0) return g;
        vec3 moon = ${v3(0x9AAAE0)};
        float n120 = fbmN(vec2(x, y) / 120.0, 2, 131), n48 = vnoise(vec2(x, y) / 48.0, 137);
        float z = d + 9.0 + 2.4 * n120 + 1.4 * n48;
        float n84 = vnoise(vec2(x, y) / 84.0, 143), n23 = vnoise(vec2(x, y) / 23.0, 149);
        float width = max(0.59, min(1.48, 1.0 + 0.36 * n84 + 0.18 * n23)), r = max(z, 0.0) / width;
        float shore = ss(-16.0, -10.0, z) * (1.0 - ss(24.0, 68.0, r));
        if (shore <= 0.0) return g;
        float n8 = vnoise(vec2(x, y) / 8.0, 151);
        float ux = x + 2.8 * n23 + 1.1 * n8, uy = y + 2.1 * n8 - 2.4 * n23;
        float n3 = vnoise(vec2(ux, uy) / 3.2, 157), n1 = vnoise(vec2(ux, uy) / 1.35, 163);
        float mass = clamp(0.5 + 0.34 * n84 + 0.29 * n23 + 0.22 * n8, 0.0, 1.0), detail = clamp(0.5 + 0.36 * n8 + 0.32 * n3 + 0.18 * n1, 0.0, 1.0);
        float lit = clamp(0.64 * mass + 0.36 * detail, 0.0, 1.0);
        vec3 inner = mix(${v3(0x173675)}, ${v3(0x2954B4)}, lit), mid = mix(${v3(0x10285F)}, ${v3(0x214698)}, lit), outer = mix(${v3(0x0A193E)}, ${v3(0x142F70)}, lit);
        vec3 bed = mix(mix(inner, mid, ss(5.0, 24.0, r)), outer, ss(17.0, 44.0, r));
        float fleck = ss(0.3, 0.76, 0.56 * n3 + 0.3 * n8 + 0.14 * n1) * ss(0.5, 4.0, z) * (1.0 - ss(20.0, 36.0, r)) * (0.45 + 0.55 * mass);
        bed = mix(bed, ${v3(0x4777D4)}, 0.39 * fleck);
        float channel = (1.0 - ss(-0.62, -0.18, 0.62 * n8 + 0.27 * n23 + 0.11 * n3)) * ss(2.0, 7.0, z) * (1.0 - ss(27.0, 43.0, r));
        bed = mix(bed, ${v3(0x0A204F)}, 0.38 * channel);
        float ridge = (1.0 - ss(0.25, 1.65, abs(z - (6.8 + 1.8 * n23 + 1.0 * n8 + 0.45 * n3)))) * ss(-0.18, 0.46, 0.7 * n8 + 0.3 * n23);
        bed = mix(bed, ${v3(0x3768C2)}, 0.19 * ridge);
        float cd = abs(z - (1.55 + 0.4 * n8 + 0.22 * n3)), strength = max(0.2, min(0.94, 0.57 + 0.29 * n23 + 0.17 * n8));
        vec3 local = mix(mix(${v3(0x121726)}, ${v3(0x17213B)}, ss(-12.0, -3.0, z)), ${v3(0x1B3262)}, ss(-4.0, 1.0, z));
        local = mix(local, bed, ss(-0.6, 2.3, z));
        local = mix(local, ${v3(0x2B53A0)}, 0.2 * (1.0 - ss(0.5, 2.4, cd)) * strength);
        local = mix(local, ${v3(0x517FD0)}, 0.69 * (1.0 - ss(0.18, 0.88, cd)) * strength);
        vec3 base = g * moon;
        vec3 o = mix(mix(base, local, shore), base, 0.22 * ss(18.0, 40.0, r));
        float gr = (0.65 * gd + 0.35 * gd2) * ss(-3.0, 3.0, z) * (1.0 - ss(20.0, 38.0, r));
        o += vec3(0.010, 0.016, 0.026) * gr;
        return clamp(o / moon, 0.0, 1.0);
      }
      float vAt(vec2 pt) { return texture(field, (pt / ${STEP}.0 + 0.5) / dims).r; }
      vec3 arcsAt(vec2 pt) { return texture(arcs, (pt / ${STEP}.0 + 0.5) / dims).rgb; }
      void main() {
        vec2 pt = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / res * vec2(${VW}.0, ${VH}.0);
        float v = vAt(pt);
        float fn = hashF(int(floor(pt.x * 2.0 + 0.5)), int(floor(pt.y * 2.0 + 0.5)), 5) * 2.0 - 1.0;
        vec2 uv = pt / vec2(${VW}.0, ${VH}.0);
        vec3 bg = mix(texture(bgDay, uv).rgb, texture(bgNight, uv).rgb, night);
        vec3 c;
        if (mode == 0) {                                    // Lagoon (Lagoon2.groundShader, line for line)
          float x = pt.x, y = pt.y;
          float depthV = texture(depth, (pt / ${STEP}.0 + 0.5) / dims).r, vsh = vAt(pt - vec2(8.0, 10.0));
          const float P = ${LP}.0;
          float d = v - P, gd = grain(pt, 901) - 0.5, gd2 = grain(pt, 902) - 0.5;
          if (d < 0.0) {
            float wash = fbmN(pt / 160.0, 2, 81), patchN = fbmN(pt / 32.0, 2, 88);
            c = ${v3(LAG.sand)} * (1.0 + wash * 0.04 + patchN * 0.02 + gd * 0.01);
            float slope = clamp((vsh - v) / 12.806249, -1.0, 1.0);
            float shoulder = ss(-40.0, -22.0, d) * (1.0 - ss(-12.0, -5.0, d));
            c *= 1.0 + shoulder * (slope > 0.0 ? slope * 0.025 : slope * 0.04);
            float damp = 1.0 + fbmN(pt / 90.0, 2, 107) * 0.6;
            float wetK = 0.51 * (1.0 + fbmN(pt / 45.0, 2, 115) * 0.6);
            c = mix(c, ${v3(LAG.wet)}, ss(-16.5 * damp, -2.0, d + gd2 * 2.5) * wetK);
          } else {
            vec2 bu = ((pt + 8.0) / 4.0 + 0.5) / broadDims;
            vec4 BA = texture(broadA, bu), BB = texture(broadB, bu);
            float D = max(0.0, depthV - P) / (1.0 + BA.w * 0.6);
            D *= 1.0 + BB.z * 0.24 * (1.0 - ss(120.0, 200.0, D));
            D = max(0.0, D + ss(90.0, 260.0, D) * BA.y * 130.0) + gd * 4.0;
            float offshore = ss(140.0, 320.0, max(0.0, depthV - P));
            if (offshore > 0.001) {
              float bankShelf = offshore * (0.15 + 0.85 * ss(0.43, 0.68, BA.x)), mint = 0.32 * offshore * ss(0.62, 0.78, BA.x);
              if (D > 130.0) D -= (D - 130.0) * 0.72 * bankShelf;
              if (D > 60.0) D -= (D - 60.0) * mint;
            }
            c = rampAt(max(0.0, D));
            float tropic = ss(60.0, 160.0, D);
            c = vec3(c.r, c.g + tropic * 4.0 / 255.0, c.b - tropic * 5.0 / 255.0);
            float vis = (1.0 - ss(280.0, 450.0, D)) * ss(3.0, 14.0, D);
            if (vis > 0.001) {
              float m = 1.0;
              float rippleK = ss(-0.1, 0.25, fbmN(pt / 55.0, 2, 103));
              m += sin((D + BB.w * 11.0) / 1.55) * 0.015 * rippleK * ss(8.0, 20.0, D) * (1.0 - ss(40.0, 170.0, D));
              m += BB.y * 0.07;
              m += ss(0.12, 0.34, BA.z) * ss(40.0, 90.0, D) * 0.1;
              vec2 rf = reefAt(pt);
              float od = D / 450.0, reefVis = ss(0.10, 0.32, od) * (1.0 - 0.65 * ss(0.58, 1.0, od)), deepK = ss(0.3, 0.9, od);
              float reefA = 0.42 * (rf.x * (0.82 - 0.22 * deepK) + rf.y * (0.18 + 0.22 * deepK)) * reefVis;
              float cover = ss(0.02, 0.22, BB.x);
              float cwx = x + fbmN(pt / 60.0, 2, 100) * 14.0;
              float light = max(causAt(cwx, y), causAt(y * 0.62 + 77.0, cwx * 0.62 - 31.0) * 0.8);
              float shelfK = (1.0 - ss(150.0, 240.0, D)) * ss(6.0, 24.0, D);
              float lift = light * cover * 0.09 * max(shelfK, 0.22 * (1.0 - ss(240.0, 380.0, D)));
              vec2 sq = vec2(x * 0.94 + y * 0.34, -x * 0.34 + y * 0.94);
              m += ss(0.1, 0.32, fbmN(sq / vec2(170.0, 45.0), 2, 108)) * 0.035 * shelfK * (1.0 - reefA * 2.0);
              float lee = (1.0 - ss(-6.0, 16.0, vsh - P)) * (1.0 - ss(0.0, 26.0, D)) * ss(0.0, 0.3, fbmN(pt / 50.0, 2, 101) + 0.2);
              m -= lee * 0.035;
              c *= 1.0 + (m - 1.0) * vis;
              c = mix(c, ${v3(LAG.reefInk)}, reefA * vis);
              c *= 1.0 + lift * vis;
            }
          }
          vec3 day = floor(clamp(c, 0.0, 1.0) * 255.0) / 255.0;
          if (night > 0.0) {                                // after dark: graded, the night shore, whole levels, then the moonlight
            vec3 cn = c;
            if (d < 0.0) cn *= 0.55 + 0.45 * ss(-12.0, 3.0, d + 9.0 + 2.4 * fbmN(pt / 120.0, 2, 131) + 1.4 * vnoise(pt / 48.0, 137));
            vec3 nc = floor(clamp(nightShore(nightGrade(clamp(cn, 0.0, 1.0)), x, y, d, gd, gd2), 0.0, 1.0) * 255.0) / 255.0;
            c = mix(day, nc * ${v3(0x9AAAE0)}, night);
          } else c = day;
        } else if (mode == 1) {                             // Cloud Meadow: the field itself (clouds are drawn above)
          c = bg;
        } else if (mode == 3) {                             // Arcs (Minimal.swift, the Aqua colors)
          vec3 c0 = mix(${v3(0x6FA9DC)}, ${v3(0x1F4C86)}, night), c1 = mix(${v3(0x2E6DB8)}, ${v3(0x0F2D5E)}, night),
               c2 = mix(${v3(0x173F8C)}, ${v3(0x081833)}, night);
          vec2 sz = vec2(${VW}.0, ${VH}.0), q = pt / sz;
          float glow = exp(-(pow((q.x - 0.62) / 0.55, 2.0) + pow((q.y - 0.25) / 0.6, 2.0)));
          c = mix(mix(c1, c2, clamp(q.y * 0.9 + (1.0 - q.x) * 0.15, 0.0, 1.0)), c0, glow * 0.75);
          vec2 r = normalize(pt - vec2(1.2, 1.5) * sz);
          float part = (arcsAt(pt - r * 70.0).r - arcsAt(pt + r * 70.0).r) * 90.0;
          for (int k = 0; k < 8; k++) {
            vec4 rp = rips[k];
            if (rp.w <= 0.0) continue;
            float t = rp.z, rq = (length(pt - rp.xy) - t * 1100.0) / 70.0;
            if (abs(rq) < 3.0) part += t * (1.0 - t) * (1.0 - t) * 120.0 * exp(-rq * rq) * sin(rq * 2.6);
          }
          vec3 A = arcsAt(pt);
          float calm = A.g, near = A.b;
          c = mix(c, c0, (1.0 - calm) * mix(0.28, 0.22, night));
          float diag = length(sz);
          vec4 sheets[8] = vec4[8](vec4(1.25, 1.55, 1.35, 300.0), vec4(1.05, 1.75, 1.42, 200.0), vec4(1.45, 1.3, 1.2, 340.0),
            vec4(0.8, 2.0, 1.55, 160.0), vec4(1.6, 1.6, 1.62, 260.0), vec4(1.3, 1.15, 0.95, 220.0), vec4(0.6, 1.6, 1.15, 240.0),
            vec4(0.9, 1.35, 0.95, 180.0));
          for (int i = 0; i < 8; i++) {
            vec4 sh = sheets[i];
            vec2 cc = sh.xy * sz;
            float into = sh.z * diag * 0.62 - (length(pt - cc) - part), th = sh.w;
            if (into <= -2.0 || into >= th) continue;
            float along = atan(pt.y - cc.y, pt.x - cc.x);
            float ends = smoothstep(-3.0, -2.5, along) * (1.0 - smoothstep(-1.5, -1.05, along));
            float body = (1.0 - into / th) * mix(0.14, 0.1, night);
            float rim = exp(-max(0.0, into) / 2.5) * mix(0.26, 0.18, night) * (1.0 + near * 1.3);
            c = mix(c, vec3(1.0), clamp((body + rim) * smoothstep(-2.0, 0.6, into) * ends * calm * (i % 2 == 0 ? 1.0 : 0.75), 0.0, 1.0));
          }
        } else {                                            // Metro: rooftops, office walls below them, cast shadows
          const float P = 52.0;
          vec3 tint = ${v3(0x0A1030)}, warm = ${v3(0xFFA94D)}, bulbC = ${v3(0xFFD27A)};
          float vs = vAt(pt - vec2(0.0, 22.0)), vsh = vAt(pt - vec2(28.0, 36.0));
          vec3 lc = warm; float la = 0.0;
          if (v < P) {
            float spill = smoothstep(P - 30.0, P - 3.0, v) * 0.42;
            if (v > P - 2.6) {
              bool bulb = v > P - 2.2 && v < P - 0.4 && fract((pt.x + pt.y) / 8.0) < 0.3;
              c = ${v3(0x434A53)} * (1.0 + fn * 0.02); lc = bulb ? bulbC : warm; la = bulb ? 1.0 : 0.32;
            } else if (v > P - 3.6) { c = ${v3(0xDDE0DC)}; la = spill + 0.1; }
            else if (v > P - 5.0) { c = ${v3(0x8E938F)}; la = spill + 0.06; }
            else {
              c = ${v3(0xC4C8C3)} * (1.0 + fn * 0.025);
              if (fract(pt.x / 26.0) < 0.045 || fract(pt.y / 26.0) < 0.045) c = ${v3(0xB2B6B1)};
              la = spill;
            }
            c = mix(mix(c, tint, 0.62 * night), lc, min(1.0, la) * night);
          } else if (vs < P) {
            vec2 w = vec2(fract(pt.x / 6.0), fract(pt.y / 6.5));
            bool pane = w.x > 0.22 && w.x < 0.78 && w.y > 0.24 && w.y < 0.78, sill = w.x > 0.18 && w.x < 0.82 && w.y >= 0.78 && w.y < 0.88;
            vec3 glass = ${v3(0x232A33)};
            c = pane ? (w.y < 0.38 ? mix(glass, ${v3(0x9DB6CE)}, 0.35) : glass) : sill ? ${v3(0x77818C)} : ${v3(0x4A535E)};
            c *= 1.0 - smoothstep(P - 22.0, P, vs) * 0.25;
            bool on = pane && hashF(int(floor(pt.x / 6.0)), int(floor(pt.y / 6.5)), 83) > 0.55;
            c = mix(c, tint, 0.62 * night);
            if (on) c = mix(c, bulbC, 0.7 * night);
          } else {
            c = bg * (vsh < P ? 0.6 : 1.0);
          }
        }
        o = vec4(c, 1.0);
      }`;
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const texs = [];
    const texture = (unit, name) => {
      gl.activeTexture(gl.TEXTURE0 + unit); const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); texs[unit] = t;
      for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
      gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    };
    for (const [unit, name] of [[2, "bgDay"], [3, "bgNight"]]) {
      texture(unit, name);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    }
    texture(5, "arcs");
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cols, rows, 0, gl.RGBA, gl.FLOAT, new Float32Array(N * 4));
    texture(4, "depth");
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, cols, rows, 0, gl.RG, gl.FLOAT, new Float32Array(N * 2));
    // Lagoon: the coral map and caustics tile (the app's own, from /sprites; blank until they load) and the broad noise.
    for (const [unit, name] of [[6, "reef"], [7, "caus"]]) {
      texture(unit, name);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.uniform2f(gl.getUniformLocation(prog, "reefDims"), 2, 2);
    for (const [unit, name] of [[8, "broadA"], [9, "broadB"]]) {
      texture(unit, name);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4));
    }
    gl.uniform2f(gl.getUniformLocation(prog, "broadDims"), BW, BH);
    let broadDone = false;
    texture(0, "field");
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, cols, rows, 0, gl.RED, gl.FLOAT, new Float32Array(N));
    if (gl.getError() !== gl.NO_ERROR) return null;
    const uRes = gl.getUniformLocation(prog, "res"), uNight = gl.getUniformLocation(prog, "night"), uMode = gl.getUniformLocation(prog, "mode"), uRips = gl.getUniformLocation(prog, "rips");
    return {
      gpu: true,
      resize(w, h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); gl.uniform2f(uRes, w, h); },
      lagoonArt(reefImg, causImg) {
        if (reefImg) {
          gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, texs[6]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, reefImg);
          gl.uniform2f(gl.getUniformLocation(prog, "reefDims"), reefImg.naturalWidth / 2, reefImg.naturalHeight);
        }
        if (causImg) { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, texs[7]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, causImg); }
      },
      background(day, nightImg) {
        for (const [unit, im] of [[2, day || nightImg], [3, nightImg || day]]) {
          gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texs[unit]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        }
      },
      draw(f, nightAmt, mode, arcsF = null, rips = NORIPS) {
        gl.uniform4fv(uRips, rips);
        if (arcsF) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, texs[5]); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RGBA, gl.FLOAT, arcsF); }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texs[0]);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.FLOAT, f);
        if (mode === 0) {
          if (!broadDone) {
            broadDone = true;
            const { A, B } = broadMaps();
            for (const [unit, d] of [[8, A], [9, B]]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, texs[unit]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, BW, BH, 0, gl.RGBA, gl.FLOAT, d); }
          }
          gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, texs[4]);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RG, gl.FLOAT, auraDepth(f, AURA));
        }
        gl.uniform1f(uNight, nightAmt); gl.uniform1i(uMode, mode);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }

  function cpuGround(cv) {   // Lagoon only
    const ctx = cv.getContext("2d");
    let W = 0, H = 0, S = 1, img = null, pre = null, reefPx = null, reefW = 0, reefH = 0;
    const c = new Float32Array(3), n = [0, 0, 0];
    const reefAt = (x, y, e) => {   // nearest coral map texel (its two channels side by side)
      if (!reefPx) return 0;
      const i = Math.min(reefW - 1, Math.max(0, Math.round(x / 2 + 16))), j = Math.min(reefH - 1, Math.max(0, Math.round(y / 2 + 16)));
      return reefPx[(j * reefW * 2 + i + e * reefW) * 4] / 255 * 1.5;
    };
    const prepare = () => {
      const { A, B } = broadMaps(), N = W * H;
      pre = { sand: new Float32Array(N), damp: new Float32Array(N), wetK: new Float32Array(N), shelf: new Float32Array(N), d65: new Float32Array(N),
              d320: new Float32Array(N), bank: new Float32Array(N), rx: new Float32Array(N), ry: new Float32Array(N), gd: new Float32Array(N), gd2: new Float32Array(N), inl: new Float32Array(N) };
      for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        const x = px / S, y = py / S, k = py * W + px, b = (Math.min(BH - 1, Math.round((y + 8) / 4)) * BW + Math.min(BW - 1, Math.round((x + 8) / 4))) * 4;
        pre.gd[k] = grain(x, y, 901) - 0.5; pre.gd2[k] = grain(x, y, 902) - 0.5;
        pre.sand[k] = 1 + fbm(x / 160, y / 160, 2, 81) * 0.04 + fbm(x / 32, y / 32, 2, 88) * 0.02 + pre.gd[k] * 0.01;
        pre.damp[k] = 1 + fbm(x / 90, y / 90, 2, 107) * 0.6; pre.wetK[k] = 0.51 * (1 + fbm(x / 45, y / 45, 2, 115) * 0.6);
        pre.shelf[k] = 1 + A[b + 3] * 0.6; pre.d65[k] = B[b + 2]; pre.d320[k] = A[b + 1]; pre.bank[k] = A[b];
        pre.inl[k] = 9 + 2.4 * fbm(x / 120, y / 120, 2, 131) + 1.4 * valueNoise(x / 48, y / 48, 137);
        pre.rx[k] = reefAt(x, y, 0); pre.ry[k] = reefAt(x, y, 1);
      }
    };
    return {
      gpu: false,
      resize(w) {
        S = Math.min(0.6, w / VW); W = Math.round(VW * S); H = Math.round(VH * S);
        cv.width = W; cv.height = H; img = ctx.createImageData(W, H); prepare();
      },
      lagoonArt(reefImg) {
        if (!reefImg) return;
        const t = document.createElement("canvas"); t.width = reefImg.naturalWidth; t.height = reefImg.naturalHeight;
        const x = t.getContext("2d"); x.drawImage(reefImg, 0, 0);
        reefPx = x.getImageData(0, 0, t.width, t.height).data; reefW = t.width / 2; reefH = t.height;
        if (W) prepare();
      },
      background() {},
      draw(f, nightAmt) {
        const dep = auraDepth(f, AURA);
        const px = img.data, inv = 1 / (S * STEP), sh = [8 / STEP, 10 / STEP];
        const lerp = (a, gx, gy, st, off = 0) => {
          gx = Math.max(0, Math.min(cols - 1.001, gx)); gy = Math.max(0, Math.min(rows - 1.001, gy));
          const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, o = j * cols + i;
          const t = a[o * st + off] + (a[(o + 1) * st + off] - a[o * st + off]) * fx, b = a[(o + cols) * st + off] + (a[(o + cols + 1) * st + off] - a[(o + cols) * st + off]) * fx;
          return t + (b - t) * fy;
        };
        for (let py = 0; py < H; py++) for (let qx = 0; qx < W; qx++) {
          const gx = qx * inv, gy = py * inv, k = py * W + qx, q = k * 4;
          const v = lerp(f, gx, gy, 1), d = v - LP;
          if (d < 0) {
            for (let e = 0; e < 3; e++) c[e] = SAND[e] * pre.sand[k];
            const slope = Math.max(-1, Math.min(1, (lerp(f, gx - sh[0], gy - sh[1], 1) - v) / 12.806249)), shoulder = sst(-40, -22, d) * (1 - sst(-12, -5, d));
            const m = 1 + shoulder * (slope > 0 ? slope * 0.025 : slope * 0.04), wk = sst(-16.5 * pre.damp[k], -2, d + pre.gd2[k] * 2.5) * pre.wetK[k];
            for (let e = 0; e < 3; e++) c[e] = mix(c[e] * m, WETS[e], wk);
          } else {
            const depth = lerp(dep, gx, gy, 2), sd = Math.max(0, depth - LP);
            let D = sd / pre.shelf[k];
            D *= 1 + pre.d65[k] * 0.24 * (1 - sst(120, 200, D));
            D = Math.max(0, D + sst(90, 260, D) * pre.d320[k] * 130) + pre.gd[k] * 4;
            const off = sst(140, 320, sd);
            if (off > 0.001) {
              const bank = off * (0.15 + 0.85 * sst(0.43, 0.68, pre.bank[k])), mint = 0.32 * off * sst(0.62, 0.78, pre.bank[k]);
              if (D > 130) D -= (D - 130) * 0.72 * bank;
              if (D > 60) D -= (D - 60) * mint;
            }
            rampJS(Math.max(0, D), c);
            const tropic = sst(60, 160, D); c[1] += tropic * 4; c[2] -= tropic * 5;
            const vis = (1 - sst(280, 450, D)) * sst(3, 14, D);
            if (vis > 0.001) {                             // the coral, under the water's tint
              const od = D / 450, deepK = sst(0.3, 0.9, od);
              const a = 0.42 * (pre.rx[k] * (0.82 - 0.22 * deepK) + pre.ry[k] * (0.18 + 0.22 * deepK)) * sst(0.10, 0.32, od) * (1 - 0.65 * sst(0.58, 1, od));
              for (let e = 0; e < 3; e++) c[e] = mix(c[e], INK[e], a * vis);
            }
          }
          if (nightAmt > 0) {
            if (d < 0) { const kk = 0.55 + 0.45 * sst(-12, 3, d + pre.inl[k]); for (let e = 0; e < 3; e++) n[e] = c[e] * kk; nightGradeJS(n, n); }
            else nightGradeJS(c, n);
            for (let e = 0; e < 3; e++) c[e] = mix(c[e], n[e] * MOON[e] / 255, nightAmt);
          }
          px[q] = c[0]; px[q + 1] = c[1]; px[q + 2] = c[2]; px[q + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      }
    };
  }

  // Lagoon's rolling surf (Surf.swift): swell lines arriving from open water, a wash that runs up the sand
  // behind a foam front, slides back and leaves a fading wet mark. Its own transparent layer over the ground.
  function gpuSurf(cv) {
    const gl = cv.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true });
    if (!gl) return null;
    const vA = c => `vec3(${(c[0] / 255).toFixed(4)}, ${(c[1] / 255).toFixed(4)}, ${(c[2] / 255).toFixed(4)})`;
    const fs = `#version 300 es
      precision highp float;
      uniform sampler2D field, cover; uniform vec2 res; uniform float t, night;
      out vec4 o;
      const vec2 dims = vec2(${cols}.0, ${rows}.0);
      const float lam = 36.0, reach = 12.0, T = 4.0;
      const vec3 wetDay = ${vA(hex(0xD9CDB7))}, foamDay = ${vA(hex(0xFDFDF9))}, foamNight = ${vA(hex(0x58C8FF))};
      float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float ss(float a, float b, float x) { float k = clamp((x - a) / (b - a), 0.0, 1.0); return k * k * (3.0 - 2.0 * k); }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p), w = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash12(i), hash12(i + vec2(1, 0)), w.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), w.x), w.y);
      }
      float shore(vec2 p) { return texture(field, (p / ${STEP}.0 + 0.5) / dims).r - ${LP}.0; }
      vec4 over(vec4 o, vec3 c, float a) { a = clamp(a, 0.0, 1.0); return vec4(c * a + o.rgb * (1.0 - a), a + o.a * (1.0 - a)); }
      // Lagoon's soft surf (Surf.swift, soft branch): one 4 s clock per stretch of coast; the water's edge rushes up
      // the sand, holds, slides back, and the sand it leaves dries. After dark (glow) the plankton lights it up.
      vec4 softSurf(vec2 p, float d, vec2 n, float energy, float g1, float g2, bool glow) {
        vec4 o = vec4(0.0);
        if (!glow && d > lam * 1.5) return o;
        vec3 foam = glow ? foamNight : foamDay;
        vec2 q = p - n * d;
        float delay = 2.2 * (vnoise(q / 150.0 + t / 60.0) - 0.5) + 0.6 * (vnoise(q / 48.0 + 5.0) - 0.5);
        if (glow) delay += 2.6 * (vnoise(q / 100.0 + 17.0) - 0.5);
        float ph = (t + delay) / T, id = floor(ph), a = fract(ph) * T;
        float scal = (vnoise(q / 30.0 + 9.0) - 0.5) * 1.6;
        float A = max(0.0, (reach * (0.78 + 0.22 * hash12(vec2(id, 3.7))) + scal) * energy);
        float Ap = max(0.0, (reach * (0.78 + 0.22 * hash12(vec2(id - 1.0, 3.7))) + scal) * energy);
        float r = clamp((a - 1.55) / 2.45, 0.0, 1.0);
        float front = a < 1.35 ? -A * (1.0 - pow(1.0 - a / 1.35, 2.1)) : mix(-A, 0.0, r * r);
        float x = d - front;
        float hand = min(ss(0.0, 0.3, a), 1.0 - ss(T - 0.3, T, a));
        float patchK = 1.0;
        if (glow) {
          patchK = ss(0.24, 0.78, vnoise(q / 120.0 + t / 55.0));
          float rush = exp(-a / 1.05) * hand;
          float band = exp(-abs(d - front - 3.0) / 8.5) * (1.0 - ss(15.0, 29.0, d)) * ss(-reach - 1.0, -reach + 3.0, d);
          o = over(o, vec3(0.13, 0.39, 0.94), band * (0.035 + 0.115 * rush) * (0.45 + 0.55 * patchK) * (0.72 + 0.28 * vnoise(q / 22.0 + 31.0)) * energy);
          if (d > -2.0) {
            for (int k = 0; k < 2; k++) {
              float dc = 24.0 * (1.0 - a / T) + 24.0 * float(k), wid = id + 1.0 + float(k);
              float longN = vnoise(q / 78.0 + wid * 3.1), shortN = vnoise(q / 21.0 + wid * 7.7 + 12.0);
              float ec = d - (dc + ss(1.0, 10.0, dc) * ((longN - 0.5) * 8.6 + (shortN - 0.5) * 2.2));
              float w = mix(0.76, 0.49, ss(5.0, 46.0, dc)) * (0.88 + 0.24 * shortN);
              float core = 1.0 - ss(0.2 * w, 1.45 * w, abs(ec)), skirt = 1.0 - ss(0.55 * w, 3.4 * w, abs(ec));
              float cont = 0.035 + 0.965 * ss(0.32, 0.62, 0.56 * longN + 0.44 * shortN);
              float Ac = mix(0.39, 0.15, ss(7.0, 45.0, dc)) * ss(0.0, 3.5, dc) * (1.0 - ss(38.0, 48.0, dc)) * cont * (0.6 + 0.4 * patchK) * energy;
              o = over(o, vec3(0.13, 0.37, 0.91), skirt * Ac * 0.36);
              o = over(o, vec3(0.40, 0.65, 1.0), core * Ac);
              float split = ss(0.49, 0.78, shortN), side = hash12(vec2(wid, 19.7)) < 0.5 ? -1.0 : 1.0;
              float branch = 1.0 - ss(0.12, 1.02, abs(ec - side * 8.6 * split * (0.6 + 0.4 * longN) * ss(3.0, 13.0, dc)));
              o = over(o, vec3(0.32, 0.57, 0.97), branch * Ac * 0.56 * ss(0.1, 0.46, split) * (1.0 - ss(28.0, 43.0, dc)));
            }
          }
          if (d > 7.0) return o;
        }
        if (d > 0.0 && !glow) {
          for (int k = 0; k < 2; k++) {
            float dc = 12.0 * (T - a) + 48.0 * float(k), wid = id + 1.0 + float(k);
            float disp = (vnoise(p / 45.0 + wid * 3.1) - 0.5) * 2.0 * (1.0 + dc * 0.08);
            float dd = d + disp - dc;
            float peak = 0.55 * exp(-dc / 19.0) * ss(0.0, 3.0, dc) * energy;
            float gaps = ss(0.47, 0.63, 1.0 - (vnoise(p / 9.0 + wid * 13.0) * 0.7 + vnoise(p / 3.2 + wid * 5.0) * 0.3));
            float sw = 0.6 + 0.9 * (1.0 - ss(5.0, 30.0, d));
            float crest = (1.0 - ss(sw * 0.5, sw * 1.2, abs(dd))) * peak * gaps;
            float trail = exp(-max(dd, 0.0) / (5.0 * sw)) * step(0.0, dd) * peak * gaps * 0.48;
            o = over(o, foam, max(max(crest, trail), step(g1, trail * 0.2) * 0.4));
          }
        }
        float film = ss(-0.7, 1.1, x);
        float kw = 0.7 + 0.7 * vnoise(q / 22.0 + id * 2.3);
        float lip = 1.0 - ss(0.3 * kw, 1.6 * kw, abs(x - 0.65));
        float wake = film * exp(-max(x, 0.0) / 7.2);
        float L = 0.65 * vnoise((p - n * front * 0.65) / 2.5 + id * 7.1) + 0.35 * vnoise(q / 7.0 + id * 3.0);
        float lace = ss(0.28 + 0.29 * r, 0.52 + 0.29 * r, L);
        float foamA = min(1.0, 0.42 * lip + 0.4 * wake) * lace * (1.0 - 0.55 * r) * hand;
        float wz = film * exp(-max(x - 0.4, 0.0) / 12.0) * (1.0 - 0.45 * r) * hand;
        float fine = 0.6 * vnoise(p / 1.6 + id * 4.3) + 0.4 * vnoise(p / 4.5 + id * 2.1);
        foamA = max(foamA, wz * ss(0.42 + 0.12 * r, 0.8, fine) * 0.42);
        float sprayK = glow ? 0.22 : 1.0;
        foamA = max(foamA, step(g1, wz * 0.2) * 0.3 * sprayK);
        foamA = max(foamA, step(g2, wake * 0.16 * (1.0 + r)) * 0.4 * (1.0 - r) * sprayK);
        if (r > 0.0) {
          float fx = d - mix(-A, 0.0, r * r * 0.55) - 0.8;
          float bits = ss(0.6, 0.78, vnoise(p / 3.6 + id * 11.0)) * (1.0 - ss(0.4, 1.3, abs(fx)));
          foamA = max(foamA, bits * 0.55 * exp(-r * 2.4) * ss(0.0, 0.08, r) * hand);
        }
        float veil = film * exp(-max(x - 1.0, 0.0) / 13.0) * (0.55 + 0.9 * vnoise(p / 14.0 + id * 1.7)) * (1.0 - 0.6 * r) * hand;
        float left = 1.55 + 2.45 * sqrt(clamp((d + A) / max(A, 0.01), 0.0, 1.0));
        float wet = a < 1.55 ? film : (a < left ? 1.0 : exp(-(a - left) / 2.8));
        wet *= ss(-A - 1.5, -A + 1.5, d);
        float leftP = 1.55 + 2.45 * sqrt(clamp((d + Ap) / max(Ap, 0.01), 0.0, 1.0));
        wet = max(wet, exp(-(a + T - leftP) / 2.8) * ss(-Ap - 1.5, -Ap + 1.5, d));
        float onSand = 1.0 - ss(0.0, 4.0, d);
        vec3 wetC = glow ? vec3(0.09, 0.31, 0.80) : wetDay;
        vec3 sheen = glow ? vec3(0.20, 0.46, 0.91) : mix(wetDay, vec3(0.95, 0.98, 0.97), 0.22);
        o = over(o, wetC, wet * (glow ? 0.065 : 0.23) * onSand);
        o = over(o, sheen, film * (glow ? 0.14 : 0.33) * mix(0.3, 1.0 - 0.7 * ss(0.55, 1.0, r), hand) * onSand);
        o = over(o, mix(sheen, foam, 0.6), veil * (glow ? 0.055 : 0.12) * onSand * energy);
        if (glow) {
          float fd = abs(x - 0.4), filA = hand * (0.16 + 0.84 * ss(0.32, 0.68, vnoise(q / 29.0 + id * 5.3))) * (0.48 + 0.52 * patchK) * energy;
          o = over(o, vec3(0.15, 0.39, 0.94), 0.11 * (1.0 - ss(0.5, 2.1, fd)) * filA);
          o = over(o, vec3(0.36, 0.65, 1.0), 0.44 * (1.0 - ss(0.15, 0.9, fd)) * filA);
        }
        return over(o, foam, foamA * (1.0 - ss(0.0, 3.0, d)) * energy * (glow ? 0.23 * (0.3 + 0.7 * patchK) : 1.0));
      }
      void main() {
        vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / res * vec2(${VW}.0, ${VH}.0);
        float d = shore(p);
        if (d > (night > 0.0 ? 58.0 : lam * 1.5) || d < -reach - 5.0) { o = vec4(0.0); return; }
        // Only open water makes waves: a narrow channel or a small cove stays calm.
        float e = 5.0;
        vec2 g = vec2(shore(p + vec2(e, 0.0)) - shore(p - vec2(e, 0.0)), shore(p + vec2(0.0, e)) - shore(p - vec2(0.0, e)));
        vec2 n = length(g) > 1e-3 ? normalize(g) : vec2(0.0, 1.0);
        float energy = ss(20.0, 52.0, shore(p + n * (64.0 - d)));
        if (energy < 0.01) { o = vec4(0.0); return; }
        vec2 gp = floor(p * 1.56);
        float g1 = hash12(gp + 0.5), g2 = hash12(gp + 7.3);
        // By day the wash; after dark the glowing surf (crossfaded while the light changes).
        vec4 dayO = night < 1.0 ? softSurf(p, d, n, energy, g1, g2, false) : vec4(0.0);
        vec4 nightO = night > 0.0 ? softSurf(p, d, n, energy, g1, g2, true) : vec4(0.0);
        o = dayO * (1.0 - night) + nightO * night;
        // Nothing over the palms standing in the sand or their shadows (Surf.swift surfMask): after dark kept a point
        // clear of them, or a fine frond's edges would light up.
        vec2 cu = p / vec2(${VW}.0, ${VH}.0), px = vec2(0.9) / vec2(${VW}.0, ${VH}.0);
        float c = texture(cover, cu).a;
        if (night > 0.0) c = max(c, night * max(max(texture(cover, cu + vec2(px.x, 0.0)).a, texture(cover, cu - vec2(px.x, 0.0)).a),
                                                  max(texture(cover, cu + vec2(0.0, px.y)).a, texture(cover, cu - vec2(0.0, px.y)).a)));
        o *= 1.0 - c;
      }`;
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
    const v = sh(gl.VERTEX_SHADER, `#version 300 es
      in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`), f = sh(gl.FRAGMENT_SHADER, fs);
    if (!v || !f) return null;
    const prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, cols, rows, 0, gl.RED, gl.FLOAT, new Float32Array(N));
    if (gl.getError() !== gl.NO_ERROR) return null;
    gl.uniform1i(gl.getUniformLocation(prog, "field"), 0); gl.uniform1i(gl.getUniformLocation(prog, "cover"), 1);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.activeTexture(gl.TEXTURE0);
    const uRes = gl.getUniformLocation(prog, "res"), uT = gl.getUniformLocation(prog, "t"), uNight = gl.getUniformLocation(prog, "night");
    return {
      resize(w, h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); gl.uniform2f(uRes, w, h); },
      field(fl) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, cols, rows, gl.RED, gl.FLOAT, fl); },
      cover(cvs) { gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cvs); gl.activeTexture(gl.TEXTURE0); },
      draw(t, nightAmt) { gl.uniform1f(uT, t); gl.uniform1f(uNight, nightAmt); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    };
  }

  // (A canvas that tried WebGL can't fall back to 2D, so the fallback gets a fresh one.)
  let groundEl = groundCv;
  const ground = gpuGround(groundCv) || (() => { groundEl = groundCv.cloneNode(); groundCv.replaceWith(groundEl); return cpuGround(groundEl); })();
  // The ground canvas is opaque, so it shows black until its first frame: keep it hidden till then.
  let groundShown = false;
  (groundEl || groundCv).style.visibility = "hidden";
  if (!ground.gpu) root.querySelectorAll("[data-scene]:not([data-scene=lagoon])").forEach(b => b.hidden = true);
  const surf = ground.gpu ? gpuSurf(surfCv) : null;
  let surfT = 0, surfAt = -1;

  function sizeCanvases() {
    // Sized for the full window even while it's the smaller lock screen, so unlocking stays sharp.
    const wrap = root.parentElement, cs = getComputedStyle(wrap);
    const cssW = Math.max(stage.clientWidth, wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) || 900, dpr = Math.min(devicePixelRatio || 1, 2);
    ground.resize(Math.round(cssW * dpr), Math.round(cssW * dpr * VH / VW));
    if (surf) { surf.resize(Math.round(cssW * dpr), Math.round(cssW * dpr * VH / VW)); surfAt = -1; }
    // The sprite layers match the screen's pixels so the 3x art lands sharp; the soft ones can stay smaller.
    for (const c of [shadeCv, lifeCv, puffCv, skyCv, oldCv]) {
      c.width = Math.round(Math.min(VW * (c === lifeCv || c === skyCv ? 2 : 1.5), cssW * dpr)); c.height = Math.round(c.width * VH / VW);
    }
  }

  // ---------- Artwork ----------
  const art = {}, ART = "?v=5";   // bump when the sprites are re-exported, so browsers fetch the new ones
  const loadImg = src => new Promise(res => { const im = new Image(); im.decoding = "async"; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const names = ["campfire", "campfire-night", "solarPanel", "planter", "waterTank"];
  for (let k = 0; k < 6; k++) names.push(`fpalm${k}`, `fpalm${k}-moon`);
  for (let k = 0; k < 3; k++) names.push(`roofUnit${k}`);
  const loadArt = () => Promise.all(names.map(n => loadImg(`/sprites/${n}.png${ART}`).then(im => { art[n] = im; })));
  // Each scene's moving life, fetched the first time the scene is shown (or preloaded once the page settles).
  const SCENE_ART = {
    arcs: [],
    lagoon: ["lgull", "lgull-shadow", "cloudShadow"],
    meadow: ["lumps", "kiteKid-0", "kiteKid-1", "kiteKid-kite", "cat-0", "cat-1", "drift0", "drift1", "drift2", "drift0-shadow", "drift1-shadow",
             "drift2-shadow", "butterfly0", "butterfly1", "butterfly2", "butterfly3", "firefly", "songbird-shadow-0", "songbird-shadow-1"],
    metro: ["headlights", "crow-0", "crow-1", "crow-shadow-0", "crow-shadow-1", "cloudShadow"]
  };
  for (let v = 0; v < 3; v++) SCENE_ART.meadow.push(`songbird${v}-0`, `songbird${v}-1`);
  const sceneArt = {};
  // Lagoon's sea life: each kind's frames in one strip (day and night), shadows, after-dark halos, the jellies.
  const seaArt = () => {
    const out = ["jelly-bell", "jelly-arms", "jellyn-bell", "jellyn-arms", "plankton"];
    for (const kind of ["fkayak", "turtle", "ray"]) {
      out.push(`${kind}-halo`);
      for (const m of meta.lagoon[kind]) { out.push(m.tag); if (m.shadow) out.push(`${m.tag}-shadow`); }
    }
    return out;
  };
  const artFor = id => id === "metro" ? SCENE_ART.metro.concat(meta.cars.map((_, k) => `car${k}`)) : id === "lagoon" ? SCENE_ART.lagoon.concat(seaArt()) : SCENE_ART[id];
  const loadSceneArt = id => sceneArt[id] || (sceneArt[id] = Promise.all(artFor(id).map(n => art[n] ? 0 : loadImg(`/sprites/${n}.png${ART}`).then(im => { art[n] = im; }))));
  // Cloud Meadow's night multiplies everything below its lights by the moon colour (the ground image has it
  // already); moving things get a moonlit copy of their sprite, faded in with the night.
  // (Lagoon's moonlight is its own, #9AAAE0: palms and sea life after dark, as under the app's moonlight layer.)
  const moonlit = {};
  function moonlitArt(name, col = "#8597d0") {
    const key = name + col;
    if (moonlit[key]) return moonlit[key];
    const im = art[name]; if (!im) return null;
    const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext("2d");
    // Each pixel's color times the moonlight, its transparency untouched (a "multiply" fill would wash the
    // see-through pixels, like a palm's faint shadow, toward the moon's own color).
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data, m = [1, 3, 5].map(i => parseInt(col.slice(i, i + 2), 16) / 255);
    for (let i = 0; i < p.length; i += 4) { p[i] *= m[0]; p[i + 1] *= m[1]; p[i + 2] *= m[2]; }
    x.putImageData(d, 0, 0);
    return moonlit[key] = c;
  }
  const LAGOON_MOON = "#9AAAE0";
  // Where the palms and their shadows stand, for the surf to keep off (the app's ShoreMap.cover), at half a pixel a
  // point; redrawn only when a palm comes, goes, or fades.
  let coverKey = "", coverCv = null;
  function palmCover(key) {
    coverKey = key;
    if (!coverCv) { coverCv = document.createElement("canvas"); coverCv.width = VW / 2; coverCv.height = VH / 2; }
    const x = coverCv.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, coverCv.width, coverCv.height);
    x.setTransform(.5, 0, 0, .5, 0, 0);
    for (const p of key.split(";")) {
      if (!p) continue;
      const [k, px, py, z, a] = p.split(",").map(Number);
      x.globalAlpha = a; x.drawImage(art[`fpalm${k}`], px - 64 * z, py - 80 * z, 128 * z, 128 * z);
    }
    surf.cover(coverCv); surfAt = -1;
  }
  function drawLit(ctx, name, x, y, w, h) {
    const im = art[name]; if (!im) return;
    ctx.drawImage(im, x, y, w, h);
    if (sc.moonLit && nightAmt > 0.005) {
      const a = ctx.globalAlpha; ctx.globalAlpha = a * nightAmt; ctx.drawImage(moonlitArt(name), x, y, w, h); ctx.globalAlpha = a;
    }
  }
  // A cloud's cast shadow takes the night look's colour (graded, then moonlit) like the clouds under the icons.
  let shadowNight = null;
  function drawShadow(ctx, name, x, y, w, h) {
    const im = art[name]; if (!im) return;
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * (1 - nightAmt); ctx.drawImage(im, x, y, w, h);
    if (nightAmt <= 0.005) { ctx.globalAlpha = a; return; }
    shadowNight = shadowNight || {};
    if (!shadowNight[name]) {
      const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext("2d"), col = grade(hex(0x2B561E), 0.55, 0.8).map((v, i) => Math.round(v * [133, 151, 208][i] / 255));
      g.drawImage(im, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = `rgb(${col})`; g.fillRect(0, 0, c.width, c.height);
      shadowNight[name] = c;
    }
    ctx.globalAlpha = a * nightAmt; ctx.drawImage(shadowNight[name], x, y, w, h); ctx.globalAlpha = a;
  }
  const bgs = {};
  const loadBg = (id, night) => {
    const key = id + (night ? "-night" : "");
    return bgs[key] || (bgs[key] = loadImg(`/sprites/${key}-bg.jpg${ART}`));
  };

  // ---------- Props: one candidate per cell, decided by the field like the app ----------
  function makeCells(s) {
    const out = [], sp = s.cell;
    for (let cj = 0; cj <= VH / sp; cj++) for (let ci = 0; ci <= VW / sp; ci++) {
      const r = k => hashF(ci * 7 + k, cj * 13 - k, 404 + k);
      out.push({ x: s.jitter ? ci * sp + r(1) * sp : ci * sp + sp / 2, y: s.jitter ? cj * sp + r(2) * sp : cj * sp + sp / 2,
                 a: r(3), b: r(4), kind: Math.floor(r(5) * 6), alpha: 0, shown: null });
    }
    return out;
  }
  const cellsFor = {};
  function propKind(c, v) {
    if (sceneId === "lagoon") {
      const P = 62;
      return v > P - 36 && v <= P - 17 && c.a < 0.035 ? "palm" : null;
    }
    if (sceneId === "metro") {
      const P = 52;
      if (v < 6) return null;
      // Each kind keeps clear of the parapet by its own reach, as in the app.
      const k = c.a < 0.22 ? "solarPanel" : c.a < 0.376 ? "roofUnit" : c.a < 0.451 ? "planter" : c.a < 0.495 ? "waterTank" : null;
      const reach = { solarPanel: 10, roofUnit: 10, planter: 11, waterTank: 13 }[k];
      return k && v <= P - 7 - reach ? k : null;
    }
    return null;
  }

  // ---------- Cloud Meadow's clouds (makePuffs / drawPuffs with billows in Props.swift) ----------
  // Puffs on two grids: small ones along the cloud's edge, big mounds (crown) filling its middle. Each is painted
  // from brush-edged lumps, tone by tone from the shadow blue up to the sunlit cream.
  const PUFF = { thr: 36, r0: 24, r1: 38, sp: 24, crown: 1.55, off: [70, 95], shA: 0.32 };
  const BAND = PUFF.r1 * PUFF.crown * 1.7;
  const puffCells = [];
  const scatter = (sp, scale, salt, big) => {
    for (let cj = -2; cj < VH / sp + 3; cj++) for (let ci = -2; ci < VW / sp + 3; ci++) {
      const r = k => hashF(ci * 7 + 3 + k, cj * 13 + 5 - k, 23 + 404 + salt + k);
      puffCells.push({ x: (ci + r(1)) * sp, y: (cj + r(2)) * sp, r: mix(PUFF.r0, PUFF.r1, r(3)) * scale, seed: r(6), big, edge: false, k: 0, k0: 0, k1: 0 });
    }
  };
  scatter(PUFF.sp, 1, 0, false);
  scatter(PUFF.sp * PUFF.crown * 1.05, PUFF.crown, 31, true);
  puffCells.sort((a, b) => a.y - b.y);
  const LUMP = [0xA3B7DF, 0xC6D5EF, 0xE3EBF8, 0xFDFDF8].map(hex);
  const moonC3 = [133, 151, 208];
  const atNight = c => {   // the ground's night look: MoonGrade(exposure 0.8), then the moonlight multiply
    const g = grade(c, 0.55, 0.8).map((x, i) => x * moonC3[i] / 255);
    return c.map((x, i) => mix(x, g[i], nightAmt));
  };
  // Clouds only take the moonlight multiply, so the ones under the icons match the drifting ones above them.
  const cloudNight = c => c.map((x, i) => mix(x, x * moonC3[i] / 255, nightAmt));
  const rgba = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
  // The lump sheet (4 shapes down, 4 tones across), moonlit as night falls.
  const lumpCv = document.createElement("canvas");
  let lumpNight = -1;
  function lumpSheet() {
    const im = art.lumps; if (!im) return null;
    const q = Math.round(nightAmt * 40);
    if (q !== lumpNight) {
      lumpNight = q;
      lumpCv.width = im.naturalWidth; lumpCv.height = im.naturalHeight;
      const x = lumpCv.getContext("2d");
      x.drawImage(im, 0, 0);
      if (q) {
        x.globalCompositeOperation = "multiply"; x.fillStyle = rgba(cloudNight([255, 255, 255])); x.fillRect(0, 0, lumpCv.width, lumpCv.height);
        x.globalCompositeOperation = "destination-in"; x.drawImage(im, 0, 0); x.globalCompositeOperation = "source-over";
      }
    }
    return lumpCv;
  }
  // Which puffs make up the clouds: those far enough inside the icons' clearing. During a move each puff that
  // comes or goes swells or deflates on its own little schedule, the way the app animates them.
  const inCloud = (f, p) => {
    const inside = PUFF.thr - sampleV(f, p.x, p.y);
    p.edge = inside < p.r * 1.6;
    return p.big ? inside > p.r * 1.05 : inside > p.r * 0.45 && inside < BAND;
  };
  function settlePuffs(f) { for (const p of puffCells) { p.k = p.k0 = p.k1 = inCloud(f, p) ? 1 : 0; p.leg = null; } }   // (no finished leg kept: it holds a whole field)
  function aimPuffs(f, leg) { for (const p of puffCells) { const k1 = inCloud(f, p) ? 1 : 0; if (k1 !== p.k1) { p.k0 = p.k; p.k1 = k1; p.leg = leg; } } }
  function stepPuffs(now) {
    for (const p of puffCells) if (p.k0 !== p.k1 && p.leg) {
      const u = Math.max(0, Math.min(1, (progress(p.leg, now) - p.seed * 0.35) / 0.6));
      p.k = mix(p.k0, p.k1, u * u * (3 - 2 * u));
    }
  }
  const live = [];
  function drawPuffs() {
    const ctx = puffCv.getContext("2d"), sh = shadeCv.getContext("2d"), L = puffCv.width / VW;
    for (const c of [ctx, sh]) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, puffCv.width, puffCv.height); }
    if (sceneId !== "meadow") return;
    live.length = 0;
    for (const p of puffCells) if (p.k * p.r > 0.6) live.push({ x: p.x, y: p.y, r: p.r * p.k, seed: p.seed, edge: p.edge });
    const sheet = lumpSheet();
    if (!live.length || !sheet) return;
    // The cast shadow falls on the ground (under the drifting clouds, like the app), the clouds sit above.
    sh.setTransform(L, 0, 0, L, 0, 0);
    sh.globalAlpha = PUFF.shA; sh.fillStyle = rgba(atNight(hex(0x2B561E)));
    sh.beginPath(); for (const p of live) { const r = p.r * 1.02; sh.moveTo(p.x + PUFF.off[0] + r, p.y + PUFF.off[1]); sh.arc(p.x + PUFF.off[0], p.y + PUFF.off[1], r, 0, Math.PI * 2); }
    sh.fill(); sh.globalAlpha = 1;
    ctx.setTransform(L, 0, 0, L, 0, 0);
    const T = sheet.width / 4;
    const stamp = (p, tone, dx, dy, s) => {
      const r = p.r * s * 1.08;
      ctx.drawImage(sheet, tone * T, (Math.floor(p.seed * 997) % 4) * T, T, T, p.x + dx - r, p.y + dy - r, r * 2, r * 2);
    };
    const jit = (p, k) => (p.seed * k) % 1;
    for (const p of live) stamp(p, 0, 0, 0, 1);
    for (const p of live) { const j = jit(p, 17); stamp(p, 1, -p.r * (0.04 + j * 0.12), -p.r * (0.05 + j * 0.15), 0.9 + j * 0.08); }
    for (const p of live) { const j = jit(p, 31); stamp(p, 2, -p.r * (0.1 + j * 0.16), -p.r * (0.12 + j * 0.2), 0.8 + j * 0.1); }
    ctx.fillStyle = rgba(cloudNight(LUMP[1]));   // shade tucked under the big mounds, in slanted strokes
    for (const p of live) if (!p.edge && p.seed < 0.4) {
      const w = p.r * 1.2, h = p.r * 0.32;
      ctx.save(); ctx.translate(p.x + p.r * 0.35, p.y + p.r * 0.55); ctx.rotate(0.5);
      ctx.beginPath(); (ctx.roundRect || ctx.rect).call(ctx, -w / 2, -h / 2, w, h, h * 0.48); ctx.fill(); ctx.restore();
    }
    for (const p of live) if ((!p.edge && p.seed > 0.3) || p.seed > 0.6) { const j = jit(p, 53); stamp(p, 3, -p.r * (0.18 + j * 0.12), -p.r * (0.24 + j * 0.12), 0.6 + j * 0.12); }
    for (const p of live) if (!p.edge && p.seed > 0.72) { stamp(p, 2, p.r * 0.12, p.r * 0.16, 0.7); stamp(p, 3, -p.r * 0.1, -p.r * 0.12, 0.6); }
  }

  // ---------- Icons and selection ----------
  const DOCS = [["Projects", "folder"], ["Photos", "folder"], ["Notes.txt", "text"], ["Budget.xlsx", "sheet"],
    ["Trip", "folder"], ["Résumé.pdf", "pdf"], ["Music", "folder"], ["Ideas.md", "text"], ["Logo.png", "image"],
    ["Clip.mov", "movie"], ["Recipes", "folder"], ["Draft.pdf", "pdf"]];
  const START = [[0, 0], [1, 0], [0, 1], [1, 1], [12, 2], [12, 3], [6, 6]];
  const iconLayer = root.querySelector(".demo-icons");
  let icons = [];                                   // {el, col, row, name, sel}
  // Icons start just under the menu bar. On a phone the bar keeps a readable height while the screen shrinks,
  // so it covers more of the virtual screen: start the grid below it there (laptop widths keep the usual 40).
  const OY = nf ? 92 : (() => {
    const wrap = root.parentElement, cs = getComputedStyle(wrap);
    const w = Math.max(stage.clientWidth, wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) || 900;
    return Math.max(40, Math.ceil(root.querySelector(".demo-bar").offsetHeight * VW / w) + 4);
  })();
  const rect = ic => ({ x: OX + ic.col * GX, y: OY + ic.row * GY, w: IW, h: IH });
  const maxCol = Math.floor((VW - OX - IW) / GX), maxRow = Math.floor((VH - OY - IH) / GY);
  // The dock along the bottom (same box as .demo-dock in preview.css). No icon may sit or be dragged behind it.
  const DOCK = { x: 601 - 8, y: 876 - 12, w: 268 + 16, h: 72 + 12 };
  const overDock = (x, y) => x + IW > DOCK.x && x < DOCK.x + DOCK.w && y + IH > DOCK.y;
  const underDock = (c, r) => overDock(OX + c * GX, OY + r * GY);
  const placeEl = (ic, x, y) => { ic.el.style.left = (x / VW * 100) + "%"; ic.el.style.top = (y / VH * 100) + "%"; };
  // Icons glide on a critically damped spring (Apple's move spring: damping 1, response 0.4 s). A glide starts from
  // where the icon is on screen and at the speed it was let go, and a grab mid-glide picks it up right there.
  // The spring drives the translate property, so left/top only change once per move.
  const SK = (2 * Math.PI / 0.4) ** 2, SC = 4 * Math.PI / 0.4, gliding = new Set();
  let glideRaf = 0, glideLast = 0;
  const shown = ic => [parseFloat(ic.el.style.left) / 100 * VW + ic.gx, parseFloat(ic.el.style.top) / 100 * VH + ic.gy];
  const offset = ic => { ic.el.style.translate = ic.gx || ic.gy ? `${ic.gx / IW * 100}% ${ic.gy / IH * 100}%` : ""; };
  function glideTo(ic, x, y, v = [0, 0]) {
    const [cx, cy] = shown(ic);
    placeEl(ic, x, y);
    if (!v || reduceMotion) { ic.gx = ic.gy = 0; gliding.delete(ic); offset(ic); return; }   // keyboard moves land at once
    ic.gx = cx - x; ic.gy = cy - y; [ic.vx, ic.vy] = v;
    offset(ic); gliding.add(ic);
    if (!glideRaf) { glideLast = performance.now(); glideRaf = requestAnimationFrame(glideStep); }
  }
  function glideStep(now) {
    const h = Math.min(0.05, (now - glideLast) / 1000) / 4; glideLast = now;
    for (const ic of gliding) {
      for (let i = 0; i < 4; i++) { ic.vx += (-SK * ic.gx - SC * ic.vx) * h; ic.gx += ic.vx * h; ic.vy += (-SK * ic.gy - SC * ic.vy) * h; ic.gy += ic.vy * h; }
      if (Math.hypot(ic.gx, ic.gy) < 0.2 && Math.hypot(ic.vx, ic.vy) < 3) { ic.gx = ic.gy = 0; gliding.delete(ic); }
      offset(ic);
    }
    glideRaf = gliding.size ? requestAnimationFrame(glideStep) : 0;
  }
  const holdStill = ic => { const p = shown(ic); ic.gx = ic.gy = 0; gliding.delete(ic); offset(ic); placeEl(ic, ...p); return p; };
  const selected = () => icons.filter(ic => ic.sel);
  function select(list) { for (const ic of icons) { ic.sel = list.includes(ic); ic.el.classList.toggle("sel", ic.sel); ic.el.setAttribute("aria-pressed", ic.sel); } }
  function makeIcon(name, kind, col, row) {
    const el = document.createElement("button");
    el.className = "dicon"; el.type = "button";
    el.innerHTML = `<span class="glyph g-${kind}" data-d="${name}"></span><span class="label">${name}</span>`;
    el.setAttribute("aria-label", `${name}. Drag, or use the arrow keys, to move it. Shift-click to select several.`);
    if (underDock(col, row)) [col, row] = nearestFree(col, row, new Set(icons.map(x => x.col + "," + x.row))) || [col, row];
    const ic = { el, col, row, name, sel: false, gx: 0, gy: 0, vx: 0, vy: 0 };
    placeEl(ic, OX + col * GX, OY + row * GY);
    iconLayer.appendChild(el);
    bindIcon(ic);
    return ic;
  }
  function nearestFree(c, r, blocked) {
    let best = null, bd = 1e9;
    for (let rr = 0; rr <= maxRow; rr++) for (let cc = 0; cc <= maxCol; cc++) {
      if (blocked.has(cc + "," + rr) || underDock(cc, rr)) continue;
      const d = (cc - c) ** 2 + (rr - r) ** 2;
      if (d < bd) { bd = d; best = [cc, rr]; }
    }
    return best;
  }

  /// Moves several icons at once (wanted slots in order of priority), then plays the move.
  function moveIcons(wants, v) {
    const moving = new Set(wants.map(w => w[0]));
    const blocked = new Set(icons.filter(ic => !moving.has(ic)).map(ic => ic.col + "," + ic.row));
    const keptR = icons.filter(ic => !moving.has(ic)).map(rect), leftR = [], arrivedR = [];
    for (const [ic, c, r] of wants) {
      const [fc, fr] = nearestFree(c, r, blocked) || [ic.col, ic.row];
      blocked.add(fc + "," + fr);
      if (fc !== ic.col || fr !== ic.row) { leftR.push(rect(ic)); ic.col = fc; ic.row = fr; arrivedR.push(rect(ic)); }
      else keptR.push(rect(ic));
      glideTo(ic, OX + ic.col * GX, OY + ic.row * GY, v);
    }
    if (arrivedR.length) { startMorph(keptR, leftR, arrivedR); hideHint(); if (++moves === 1) setTimeout(showMenuHint, 1400); }
  }

  // The Trash in the Dock: drop icons on it and they're thrown away (their land sinks); click it to put them back.
  const trashEl = root.querySelector(".dk-trash"), trashed = [];
  const overTrash = (cx, cy) => { const r = trashEl.getBoundingClientRect(), m = r.width * 0.25; return cx > r.left - m && cx < r.right + m && cy > r.top - m && cy < r.bottom + m; };
  const trashAt = () => { const t = trashEl.getBoundingClientRect(), b = stage.getBoundingClientRect();
    return [(t.left + t.width / 2 - b.left) / b.width * VW - IW / 2, (t.top + t.height / 2 - b.top) / b.height * VH - IH * 0.4]; };
  function trashIcons(group, v) {
    const [tx, ty] = trashAt();
    for (const ic of group) {
      ic.sel = false; ic.el.classList.remove("sel", "trashing"); ic.el.classList.add("binned"); ic.el.tabIndex = -1;
      glideTo(ic, tx, ty, v); trashed.push(ic);
    }
    icons = icons.filter(ic => !group.includes(ic));
    startMorph(icons.map(rect), group.map(rect), []);
    trashEl.classList.add("full"); hideHint();
  }
  trashEl.addEventListener("click", () => {
    if (!trashed.length || locked) return;
    const back = trashed.splice(0), blocked = new Set(icons.map(ic => ic.col + "," + ic.row)), keptR = icons.map(rect), arrivedR = [];
    for (const ic of back) {
      const [c, r] = nearestFree(ic.col, ic.row, blocked) || [ic.col, ic.row];
      blocked.add(c + "," + r); ic.col = c; ic.row = r; arrivedR.push(rect(ic));
      ic.el.classList.remove("binned"); ic.el.tabIndex = 0; glideTo(ic, OX + c * GX, OY + r * GY);
      ic.el.classList.add("arriving"); ic.el.addEventListener("animationend", () => ic.el.classList.remove("arriving"), { once: true });
      icons.push(ic);
    }
    trashEl.classList.remove("full");
    startMorph(keptR, [], arrivedR);
  });

  // ---------- Scene state ----------
  // In dark mode the demo starts at night (and follows the system until someone picks Day or Night).
  const darkMode = matchMedia("(prefers-color-scheme: dark)");
  let lightPicked = false;
  let cur = null, morph = null, night = darkMode.matches, nightAmt = night ? 1 : 0, switching = null;
  const showLight = () => {
    root.querySelectorAll("[data-light]").forEach(x => x.classList.toggle("on", (x.dataset.light === "night") === night));
    const tip = root.querySelector(".menu-hint");   // suggests whichever light isn't showing
    if (tip) tip.textContent = "Switch scenes or try " + (night ? "day" : "night");
  };
  showLight();
  darkMode.addEventListener("change", () => { if (!lightPicked) { night = darkMode.matches; showLight(); wake(); } });
  const work = new Float32Array(N);
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const progress = (leg, now) => reduceMotion ? 1 : Math.max(0, Math.min(1, (now - leg.start - sc.delay) / sc.moveTime));
  const NORIPS = new Float32Array(32), rips = new Float32Array(32), arcsWork = new Float32Array(N * 4);
  let arcsCur = null, arcsCurOf = null;
  const arcsNow = () => arcsCurOf === cur ? arcsCur : (arcsCurOf = cur, arcsCur = arcsOf(cur));
  // What the ground shows right now (the field, and Arcs' values) while moves play.
  function groundNow(now, out = work, outA = arcsWork) {
    const legs = morph && morph.legs;
    if (!legs || !legs.length) return [cur, sc.tiles ? arcsNow() : null];
    const ts = legs.map(l => progress(l, now));
    if (sc.tiles) return [cur, tilesField(legs, ts, outA)];
    return [legs[0].kind === "flow" ? flowField(legs, ts, out) : riseField(legs, ts, out), null];
  }
  // A move's fields are worked out a few rows at a time over its first frames (moves already playing carry on
  // meanwhile), so the page never stalls; the move itself starts the moment they're ready. `grow`: islands rise
  // from nothing (unlocking), not a move of the coast.
  function startMorph(keptR, leftR, arrivedR, grow = false) {
    if (morph && morph.pending) prepareMorph(true);   // the last move's fields first
    const s = sc, k = s.blend, jobs = [];
    const kind = s.tiles ? "tiles" : s.flow && !grow ? "flow" : "rise";
    const leg = { kind, keptR, leftR, arrivedR, newR: keptR.concat(arrivedR), start: 0 };
    const raws = { kept: empty(), left: empty(), arrived: empty(), b: null };
    const rowsOf = (list, key) => {
      if (!list.length) return;
      const boxes = boxesOf(list, s);
      for (let j = 0; j < rows; j += 20) jobs.push(() => rawRows(boxes, raws[key], j, Math.min(rows, j + 20), k));
    };
    rowsOf(keptR, "kept");
    jobs.push(() => { raws.b = raws.kept.slice(); });
    rowsOf(arrivedR, "b");
    if (kind === "rise") { rowsOf(leftR, "left"); rowsOf(arrivedR, "arrived"); }
    jobs.push(() => { leg.to = warped(raws.b, s); });
    if (kind === "rise") for (const key of ["kept", "left", "arrived"]) jobs.push(() => {
      leg[key] = (key === "kept" ? keptR : key === "left" ? leftR : arrivedR).length ? warped(raws[key], s) : raws[key];
    });
    if (kind === "tiles") {
      leg.origins = originsOf(leftR.concat(arrivedR));
      jobs.push(() => { leg.toF = arcsOf(leg.to); }, () => { leg.dd = lagOf(leg.origins); });
    }
    if (!morph) morph = { legs: [], pending: null };
    morph.pending = { leg, jobs };
    wake();
  }
  function prepareMorph(all = false) {
    const p = morph.pending, until = performance.now() + 6;
    while (p.jobs.length && (all || performance.now() < until)) p.jobs.shift()();
    if (p.jobs.length) return;
    morph.pending = null;
    const now = performance.now(), leg = p.leg;
    let legs = morph.legs;
    while (legs.length && progress(legs[legs.length - 1], now) >= 1) legs = [];   // all landed
    while (legs.length && progress(legs[0], now) >= 1) legs.shift();             // landed ones drop off the front
    const last = legs[legs.length - 1];
    if (last && legs.every(l => l.kind === leg.kind) && (leg.kind === "flow" || canChain(legs.concat(leg)))) {
      while (legs.length > (leg.kind === "flow" ? 2 : 3)) legs.shift();   // (rare: the oldest lands at once)
      leg.from = last.to; leg.fromF = last.toF;
    } else {
      // Nothing to join: start from the ground as it shows right now.
      const [f, A] = groundNow(now, new Float32Array(N), new Float32Array(N * 4));
      leg.from = f === cur ? cur : f; leg.fromF = A && A.slice();
      legs = [];
    }
    leg.start = now;
    legs.push(leg);
    morph.legs = legs;
    cur = leg.to;
    aimPuffs(cur, leg);
    retireLife(cur);
  }

  let meta = null;

  // ---------- The rest of the life (SceneController's rebuildAmbient / rebuildActors / launchFlock) ----------
  const rand = (a, b) => a + Math.random() * (b - a);
  let lifeT = 0, clouds = [], drifts = [], paths = [], cars = [], flocks = [], bugs = [], nextFlock = 0, bugDebt = 0;

  // Walkers that wander a path (Renderer.wanderPaths): out and back along a smoothed random walk in the open.
  function wanderPath(spec, f, avoid) {
    const taken = avoid.slice();
    const free = (x, y) => !taken.some(q => Math.hypot(q[0] - x, q[1] - y) < 54);
    const ok = (x, y) => x > 16 && y > 16 && x < VW - 16 && y < VH - 16 && sampleV(f, x, y) > spec.minV;
    const open = (x, y, r) => {
      if (!ok(x, y)) return false;
      for (let k = 0; k < 8; k++) if (!ok(x + Math.cos(k * Math.PI / 4) * r, y + Math.sin(k * Math.PI / 4) * r)) return false;
      return true;
    };
    for (let att = 0; att < 500; att++) {
      let x = rand(40, VW - 40), y = rand(40, VH - 40);
      if (!open(x, y, spec.clearance) || !free(x, y)) continue;
      const pts = [[x, y]];
      let hd = rand(0, Math.PI * 2);
      for (let s = 0; s < 16; s++) {
        let moved = false;
        for (let t = 0; t < 10; t++) {
          const h = hd + (t === 0 ? rand(-0.5, 0.5) : rand(-2.4, 2.4));
          const nx = x + Math.cos(h) * spec.step, ny = y + Math.sin(h) * spec.step;
          if (open(nx, ny, spec.clearance * 0.9) && open((x + nx) / 2, (y + ny) / 2, spec.clearance * 0.8) && free(nx, ny) && free((x + nx) / 2, (y + ny) / 2)) {
            x = nx; y = ny; hd = h; moved = true; break;
          }
        }
        if (!moved) break;
        pts.push([x, y]);
      }
      if (pts.length < 5) continue;
      const loop = pts.concat(pts.slice(0, -1).reverse());
      const out = [loop[0]];                    // smoothPath: quadratic curves through the midpoints, sampled
      for (let i = 1; i < loop.length; i++) {
        const p0 = out[out.length - 1], c = loop[i - 1], m = [(loop[i - 1][0] + loop[i][0]) / 2, (loop[i - 1][1] + loop[i][1]) / 2];
        for (let s = 1; s <= 8; s++) { const t = s / 8, u = 1 - t; out.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * m[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * m[1]]); }
      }
      out.push(loop[loop.length - 1]);
      const len = [0];
      for (let i = 1; i < out.length; i++) len.push(len[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
      return { pts: out, len, total: Math.max(1, len[len.length - 1]), raw: pts };
    }
    return null;
  }
  const pathMin = (p, f) => { let m = 1e9; for (let i = 0; i < p.pts.length; i += 2) m = Math.min(m, sampleV(f, p.pts[i][0], p.pts[i][1])); return m; };
  const JELLY = { w: 120, h: 90, speed: 3, scale: 1, frames: 1, frameTime: 1 };
  function planWalkers(f, fresh) {
    const dark = nightAmt >= 0.5;
    for (const spec of sc.walkers || []) {
      const want = spec.day && dark ? 0 : (dark && spec.nightN) || spec.n || 1;
      for (let k = paths.filter(w => w.spec === spec && w.target === 1).length; k < want; k++) {
        const avoid = paths.filter(w => w.target === 1).flatMap(w => w.path.raw);
        const path = wanderPath(spec, f, avoid);
        if (!path) break;
        const w = { spec, path, d: rand(0, path.total), i: 0, alpha: fresh ? 1 : 0, target: 1, phase: rand(0, 3) };
        if (sc.sea) {
          const list = spec.kind === "jelly" ? null : meta.lagoon[spec.kind], days = list && list.filter(e => !e.night), m = days && days[k % days.length];
          Object.assign(w, list ? { m, night: list.find(e => e.tag === m.tag + "n") } : { m: JELLY, jellies: jellyGroup(!dark) },
                        { dark, trail: [], every: rand(24, 36), off: rand(0, 36) });
        } else w.m = meta[spec.kind];
        paths.push(w);
      }
    }
  }
  // LagoonLife jellies (SceneController.jellyGroup): a loose group of bells of different sizes, each on its own beat.
  function jellyGroup(day) {
    const n = day ? 3 : 3 + Math.floor(Math.random() * 2.99), near = day ? 22 : 26, far = day ? 40 : 48, spots = [[14, 0]];
    for (let t = 0; t < 200 && spots.length < n; t++) {
      const p = [14 - rand(14, 58), rand(-30, 30)];
      if (spots.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) >= near) && spots.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) <= far)) spots.push(p);
    }
    return spots.map((p, k) => ({ x: p[0], y: p[1], sc: k === 0 ? 1 : rand(0.55, 1), rot: rand(-0.44, 0.44), T: rand(2.1, 2.9), ph: rand(0, 3),
                                  dx: rand(-4, 4), dy: rand(-6, 6), dT: rand(8, 12), dO: rand(0, 12), vT: rand(6, 9), vO: rand(0, 9) }));
  }

  // Cars (Renderer.lanes): each drives its whole street, in under the towers and out on the other side.
  const ROAD = { P: 52, wall: 22, W: 22, PX: 200, PY: 164, most: 18, past: 60 };
  function planCars() {
    const { W, PX, PY, past } = ROAD, right = VW + past, bottom = VH + past, all = [];
    for (const [part, fwd] of [[0.27, false], [0.73, true]]) {
      for (let k = 0; k * PY + W * part < VH; k++) { const y = k * PY + W * part, a = [-past, y], b = [right, y]; all.push([fwd ? [a, b] : [b, a], hashF(k, fwd ? 1 : 0, 83 + 99)]); }
      for (let k = 0; k * PX + W * part < VW; k++) { const x = k * PX + W * part, a = [x, -past], b = [x, bottom]; all.push([fwd ? [b, a] : [a, b], hashF(k, fwd ? 3 : 2, 83 + 99)]); }
    }
    cars = all.sort((a, b) => a[1] - b[1]).slice(0, ROAD.most).map(([[p, q]]) => ({ p, q, turn: Math.atan2(q[1] - p[1], q[0] - p[0]),
      color: Math.floor(rand(0, meta.cars.length)), dur: Math.hypot(q[0] - p[0], q[1] - p[1]) / 38, u: Math.random() }));
  }
  // How far a spot on the road is from the towers standing (or rising) over it: their roofs, and the walls below those.
  const openRoad = (f, x, y) => Math.min(sampleV(f, x, y), sampleV(f, x, y - ROAD.wall)) - ROAD.P;
  const [carCv, roofCv] = [0, 1].map(() => document.createElement("canvas"));
  function drawCar(ctx, f, c, lights) {
    const im = art[`car${c.color}`], [w, h] = meta.cars[c.color]; if (!im) return;
    const x = mix(c.p[0], c.q[0], c.u), y = mix(c.p[1], c.q[1], c.u), cos = Math.round(Math.cos(c.turn)), sin = Math.round(Math.sin(c.turn));
    const paint = g => {
      g.translate(x, y); g.rotate(c.turn); g.drawImage(im, -w / 2, -h / 2, w, h);
      if (lights > 0 && art.headlights) { g.globalAlpha = lights; g.drawImage(art.headlights, w / 2 - 2, -10, 40, 20); }
    };
    // The car and its headlights lie in this box; most of the time it's all open road, or all under a tower.
    const L = ctx.getTransform().a, ahead = w / 2 + 38, xs = [-w / 2 * cos, ahead * cos, -10 * sin, 10 * sin], ys = [-w / 2 * sin, ahead * sin, -10 * cos, 10 * cos];
    const x0 = Math.floor((x + Math.min(...xs)) * L), y0 = Math.floor((y + Math.min(...ys)) * L);
    const W = Math.ceil((x + Math.max(...xs)) * L) - x0, H = Math.ceil((y + Math.max(...ys)) * L) - y0;
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= 6; i++) { const v = openRoad(f, (x0 + W * i / 6) / L, (y0 + H * j / 6) / L); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi < -8) return;
    ctx.save();
    if (lo > 8) paint(ctx);
    else {   // at a tower's edge: cut out what it covers, pixel by pixel
      for (const cv of [carCv, roofCv]) { cv.width = W; cv.height = H; }
      const g = carCv.getContext("2d"), m = roofCv.getContext("2d"), px = m.createImageData(W, H);
      for (let j = 0, o = 3; j < H; j++) for (let i = 0; i < W; i++, o += 4) px.data[o] = 255 * Math.max(0, Math.min(1, openRoad(f, (x0 + i + 0.5) / L, (y0 + j + 0.5) / L) * L + 0.5));
      m.putImageData(px, 0, 0);
      g.setTransform(L, 0, 0, L, -x0, -y0); g.imageSmoothingQuality = "high"; paint(g);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "destination-in"; g.drawImage(roofCv, 0, 0);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(carCv, x0, y0);
    }
    ctx.restore();
  }

  // When icons start to move, whatever stands where land or a tower is about to rise heads off; newcomers
  // arrive once the move has settled.
  function retireLife(f) {
    for (const w of paths) if (w.target === 1 && pathMin(w.path, f) <= w.spec.minV) w.target = 0;
  }
  function settleLife(f) { retireLife(f); planWalkers(f, false); }   // (routes planned mid-move are checked against where it landed)

  function newBug(kind, age) {
    const b = { kind, x: rand(0, VW), y: rand(0, VH), dir: rand(0, Math.PI * 2), age, out: 1 };
    if (kind === "b") Object.assign(b, { img: `butterfly${Math.floor(rand(0, 4))}`, v: 14 + rand(-8, 8), spin: rand(-0.6, 0.6), life: 16, a0: 1, fade: 0.04,
                                         flap: rand(0.11, 0.16), fo: rand(0, 0.3) });
    else Object.assign(b, { img: "firefly", v: Math.max(0, 7 + rand(-5, 5)), spin: 0, life: 5 + rand(-2, 2), a0: Math.min(1, 1 + rand(-0.4, 0.4)), fade: 0.18, size: 0.45 + rand(-0.2, 0.2) });
    return b;
  }

  function initLife(f) {
    lifeT = 0; clouds = []; drifts = []; paths = []; cars = []; flocks = []; bugs = []; bugDebt = 0;
    nextFlock = rand(4, 12);
    if (sc.clouds) for (let i = 0; i < 3; i++) {
      const w = rand(700, 1100), dur = (VW + w) / rand(5, 8);
      clouds.push({ w, h: w * 0.58, y: VH * rand(0.1, 0.9), dur, off: dur * i / 3 + rand(0, 30) });
    }
    if (sc.drift) meta.drift.forEach((d, i) => {
      const dur = (VW + d.w * 1.5) / rand(3.5, 5.5);
      drifts.push({ i, w: d.w, h: d.h, y: VH * rand(0.15, 0.85), dur, off: dur * (i / 3 + 0.12) });
    });
    planWalkers(f, true); seaDark = nightAmt >= 0.5;
    if (sc.cars) planCars();
    if (sc.flutter && nightAmt < 0.5) for (let i = 0; i < 34; i++) bugs.push(newBug("b", rand(0, 16)));
  }

  const turn = (from, to) => { const d = (to - from) % (2 * Math.PI); return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d; };
  let seaDark = false;
  function stepLife(f, dt) {
    lifeT += dt;
    // Lagoon by dark: the kayaks go home and the jellies come up; its life starts over in the night's colours.
    if (sc.sea && meta && (nightAmt >= 0.5) !== seaDark) { seaDark = !seaDark; for (const w of paths) w.target = 0; planWalkers(cur || f, false); }   // (mid-move: routes in the coast it's heading for)
    const fd = reduceMotion ? 1e9 : dt;   // (with Reduce Motion nothing moves, so comings and goings are instant)
    for (const w of paths) {
      if (w.trail) stepTrail(w, dt);
      w.alpha = Math.max(0, Math.min(1, w.alpha + (w.target ? fd : -fd) / 0.8));
      w.d += w.m.speed * dt; w.phase += dt;
      if (w.d >= w.path.total) { w.d %= w.path.total; w.i = 0; }
      while (w.i < w.path.len.length - 2 && w.path.len[w.i + 1] < w.d) w.i++;
      // Heading: turn smoothly along the curve instead of snapping at every sampled point
      // (the kite hangs far out from the kid's hand, so any snap shows up there as a jolt).
      const p = w.path, i = w.i, a = p.pts[i], b = p.pts[i + 1] || a, c = p.pts[i + 2];
      const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]), h2 = c && (c[0] !== b[0] || c[1] !== b[1]) ? Math.atan2(c[1] - b[1], c[0] - b[0]) : h1;
      const seg = (p.len[i + 1] || 0) - p.len[i] || 1, target = h1 + turn(h1, h2) * Math.min(1, Math.max(0, (w.d - p.len[i]) / seg));
      w.hd = w.hd === undefined ? target : w.hd + turn(w.hd, target) * Math.min(1, dt * 3);
    }
    paths = paths.filter(w => w.target || w.alpha > 0);
    for (const c of cars) c.u = (c.u + dt / c.dur) % 1;
    // Birds pass over every so often, in daylight.
    if (sc.birds && meta && !reduceMotion && lifeT > nextFlock) {   // (meta: not before the sprites' sizes have loaded)
      nextFlock = lifeT + rand(25, 70);
      if (nightAmt < 0.55) {
        const angle = rand(0, Math.PI * 2), cx = VW * rand(0.25, 0.75), cy = VH * rand(0.25, 0.75), reach = Math.hypot(VW, VH) / 2 + 80;
        // (Lagoon's gulls, as the app flies them: 30 pt, two to four wingbeats then a two-to-four-second glide, each
        // bird drifting a few points within the flock.)
        const flat = sc.birds === "gull", birds = [], size = flat ? meta.lgull.size : 16, spread = flat ? size / 20 : 1;
        for (let i = 0, n = Math.floor(rand(2, 6)); i < n; i++) {
          const row = Math.floor((i + 1) / 2), side = i % 2 === 0 ? 1 : -1, beats = Math.floor(rand(2, 5)), hold = Math.floor(rand(48, 97));
          birds.push({ x: (-row * 14 + rand(-3, 3)) * spread, y: (side * row * 12 + rand(-3, 3)) * spread, flap: rand(0.28, 0.4), off: rand(0, 0.4),
                       beats, loop: beats * meta.lgull.frames + hold, start: rand(0, 200), dx: rand(-4, 4), dy: rand(-4, 4), dp: rand(2.5, 4.5), dph: rand(0, 6) });
        }
        flocks.push({ angle, x0: cx - Math.cos(angle) * reach, y0: cy - Math.sin(angle) * reach, x1: cx + Math.cos(angle) * reach,
                      y1: cy + Math.sin(angle) * reach, t: 0, dur: 2 * reach / rand(55, 80), birds, size,
                      img: sc.birds === "songbird" ? `songbird${Math.floor(rand(0, 3))}` : flat ? "lgull" : sc.birds, shadow: flat ? "lgull-shadow" : `${sc.birds}-shadow`, flat });
      }
    }
    for (const fl of flocks) fl.t += dt;
    flocks = flocks.filter(fl => fl.t < fl.dur);
    // Butterflies by day, fireflies after dark (the night look swaps them at half dark).
    if (sc.flutter && !reduceMotion) {
      const kind = nightAmt < 0.5 ? "b" : "f";
      bugDebt += dt * (kind === "b" ? 3 * VW * VH / 2e6 : VW * VH / 90000);
      while (bugDebt >= 1) { bugDebt -= 1; bugs.push(newBug(kind, 0)); }
      for (const b of bugs) {
        b.x += Math.cos(b.dir) * b.v * dt; b.y += Math.sin(b.dir) * b.v * dt; if (b.kind === "b") b.dir += b.spin * dt; b.age += dt;
        if (b.kind !== kind) b.out = Math.max(0, b.out - dt * 2);
      }
      bugs = bugs.filter(b => b.age < b.life && b.out > 0 && b.a0 - b.fade * b.age > 0);
    }
  }

  const walkerAt = w => {
    const p = w.path, i = w.i, a = p.pts[i], b = p.pts[i + 1] || a, seg = (p.len[i + 1] || 0) - p.len[i] || 1, t = Math.min(1, (w.d - p.len[i]) / seg);
    return [mix(a[0], b[0], t), mix(a[1], b[1], t), w.hd ?? Math.atan2(b[1] - a[1], b[0] - a[0])];
  };
  // After dark, the plankton lights up behind the sea life now and then, and always behind a kayak, whose wake
  // spreads as it fades (SceneController's "waked" emitter).
  function stepTrail(w, dt) {
    const boat = w.spec.kind === "fkayak";
    const on = !w.dark || w.m === JELLY ? 0 : boat ? 1 : (u => sst(0.55, 0.6, u) * (1 - sst(0.9, 0.95, u)))(((lifeT + w.off) / w.every) % 1);
    w.debt = (w.debt || 0) + (boat ? 8 : 12) * on * dt;
    if (w.debt >= 1 && w.alpha > 0.5) {
      const [x, y] = walkerAt(w);
      for (; w.debt >= 1; w.debt--) {
        const h = rand(0, Math.PI * 2), v = Math.max(0, boat ? 1.6 + rand(-1.2, 1.2) : 1.2 + rand(-1.5, 1.5));
        w.trail.push(boat ? { x, y, vx: Math.cos(h) * v, vy: Math.sin(h) * v, age: 0, life: 8 + rand(-1, 1), s: 0.3 + rand(-0.18, 0.18), a: 0.66 + rand(-0.2, 0.2), grow: 0.025, fade: 0.082 }
                          : { x, y, vx: Math.cos(h) * v, vy: Math.sin(h) * v, age: 0, life: 6 + rand(-0.6, 0.6), s: 0.22 + rand(-0.06, 0.06), a: 0.65 + rand(-0.2, 0.2), grow: -0.03, fade: 0.11 });
      }
    }
    for (const q of w.trail) { q.x += q.vx * dt; q.y += q.vy * dt; q.age += dt; }
    w.trail = w.trail.filter(q => q.age < q.life && q.a - q.fade * q.age > 0);
  }
  // A keyframed beat (values at keyTimes 0, 0.19, 0.46, 1), eased between keys.
  const beat = (vals, u) => { const K = [0, 0.19, 0.46, 1]; let k = 0; while (k < 2 && u > K[k + 1]) k++; return mix(vals[k], vals[k + 1], sst(K[k], K[k + 1], u)); };
  function drawSea(ctx, w) {
    const [x, y, hd] = walkerAt(w), m = w.m, N = w.dark && w.night ? nightAmt : 0, A = w.alpha;
    if (w.jellies) {
      const day = !w.dark, bell = art[day ? "jelly-bell" : "jellyn-bell"], arms = art[day ? "jelly-arms" : "jellyn-arms"];
      if (!bell || !arms) return;
      ctx.save(); ctx.globalAlpha = A; ctx.translate(x, y); ctx.rotate(hd);
      for (const j of w.jellies) {
        const u = ((lifeT + j.ph) / j.T) % 1, ua = ((lifeT + j.ph - 0.25 + j.T) / j.T) % 1, dr = (1 - Math.cos((lifeT + j.dO) / j.dT * Math.PI)) / 2;
        ctx.save(); ctx.translate(j.x + j.dx * dr, j.y + j.dy * dr);
        ctx.rotate(j.rot + 0.15 * Math.sin((lifeT + j.vO) / j.vT * Math.PI)); ctx.scale(j.sc, j.sc);
        ctx.translate(beat(day ? [0, 1.7, 2, 0] : [0, 2.5, 3, 0], u), 0);
        ctx.save(); ctx.scale(1, beat(day ? [1, 0.88, 0.86, 1] : [1, 0.85, 0.82, 1], ua)); ctx.drawImage(arms, -32, -20, 64, 40); ctx.restore();
        ctx.scale(beat(day ? [1, 1.06, 1.04, 1] : [1, 1.08, 1.05, 1], u), beat(day ? [1, 0.8, 0.85, 1] : [1, 0.72, 0.8, 1], u));
        ctx.drawImage(bell, -20, -20, 40, 40);
        ctx.restore();
      }
      ctx.restore(); return;
    }
    const frame = Math.floor(w.phase / m.frameTime) % m.frames;
    const strip = (tag, moon) => moon ? moonlitArt(tag, LAGOON_MOON) : art[tag];
    const sprite = (tag, a, moon, dx = 0, dy = 0, whole = false) => {
      const im = strip(tag, moon); if (!im || a <= 0.003) return;
      ctx.save(); ctx.globalAlpha = A * a; ctx.translate(x + dx, y + dy); if (m.rotates) ctx.rotate(hd);
      if (whole) ctx.drawImage(im, -m.w / 2, -m.h / 2, m.w, m.h);
      else { const fw = im.width / m.frames; ctx.drawImage(im, frame * fw, 0, fw, im.height, -m.w / 2, -m.h / 2, m.w, m.h); }
      ctx.restore();
    };
    if (m.shadow) {
      sprite(`${m.tag}-shadow`, 1 - N, false, m.shadow[0], m.shadow[1], true);
      if (N > 0) sprite(`${w.night.tag}-shadow`, N, true, m.shadow[0], m.shadow[1], true);
    }
    if (N > 0) {
      const dot = moonlitArt("plankton", LAGOON_MOON);
      if (dot && w.trail.length) {
        ctx.save(); ctx.globalCompositeOperation = "lighter";
        for (const q of w.trail) {
          const r = Math.max(0, q.s + q.grow * q.age) * 12, a = (q.a - q.fade * q.age) * N * A;
          if (r > 0 && a > 0) { ctx.globalAlpha = a; ctx.drawImage(dot, q.x - r, q.y - r, 2 * r, 2 * r); }
        }
        ctx.restore();
      }
      sprite(`${w.spec.kind}-halo`, N, true, 0, 0, true);
    }
    sprite(m.tag, 1 - N, false); if (N > 0) sprite(w.night.tag, N, true);
  }

  function drawMoving(ctx, f) {   // below the clouds under the icons: walkers, traffic, cloud shadows, drifting clouds
    for (const w of paths) {
      if (w.alpha <= 0) continue;
      if (sc.sea) { drawSea(ctx, w); continue; }
      const p = w.path, i = w.i, a = p.pts[i], b = p.pts[i + 1] || a, seg = (p.len[i + 1] || 0) - p.len[i] || 1, t = Math.min(1, (w.d - p.len[i]) / seg);
      const x = mix(a[0], b[0], t), y = mix(a[1], b[1], t), m = w.m, frame = Math.floor(w.phase / m.frameTime) % m.frames;
      ctx.save(); ctx.globalAlpha = w.alpha; ctx.translate(x, y); ctx.rotate(w.hd ?? Math.atan2(b[1] - a[1], b[0] - a[0])); ctx.scale(m.scale, m.scale);
      if (w.spec.kind === "kiteKid") {   // the kite on its string, swaying from the kid's hand
        const sway = mix(-0.14, 0.12, (1 - Math.cos(lifeT / 2.6 * Math.PI)) / 2);
        ctx.save(); ctx.translate(18.16 - m.w / 2, m.h - 21.11 - m.h / 2); ctx.rotate(-sway);
        drawLit(ctx, "kiteKid-kite", -96, -30, 100, 80); ctx.restore();
      }
      drawLit(ctx, `${w.spec.kind}-${frame}`, -m.w / 2, -m.h / 2, m.w, m.h);
      ctx.restore();
    }
    const lights = sst(0.3, 0.8, nightAmt);
    for (const c of cars) drawCar(ctx, f, c, lights);
    for (const c of clouds) {
      if (!art.cloudShadow) break;
      const u = ((lifeT + c.off) / c.dur) % 1, x = -c.w / 2 + u * (VW + c.w);
      ctx.globalAlpha = sc.clouds; ctx.drawImage(art.cloudShadow, x - c.w / 2, c.y - c.h / 2, c.w, c.h);
    }
    ctx.globalAlpha = 1;
    for (const d of drifts) {
      const u = ((lifeT + d.off) / d.dur) % 1, from = -d.w / 2 - 40, to = VW + d.w / 2 + PUFF.off[0] + 40, x = mix(from, to, u) - d.w / 2, y = d.y - d.h / 2;
      ctx.globalAlpha = PUFF.shA; drawShadow(ctx, `drift${d.i}-shadow`, x + PUFF.off[0], y + PUFF.off[1], d.w, d.h);
      ctx.globalAlpha = 1; drawLit(ctx, `drift${d.i}`, x, y, d.w, d.h);
    }
  }

  // ---------- Rain on Metro after dark (its night look's light shower, rings where the drops land) ----------
  const RAIN = 78, drops = [], rings = [];
  let ringDebt = 0;
  const rainStreak = (() => {   // Sprites.rainStreak: 5x16, slanting down and a little left, brightest at its head
    const c = document.createElement("canvas"); c.width = 15; c.height = 48;
    const x = c.getContext("2d"); x.scale(3, 3); x.lineWidth = 0.75; x.lineCap = "round";
    const g = x.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, "rgba(220,232,255,0)"); g.addColorStop(1, "rgba(220,232,255,1)");
    x.strokeStyle = g; x.beginPath(); x.moveTo(4.3, 0.6); x.lineTo(0.9, 15.4); x.stroke();
    return c;
  })();
  const newDrop = (d, y) => Object.assign(d, { x: VW / 2 + VH * 0.12 + (Math.random() - 0.5) * VW * 1.25, y,
    v: 440 + (Math.random() - 0.5) * 100, s: 1 + (Math.random() - 0.5) * 0.5, a: 0.6 * (1 + (Math.random() - 0.5) * 0.8) });
  function stepRain(dt) {
    if (sceneId !== "metro" || nightAmt === 0 || reduceMotion) { drops.length = 0; rings.length = 0; return; }
    if (!drops.length) for (let k = 0; k < RAIN; k++) drops.push(newDrop({}, Math.random() * (VH + 40) - 20));
    const dx = -Math.sin(0.22), dy = Math.cos(0.22);
    for (const d of drops) {
      d.x += dx * d.v * dt; d.y += dy * d.v * dt;
      if (d.y > VH + 20) newDrop(d, -20 - Math.random() * 30);
    }
    for (const r of rings) r.age += dt;
    while (rings.length && rings[0].age > 0.55) rings.shift();
    for (ringDebt += VW * VH / 45000 * dt; ringDebt >= 1; ringDebt--) rings.push({ x: Math.random() * VW, y: Math.random() * VH, age: 0 });
  }
  function drawRain() {
    if (!drops.length) return;
    for (const r of rings) {   // Sprites.splash: a 10x5 ring that grows and fades
      const k = 0.3 + 1.2 * r.age;
      sctx.globalAlpha = 0.45 * (1 - 0.8 * r.age) * nightAmt;
      sctx.strokeStyle = "#DCE8FF"; sctx.lineWidth = 0.6 * k;
      sctx.beginPath(); sctx.ellipse(r.x, r.y, 4.2 * k, 1.7 * k, 0, 0, Math.PI * 2); sctx.stroke();
    }
    for (const d of drops) { sctx.globalAlpha = d.a * nightAmt; sctx.drawImage(rainStreak, d.x - 2.5 * d.s, d.y - 8 * d.s, 5 * d.s, 16 * d.s); }
    sctx.globalAlpha = 1;
  }

  const sctx = skyCv.getContext("2d");
  function drawSky() {   // above the night: passing birds and their shadows, butterflies, fireflies
    const L = skyCv.width / VW;
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, skyCv.width, skyCv.height);
    sctx.setTransform(L, 0, 0, L, 0, 0); sctx.imageSmoothingQuality = "high";
    const birdsA = 1 - sst(0.3, 0.55, nightAmt);   // no birds after dark: any still crossing fade out
    for (const fl of birdsA > 0 ? flocks : []) {
      const u = fl.t / fl.dur, x = mix(fl.x0, fl.x1, u), y = mix(fl.y0, fl.y1, u), s = fl.size;
      sctx.globalAlpha = birdsA;
      for (const [dx, dy, kind] of [[26, 34, "-shadow"], [0, 0, ""]]) {
        sctx.save(); sctx.translate(x + dx, y + dy); sctx.rotate(fl.angle);
        for (const b of fl.birds) {
          if (fl.flat) {
            const sheet = art[kind ? fl.shadow : fl.img], n = meta.lgull.frames; if (!sheet) continue;
            const k = Math.floor(b.start + fl.t * meta.lgull.fps) % b.loop, pose = k < b.beats * n ? k % n : 0, fw = sheet.naturalWidth / n;
            const e = 0.5 - 0.5 * Math.cos(Math.PI * fl.t / b.dp + b.dph);   // (eased there and back)
            sctx.drawImage(sheet, pose * fw, 0, fw, sheet.naturalHeight, b.x + b.dx * e - s / 2, b.y + b.dy * e - s / 2, s, s);
            continue;
          }
          const im = art[`${kind ? fl.shadow : fl.img}-${Math.floor((fl.t + b.off) / (b.flap / 2)) % 2}`];
          if (im) sctx.drawImage(im, b.x - s / 2, b.y - s / 2, s, s);
        }
        sctx.restore();
      }
    }
    sctx.globalAlpha = 1;
    const glow = 0.15 + nightAmt * 0.85;
    for (const b of bugs) {
      const im = art[b.img]; if (!im) continue;
      sctx.globalAlpha = Math.max(0, b.a0 - b.fade * b.age) * b.out * (b.kind === "f" ? glow : 1);
      if (b.kind === "b") {   // head along the way it's going, wings beating (a squash across, as the app does)
        const u = ((b.age + b.fo) / b.flap) % 2, k = u < 1 ? u : 2 - u, w = 1 - 0.65 * k * k * (3 - 2 * k);
        sctx.save(); sctx.translate(b.x, b.y); sctx.rotate(b.dir + Math.PI / 2); sctx.scale(w, 1); sctx.drawImage(im, -8, -7, 16, 14); sctx.restore();
      }
      else { const s = 16 * b.size; sctx.drawImage(im, b.x - s / 2, b.y - s / 2, s, s); }
    }
    sctx.globalAlpha = 1;    drawRain();
  }

  // Cloud Meadow's campfires: one spot in each part of the screen, lit wherever it's open meadow.
  const campfires = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 3; i++)
    campfires.push({ x: 230 + i * 505 + (hashF(i, j, 61) - 0.5) * 200, y: 250 + j * 420 + (hashF(i, j, 62) - 0.5) * 160, alpha: 0 });

  // ---------- The live layer: walkers, props, night glows ----------
  const lctx = lifeCv.getContext("2d");
  function drawLife(f, dt) {
    const L = lifeCv.width / VW;
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, lifeCv.width, lifeCv.height);
    lctx.setTransform(L, 0, 0, L, 0, 0); lctx.imageSmoothingQuality = "high";   // smooth downscaling of the 3x sprites
    const cells = cellsFor[sceneId] || [], k = Math.min(1, dt * 5);
    if (sceneId === "meadow") for (const c of campfires) {   // after dark, a few campfires out in the open
      c.alpha += ((sampleV(f, c.x, c.y) > 90 ? 1 : 0) - c.alpha) * k;
      const a = c.alpha * nightAmt;
      if (a < 0.01 || !art.campfire || !art["campfire-night"]) continue;
      lctx.globalAlpha = a; lctx.drawImage(art.campfire, c.x - 64, c.y - 80, 128, 128);
      lctx.globalCompositeOperation = "lighter"; lctx.drawImage(art["campfire-night"], c.x - 64, c.y - 80, 128, 128);
      lctx.globalCompositeOperation = "source-over"; lctx.globalAlpha = 1;
    }
    if (sceneId !== "lagoon") drawMoving(lctx, f);   // the walkers, then the clouds drifting high over everything
    let palmKey = "";
    for (const c of cells) {
      // A prop that won't be there once a move lands leaves right away; arriving ones wait for the ground.
      const here = propKind(c, sampleV(f, c.x, c.y)), kind = morph && here && !propKind(c, sampleV(cur, c.x, c.y)) ? null : here;
      if (kind !== c.shown && c.alpha < 0.03) c.shown = kind;
      c.alpha += ((kind && kind === c.shown ? 1 : 0) - c.alpha) * k;
      if (!c.shown || c.alpha < 0.01) continue;
      if (c.shown === "palm") {
        // A flat palm leaning out over the water (Lagoon2: 0–2 lean left, 3–5 right), 27–34 pt; after dark, the
        // moonlit grade over it.
        const k = c.kind % 3 + (sampleV(f, c.x + 40, c.y) - sampleV(f, c.x - 40, c.y) < 0 ? 0 : 3), z = mix(27, 34, c.b) / 26;
        if (!art[`fpalm${k}`]) continue;
        // (Day and night crossfade: the night palm has no daytime shadow, and nothing of the day one shows through.)
        lctx.globalAlpha = c.alpha * (1 - nightAmt); lctx.drawImage(art[`fpalm${k}`], c.x - 64 * z, c.y - 80 * z, 128 * z, 128 * z);
        const moon = nightAmt > 0.005 && moonlitArt(`fpalm${k}-moon`, LAGOON_MOON);
        if (moon) { lctx.globalAlpha = c.alpha * nightAmt; lctx.drawImage(moon, c.x - 64 * z, c.y - 80 * z, 128 * z, 128 * z); }
        palmKey += `${k},${c.x | 0},${c.y | 0},${z.toFixed(3)},${c.alpha.toFixed(2)};`;
        continue;
      }
      const name = c.shown === "roofUnit" ? `roofUnit${c.kind % 3}` : c.shown;
      const im = art[name]; if (!im) continue;
      lctx.globalAlpha = c.alpha;
      lctx.drawImage(im, c.x - 64, c.y - 80, 128, 128);
    }
    lctx.globalAlpha = 1;
    if (surf && palmKey !== coverKey) palmCover(palmKey);
    if (sceneId === "lagoon") drawMoving(lctx, f);
    if (sc.tint && nightAmt > 0) {     // the city's night tint over its rooftops, traffic and cloud shadows
      lctx.globalCompositeOperation = "source-atop"; lctx.fillStyle = `rgba(10,16,48,${0.62 * nightAmt})`;
      lctx.fillRect(0, 0, VW, VH); lctx.globalCompositeOperation = "source-over";
    }
  }

  // ---------- Switching scenes: the new one grows out from the icons over the old one ----------
  const maskCv = document.createElement("canvas"); maskCv.width = cols; maskCv.height = rows;
  const snapCv = document.createElement("canvas");
  let pendingScene = null, shownBg = null;
  async function setScene(id) {
    if (id === sceneId || !SCENES[id]) return;
    if (switching || !cur) { pendingScene = id; return; }   // (before the sprites are in: once they are)
    const s = SCENES[id];
    root.querySelectorAll("[data-scene]").forEach(b => b.classList.toggle("on", b.dataset.scene === id));
    switching = { loading: true };
    const [day, nightImg] = await Promise.all([s.bg && loadBg(s.bg, false), s.bg && loadBg(s.bg, true), loadSceneArt(id)]);
    if (s.bg && !day && !nightImg) {   // offline: stay here
      switching = null; pendingScene = null;
      root.querySelectorAll("[data-scene]").forEach(b => b.classList.toggle("on", b.dataset.scene === sceneId));
      return;
    }
    if (s.bg) ground.background(...(shownBg = [day, nightImg]));
    // Freeze what's on screen now (the moon tint included), then build the new scene underneath.
    snapCv.width = oldCv.width; snapCv.height = oldCv.height;
    const sx = snapCv.getContext("2d");
    sx.drawImage(groundEl, 0, 0, snapCv.width, snapCv.height);
    if (surf && !surfCv.hidden) sx.drawImage(surfCv, 0, 0, snapCv.width, snapCv.height);
    if (sc.moon && nightAmt > 0) {
      sx.globalCompositeOperation = "multiply"; sx.globalAlpha = sc.moon * nightAmt; sx.fillStyle = "#8597d0";
      sx.fillRect(0, 0, snapCv.width, snapCv.height); sx.globalCompositeOperation = "source-over"; sx.globalAlpha = 1;
    }
    sx.drawImage(shadeCv, 0, 0, snapCv.width, snapCv.height);
    sx.drawImage(lifeCv, 0, 0, snapCv.width, snapCv.height);
    sx.drawImage(puffCv, 0, 0, snapCv.width, snapCv.height);
    sx.drawImage(skyCv, 0, 0, snapCv.width, snapCv.height);
    morph = null;
    sceneId = id; sc = s;
    root.dataset.scene = id;
    root.style.setProperty("--moon", s.moon);
    cur = field(icons.map(rect));
    settlePuffs(cur);
    if (!cellsFor[id] && s.cell) cellsFor[id] = makeCells(s);
    for (const c of cellsFor[id] || []) { c.alpha = 0; c.shown = null; }
    initLife(cur);
    switching = { t0: performance.now(), dur: reduceMotion ? 1 : 1700, field: cur };
    oldCv.hidden = false;
    drawReveal();
    redrawAll = true;
    wake();
  }
  function drawReveal() {
    const t = Math.min(1, (performance.now() - switching.t0) / switching.dur);
    const R = -30 + 1500 * Math.pow(ease(t), 1.3);       // the front spreads out from the icons
    const m = maskCv.getContext("2d"), img = m.createImageData(cols, rows), f = switching.field, d = img.data;
    for (let i = 0; i < N; i++) d[i * 4 + 3] = 255 * (1 - sst(R - 70, R, f[i]));
    m.putImageData(img, 0, 0);
    const o = oldCv.getContext("2d"), sx = oldCv.width / VW;
    o.globalCompositeOperation = "source-over"; o.clearRect(0, 0, oldCv.width, oldCv.height);
    o.drawImage(snapCv, 0, 0);
    o.globalCompositeOperation = "destination-out"; o.imageSmoothingEnabled = true;
    o.drawImage(maskCv, -0.5 * STEP * sx, -0.5 * STEP * sx, cols * STEP * sx, rows * STEP * sx);
    o.globalCompositeOperation = "source-over";
    if (t >= 1) {
      switching = null; oldCv.hidden = true;
      if (pendingScene) { const p = pendingScene; pendingScene = null; setScene(p); }
    }
  }

  // ---------- Loop (sleeps when off-screen or the tab is hidden) ----------
  let visible = true, running = false, last = 0, busyAt = 0, redrawAll = false;
  function frame(now) {
    running = false;
    if (!visible || document.hidden || !cur) return;   // (nothing to draw until the sprites and the first field are in)
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    let groundDirty = redrawAll, rp = NORIPS;
    if (morph && morph.pending) prepareMorph();
    let [f, arcsF] = groundNow(now);
    if (morph && morph.legs.length) {
      const ts = morph.legs.map(l => progress(l, now));
      if (sc.tiles) {   // a ripple runs out through the arcs from each place that changed, settling as its move ends
        rips.fill(0); let n = 0;
        morph.legs.forEach((l, k) => { if (ts[k] < 1) for (const [x, y] of l.origins) if (n < 8) rips.set([x, y, ts[k], 1], 4 * n++); });
        rp = rips;
      }
      stepPuffs(now);
      groundDirty = true;
      if (!morph.pending && ts.every(t => t >= 1)) { morph = null; settlePuffs(cur); settleLife(cur); }
    }
    const goal = night ? 1 : 0, was = nightAmt;
    nightAmt += Math.sign(goal - nightAmt) * Math.min(Math.abs(goal - nightAmt), dt / 1.6);
    root.style.setProperty("--night", nightAmt.toFixed(3));
    if (nightAmt !== was) groundDirty = true;
    if (groundDirty) {
      ground.draw(f, nightAmt, sc.mode, groundDirty && sc.tiles ? arcsF : null, rp); drawPuffs(); redrawAll = false;
      if (!groundShown) { groundShown = true; (groundEl || groundCv).style.visibility = ""; }
    }
    if (surf) {                                       // the surf rolls on at 30 fps, only on Lagoon
      const on = sceneId === "lagoon";
      if (surfCv.hidden === on) surfCv.hidden = !on;
      if (on) {
        if (!locked && !reduceMotion) surfT += dt;
        if (groundDirty) { surf.field(f); surfAt = -1; }
        if (surfAt < 0 || surfT - surfAt >= 1 / 30) { surf.draw(surfT, nightAmt); surfAt = surfT; }
      }
    }
    const live = locked ? 0 : dt;                     // the lock screen is a still snapshot
    stepLife(f, reduceMotion ? 0 : live);
    drawLife(f, live);
    stepRain(live);
    drawSky();
    if (switching && !switching.loading) drawReveal();
    if (morph || switching || nightAmt !== goal || groundDirty) busyAt = now;
    if (locked && busyAt !== now) return;             // nothing moves until it's unlocked
    if (reduceMotion && now - busyAt > 3000) return;  // or with Reduce Motion, once a change has settled
    wake();
  }
  function wake() { if (!running) { running = true; requestAnimationFrame(frame); } }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = 0; wake(); } }).observe(stage);
  document.addEventListener("visibilitychange", () => { last = 0; wake(); });

  // ---------- Pointer: drag icons (one or a selection), or drag across the desktop to select ----------
  const toPts = (e, b) => [(e.clientX - b.left) / b.width * VW, (e.clientY - b.top) / b.height * VH];
  // Double-clicking an icon (which would open it on a real Mac) gets a little reminder instead: Iconscape
  // only ever knows where icons sit.
  const peek = document.createElement("div");
  peek.className = "demo-peek"; peek.setAttribute("role", "status");
  peek.textContent = "Iconscape never looks inside 🔒";
  iconLayer.appendChild(peek);
  let peekTimer = 0;
  function showPeek(ic) {
    const x = OX + ic.col * GX, y = OY + ic.row * GY, right = x < VW * 0.3;
    peek.classList.toggle("right", right);
    peek.style.left = ((right ? x + IW : x) / VW * 100) + "%";
    peek.style.top = ((y + IH * 0.36) / VH * 100) + "%";
    peek.classList.remove("on"); void peek.offsetWidth; peek.classList.add("on");
    clearTimeout(peekTimer); peekTimer = setTimeout(hidePeek, 2400);
  }
  const hidePeek = () => peek.classList.remove("on");
  function bindIcon(ic) {
    ic.el.addEventListener("dblclick", () => showPeek(ic));
    ic.el.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      e.stopPropagation();
      hidePeek();
      if (e.shiftKey || e.metaKey || e.ctrlKey) { ic.sel = !ic.sel; select(icons.filter(x => x.sel)); return; }
      if (!ic.sel) select([ic]);
      const group = selected();
      ic.el.setPointerCapture(e.pointerId);
      const b = stage.getBoundingClientRect(), [sx, sy] = toPts(e, b);
      const origin = group.map(g => [g, ...holdStill(g)]), trail = [];
      let moved = false;
      group.forEach(g => g.el.classList.add("dragging"));
      let binning = false;
      const mv = ev => {
        const [x, y] = toPts(ev, b), dx = x - sx, dy = y - sy;
        if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
        trail.push([ev.timeStamp, x, y]); while (trail.length > 2 && ev.timeStamp - trail[0][0] > 100) trail.shift();
        binning = moved && overTrash(ev.clientX, ev.clientY);
        trashEl.classList.toggle("hot", binning);
        for (const [g, ox, oy] of origin) {
          g.el.classList.toggle("trashing", binning);
          const nx = Math.max(-IW / 2, Math.min(VW - IW / 2, ox + dx));
          let ny = Math.max(0, Math.min(VH - IH / 2, oy + dy));
          if (!binning && overDock(nx, ny)) ny = DOCK.y - IH;   // slide along the top of the dock instead of under it
          placeEl(g, nx, ny);
        }
      };
      const up = ev => {
        ic.el.removeEventListener("pointermove", mv); ic.el.removeEventListener("pointerup", up); ic.el.removeEventListener("pointercancel", up);
        group.forEach(g => g.el.classList.remove("dragging"));
        trashEl.classList.remove("hot");
        // Release speed over the last 0.1 s (none if the pointer had come to rest), handed to the spring
        const a = trail[0], z = trail[trail.length - 1], dt = a && (z[0] - a[0]) / 1000;
        let vel = [0, 0];
        if (dt > 0.008 && ev.timeStamp - z[0] < 60) { vel = [(z[1] - a[1]) / dt, (z[2] - a[2]) / dt]; const k = Math.min(1, 4000 / Math.hypot(...vel)); vel = vel.map(u => u * k); }
        if (binning && ev.type === "pointerup") { trashIcons(group, vel); return; }
        group.forEach(g => g.el.classList.remove("trashing"));
        const [x, y] = toPts(ev, b), dx = x - sx, dy = y - sy;
        // A cancelled drag (the browser took the gesture, a call came in) puts the icons back where they were
        if (!moved || ev.type === "pointercancel") { for (const [g] of origin) glideTo(g, OX + g.col * GX, OY + g.row * GY); if (!moved && group.length > 1) select([ic]); return; }
        const wants = origin.map(([g, ox, oy]) => [g, Math.max(0, Math.min(maxCol, Math.round((ox + dx - OX) / GX))), Math.max(0, Math.min(maxRow, Math.round((oy + dy - OY) / GY)))]);
        wants.sort((p, q) => (p[0] === ic ? -1 : q[0] === ic ? 1 : 0));   // the icon under the pointer gets its spot first
        moveIcons(wants, vel);
      };
      ic.el.addEventListener("pointermove", mv); ic.el.addEventListener("pointerup", up); ic.el.addEventListener("pointercancel", up);
    });
    ic.el.addEventListener("keydown", e => {
      if (e.key === "Backspace" && e.metaKey) { e.preventDefault(); trashIcons(ic.sel ? selected() : [ic]); return; }
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      const group = ic.sel ? selected() : [ic];
      if (group.some(g => g.col + d[0] < 0 || g.col + d[0] > maxCol || g.row + d[1] < 0 || g.row + d[1] > maxRow || underDock(g.col + d[0], g.row + d[1]))) return;
      // Move the leading icons first, so a row of selected icons slides along instead of swapping.
      group.sort((p, q) => (q.col - p.col) * d[0] + (q.row - p.row) * d[1]);
      moveIcons(group.map(g => [g, g.col + d[0], g.row + d[1]]), null);
    });
  }
  const marquee = document.createElement("div"); marquee.className = "demo-marquee"; marquee.hidden = true; stage.appendChild(marquee);
  stage.addEventListener("pointerdown", e => {
    if (e.button !== 0 || locked || e.target.closest(".dicon, .demo-panel, .demo-dock")) return;
    const b = stage.getBoundingClientRect(), [sx, sy] = toPts(e, b);
    const additive = e.shiftKey || e.metaKey || e.ctrlKey, base = additive ? selected() : [];
    stage.setPointerCapture(e.pointerId);
    let moved = false;
    const mv = ev => {
      const [x, y] = toPts(ev, b);
      if (Math.abs(x - sx) + Math.abs(y - sy) > 4) moved = true;
      if (!moved) return;
      const x0 = Math.min(sx, x), x1 = Math.max(sx, x), y0 = Math.min(sy, y), y1 = Math.max(sy, y);
      marquee.hidden = false;
      Object.assign(marquee.style, { left: x0 / VW * 100 + "%", top: y0 / VH * 100 + "%", width: (x1 - x0) / VW * 100 + "%", height: (y1 - y0) / VH * 100 + "%" });
      // Like Finder: an icon is picked up when the box touches its picture or its name.
      const hit = icons.filter(ic => { const r = rect(ic); return r.x + 14 < x1 && r.x + IW - 14 > x0 && r.y + 4 < y1 && r.y + IH - 8 > y0; });
      select([...new Set([...base, ...hit])]);
    };
    const up = () => {
      stage.removeEventListener("pointermove", mv); stage.removeEventListener("pointerup", up); stage.removeEventListener("pointercancel", up);
      marquee.hidden = true;
      if (!moved && !additive) select([]);
      else if (moved) hideHint();
    };
    stage.addEventListener("pointermove", mv); stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
  });

  // ---------- Menu-bar panel ----------
  const panel = root.querySelector(".demo-panel"), menuBtn = root.querySelector(".demo-menu-btn");
  const setPanel = open => { panel.hidden = !open; menuBtn.setAttribute("aria-expanded", open); if (open) { menuSeen = true; menuHint.classList.add("gone"); } };
  menuBtn.addEventListener("click", () => setPanel(panel.hidden));
  const dockApp = root.querySelector(".dk-app");
  dockApp.addEventListener("click", () => setPanel(panel.hidden));   // the app's Dock icon opens the same menu
  document.addEventListener("pointerdown", e => { if (!panel.hidden && !panel.contains(e.target) && !menuBtn.contains(e.target) && !dockApp.contains(e.target)) setPanel(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { setPanel(false); menuBtn.focus(); } });
  // Like a real menu, picking anything closes it (after the item's own handler has run).
  panel.addEventListener("click", e => {
    if (!e.target.closest("button")) return;
    const kb = e.detail === 0;   // keyboard activation: hand focus back to the menu-bar icon
    setPanel(false);
    if (kb) menuBtn.focus();
  });
  root.querySelectorAll("[data-scene]").forEach(b => b.addEventListener("click", () => setScene(b.dataset.scene)));
  root.querySelectorAll("[data-light]").forEach(b => b.addEventListener("click", () => {
    night = b.dataset.light === "night"; lightPicked = true;
    showLight();
    wake();
  }));
  root.querySelector("[data-act=add]").addEventListener("click", () => {
    const next = DOCS[icons.length % DOCS.length];
    const blocked = new Set(icons.map(ic => ic.col + "," + ic.row));
    const spot = nearestFree(Math.floor(Math.random() * (maxCol + 1)), Math.floor(Math.random() * (maxRow + 1)), blocked);
    if (!spot) return;
    const keptR = icons.map(rect);
    const ic = makeIcon(next[0], next[1], spot[0], spot[1]);
    icons.push(ic);
    ic.el.classList.add("arriving");
    startMorph(keptR, [], [rect(ic)]);
    hideHint();
  });
  root.querySelector("[data-act=tidy]").addEventListener("click", () => {
    const order = [...icons].sort((a, b) => a.col - b.col || a.row - b.row);
    moveIcons(order.map((ic, i) => [ic, Math.floor(i / (maxRow + 1)), i % (maxRow + 1)]));
  });

  const hint = root.querySelector(".demo-hint");
  // Level with the first row's icons (glyph center: 4% margin + half of a 66%-wide glyph), so its arrow points at one;
  // a pill that wraps on a phone starts no higher than the row itself, clear of the menu bar.
  if (hint && !nf) hint.style.top = `max(${(OY / VH * 100).toFixed(3)}%, calc(${((OY + IW * 0.37) / VH * 100).toFixed(3)}% - ${hint.offsetHeight / 2}px))`;
  function hideHint() { if (hint) hint.classList.add("gone"); }
  // After the first move, point at the menu-bar icon: scenes and night live there.
  const menuHint = root.querySelector(".menu-hint");
  let moves = 0, menuSeen = false;
  function placeMenuHint() {
    const s = stage.getBoundingClientRect(), b = menuBtn.getBoundingClientRect();
    menuHint.style.right = Math.max(6, s.right - (b.left + b.width / 2) - 17) + "px";
    menuHint.style.top = (root.querySelector(".demo-bar").getBoundingClientRect().bottom - s.top + 8) + "px";
  }
  function showMenuHint() {
    if (menuSeen || locked) return;
    placeMenuHint();
    menuHint.classList.remove("gone");
  }
  addEventListener("resize", () => { if (!menuHint.classList.contains("gone")) placeMenuHint(); });

  const clock = root.querySelector(".demo-clock"), lkClock = root.querySelector(".lk-clock"), lkDate = root.querySelector(".lk-date");
  // The lock screen clock changes like the Mac's: only the digits that change move. The old one melts away in
  // place, the new one rises into its slot and comes into focus. Ticks land on the minute.
  const setClock = (lkClock, t) => {
    if (!lkClock) return;
    const chars = [...t], slots = [...lkClock.children];
    if (slots.length !== chars.length) {
      lkClock.replaceChildren(...chars.map(ch => { const s = document.createElement("span"), g = document.createElement("i"); g.textContent = ch; s.append(g); return s; }));
      return;
    }
    const blur = parseFloat(getComputedStyle(lkClock).fontSize) * .12 + "px";
    chars.forEach((ch, i) => {
      const old = slots[i].lastElementChild;
      if (old.textContent === ch) return;
      const g = document.createElement("i"); g.textContent = ch; slots[i].append(g);
      if (reduceMotion || document.hidden) { old.remove(); return; }
      old.classList.add("out");
      old.animate([{ opacity: 1, filter: "blur(0)" }, { opacity: 0, filter: `blur(${blur})` }], { duration: 420, easing: "cubic-bezier(.2,0,0,1)", fill: "forwards" }).onfinish = () => old.remove();
      g.animate([{ opacity: 0, transform: "translateY(.3em) scale(.82)", filter: `blur(${blur})` }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 800, easing: "cubic-bezier(.22,1,.36,1)" });
    });
  };
  const tick = () => {
    const now = new Date(), t = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    if (clock) clock.textContent = t;
    const date = now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
    // the demo's lock screen, and the lock-screen card further down the page
    for (const c of [lkClock, ...document.querySelectorAll(".lockmock .lk-clock")]) setClock(c, t.replace(/\s*[ap]\.?m\.?$/i, ""));
    for (const d of [lkDate, ...document.querySelectorAll(".lockmock .lk-date")]) if (d) d.textContent = date;
    setTimeout(tick, 60000 - now.getSeconds() * 1000 - now.getMilliseconds() + 30);
  };
  tick();
  // The Mac tints its lock screen clock with the wallpaper's own color, so it reads as part of the picture.
  const tintLock = () => requestAnimationFrame(() => requestAnimationFrame(() => {
    const src = root.querySelector(".demo-ground"); if (!src?.width) return;
    const c = document.createElement("canvas"); c.width = c.height = 8;
    const x = c.getContext("2d", { willReadFrequently: true });
    try { x.drawImage(src, src.width * .3, 0, src.width * .4, src.height * .35, 0, 0, 8, 8); } catch { return; }
    const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4; r /= n * 255; g /= n * 255; b /= n * 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dl = mx - mn;
    let h = 0; if (dl) h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4;
    root.querySelector(".demo-lock")?.style.setProperty("--lk-tint", `hsl(${Math.round(h * 60 + 360) % 360} ${dl ? 90 : 0}% 88%)`);
  }));

  if (root.classList.contains("locked")) { tintLock(); setTimeout(tintLock, 1500); }

  // ---------- Lock screen ----------
  // Like the app with "Grow islands after unlocking" on, locking clears the islands from the scene, and they grow back
  // in around the icons once it unlocks.
  let islandsAway = false;   // cleared by relocking (the page opens on the lock screen with its islands, for the first look)
  function clearIslands() {
    islandsAway = true; morph = null; cur = field([]); settlePuffs(cur); retireLife(cur); settleLife(cur); redrawAll = true;
    // The lock screen is a still, so nothing fades there: whatever stood on the islands goes with them at once.
    for (const c of cellsFor[sceneId] || []) if (!propKind(c, sampleV(cur, c.x, c.y))) { c.alpha = 0; c.shown = null; }
    for (const w of paths) if (!w.target) w.alpha = 0;
    for (const c of campfires) if (sampleV(cur, c.x, c.y) <= 90) c.alpha = 0;
  }
  // The demo opens on the Mac's lock screen. Iconscape can set a still snapshot of the scene as the wallpaper,
  // so the lock screen shows the scene, frozen and without icons, at the same time of day. Unlocking grows the
  // window to full size, brings back the icons and the menu bar, wakes the scene, and the app's icon settles
  // into its place in the menu bar. Scrolling down onto the demo unlocks it too: the page glides it to the
  // middle of the window and holds it there while it unlocks, so one big flick doesn't carry right past it.
  let locked = root.classList.contains("locked"), lockedByHand = false;
  const lockEl = root.querySelector(".demo-lock"), lkUser = root.querySelector(".lk-user");
  const lkIcon = root.querySelector(".lk-avatar img"), barIcon = menuBtn.querySelector(".mb-glyph");
  iconLayer.inert = locked; lockEl.inert = !locked;
  const within = el => { const r = el.getBoundingClientRect(), o = root.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.width]; };
  function unlock() {
    if (!locked) return;
    locked = false; last = 0; wake();
    iconLayer.inert = false;
    lockEl.inert = true;
    removeEventListener("scroll", onScroll);
    if (!holding) setTimeout(stopHolding, 0);
    root.classList.remove("locked");
    setTimeout(() => { if (!locked && islandsAway) { islandsAway = false; startMorph([], [], icons.map(rect), true); } }, reduceMotion ? 0 : 700);   // once the window has mostly grown
    if (reduceMotion) return;
    // The icon flies from the lock screen into the menu bar while the window grows, following both live.
    const ghost = lkIcon.cloneNode(); ghost.className = "lk-ghost"; root.appendChild(ghost);
    root.classList.add("flying");
    const t0 = performance.now() + 250, dur = 950;
    const step = now => {
      const p = Math.max(0, Math.min(1, (now - t0) / dur)), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      // It lands on the menu bar's mountains: it shrinks to their height, centered on them, and over the last
      // stretch fades out as the mountains fade in, so the app turns into its menu bar icon.
      const [ax, ay, aw] = within(lkIcon), [gx, gy, gw] = within(barIcon), gh = barIcon.getBoundingClientRect().height;
      const bw = 15, bx = gx + gw / 2 - bw / 2, by = gy + gh / 2 - bw / 2;
      const arc = Math.sin(Math.PI * e) * aw * 0.6;      // a gentle lift on the way, rather than a straight line
      const swap = Math.max(0, Math.min(1, (p - .72) / .28));
      ghost.style.width = ghost.style.height = (aw + (bw - aw) * e) + "px";
      ghost.style.transform = `translate(${ax + (bx - ax) * e}px, ${ay + (by - ay) * e - arc}px)`;
      ghost.style.opacity = 1 - swap; barIcon.style.opacity = swap;
      if (p < 1) requestAnimationFrame(step);
      else { ghost.remove(); barIcon.style.opacity = ""; root.classList.remove("flying"); popMenu(); }
    };
    requestAnimationFrame(step);
  }
  // The first time the menu bar appears, the app's menu slides open by itself, so it's clear the menu bar is real
  // and clickable. It stays open until a click elsewhere closes it, like a real menu.
  let popped = nf;
  function popMenu() {
    if (popped || reduceMotion || locked || !panel.hidden) return;
    popped = true;
    setPanel(true);
    panel.classList.add("intro");
    panel.addEventListener("animationend", () => panel.classList.remove("intro"), { once: true });
  }
  if (!locked) new IntersectionObserver((es, o) => { if (es[0].intersectionRatio > .6) { o.disconnect(); setTimeout(popMenu, 700); } }, { threshold: .6 }).observe(root);
  function lock() {
    setPanel(false); select([]); hidePeek();
    locked = true; lockedByHand = true;
    iconLayer.inert = true; lockEl.inert = false;
    root.classList.add("locked");
    clearIslands();
    wake();
    tintLock();
  }
  // Clicking the lock screen centres the demo as it opens, as scrolling onto it does.
  lockEl.addEventListener("click", () => { if (locked && !reduceMotion && !touch) holdOnDemo(); unlock(); });
  root.querySelector("[data-act=lock]").addEventListener("click", lock);
  root.querySelector("button.demo-apple")?.addEventListener("click", lock);   // the Apple menu locks the screen, as on a Mac
  // While it holds, the tail of the scroll that got here (trackpad momentum, a held-down key) is soaked up, but a new
  // push on the wheel or a fresh key press hands the page straight back. The wheel listener is in place (not passive)
  // from the start, because a gesture already under way can only be stopped if it was there when it began.
  // Phones never hold: their scrolling stays the reader's.
  const touch = matchMedia("(pointer: coarse)").matches;
  let holding = false, lastY = scrollY, lastPush = Infinity;
  const hush = { passive: false }, scrollKeys = new Set(["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"]);
  const soak = e => {
    if (!holding) return;
    const d = Math.abs(e.deltaY);
    if (d > lastPush * 2 + 8) { stopHolding(); return; }
    lastPush = d; if (e.cancelable) e.preventDefault();
  };
  const soakKeys = e => { if (holding && scrollKeys.has(e.key)) { if (e.repeat) e.preventDefault(); else stopHolding(); } };
  function stopHolding() {
    holding = false;
    removeEventListener("wheel", soak, hush); removeEventListener("keydown", soakKeys);
  }
  function holdOnDemo() {
    const wrap = root.parentElement, cs = getComputedStyle(wrap), nav = document.querySelector(".nav");
    const w = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h = w * VH / VW;
    const navH = nav ? nav.offsetHeight : 0, want = navH + Math.max(12, (innerHeight - navH - h) / 2);
    const from = scrollY, to = from + wrap.getBoundingClientRect().top + parseFloat(cs.paddingTop) - want, t0 = performance.now();
    holding = true; lastPush = Infinity;
    const step = now => {
      if (!holding) return;
      const p = Math.min(1, (now - t0) / 750), e = 1 - Math.pow(1 - p, 3);
      scrollTo({ top: from + (to - from) * e, behavior: "instant" });
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(stopHolding, 1400);
  }
  const onScroll = () => {
    const down = scrollY > lastY; lastY = scrollY;
    if (!locked || lockedByHand || !down || root.getBoundingClientRect().top > innerHeight * 0.6) return;
    if (!reduceMotion && !touch && !("resume" in document.documentElement.dataset)) holdOnDemo();   // not while the page glides past it (a section link, a refresh)
    unlock();
  };
  if (locked) {
    addEventListener("scroll", onScroll, { passive: true });
    if (!reduceMotion && !touch) { addEventListener("wheel", soak, hush); addEventListener("keydown", soakKeys); }
  }

  // ---------- Start ----------
  let lagoonMaps = null;
  // Safari can throw the drawing away while the tab is in the background: set it up again.
  for (const cv of [groundCv, surfCv]) cv.addEventListener("webglcontextlost", e => e.preventDefault());
  groundCv.addEventListener("webglcontextrestored", async () => {
    Object.assign(ground, gpuGround(groundCv));
    if (lagoonMaps) ground.lagoonArt(...await lagoonMaps);
    if (shownBg) ground.background(...shownBg);
    if (cur) { sizeCanvases(); redrawAll = true; last = 0; wake(); }
  });
  surfCv.addEventListener("webglcontextrestored", () => {
    if (!surf) return;
    Object.assign(surf, gpuSurf(surfCv));
    if (cur) { sizeCanvases(); if (coverCv) surf.cover(coverCv); redrawAll = true; last = 0; wake(); }
  });
  fetch("/sprites/sprites.json" + ART).then(r => r.json()).then(m => {
    meta = m;
    lagoonMaps = Promise.all([loadImg("/sprites/reef.webp" + ART), ground.gpu ? loadImg("/sprites/caustics.png" + ART) : null]).then(maps => { ground.lagoonArt(...maps); return maps; });
    return Promise.all([loadArt(), loadSceneArt("lagoon"), lagoonMaps]);
  }).then(() => {
    sizeCanvases();
    icons = nf ? ["4", "0", "4"].map((d, i) => makeIcon(d, "digit", 5 + i, 3)) : START.map(([c, r], i) => makeIcon(DOCS[i][0], DOCS[i][1], c, r));
    cur = field(icons.map(rect));
    settlePuffs(cur);
    cellsFor.lagoon = makeCells(SCENES.lagoon);
    initLife(cur);
    // On the lock screen the scene is a still, so settle the boats and swimmers into place first.
    if (locked) for (let k = 0; k < 40; k++) stepLife(cur, 0.1);
    root.dataset.scene = sceneId; root.style.setProperty("--moon", sc.moon);
    redrawAll = true;
    root.classList.add("ready");
    wake();
    // Fetch the other free scenes' backgrounds once the page has settled, so switching is instant.
    if (pendingScene) { const p = pendingScene; pendingScene = null; setScene(p); }
    if (ground.gpu && !nf) setTimeout(() => { loadBg("meadow", false); loadBg("metro", false); loadSceneArt("meadow"); loadSceneArt("metro"); }, 2500);
  }).catch(() => { root.classList.add("still"); });   // (the pictures didn't come: a still of Lagoon)
  let rz;
  addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (!cur) return; sizeCanvases(); redrawAll = true; wake(); }, 200); });   // (start sizes them itself)
})();
