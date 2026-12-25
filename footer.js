// The footer: the name standing in the sea like a row of monuments, seen from the water at sunset. Sand and surf
// ring each letter's base, Lagoon's kayaks paddle past and a turtle and a ray come up now and then, and as the page
// runs out the sun goes down: dusk, then a moonlit sea where the kayaks have gone home, the plankton lights up the
// surf along every beach and jellyfish glow under the water, under the stars. One 2D canvas, drawn only in view.
(() => {
  const host = document.getElementById("horizon");
  if (!host) return;
  const cv = host.querySelector("canvas"), ctx = cv.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WORD = "iconscape", FONT = '"Iconscape Rounded", ui-rounded, "SF Pro Rounded", sans-serif';

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));
  const rgb = (c, al = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${al})`;
  // Golden hour → dusk → night, picked by n in 0…1
  const tri = (n, a, b, c) => n < .5 ? mix(a, b, n * 2) : mix(b, c, (n - .5) * 2);
  const hash = (i, s = 0) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 1, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2f); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

  const SKY = [   // top, middle, low, horizon
    [[58, 95, 160], [132, 150, 200], [240, 172, 142], [255, 208, 146]],
    [[34, 42, 98], [92, 70, 138], [212, 108, 122], [248, 150, 112]],
    [[6, 10, 32], [11, 21, 56], [20, 34, 80], [36, 54, 100]]];
  const SEA = [   // horizon, middle, front
    [[238, 172, 134], [72, 110, 162], [24, 52, 98]],
    [[196, 110, 122], [52, 64, 120], [16, 28, 66]],
    [[34, 50, 94], [12, 24, 56], [4, 9, 26]]];

  let W = 0, H = 0, dpr = 1, hy = 0, by = 0, fs = 0, letters = [], top = 0;
  let day = null, dark = null, lit = null, litAt = -1;
  let night = 0, goal = 0, t = 0, step = 0, last = 0, running = false, visible = false, ready = false;
  let stars = [], clouds = [], boats = [], sea = [], jellies = [];

  const layer = () => { const c = document.createElement("canvas"); c.width = W * dpr; c.height = H * dpr; const x = c.getContext("2d"); x.scale(dpr, dpr); return [c, x]; };

  function layout() {
    W = host.clientWidth; H = host.clientHeight; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const phone = W < 600;
    hy = H * (phone ? .6 : .62); by = H * (phone ? .7 : .73);
    // The word fills most of the width (nearly all of it on a phone), and stays clear of the links above.
    ctx.font = `900 100px ${FONT}`;
    const gap = .07, w100 = [...WORD].reduce((s, ch) => s + ctx.measureText(ch).width + gap * 100, -gap * 100);
    fs = Math.min(W * (phone ? .92 : .82) / w100 * 100, (by - H * (phone ? .3 : .22)) / .78);
    ctx.font = `900 ${fs}px ${FONT}`;
    let x = (W - w100 * fs / 100) / 2;
    letters = [...WORD].map(ch => {
      const m = ctx.measureText(ch), l = { ch, x, w: m.width, top: by - m.actualBoundingBoxAscent };
      x += m.width + gap * fs; return l;
    });
    top = Math.min(...letters.map(l => l.top));
    day = paintLetters(false); dark = paintLetters(true); lit = layer()[0]; litAt = -1;
    seed();
  }

  // The letters and their beaches, lit from behind by the low sun (or by the moon), painted once per size.
  function paintLetters(moon) {
    const [c, x] = layer();
    const face = moon ? [[92, 104, 152], [46, 54, 94]] : [[214, 138, 112], [142, 80, 84]];
    const rim = moon ? [178, 192, 236] : [255, 216, 162], side = moon ? [28, 34, 68] : [104, 56, 72];
    const d = Math.max(2, fs * .045), r = Math.max(1, fs * .018);
    x.save(); x.beginPath(); x.rect(0, 0, W, by + 1); x.clip();
    x.font = `900 ${fs}px ${FONT}`; x.textBaseline = "alphabetic";
    for (const l of letters) {
      x.fillStyle = rgb(side);
      for (let k = d; k > 0; k -= .75) x.fillText(l.ch, l.x + k * .7, by - k * .25);
      x.fillStyle = rgb(rim); x.fillText(l.ch, l.x - r * .4, by - r);
      const g = x.createLinearGradient(0, l.top, 0, by);
      g.addColorStop(0, rgb(face[0])); g.addColorStop(1, rgb(face[1]));
      x.fillStyle = g; x.fillText(l.ch, l.x, by);
    }
    // Sandstone layers and a wet, darker foot where the sea reaches
    x.globalCompositeOperation = "source-atop";
    for (let y = top, i = 0; y < by; y += fs * .055, i++) { x.fillStyle = `rgba(${moon ? "10,14,40" : "90,40,40"},${.015 + hash(i, 3) * .035})`; x.fillRect(0, y, W, fs * (.008 + hash(i, 4) * .014)); }
    const wet = x.createLinearGradient(0, by - fs * .12, 0, by);
    wet.addColorStop(0, "rgba(20,30,50,0)"); wet.addColorStop(1, "rgba(20,30,50,.45)");
    x.fillStyle = wet; x.fillRect(0, by - fs * .12, W, fs * .12);
    x.restore();
    // A low beach around each letter's base, bumpy on top, darker where it's wet
    const sand = moon ? [[80, 74, 90], [50, 48, 68]] : [[244, 196, 138], [198, 136, 96]];
    for (const [i, l] of letters.entries()) {
      const x0 = l.x - fs * .12, x1 = l.x + l.w + fs * .14, hs = fs * (.075 + hash(i, 7) * .035);
      x.beginPath(); x.moveTo(x0, by + 2);
      for (let k = 0; k <= 24; k++) {
        const u = k / 24, bump = Math.sin(u * Math.PI) ** .6 * (1 + (hash(i * 31 + k, 9) - .5) * .25);
        x.lineTo(lerp(x0, x1, u), by + 2 - hs * bump);
      }
      x.closePath();
      const g = x.createLinearGradient(0, by - hs, 0, by + 2);
      g.addColorStop(0, rgb(sand[0])); g.addColorStop(.6, rgb(sand[1])); g.addColorStop(.68, rgb(mix(sand[1], [60, 50, 60], .45))); g.addColorStop(1, rgb(mix(sand[1], [40, 40, 60], .6)));
      x.fillStyle = g; x.fill();
    }
    return c;
  }

  // A soft cloud, lit from below: painted once per light (golden, dusk, night) and blurred with a shadow.
  function paintCloud(c, n) {
    const w = c.w * 1.4, h = c.w * .5, b = Math.max(4, c.w * .05), cv2 = document.createElement("canvas");
    cv2.width = (w + b * 4) * dpr; cv2.height = (h + b * 4) * dpr;
    const x = cv2.getContext("2d"); x.scale(dpr, dpr);
    const lo = tri(n, [255, 192, 168], [196, 118, 146], [44, 54, 96]), hi = tri(n, [198, 150, 186], [104, 76, 134], [22, 30, 62]);
    const off = 10000;
    for (let k = 0; k < 9; k++) {
      const u = k / 8, r = c.w * (.1 + hash(c.k * 9 + k, 61) * .09) * Math.sin(.25 + u * 2.6) ** .5;
      const px = b * 2 + w * (.12 + u * .76), py = b * 2 + h * .62 - r * .55;
      // Drawn off the canvas so only its blurred shadow lands here (one flat colour; the light goes on after)
      x.shadowBlur = b * dpr; x.shadowOffsetX = off * dpr; x.shadowColor = rgb(hi, .8); x.fillStyle = "#000";
      x.beginPath(); x.ellipse(px - off, py, r * 1.35, r * .72, 0, 0, 7); x.fill();
    }
    x.shadowColor = "transparent"; x.globalCompositeOperation = "source-atop";
    const g = x.createLinearGradient(0, b * 2, 0, b * 2 + h);
    g.addColorStop(0, rgb(hi, 0)); g.addColorStop(.55, rgb(lo, .35)); g.addColorStop(1, rgb(lo, .95));
    x.fillStyle = g; x.fillRect(0, 0, w + b * 4, h + b * 4);
    return cv2;
  }

  function seed() {
    const R = (i, s) => hash(i, s);
    stars = Array.from({ length: Math.round(W * hy / 5000) }, (_, i) => ({ x: R(i, 1) * W, y: R(i, 2) ** 1.4 * hy * .92, s: R(i, 3) < .12 ? 1.6 : 1, p: R(i, 4) * 6 }));
    clouds = Array.from({ length: 4 }, (_, i) => { const c = { x: R(i, 11) * W, y: H * (.14 + R(i, 12) * .24), w: W * (.14 + R(i, 13) * .12), v: 3 + R(i, 14) * 4, k: i }; c.img = [0, .5, 1].map(n => paintCloud(c, n)); return c; });
    const lane = k => lerp(by + (H - by) * .2, H - (H - by) * .12, k);
    // Lagoon's cast (LagoonLife.swift), seen from the side: two flat kayaks in the app's colors (home by dark),
    // a turtle coming up for air and a ray's wingtips breaking the surface now and then.
    const hx = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
    boats = [{ k: .25, v: 11, hull: 0xF2D022, top: 0xD04030, skin: 0xF0C8A0, hair: 0x302020 },
             { k: .82, v: -9, hull: 0xF07050, top: 0x2E6E8E, skin: 0xC89070, hair: 0x302020 }].map((c, i) =>
      ({ ...c, y: lane(c.k), x: R(i, 21) * W, p: R(i, 23) * 6, hull: hx(c.hull), top: hx(c.top), skin: hx(c.skin), hair: hx(c.hair) }));
    sea = [{ kind: "turtle", k: .45, v: 4, every: 17 }, { kind: "ray", k: .62, v: -6, every: 23 }].map((c, i) =>
      ({ ...c, y: lane(c.k), x: R(i, 31) * W, off: R(i, 33) * c.every }));
    // After dark, moon jellies glow just under the surface in front of the beaches.
    jellies = Array.from({ length: W < 600 ? 4 : 7 }, (_, i) => ({ u: R(i, 41), k: .15 + R(i, 42) * .75, p: R(i, 43) * 6, s: .7 + R(i, 44) * .5, v: (R(i, 45) - .5) * 5 }));
  }

  function frame(now) {
    running = false;
    if (!ready || !visible || document.hidden) return;
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    step = reduce ? 0 : dt; t += step;
    night = reduce ? goal : night + (goal - night) * Math.min(1, dt * 2.4);
    draw();
    if (!reduce || Math.abs(goal - night) > .001) wake();
  }
  function wake() { if (!running) { running = true; requestAnimationFrame(frame); } }

  function draw() {
    const n = night, x = ctx;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Sky
    const sk = SKY[0].map((_, j) => tri(n, SKY[0][j], SKY[1][j], SKY[2][j]));
    let g = x.createLinearGradient(0, 0, 0, hy);
    g.addColorStop(0, rgb(sk[0])); g.addColorStop(.45, rgb(sk[1])); g.addColorStop(.8, rgb(sk[2])); g.addColorStop(1, rgb(sk[3]));
    x.fillStyle = g; x.fillRect(0, 0, W, hy + 1);
    // Stars
    const sa = smooth(.45, .9, n);
    if (sa > 0) for (const s of stars) { x.fillStyle = `rgba(255,248,230,${sa * (.45 + .55 * Math.sin(t * 1.3 + s.p) ** 2)})`; x.fillRect(s.x, s.y, s.s, s.s); }
    // Sun, sinking behind the letters and below the sea
    const R = Math.min(W, H * 1.6) * .065, sunX = W * .57, sunY = hy - R * 1.5 + R * 3.4 * smooth(0, .55, n);
    const sunA = 1 - smooth(.35, .6, n);
    if (sunA > 0) {
      x.save(); x.beginPath(); x.rect(0, 0, W, hy); x.clip();
      g = x.createRadialGradient(sunX, sunY, R * .5, sunX, sunY, R * 6);
      g.addColorStop(0, `rgba(255,214,150,${.55 * sunA})`); g.addColorStop(1, "rgba(255,190,140,0)");
      x.fillStyle = g; x.fillRect(sunX - R * 6, sunY - R * 6, R * 12, R * 12);
      x.fillStyle = `rgba(255,236,196,${sunA})`; x.beginPath(); x.arc(sunX, sunY, R, 0, 7); x.fill();
      x.restore();
    }
    // Moon
    const ma = smooth(.5, .95, n), mR = R * .42, mX = W * .2, mY = lerp(hy + mR, H * .2, ma);
    if (ma > 0) {
      x.save(); x.beginPath(); x.rect(0, 0, W, hy); x.clip();
      g = x.createRadialGradient(mX, mY, mR, mX, mY, mR * 8);
      g.addColorStop(0, `rgba(200,214,255,${.26 * ma})`); g.addColorStop(1, "rgba(200,214,255,0)");
      x.fillStyle = g; x.fillRect(mX - mR * 8, mY - mR * 8, mR * 16, mR * 16);
      g = x.createRadialGradient(mX - mR * .35, mY - mR * .35, mR * .1, mX, mY, mR);
      g.addColorStop(0, "#fffbee"); g.addColorStop(1, "#e4dcc6");
      x.fillStyle = g; x.beginPath(); x.arc(mX, mY, mR, 0, 7); x.fill();
      x.fillStyle = "rgba(170,160,140,.22)";
      for (const [u, v, k] of [[.25, -.2, .22], [-.3, .25, .16], [.1, .4, .12]]) { x.beginPath(); x.arc(mX + u * mR, mY + v * mR, k * mR, 0, 7); x.fill(); }
      x.restore();
    }
    // Clouds: soft puffs lit from below by the sun, then by nothing
    const tone = n * 2, ti = Math.min(1, Math.floor(tone)), tf = tone - ti;
    for (const c of clouds) {
      const cx = ((c.x + t * c.v) % (W + c.w * 2)) - c.w * 1.5, iw = c.img[0].width / dpr, ih = c.img[0].height / dpr;
      x.globalAlpha = 1 - n * .35; x.drawImage(c.img[ti], cx, c.y - ih / 2, iw, ih);
      if (tf > 0) { x.globalAlpha = (1 - n * .35) * tf; x.drawImage(c.img[ti + 1], cx, c.y - ih / 2, iw, ih); }
      x.globalAlpha = 1;
    }
    // Sea
    const se = SEA[0].map((_, j) => tri(n, SEA[0][j], SEA[1][j], SEA[2][j]));
    g = x.createLinearGradient(0, hy, 0, H);
    g.addColorStop(0, rgb(se[0])); g.addColorStop(.3, rgb(se[1])); g.addColorStop(1, rgb(se[2]));
    x.fillStyle = g; x.fillRect(0, hy, W, H - hy);
    // The path of light on the water: the sun's, then the moon's
    const path = (px, warm, a) => {
      for (let i = 0; i < 44; i++) {
        const y = hy + (H - hy) * (i / 44) ** 1.5, sp = 1 + (y - hy) / (H - hy) * 3;
        const w = R * (.25 + hash(i, 71) * .9) * sp, f = .5 + .5 * Math.sin(t * 2.2 + i * 2.3);
        x.fillStyle = warm ? `rgba(255,220,170,${a * f * (.2 + hash(i, 72) * .35)})` : `rgba(226,234,255,${a * f * (.12 + hash(i, 72) * .22)})`;
        x.fillRect(px - w / 2 + (hash(i, 73) - .5) * R * sp * .8 + Math.sin(t * .7 + i) * sp * 2, y, w, Math.max(1, sp * .45));
      }
    };
    if (sunA > 0) path(sunX, true, sunA);
    if (ma > 0) path(mX, false, ma);
    // Distant sail on the horizon
    const sx = ((t * 6 + W * .8) % (W + 40)) - 20;
    x.fillStyle = rgb(mix([110, 70, 90], [20, 28, 60], n), .8);
    x.beginPath(); x.moveTo(sx, hy - 1); x.lineTo(sx, hy - fs * .14); x.lineTo(sx + fs * .08, hy - 1); x.fill();
    x.fillRect(sx - fs * .03, hy - 1, fs * .13, 2);
    // Reflections of the letters, broken up by the swell
    if (litAt < 0 || Math.abs(litAt - n) > .01) {
      const lx = lit.getContext("2d"); lx.setTransform(1, 0, 0, 1, 0, 0);
      lx.clearRect(0, 0, lit.width, lit.height); lx.drawImage(day, 0, 0);
      lx.globalAlpha = n; lx.drawImage(dark, 0, 0); lx.globalAlpha = 1; litAt = n;
    }
    const span = (by - top) * .95, rows = Math.ceil(span / 2);
    for (let i = 0; i < rows; i++) {
      const y = by + i * 2, sy = by - i * 2 * 1.05, k = i / rows;
      if (sy < 0) break;
      x.globalAlpha = .4 * (1 - k) ** 1.3;
      x.drawImage(lit, 0, (sy - 2) * dpr, W * dpr, 2 * dpr, Math.sin(y * .32 - t * 2.4) * (1 + k * 4), y, W, 2);
    }
    x.globalAlpha = 1;
    // Jellyfish glowing under the water after dark, each bell pulsing on its own beat
    const ja = smooth(.55, 1, n);
    if (ja > 0) for (const j of jellies) {
      const span = W + 60, jx = ((((j.u * W + t * j.v) % span) + span) % span) - 30, jy = lerp(by + (H - by) * .15, H - (H - by) * .1, j.k);
      const r = fs * .045 * j.s * (.55 + (jy - by) / (H - by) * .6), beat = Math.max(0, Math.sin(t * 2.6 + j.p)) ** 2, rx = r * (1 + .08 * beat), ry = r * .55 * (1 - .2 * beat);
      g = x.createRadialGradient(jx, jy, 0, jx, jy, r * 3.2);
      g.addColorStop(0, `rgba(88,200,255,${.22 * ja})`); g.addColorStop(1, "rgba(88,200,255,0)");
      x.fillStyle = g; x.fillRect(jx - r * 3.2, jy - r * 3.2, r * 6.4, r * 6.4);
      x.fillStyle = `rgba(150,226,255,${.5 * ja})`; x.beginPath(); x.ellipse(jx, jy, rx, ry, 0, Math.PI, 0); x.fill();
      x.strokeStyle = `rgba(120,210,255,${.35 * ja})`; x.lineWidth = Math.max(1, r * .12);
      for (let a = -1; a <= 1; a++) { x.beginPath(); x.moveTo(jx + a * rx * .5, jy); x.quadraticCurveTo(jx + a * rx * .6 + Math.sin(t * 1.6 + j.p + a) * r * .3, jy + r * .8, jx + a * rx * .4, jy + r * 1.5); x.stroke(); }
    }
    // The letters
    x.drawImage(lit, 0, 0, W, H);
    // Surf at each base, breathing in and out; after dark the plankton lights it up, flaring as each wash runs in
    const glow = smooth(.45, .9, n);
    for (const [i, l] of letters.entries()) {
      const c = l.x + l.w / 2, half = l.w / 2 + fs * .14, br = Math.sin(t * 1.4 + i * 1.3), flare = Math.max(0, br) ** 2;
      const ey = by + 2 + fs * .008 * (1 + br), ew = half * (1.02 + .04 * br);
      if (glow > 0) {
        x.save(); x.lineCap = "round";
        x.shadowColor = `rgba(66,206,255,${glow * (.5 + .5 * flare)})`; x.shadowBlur = fs * (.05 + .05 * flare);
        x.strokeStyle = `rgba(88,200,255,${glow * (.35 + .5 * flare)})`; x.lineWidth = Math.max(1.5, fs * .02);
        x.beginPath(); x.ellipse(c, ey, ew, fs * .02, 0, 0, Math.PI); x.stroke();
        x.shadowBlur = 0; x.strokeStyle = `rgba(160,226,255,${glow * (.25 + .3 * flare)})`; x.lineWidth = Math.max(1, fs * .008);
        x.beginPath(); x.ellipse(c, ey + fs * .03, ew * 1.08, fs * .03, 0, .15, Math.PI - .15); x.stroke();
        x.restore();
      }
      x.strokeStyle = `rgba(255,255,255,${(.55 + .25 * br) * (1 - glow)})`;
      x.lineWidth = Math.max(1, fs * .012); x.lineCap = "round";
      x.beginPath(); x.ellipse(c, ey, ew, fs * .018, 0, 0, Math.PI); x.stroke();
    }
    // Kayaks (gone home after dark), smaller further out
    const home = 1 - smooth(.35, .6, n);
    const shade = c => mix(c, [24, 32, 70], n * .7), fill = (c, a = 1) => { x.fillStyle = rgb(shade(c), a * home); };
    const blob = (cx, cy, rx, ry, rot = 0) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); x.fill(); };
    if (home > 0) for (const b of boats) {
      b.x += b.v * step;
      const sc = .55 + (b.y - by) / (H - by) * .7, s = fs * .1 * sc, span = W + s * 8;
      const bx = (((b.x % span) + span) % span) - s * 4, d = Math.sign(b.v), y = b.y;
      x.fillStyle = `rgba(255,255,255,${.35 * home})`;                                            // wake
      x.fillRect(bx - d * s * 2.6, y + s * .18, s * 1.6, Math.max(1, s * .06));
      fill(mix(b.hull, [60, 40, 40], .3)); blob(bx, y + s * .05, s * 1.5, s * .17);                // hull, flat colors
      fill(b.hull); x.beginPath(); x.moveTo(bx - s * 1.55, y - s * .02); x.quadraticCurveTo(bx, y - s * .2, bx + s * 1.55, y - s * .02); x.quadraticCurveTo(bx, y + s * .14, bx - s * 1.55, y - s * .02); x.fill();
      fill(b.top); x.beginPath(); (x.roundRect || x.rect).call(x, bx - s * .16, y - s * .62, s * .32, s * .52, s * .12); x.fill();   // paddler
      fill(b.skin); x.beginPath(); x.arc(bx, y - s * .76, s * .16, 0, 7); x.fill();
      fill(b.hair); x.beginPath(); x.arc(bx - d * s * .02, y - s * .8, s * .16, Math.PI * 1.05, Math.PI * 1.95); x.fill();
      const a = Math.sin(t * 2.1 + b.p) * .8, ca = Math.cos(a), sa = Math.sin(a);                // eased strokes
      x.strokeStyle = rgb(shade([48, 40, 40]), home); x.lineWidth = Math.max(1, s * .06); x.lineCap = "round";
      x.beginPath(); x.moveTo(bx - ca * s, y - s * .45 - sa * s * .35); x.lineTo(bx + ca * s, y - s * .45 + sa * s * .35); x.stroke();
      fill(b.hull);
      for (const e of [-1, 1]) blob(bx + e * ca * s, y - s * .45 + e * sa * s * .35, s * .16, s * .07, a * e * .4);   // blades
    }
    // A turtle coming up for air, and a ray's wingtips breaking the surface, now and then; after dark each
    // comes up in a blue glow of plankton
    for (const c of sea) {
      c.x += c.v * step;
      const sc = .55 + (c.y - by) / (H - by) * .7, s = fs * .1 * sc, span = W + s * 8;
      const cx = (((c.x % span) + span) % span) - s * 4, u = ((t + c.off) % c.every) / c.every;
      const up = smooth(.0, .08, u) * (1 - smooth(.28, .36, u));
      if (up <= 0) continue;
      const d = Math.sign(c.v), y = c.y, col = (day, al) => { x.fillStyle = rgb(mix(day, [20, 36, 80], n * .75), al); };
      if (glow > 0) {
        g = x.createRadialGradient(cx, y, 0, cx, y, s * 2.4);
        g.addColorStop(0, `rgba(66,206,255,${.3 * glow * up})`); g.addColorStop(1, "rgba(66,206,255,0)");
        x.fillStyle = g; x.fillRect(cx - s * 2.4, y - s * 2.4, s * 4.8, s * 4.8);
      }
      x.fillStyle = `rgba(${glow > .5 ? "140,220,255" : "255,255,255"},${.3 * up})`;              // ripple ring
      x.beginPath(); x.ellipse(cx, y + s * .05, s * (1 + .3 * Math.sin(t * 2 + c.off)), s * .1, 0, 0, 7); x.fill();
      if (c.kind === "turtle") {
        const h = s * .32 * up;
        col([64, 112, 96], 1); x.beginPath(); x.ellipse(cx, y, s * .7, h, 0, Math.PI, 0); x.fill();        // shell
        col([144, 160, 112], 1); x.beginPath(); x.ellipse(cx + d * s * .82, y - h * .55, s * .2, s * .14 * up, 0, 0, 7); x.fill();   // head
      } else {
        const flick = Math.sin(u * Math.PI * 9) * .5 + .5, h = s * .45 * up * (.5 + .5 * flick);
        col([60, 74, 85], 1);
        for (const e of [-1, 1]) { const wx = cx + e * s * 1.1; x.beginPath(); x.moveTo(wx - s * .2, y); x.lineTo(wx + e * s * .12, y - h); x.lineTo(wx + s * .2, y); x.fill(); }
      }
    }
  }

  // The sun sets as the footer comes into view, and it's night once there's no more page.
  function aim() {
    // Golden hour while the letters come into view, night by the very end of the page
    const r = host.getBoundingClientRect(), left = document.documentElement.scrollHeight - innerHeight - scrollY;
    const from = innerHeight * .95 - (r.top + by), p = from / Math.max(1, from + left);
    goal = left <= 4 ? 1 : smooth(.25, 1, p);
    wake();
  }
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) { last = 0; aim(); } }, { rootMargin: "100px 0px" }).observe(host);
  addEventListener("scroll", aim, { passive: true });
  document.addEventListener("visibilitychange", () => { last = 0; wake(); });
  let rz;
  addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (!ready) return; layout(); aim(); }, 150); });
  (document.fonts ? document.fonts.load(`900 100px "Iconscape Rounded"`) : Promise.resolve()).catch(() => {}).then(() => {
    layout(); ready = true; aim(); night = goal; wake();
  });
})();
