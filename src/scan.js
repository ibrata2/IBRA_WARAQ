// تجهيز الصفحة المصورة قبل القراءة: قص الصفحة من صورة الموبايل وتعديل المنظور، إزالة الظل،
// تعديل الميلان، ومسح العلامات المائية والشعارات الكبيرة.

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctxOf = (c) => c.getContext('2d', { willReadFrequently: true });

function smallLum(canvas, target) {
  const s = Math.min(1, target / canvas.width), w = Math.round(canvas.width * s), h = Math.round(canvas.height * s);
  const c = mk(w, h), x = ctxOf(c);
  x.imageSmoothingQuality = 'high'; x.drawImage(canvas, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return { L, w, h, s };
}

// ---------- 1) زوايا الورقة بصورة الموبايل ----------
// نملأ الخلفية من حافات الصورة؛ حافة الورقة توقف الملء. إذا الورقة تغطي الصورة كلها نرجع null
export function findSheet(canvas) {
  const { L, w, h, s } = smallLum(canvas, 500);
  // الحافة المايلة تتدرج بين لون الخلفية والورقة، فنعتبر كل بكسل حوله فرق قوي حاجز
  const wall = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let mn = 255, mx = 0;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const v = L[(y + j) * w + x + k]; if (v < mn) mn = v; if (v > mx) mx = v; }
    if (mx - mn > 26) wall[y * w + x] = 1;
  }
  const bg = new Uint8Array(w * h), st = [];
  const push = (i) => { if (!bg[i] && !wall[i]) { bg[i] = 1; st.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (st.length) {
    const i = st.pop(), x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  // أكبر منطقة ما وصلها الملء = الورقة
  const seen = new Uint8Array(w * h);
  let best = null;
  for (let i = 0; i < w * h; i++) {
    if (bg[i] || seen[i]) continue;
    const q = [i]; seen[i] = 1; let n = 0;
    const e = { tl: [1e9], tr: [-1e9], br: [-1e9], bl: [1e9] };
    while (q.length) {
      const j = q.pop(), x = j % w, y = (j / w) | 0; n++;
      if (x + y < e.tl[0]) e.tl = [x + y, x, y];
      if (x + y > e.br[0]) e.br = [x + y, x, y];
      if (x - y > e.tr[0]) e.tr = [x - y, x, y];
      if (x - y < e.bl[0]) e.bl = [x - y, x, y];
      for (const k of [j - 1, j + 1, j - w, j + w]) if (k >= 0 && k < w * h && Math.abs((k % w) - x) <= 1 && !bg[k] && !seen[k]) { seen[k] = 1; q.push(k); }
    }
    if (!best || n > best.n) best = { n, e };
  }
  if (!best || best.n < w * h * 0.3) return null;
  const p = [best.e.tl, best.e.tr, best.e.br, best.e.bl].map((v) => [v[1], v[2]]);
  let area = 0;
  for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; }
  area = Math.abs(area) / 2;
  if (area < w * h * 0.35 || best.n / area < 0.88) return null; // مو شكل ورقة
  return p.map(([x, y]) => [x / s, y / s]);
}

function homography(from, to) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-9) return null;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[8] / r[i]);
}

export function warpSheet(canvas, q, W = 2200) {
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const ratio = (d(q[0], q[3]) + d(q[1], q[2])) / (d(q[0], q[1]) + d(q[3], q[2]));
  const H = Math.round(W * Math.min(2.2, Math.max(0.5, ratio)));
  const m = homography([[0, 0], [W, 0], [W, H], [0, H]], q);
  if (!m) return canvas;
  const sw = canvas.width, sh = canvas.height, src = ctxOf(canvas).getImageData(0, 0, sw, sh).data;
  const out = mk(W, H), ox = ctxOf(out), img = ox.createImageData(W, H), o = img.data;
  const inset = Math.round(W * 0.007); // نترك حافة الورقة نفسها
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = inset + x * (W - 2 * inset) / W, Y = inset + y * (H - 2 * inset) / H;
    const z = m[6] * X + m[7] * Y + 1, u = (m[0] * X + m[1] * Y + m[2]) / z, v = (m[3] * X + m[4] * Y + m[5]) / z;
    const p = (y * W + x) * 4; o[p + 3] = 255;
    const x0 = Math.floor(u), y0 = Math.floor(v);
    if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) { o[p] = o[p + 1] = o[p + 2] = 255; continue; }
    const fx = u - x0, fy = v - y0, i = (y0 * sw + x0) * 4, j = i + sw * 4;
    for (let c = 0; c < 3; c++) o[p + c] = (src[i + c] * (1 - fx) + src[i + 4 + c] * fx) * (1 - fy) + (src[j + c] * (1 - fx) + src[j + 4 + c] * fx) * fy;
  }
  ox.putImageData(img, 0, 0);
  return out;
}

