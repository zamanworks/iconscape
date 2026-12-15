// The footer: the name standing in the sea like a row of monuments, seen from the water at sunset. Sand and surf
// ring each letter's base, kayaks and swimmers drift past, and as the page runs out the sun goes down: dusk, then
// a moonlit sea, lanterns strung between the letters, stars and fireflies. One 2D canvas, drawn only while in view.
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
  let stars = [], clouds = [], boats = [], flies = [], bulbs = [];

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
    // Lagoon's own cast and colours (PencilPeople.swift): two kayakers in life vests, two sunbathers on air
    // mattresses and a lounger in a straw hat drifting, one swimmer doing front crawl.
    const hx = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
    const cast = [
      { kind: "kayak", k: .25, v: 11, hull: 0x58B9D8, top: 0xF26B55, skin: 0xF4D3BA, hair: 0x2A2230 },
      { kind: "kayak", k: .82, v: -9, hull: 0xF2C443, top: 0x3E78C8, skin: 0xD9A47E, hair: 0x8A4A2A },
      { kind: "mat", k: .08, v: 2.2, mat: 0xF26B55, top: 0x2E3A6E, skin: 0xF4D3BA, hair: 0x4A2E28 },
      { kind: "mat", k: .6, v: -1.8, mat: 0x5BC3D6, top: 0xF47FA0, skin: 0xA86B4C, hair: 0x2A2230 },
      { kind: "lounger", k: .4, v: -2.4, mat: 0xF7A23B, top: 0xFFFFFF, skin: 0xD9A47E, hair: 0xE8645A },
      { kind: "crawl", k: .5, v: 5.5, top: 0x24406E, skin: 0xA86B4C, hair: 0x2A2230 }];
    boats = cast.map((c, i) => ({ ...c, y: lane(c.k), x: R(i, 21) * W, p: R(i, 23) * 6,
      hull: c.hull && hx(c.hull), mat: c.mat && hx(c.mat), top: hx(c.top), skin: hx(c.skin), hair: hx(c.hair) }));
    flies = Array.from({ length: W < 600 ? 14 : 28 }, (_, i) => ({ l: letters[i % letters.length], u: R(i, 41), a: R(i, 42) * 6, b: R(i, 43) * 6, p: R(i, 44) * 6 }));
    // Lanterns: a short garland hung in each gap between letters (clear of their faces), and one on a post on
    // every other beach
    bulbs = [];
    const hues = [[255, 196, 110], [255, 150, 120], [255, 222, 150]];
    for (let i = 0; i + 1 < letters.length; i++) {
      const a = letters[i], b = letters[i + 1];
      const ax = a.x + a.w * .9, ay = Math.max(a.top, b.top) + fs * .05, bx = b.x + b.w * .1, sag = (bx - ax) * .55;
      for (let k = 1; k <= 3; k++) { const u = k / 4; bulbs.push({ x: lerp(ax, bx, u), y: ay + Math.sin(u * Math.PI) * sag, p: hash(i * 40 + k, 51) * 6, hue: hues[(i + k) % 3], wire: k === 1 ? [ax, ay, bx, ay, sag] : null }); }
    }
    for (const [i, l] of letters.entries()) if (i % 2 === 0) bulbs.push({ x: i % 4 ? l.x + l.w + fs * .06 : l.x - fs * .06, y: by - fs * .2, p: hash(i, 52) * 6, hue: hues[0], post: true });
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
    // Lantern light on the water at night
    const la = smooth(.3, .8, n);
    if (la > 0) for (const b of bulbs) {
      const yy = by + (by - b.y) * .9;
      x.fillStyle = rgb(b.hue, .18 * la); x.fillRect(b.x - 1 + Math.sin(t * 2 + b.p) * 1.5, yy - 2, 2, 6);
    }
    // The letters
    x.drawImage(lit, 0, 0, W, H);
    // Surf at each base, breathing in and out
    for (const [i, l] of letters.entries()) {
      const c = l.x + l.w / 2, half = l.w / 2 + fs * .14, br = Math.sin(t * 1.4 + i * 1.3);
      x.strokeStyle = `rgba(255,255,255,${(.55 + .25 * br) * (1 - n * .65)})`;
      x.lineWidth = Math.max(1, fs * .012); x.lineCap = "round";
      x.beginPath(); x.ellipse(c, by + 2 + fs * .008 * (1 + br), half * (1.02 + .04 * br), fs * .018, 0, 0, Math.PI); x.stroke();
    }
    // Lanterns strung between the letters
    if (la > 0) {
      x.strokeStyle = `rgba(30,24,40,${.5 * la})`; x.lineWidth = 1;
      for (const b of bulbs) if (b.wire) {
        const [ax, ay, bx, bY, sag] = b.wire, mx = (ax + bx) / 2, my = (ay + bY) / 2 + sag * 2;
        x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo(mx, my, bx, bY); x.stroke();
      }
      x.fillStyle = `rgba(40,30,40,${la})`;
      for (const b of bulbs) if (b.post) x.fillRect(b.x - .75, b.y, 1.5, by - b.y);
      for (const b of bulbs) {
        const f = .8 + .2 * Math.sin(t * 3 + b.p), r = Math.max(1.5, fs * .018);
        g = x.createRadialGradient(b.x, b.y, 0, b.x, b.y, r * 6);
        g.addColorStop(0, rgb(b.hue, .5 * la * f)); g.addColorStop(1, rgb(b.hue, 0));
        x.fillStyle = g; x.fillRect(b.x - r * 6, b.y - r * 6, r * 12, r * 12);
        x.fillStyle = rgb(mix(b.hue, [255, 255, 240], .5), la * f); x.beginPath(); x.arc(b.x, b.y, r, 0, 7); x.fill();
      }
    }
    // Kayakers, floaters and a swimmer, smaller further out
    const shade = c => mix(c, [24, 32, 70], n * .7), fill = (c, a = 1) => { x.fillStyle = rgb(shade(c), a); };
    const blob = (cx, cy, rx, ry, rot = 0) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); x.fill(); };
    for (const b of boats) {
      b.x += b.v * step;
      const sc = .55 + (b.y - by) / (H - by) * .7, s = fs * .1 * sc, span = W + s * 8;
      const bx = (((b.x % span) + span) % span) - s * 4, d = Math.sign(b.v);
      const y = b.y + (b.kind === "mat" || b.kind === "lounger" ? Math.sin(t * 1.2 + b.p) * s * .04 : 0);
      if (b.kind === "kayak" || b.kind === "crawl") {   // a wake behind anything under way
        x.fillStyle = `rgba(255,255,255,${.35 * (1 - n * .5)})`;
        x.fillRect(bx - d * s * 2.6, y + s * .18, s * 1.6, Math.max(1, s * .06));
      } else {                                         // a soft ring where a float sits
        x.strokeStyle = `rgba(255,255,255,${.22 * (1 - n * .5)})`; x.lineWidth = Math.max(1, s * .04);
        x.beginPath(); x.ellipse(bx, y + s * .1, s * 1.7, s * .12, 0, 0, Math.PI * 2); x.stroke();
      }
      if (b.kind === "kayak") {
        fill(b.hull); blob(bx, y, s * 1.5, s * .2);
        fill([44, 38, 48], .85); blob(bx - d * s * .05, y - s * .12, s * .32, s * .07);              // cockpit
        fill(b.top); x.beginPath(); x.roundRect(bx - s * .15, y - s * .62, s * .3, s * .5, s * .08); x.fill();   // life vest
        fill(b.skin); x.beginPath(); x.arc(bx, y - s * .76, s * .17, 0, 7); x.fill();
        fill(b.hair); x.beginPath(); x.arc(bx - d * s * .02, y - s * .8, s * .17, Math.PI * 1.05, Math.PI * 1.95); x.fill();
        const a = Math.sin(t * 3 + b.p) * .9, ca = Math.cos(a), sa = Math.sin(a);
        x.strokeStyle = rgb(shade([58, 52, 52])); x.lineWidth = Math.max(1, s * .06);
        x.beginPath(); x.moveTo(bx - ca * s, y - s * .45 - sa * s * .35); x.lineTo(bx + ca * s, y - s * .45 + sa * s * .35); x.stroke();
        fill([255, 246, 232]);
        for (const e of [-1, 1]) blob(bx + e * ca * s, y - s * .45 + e * sa * s * .35, s * .16, s * .07, a * e * .4);   // blades
      } else if (b.kind === "mat") {
        // A sunbather stretched out on an air mattress, head toward the way it drifts
        fill(mix(b.mat, [60, 40, 60], .25)); x.beginPath(); x.roundRect(bx - s * 1.45, y - s * .1, s * 2.9, s * .22, s * .1); x.fill();
        fill(b.mat); x.beginPath(); x.roundRect(bx - s * 1.45, y - s * .2, s * 2.9, s * .2, s * .1); x.fill();
        fill(b.skin); blob(bx - d * s * .55, y - s * .28, s * .62, s * .09);                         // legs
        fill(b.top); blob(bx + d * s * .3, y - s * .3, s * .42, s * .12);                            // swimsuit
        fill(b.skin); x.beginPath(); x.arc(bx + d * s * .95, y - s * .33, s * .15, 0, 7); x.fill();
        fill(b.hair); x.beginPath(); x.arc(bx + d * s * 1.02, y - s * .36, s * .15, Math.PI * .9, Math.PI * 2.1); x.fill();
      } else if (b.kind === "lounger") {
        // A lounger in a straw hat, sitting back on a puffy float with feet up
        fill(mix(b.mat, [60, 40, 60], .25)); blob(bx, y - s * .02, s * 1.15, s * .2);
        fill(b.mat); blob(bx, y - s * .1, s * 1.15, s * .17);
        fill(b.skin); x.lineCap = "round"; x.strokeStyle = rgb(shade(b.skin)); x.lineWidth = Math.max(1, s * .14);
        x.beginPath(); x.moveTo(bx - d * s * .1, y - s * .3); x.lineTo(bx + d * s * .75, y - s * .45); x.stroke();   // legs up
        fill(b.top); x.save(); x.translate(bx - d * s * .35, y - s * .5); x.rotate(-d * .45);
        x.beginPath(); x.roundRect(-s * .14, -s * .3, s * .28, s * .5, s * .1); x.fill(); x.restore();
        fill(b.skin); x.beginPath(); x.arc(bx - d * s * .55, y - s * .88, s * .15, 0, 7); x.fill();
        fill([240, 217, 162]); blob(bx - d * s * .55, y - s * .98, s * .36, s * .06);               // hat brim
        x.beginPath(); x.roundRect(bx - d * s * .55 - s * .16, y - s * 1.18, s * .32, s * .2, s * .08); x.fill();
        fill(b.hair); x.fillRect(bx - d * s * .55 - s * .16, y - s * 1.04, s * .32, s * .05);        // ribbon
      } else {
        // Front crawl: dark hair, one arm over the water
        const a = t * 2.6 + b.p;
        fill(b.top); blob(bx - d * s * .3, y + s * .02, s * .35, s * .07);
        fill(b.skin); blob(bx, y - s * .02, s * .2, s * .1);
        fill(b.hair); x.beginPath(); x.arc(bx, y - s * .12, s * .2, Math.PI, 0); x.fill();
        const ax = bx + d * Math.cos(a) * s * .5, ay = y - Math.max(0, Math.sin(a)) * s * .45;
        x.strokeStyle = rgb(shade(b.skin)); x.lineWidth = Math.max(1, s * .1); x.lineCap = "round";
        x.beginPath(); x.moveTo(bx, y); x.lineTo(ax, ay); x.stroke();
        if (Math.sin(a) < -.6) { x.fillStyle = `rgba(255,255,255,${.6 * (1 - n * .4)})`; x.beginPath(); x.arc(ax, y, s * .12, 0, 7); x.fill(); }
      }
    }
    // Fireflies over the beaches
    const fa = smooth(.6, 1, n);
    if (fa > 0) for (const f of flies) {
      const px = f.l.x + f.l.w * (f.u * 1.4 - .2) + Math.sin(t * .6 + f.a) * fs * .12;
      const py = by - fs * (.06 + .22 * (.5 + .5 * Math.sin(t * .45 + f.b)));
      const on = Math.max(0, Math.sin(t * 1.7 + f.p)) ** 3 * fa;
      if (on < .02) continue;
      g = x.createRadialGradient(px, py, 0, px, py, 7);
      g.addColorStop(0, `rgba(226,255,140,${on})`); g.addColorStop(1, "rgba(226,255,140,0)");
      x.fillStyle = g; x.fillRect(px - 7, py - 7, 14, 14);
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