// ---------- 2) إزالة الظل واصفرار الورقة ----------
export function flatten(canvas) {
  const W = canvas.width, H = canvas.height, ctx = ctxOf(canvas), img = ctx.getImageData(0, 0, W, H), d = img.data;
  const T = Math.max(16, Math.round(W / 60)), tw = Math.ceil(W / T), th = Math.ceil(H / T);
  const maps = [];
  for (let c = 0; c < 3; c++) {
    let g = new Float32Array(tw * th);
    const hist = new Uint16Array(256);
    for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
      hist.fill(0); let n = 0;
      for (let y = ty * T; y < Math.min(H, ty * T + T); y += 2) for (let x = tx * T; x < Math.min(W, tx * T + T); x += 2) { hist[d[(y * W + x) * 4 + c]]++; n++; }
      let k = 255, a = 0; while (k > 0 && (a += hist[k]) < n * 0.2) k--;
      g[ty * tw + tx] = k;
    }
    // إغلاق رمادي: المربعات الغامقة (عناوين/شعارات) تاخذ لون الورقة حولها
    const morph = (src, R, max) => {
      const pass = (a, dx, dy) => { const o = new Float32Array(tw * th); for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let v = max ? -1 : 999; for (let r = -R; r <= R; r++) { const X = x + r * dx, Y = y + r * dy; if (X < 0 || Y < 0 || X >= tw || Y >= th) continue; const z = a[Y * tw + X]; v = max ? Math.max(v, z) : Math.min(v, z); } o[y * tw + x] = v; } return o; };
      return pass(pass(src, 1, 0), 0, 1);
    };
    g = morph(morph(g, 4, true), 4, false);
    const b = new Float32Array(tw * th);
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let a = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < tw && Y < th) { a += g[Y * tw + X]; n++; } } b[y * tw + x] = Math.max(30, a / n); }
    maps.push(b);
  }
  for (let y = 0; y < H; y++) {
    const gy = Math.min(th - 1, Math.max(0, y / T - 0.5)), y0 = gy | 0, y1 = Math.min(th - 1, y0 + 1), fy = gy - y0;
    for (let x = 0; x < W; x++) {
      const gx = Math.min(tw - 1, Math.max(0, x / T - 0.5)), x0 = gx | 0, x1 = Math.min(tw - 1, x0 + 1), fx = gx - x0, p = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const m = maps[c], v = (m[y0 * tw + x0] * (1 - fx) + m[y0 * tw + x1] * fx) * (1 - fy) + (m[y1 * tw + x0] * (1 - fx) + m[y1 * tw + x1] * fx) * fy;
        d[p + c] = Math.min(255, d[p + c] * 250 / v);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---------- 3) زاوية الميلان ----------
export function skewAngle(canvas) {
  const { L, w, h } = smallLum(canvas, 900);
  const pts = [];
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) if (L[y * w + x] < 140) pts.push(x, y);
  if (pts.length < 600) return 0;
  const score = (deg) => {
    const t = Math.tan(deg * Math.PI / 180), off = Math.ceil(Math.abs(t) * w) + 2, hist = new Float32Array(h + off * 2);
    for (let i = 0; i < pts.length; i += 2) hist[Math.round(pts[i + 1] - pts[i] * t) + off]++;
    let s = 0; for (let i = 1; i < hist.length; i++) { const z = hist[i] - hist[i - 1]; s += z * z; } return s;
  };
  let best = 0, bs = score(0) * 1.02;
  for (let a = -8; a <= 8; a += 0.5) { const s = score(a); if (s > bs) { bs = s; best = a; } }
  for (const step of [0.2, 0.05]) { const c = best; for (let k = -3; k <= 3; k++) { const s = score(c + k * step); if (s > bs) { bs = s; best = c + k * step; } } }
  return best;
}
export function rotate(canvas, deg) {
  const W = canvas.width, H = canvas.height, c = mk(W, H), x = ctxOf(c);
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.imageSmoothingQuality = 'high'; x.translate(W / 2, H / 2); x.rotate(-deg * Math.PI / 180); x.drawImage(canvas, -W / 2, -H / 2);
  return c;
}

// ---------- 4) العلامات المائية والشعارات ----------
// نجمع البكسلات الملونة أو الرمادية (مو سوداء) بقطع متصلة. القطعة اللي ارتفاعها أكبر بهواي من سطر النص = علامة مائية أو شعار
// نفس اللون: فرق الصبغة قليل، والإضاءة قريبة
const sameInk = (a, b) => {
  const la = (a[0] + a[1] + a[2]) / 3, lb = (b[0] + b[1] + b[2]) / 3, grey = Math.max(...b) - Math.min(...b) < 14;
  return Math.hypot(a[0] - la - b[0] + lb, a[1] - la - b[1] + lb, a[2] - la - b[2] + lb) < 16 && Math.abs(la - lb) < (grey ? 18 : 45);
};
export function removeMarks(canvas) {
  const W = canvas.width, H = canvas.height, ctx = ctxOf(canvas), img = ctx.getImageData(0, 0, W, H), d = img.data;
  const mid = new Uint8Array(W * H), lum = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2], l = 0.299 * r + 0.587 * g + 0.114 * b, ch = Math.max(r, g, b) - Math.min(r, g, b);
    lum[i] = l;
    if (l < 238 && (l > 118 || (ch > 55 && l > 30))) mid[i] = 1;
  }
  // حافات الحبر الأسود الناعمة (رمادية) تربط العلامة بالجدول والنص: نفصلها
  const dark = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) if (lum[i] < 130 && Math.max(d[p], d[p + 1], d[p + 2]) - Math.min(d[p], d[p + 1], d[p + 2]) <= 50) dark[i] = 1;
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (dark[y * W + x]) for (let j = -2; j <= 2; j++) { const k = (y + j) * W + x; mid[k - 2] = mid[k - 1] = mid[k] = mid[k + 1] = mid[k + 2] = 0; }
  const lab = new Int32Array(W * H), st = new Int32Array(W * H), wipe = new Uint8Array(W * H);
  const big = W * 0.045; // حوالي ضعفين ونص سطر
  let id = 0, wiped = 0;
  const marks = [], rest = [];
  for (let s = 0; s < W * H; s++) {
    if (!mid[s] || lab[s]) continue;
    id++; let n = 0, top = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, sum = 0; st[top++] = s; lab[s] = id;
    const mem = [];
    while (top) {
      const i = st[--top], x = i % W, y = (i / W) | 0; n++; sum += lum[i]; mem.push(i);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const k = Y * W + X; if (mid[k] && !lab[k]) { lab[k] = id; st[top++] = k; }
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, fill = n / (w * h), avg = sum / n;
    const color = () => { let r = 0, g = 0, b = 0; for (const i of mem) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; } return [r / n, g / n, b / n]; };
    if (h < big || w < big * 0.5 || n < 400) { if (n > 25) rest.push({ x0, y0, x1, y1, mem, c: color() }); continue; }
    const edge = y1 < H * 0.17 || y0 > H * 0.86;
    // شعار بأعلى أو أسفل الصفحة: مربع/دائرة معبأة → نمسح مكانه كله
    if (edge && w / h < 2.2 && w / h > 0.45 && fill > 0.3) {
      for (let y = Math.max(0, y0 - 4); y <= Math.min(H - 1, y1 + 4); y++) wipe.fill(1, y * W + Math.max(0, x0 - 4), y * W + Math.min(W, x1 + 5));
      wiped++; continue;
    }
    // شريط عنوان ملون بنص أبيض، أو خطوط جدول ملونة: يبقون
    if (avg < 165 && fill > 0.6 && w / h > 1.6 && w > W * 0.12) continue;
    let run = 0, maxRun = 0, prev = -2;
    if (fill < 0.25 && w > W * 0.25) { mem.sort((a, b) => a - b); for (const i of mem) { run = i === prev + 1 ? run + 1 : 1; if (run > maxRun) maxRun = run; prev = i; } if (maxRun > w * 0.5) continue; }
    // النص الأسود تحت العلامة يبقى (أغمق بهواي من لونها)
    for (const i of mem) if (lum[i] > avg - 42) wipe[i] = 1; else dark[i] = 1;
    marks.push({ x0, y0, x1, y1, c: color() });
    wiped++;
  }
  // قطع صغيرة انفصلت من نفس العلامة (بنفس اللون وقريبة منها)
  const pad = big * 1.6;
  for (const r of rest) if (marks.some((m) => r.x1 > m.x0 - pad && r.x0 < m.x1 + pad && r.y1 > m.y0 - pad && r.y0 < m.y1 + pad && sameInk(r.c, m.c))) for (const i of r.mem) wipe[i] = 1;
  // الحافة الخفيفة حول الممسوح
  if (wiped) { const w2 = wipe.slice(); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (w2[y * W + x]) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const i = (y + j) * W + x + k; if (!dark[i] && lum[i] > 150) wipe[i] = 1; } }
  if (wiped) {
    for (let i = 0, p = 0; i < W * H; i++, p += 4) if (wipe[i]) d[p] = d[p + 1] = d[p + 2] = 255;
    ctx.putImageData(img, 0, 0);
  }
  return wiped;
}

export function prepareScan(canvas) {
  const q = findSheet(canvas);
  let c = q ? warpSheet(canvas, q) : canvas;
  flatten(c);
  const a = skewAngle(c);
  if (Math.abs(a) >= 0.1) c = rotate(c, a);
  removeMarks(c);
  return { canvas: c, info: { cropped: !!q, angle: a } };
}
