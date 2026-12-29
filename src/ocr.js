import { prepareScan } from './scan.js';
// القراءة بدون إنترنت: تنظيف الصفحة المصورة من العلامات المائية والشعارات، اكتشاف الجداول والإطارات،
// قراءة النص محلياً (Tesseract عربي + إنكليزي)، وتحويله لصيغة الملزمة المرتبة.

// ---------- تنظيف الصورة ----------
// يرجع مصفوفة: 1 = حبر (نص)، 0 = خلفية. يشيل العلامة المائية الفاتحة/الملونة والخلفيات الملونة للمربعات
export function binarize(ctx, W, H) {
  const src = ctx.getImageData(0, 0, W, H).data;
  const lum = new Float32Array(W * H);
  const light = new Uint8Array(W * H);
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    const r = src[p], g = src[p + 1], b = src[p + 2];
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = L;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const sat = mx ? (mx - mn) / mx : 0;
    // لون فاتح مشبع (علامة مائية زرقاء/وردية/بنفسجية) = خلفية
    if (L > 178 || (sat < 0.12 && L > 160)) light[i] = 1;
  }
  // متوسط محلي (صورة تكاملية) حتى النص على خلفية ملونة يبقى واضح
  const I = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) { row += lum[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; }
  }
  const R = Math.max(12, Math.round(W / 70));
  const bw = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1);
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (light[i]) continue;
      const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1);
      const s = I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0];
      const mean = s / ((x1 - x0) * (y1 - y0));
      if (lum[i] < mean * 0.82 && lum[i] < 172) bw[i] = 1;
    }
  }
  // مناطق معبأة بلون غامق (شريط عنوان بنص أبيض): نقلبها حتى يصير النص الأبيض حبر
  const T = Math.max(8, Math.round(W / 140)), tw = Math.ceil(W / T), th = Math.ceil(H / T);
  const dark = new Uint8Array(tw * th);
  for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
    let d = 0, n = 0;
    for (let y = ty * T; y < Math.min(H, ty * T + T); y++) for (let x = tx * T; x < Math.min(W, tx * T + T); x++) { n++; if (lum[y * W + x] < 120) d++; }
    if (d / n > 0.55) dark[ty * tw + tx] = 1;
  }
  const seen = new Uint8Array(tw * th), bars = [];
  for (let i = 0; i < tw * th; i++) {
    if (!dark[i] || seen[i]) continue;
    const st = [i]; seen[i] = 1;
    let x0 = tw, y0 = th, x1 = 0, y1 = 0, cnt = 0;
    while (st.length) {
      const j = st.pop(), jx = j % tw, jy = (j / tw) | 0; cnt++;
      x0 = Math.min(x0, jx); x1 = Math.max(x1, jx); y0 = Math.min(y0, jy); y1 = Math.max(y1, jy);
      for (const k of [j - 1, j + 1, j - tw, j + tw]) if (k >= 0 && k < tw * th && !seen[k] && dark[k] && Math.abs((k % tw) - jx) <= 1) { seen[k] = 1; st.push(k); }
    }
    const wPx = (x1 - x0 + 1) * T, hPx = (y1 - y0 + 1) * T;
    if (cnt < 6 || wPx < W * 0.08 || hPx < T * 2 || (wPx < W * 0.12 && cnt / ((x1 - x0 + 1) * (y1 - y0 + 1)) < 0.7)) continue; // صغيرة (حروف عريضة) ما نقلبها
    if (cnt / ((x1 - x0 + 1) * (y1 - y0 + 1)) > 0.55 && hPx < H * 0.12 && wPx < W * 0.97) bars.push({ x0: x0 * T, y0: y0 * T, x1: Math.min(W, (x1 + 1) * T), y1: Math.min(H, (y1 + 1) * T) });
    let sum = 0, n = 0;
    for (let y = y0 * T; y < Math.min(H, (y1 + 1) * T); y++) for (let x = x0 * T; x < Math.min(W, (x1 + 1) * T); x++) { sum += lum[y * W + x]; n++; }
    const m = sum / n;
    for (let y = y0 * T; y < Math.min(H, (y1 + 1) * T); y++) for (let x = x0 * T; x < Math.min(W, (x1 + 1) * T); x++) {
      const k = y * W + x;
      bw[k] = lum[k] > Math.min(235, m + 70) ? 1 : 0;
      lum[k] = 255 - lum[k]; // حتى يشوفه القارئ أسود على أبيض
    }
  }
  return { bw, lum, bars };
}

// ---------- الخطوط المستقيمة (جداول، إطارات، خطوط تحت النص) ----------
function findSegments(bw, W, H) {
  const hs = [], vs = [];
  const minH = Math.max(50, Math.round(W * 0.11)), minV = Math.max(40, Math.round(H * 0.035));
  for (let y = 0; y < H; y++) {
    let run = 0;
    for (let x = 0; x <= W; x++) {
      if (x < W && bw[y * W + x]) run++;
      else { if (run >= minH) hs.push({ y, x0: x - run, x1: x - 1 }); run = 0; }
    }
  }
  for (let x = 0; x < W; x++) {
    let run = 0;
    for (let y = 0; y <= H; y++) {
      if (y < H && bw[y * W + x]) run++;
      else { if (run >= minV) vs.push({ x, y0: y - run, y1: y - 1 }); run = 0; }
    }
  }
  // دمج الخطوط المتلاصقة (سماكة الخط)
  const mergeH = [], mergeV = [];
  hs.sort((a, b) => a.y - b.y || a.x0 - b.x0);
  for (const s of hs) {
    const m = mergeH.find((t) => s.y - t.yb <= 3 && s.x0 < t.x1 + W * 0.08 && s.x1 > t.x0 - W * 0.08);
    if (m) { m.yb = s.y; m.x0 = Math.min(m.x0, s.x0); m.x1 = Math.max(m.x1, s.x1); }
    else mergeH.push({ ya: s.y, yb: s.y, x0: s.x0, x1: s.x1 });
  }
  vs.sort((a, b) => a.x - b.x || a.y0 - b.y0);
  for (const s of vs) {
    const m = mergeV.find((t) => s.x - t.xb <= 3 && s.y0 < t.y1 + 10 && s.y1 > t.y0 - 10);
    if (m) { m.xb = s.x; m.y0 = Math.min(m.y0, s.y0); m.y1 = Math.max(m.y1, s.y1); }
    else mergeV.push({ xa: s.x, xb: s.x, y0: s.y0, y1: s.y1 });
  }
  return {
    raw: { hs: hs.map((s) => ({ ya: s.y, yb: s.y, x0: s.x0, x1: s.x1 })), vs: vs.map((s) => ({ xa: s.x, xb: s.x, y0: s.y0, y1: s.y1 })) },
    hs: mergeH.map((s) => ({ y: (s.ya + s.yb) / 2, ya: s.ya, yb: s.yb, x0: s.x0, x1: s.x1 })),
    vs: mergeV.map((s) => ({ x: (s.xa + s.xb) / 2, xa: s.xa, xb: s.xb, y0: s.y0, y1: s.y1 })),
  };
}

function eraseSegments(bw, W, H, { hs, vs }) {
  for (const s of hs) for (let y = Math.max(0, s.ya - 2); y <= Math.min(H - 1, s.yb + 2); y++) bw.fill(0, y * W + Math.max(0, s.x0 - 1), y * W + Math.min(W, s.x1 + 2));
  for (const s of vs) for (let y = Math.max(0, s.y0 - 1); y <= Math.min(H - 1, s.y1 + 1); y++) for (let x = Math.max(0, s.xa - 2); x <= Math.min(W - 1, s.xb + 2); x++) bw[y * W + x] = 0;
}

// تجميع الخطوط العمودية المتداخلة = جداول أو إطارات
function findTables(seg, W) {
  const vs = seg.vs.slice().sort((a, b) => a.y0 - b.y0);
  const groups = [];
  for (const v of vs) {
    const g = groups.find((g) => v.y0 < g.y1 - 8 && v.y1 > g.y0 + 8);
    if (g) { g.vs.push(v); g.y0 = Math.min(g.y0, v.y0); g.y1 = Math.max(g.y1, v.y1); }
    else groups.push({ vs: [v], y0: v.y0, y1: v.y1 });
  }
  const tables = [];
  for (const g of groups) {
    if (g.vs.length < 2) continue;
    const xs = [...new Set(g.vs.map((v) => Math.round(v.x)))].sort((a, b) => a - b);
    const x0 = xs[0], x1 = xs[xs.length - 1];
    if (x1 - x0 < W * 0.12) continue;
    // حدود الصفوف: خطوط أفقية تغطي أغلب عرض الجدول
    let ys = seg.hs.filter((h) => h.y >= g.y0 - 6 && h.y <= g.y1 + 6 && h.x0 <= x0 + (x1 - x0) * 0.25 && h.x1 >= x1 - (x1 - x0) * 0.25).map((h) => h.y);
    ys.push(g.y0, g.y1);
    ys = ys.sort((a, b) => a - b).filter((y, i, a) => !i || y - a[i - 1] > 12);
    if (ys.length < 2) continue;
    // أعمدة: نجمع الخطوط القريبة
    const cols = [];
    for (const x of xs) if (!cols.length || x - cols[cols.length - 1] > 14) cols.push(x);
    tables.push({ x0, x1, y0: ys[0], y1: ys[ys.length - 1], rows: ys, cols, vs: g.vs });
  }
  return tables;
}

// ---------- القراءة ----------
const KEEP_SHORT = new Set(['a', 'i', 'is', 'to', 'in', 'on', 'at', 'by', 'of', 'do', 'it', 'he', 'we', 'or', 'an', 'be', 'me', 'my', 'no', 'so', 'up', 'us', 'if', 'as', 'go', 'am', 'ed', 's', 'و', 'أ', 'ب', 'ك', 'ل', 'ف']);
// حذف الرموز والحروف الشاردة اللي تطلع من الزخارف والظلال
function denoise(t) {
  const toks = t.split(' ');
  const arabicLine = (t.match(/[\u0621-\u064A]/g) || []).length > (t.match(/[A-Za-z]/g) || []).length;
  const out = toks.filter((w, i) => {
    const core = w.replace(/^[^\u0621-\u064AA-Za-z0-9]+|[^\u0621-\u064AA-Za-z0-9]+$/g, '');
    if (!core) return /^[-–:.,،؟?!()\[\]«»"'…+=\/]{1,6}$/.test(w) && i > 0 && i < toks.length - 1; // علامات بين الكلمات تبقى
    // رقم عربي وحيد: يبقى إذا هو ترقيم (بأول السطر أو وياه علامة أو بين قوسين)
    if (/^[\u0660-\u0669]$/.test(core)) return i === 0 || w !== core || /[(\/]$/.test(toks[i - 1] || '') || /^[)\/\-]/.test(toks[i + 1] || '');
    if (/^[A-Za-z]{1,2}$/.test(core) && arabicLine && !KEEP_SHORT.has(core.toLowerCase())) return false;
    if (/^[\u0621-\u064A]$/.test(core) && !KEEP_SHORT.has(core)) return false;
    if (/[A-Za-z][\u0621-\u064A]|[\u0621-\u064A][A-Za-z]/.test(core)) return false;
    return true;
  });
  return out.map((w) => (/^[\u0621-\u064A]{3,}لا$/.test(w) && !w.startsWith('ال')) || /^[ةى][\u0621-\u064A]{2,}$/.test(w) ? [...w].reverse().join('') : w).join(' ');
}
const punct = (t) => t
  .replace(/([\u0621-\u064A]{2,})ء(?=\s|$)/g, (m, a) => {                    // فاصلة انقرت همزة
    if (/ها$/.test(a)) return /^[وف]?(إلي|الي|علي|في|من|عن|ب|ل)ها$/.test(a) && !/^وال/.test(a) ? a + '،' : m;
    if (/ي$/.test(a)) return /(ش|بط|بر|جر|رد|مض|س|مل|مج|دف|خط|هن|قار|طار|شاط|ناش|باد|هاد)ي$/.test(a) ? m : a + '،';
    return /[اوآ]$/.test(a) || /(جز|بد|عب|مل|كف|مر|دف|نش|بط|رز|در|خب|سو)$/.test(a) ? m : a + '،';
  })
  .replace(/([\u0621-\u064A])[»›](?=\s|$)/g, (m, a, i, all) => (all.slice(0, i).includes('«') ? m : a + '،'))
  .replace(/([\u0621-\u064A])\s*,/g, '$1،').replace(/([\u0621-\u064A])\s*;/g, '$1؛').replace(/([\u0621-\u064A])\s*\?/g, '$1؟')
  .replace(/؟[؛،.]+$/, '؟');
const clean = (t) => punct(denoise(String(t || '').replace(/[‎‏‪-‮⁦-⁩]/g, '').replace(/[|¦]{1,}/g, ' ').replace(/\s+/g, ' ').trim()))

// القارئ يفهم الحروف الناعمة (رمادي) أحسن من الأسود/الأبيض الحاد: نمرر الرمادي حول الحبر فقط والباقي أبيض
function cropCanvas(pg, W, x0, y0, x1, y1, pad = 14, scale = 1) {
  const { soft, bw } = pg, w = x1 - x0, h = y1 - y0;
  const c = document.createElement('canvas');
  c.width = w + pad * 2; c.height = h + pad * 2;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(c.width, c.height);
  img.data.fill(255);
  let ink = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y0 + y) * W + x0 + x;
    if (bw[i]) ink++;
    const v = soft[i];
    if (v < 255) { const p = ((y + pad) * c.width + x + pad) * 4; img.data[p] = img.data[p + 1] = img.data[p + 2] = v; }
  }
  ctx.putImageData(img, 0, 0);
  if (scale === 1) return { c, ink, area: w * h };
  const c2 = document.createElement('canvas'); c2.width = Math.round(c.width * scale); c2.height = Math.round(c.height * scale);
  const x2 = c2.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(c, 0, 0, c2.width, c2.height);
  return { c: c2, ink, area: w * h };
}
function softInk(bw, lum, W, H) {
  const near = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (bw[y * W + x]) for (let j = -1; j <= 1; j++) { const k = (y + j) * W + x; near[k - 1] = near[k] = near[k + 1] = 1; }
  const out = new Uint8Array(W * H).fill(255);
  for (let i = 0; i < W * H; i++) if (near[i]) out[i] = Math.max(0, Math.min(255, (lum[i] - 45) * 255 / 165));
  return out;
}
const toPng = async (c) => new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer());

async function ocrRegion(pg, W, x0, y0, x1, y1, psm) {
  const { c, ink, area } = cropCanvas(pg, W, x0, y0, x1, y1);
  if (ink < 25 || ink / area < 0.002) return { text: '', lines: [] };
  const r = await window.mz.ocr(await toPng(c), psm);
  for (const l of [...r.lines, ...(r.words || [])]) { l.y0 += y0 - 14; l.y1 += y0 - 14; l.x0 += x0 - 14; l.x1 += x0 - 14; }
  return r;
}

// كلمة لاتينية وسط كلام عربي غالباً قراءة غلط: نقراها وحدها بالقارئ العربي
const hasArabic = (ws) => (ws || []).some((w) => /[\u0621-\u064A]/.test(w.text));
async function fixLatin(pg, W, H, words) {
  const ar = words.filter((w) => /[\u0621-\u064A]/.test(w.text)).length;
  const la = words.filter((w) => /[A-Za-z]/.test(w.text)).length;
  if (!la || (ar < la * 2 && !(words.length <= 3 && la))) return false;
  let changed = false;
  for (const w of words) {
    if (!(/[A-Za-z]/.test(w.text) || /[٠-٩]\d|\d[٠-٩]/.test(w.text)) || /^[A-Z]{2,5}$/.test(w.text) || (EN_WORDS.test(w.text) && w.conf > 80 && w.text.length > 2) || /[@/]|\.[a-z]/.test(w.text)) continue;
    const h = w.y1 - w.y0; if (h < 10 || w.x1 - w.x0 < 8) continue;
    const { c, ink } = cropCanvas(pg, W, Math.max(0, w.x0 - 6), Math.max(0, w.y0 - 8), Math.min(W, w.x1 + 6), Math.min(H, w.y1 + 8), 20, h < 60 ? 1.5 : 1);
    if (ink < 25) continue;
    const r = await window.mz.ocr(await toPng(c), 7, 'ara');
    const t = (r.lines[0]?.text || '').trim();
    const arabic = (t.match(/[\u0621-\u064A]/g) || []).length;
    const real = w.conf > 88 && w.text.length > 4, odd = w.text.length <= 4 && !EN_WORDS.test(w.text);
    if (arabic >= 2 && r.lines[0].conf > (real ? 92 : odd ? 30 : Math.min(70, w.conf - 10))) { w.text = t; w.conf = Math.max(w.conf, r.lines[0].conf); changed = true; }
  }
  return changed;
}

// إطار الصفحة المزخرف وخط الترويسة/التذييل والكتابة العمودية بالحافة
function pageZones(bw, W, H) {
  const row = (y, x0, x1) => { let n = 0; for (let x = x0; x < x1; x++) n += bw[y * W + x]; return n / (x1 - x0); };
  const colRun = (x) => { let n = 0; for (let y = Math.round(H * 0.05); y < H * 0.95; y += 2) n += bw[y * W + x]; return n / (H * 0.45); };
  let L = 0, Rr = W, T = 0, B = H;
  for (let x = 0; x < W * 0.09; x++) if (colRun(x) > 0.3) L = x + 5;
  for (let x = W - 1; x > W * 0.91; x--) if (colRun(x) > 0.3) Rr = x - 5;
  for (let y = 0; y < H * 0.03; y++) if (row(y, 0, W) > 0.35) T = y + 5;
  for (let y = H - 1; y > H * 0.97; y--) if (row(y, 0, W) > 0.35) B = y - 5;
  // خط الترويسة: خط أفقي طويل بأعلى 16% من الصفحة، والتذييل بآخر 14%
  let head = 0, foot = H;
  const ln = (y) => { let run = 0, mx = 0, gap = 0; for (let x = L; x < Rr; x++) { if (bw[y * W + x]) { run += gap + 1; gap = 0; } else if (++gap > 6) { mx = Math.max(mx, run); run = 0; gap = 0; } } return Math.max(mx, run) / (Rr - L); };
  for (let y = T + Math.round(H * 0.012); y < H * 0.16; y++) if (ln(y) > 0.8) head = y + 4;
  for (let y = B - Math.round(H * 0.012); y > H * 0.86; y--) if (ln(y) > 0.8) foot = y - 4;
  // كتابة عمودية بالحافة (اسم المكتبة): عمود ضيق مفصول بفراغ عن النص
  for (const side of [0, 1]) {
    const at = (i) => (side ? Rr - 1 - i : L + i), lim = Math.round(W * 0.075), sum = [];
    for (let i = 0; i < lim; i++) { let n = 0; const x = at(i); for (let y = Math.max(T, head); y < Math.min(B, foot); y++) n += bw[y * W + x]; sum.push(n); }
    let i = 0; while (i < lim && sum[i] < 4) i++;
    const st = i; let en = i;
    while (en < lim && !(sum[en] < 12 && (sum[en + 1] ?? 0) < 12 && (sum[en + 2] ?? 0) < 12)) en++;
    const wd = en - st;
    if (st >= lim || en >= lim || wd < W * 0.012 || wd > W * 0.045) continue;
    const ys = []; for (let y = Math.max(T, head); y < Math.min(B, foot); y++) { let n = 0; for (let k = st; k < en; k++) n += bw[y * W + at(k)]; if (n) ys.push(y); }
    const span = ys.length ? ys[ys.length - 1] - ys[0] : 0;
    if (span > H * 0.08 && ys.length / span > 0.55) for (let y = ys[0]; y <= ys[ys.length - 1]; y++) for (let k = st; k < en; k++) bw[y * W + at(k)] = 0;
  }
  return { L, R: Rr, T, B, head, foot };
}
const blank = (bw, W, H, x0, y0, x1, y1) => { for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y1)); y++) bw.fill(0, y * W + Math.max(0, Math.round(x0)), y * W + Math.min(W, Math.round(x1))); };

// الفراغات الكبيرة داخل السطر = أعمدة (شطري قصيدة أو جدول بدون خطوط)
function lineCells(bw, W, l) {
  const h = l.y1 - l.y0, min = Math.max(W * 0.032, 1.15 * Math.min(h, W * 0.036)), out = [];
  const ya = Math.round(l.y0 + h * 0.12), yb = Math.round(l.y1 - h * 0.12);
  let st = -1, last = -1;
  for (let x = Math.max(0, Math.round(l.x0) - 4); x <= Math.min(W - 1, l.x1 + 4); x++) {
    let n = 0; for (let y = ya; y < yb; y++) n += bw[y * W + x];
    if (n < 2) continue;
    if (st < 0) st = x; else if (x - last > min) { out.push([st, last]); st = x; }
    last = x;
  }
  if (st >= 0) out.push([st, last]);
  return out.filter((c) => c[1] - c[0] > 8);
}

/**
 * يقرأ صفحة مصورة ويرجع عناصرها مرتبة من الأعلى: سطر / جدول / مربع / شريط ملون
 * canvas: صورة الصفحة الملونة
 */
export async function readPage(canvas, onStep) {
  onStep?.('تعديل الصفحة وتنظيفها من الشعارات والعلامة المائية');
  canvas = prepareScan(canvas).canvas;
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { bw, lum, bars } = binarize(ctx, W, H);
  const z = pageZones(bw, W, H);
  blank(bw, W, H, 0, 0, z.L, H); blank(bw, W, H, z.R, 0, W, H); blank(bw, W, H, 0, 0, W, z.T); blank(bw, W, H, 0, z.B, W, H);
  const seg = findSegments(bw, W, H);
  // مربع يغطي أغلب الصفحة = إطار مو جدول
  const tables = findTables(seg, W).filter((t) => !(t.cols.length <= 2 && t.x1 - t.x0 > W * 0.75 && t.y1 - t.y0 > H * 0.3) && !bars.some((b) => b.x0 < t.x1 && b.x1 > t.x0 && b.y0 < t.y1 && b.y1 > t.y0 && t.cols.length <= 2));
  eraseSegments(bw, W, H, seg.raw);
  const items = [];
  let pg = { bw, soft: softInk(bw, lum, W, H) };
  // الترويسة والتذييل نقراهم وحدهم (ناخذ منهم المادة والصف) وما يدخلون بالمحتوى
  let head = '';
  if (z.head) { const r = await ocrRegion(pg, W, z.L, z.T, z.R, z.head, 6); head = r.text || ''; blank(bw, W, H, 0, 0, W, z.head); }
  if (z.foot < H) blank(bw, W, H, 0, z.foot, W, H);
  // الأشرطة الملونة (عنوان بنص أبيض)
  for (const b of bars) {
    if (b.y1 < z.head || b.y0 > z.foot) continue;
    const { c, ink } = cropCanvas(pg, W, b.x0 + 4, b.y0 + 4, b.x1 - 4, b.y1 - 4, 16, 1);
    blank(bw, W, H, b.x0 - 6, b.y0 - 6, b.x1 + 6, b.y1 + 6);
    if (ink < 60) continue;
    let r = await window.mz.ocr(await toPng(c), 6);
    if (r.conf < 85 || /[A-Za-z]/.test(r.text)) { const q = await window.mz.ocr(await toPng(c), 6, 'ara'); if (q.conf > r.conf - 8 && letters(q.text) >= 3) r = q; }
    const ls = r.lines.filter((l) => l.conf > 45).map((l) => clean(l.text)).filter((t) => letters(t) > 2);
    if (ls.length) items.push({ kind: 'bar', y: b.y0, text: ls.join(' — '), wide: (b.x1 - b.x0) / W, conf: r.conf });
  }
  // الجداول والإطارات
  for (const t of tables) {
    if (t.y1 < z.head || t.y0 > z.foot) continue;
    onStep?.('قراءة الجدول');
    // نقرأ الجدول كله مرة وحدة (بعد مسح خطوطه) ونوزع كل كلمة على خليتها حسب موقعها
    const r = await ocrRegion(pg, W, Math.round(t.x0) + 2, Math.round(t.y0) + 2, Math.round(t.x1) - 2, Math.round(t.y1) - 2, 6);
    if (hasArabic(r.words)) await fixLatin(pg, W, H, r.words);
    const words = (r.words || []).filter((w) => clean(w.text) && w.conf > 20);
    const rows = [];
    for (let ri = 0; ri + 1 < t.rows.length; ri++) {
      const ya = t.rows[ri], yb = t.rows[ri + 1];
      if (yb - ya < 14) continue;
      const mid = (ya + yb) / 2;
      // الأعمدة الموجودة فعلاً بهذا الصف (الخلايا المدموجة ما بيها خط)
      const cols = t.cols.filter((x) => t.vs.some((v) => Math.abs(v.x - x) < 15 && v.y0 <= mid && v.y1 >= mid));
      if (cols.length < 2) continue;
      const cells = [];
      for (let c = 0; c + 1 < cols.length; c++) {
        const inCell = words.filter((w) => { const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2; return cx >= cols[c] && cx < cols[c + 1] && cy >= ya && cy < yb; });
        // نحافظ على ترتيب القراءة اللي طلّعه المحرك (يعرف اتجاه العربي والإنكليزي)
        const byLine = [];
        for (const w of inCell) { let g = byLine.find((g) => Math.abs(g.y - (w.y0 + w.y1) / 2) < (w.y1 - w.y0) * 0.7); if (!g) byLine.push(g = { y: (w.y0 + w.y1) / 2, ws: [] }); g.ws.push(w); }
        byLine.sort((a, b) => a.y - b.y);
        cells.push(clean(byLine.map((g) => g.ws.map((w) => w.text).join(' ')).join(' ')));
      }
      rows.push(cells.reverse());
    }
    // كل الخلايا نشيلها من الصفحة حتى ما تنقرى مرتين
    blank(bw, W, H, t.x0 - 2, t.y0 - 2, t.x1 + 3, t.y1 + 3);
    if (!rows.length) continue;
    const oneCell = rows.every((r) => r.length === 1);
    if (oneCell) items.push({ kind: 'box', y: t.y0, text: rows.map((r) => r.join(' ')).join(' ') });
    else items.push({ kind: 'table', y: t.y0, rows });
  }
  // بقية النص
  onStep?.('قراءة نص الصفحة');
  pg = { bw, soft: softInk(bw, lum, W, H) };
  const ox = Math.max(0, z.L), rest = await ocrRegion(pg, W, ox, Math.max(z.T, z.head), z.R, Math.min(z.B, z.foot), 4);
  const used = [];
  for (const [li, l] of rest.lines.entries()) {
    let ws = (rest.words || []).filter((w) => w.line === li);
    // سطر انقرى مرتين (تداخل)
    if (used.some((u) => Math.min(u.y1, l.y1) - Math.max(u.y0, l.y0) > 0.7 * Math.min(u.y1 - u.y0, l.y1 - l.y0) && Math.min(u.x1, l.x1) - Math.max(u.x0, l.x0) > 0.6 * (l.x1 - l.x0))) continue;
    const cells = lineCells(bw, W, l);
    // سطر ثقته ضعيفة: نقراه وحده مكبّر وناخذ القراءة الأحسن
    if (cells.length < 2 && (l.conf < 82 || (l.conf < 91 && l.y1 - l.y0 > 75)) && l.y1 - l.y0 > 14 && l.x1 - l.x0 > 60 && letters(l.text) > 4) {
      const h0 = l.y1 - l.y0, y0 = Math.max(0, l.y0 - 4), y1 = Math.min(H, l.y1 + 4), x0 = Math.max(0, l.x0 - 8), x1 = Math.min(W, l.x1 + 8);
      const { c } = cropCanvas(pg, W, x0, y0, x1, y1, 16, h0 > 70 ? 56 / h0 : h0 < 60 ? 1.6 : 1.2);
      const again = await window.mz.ocr(await toPng(c), 7);
      const g = again.lines[0];
      if (g && g.conf > l.conf + 3 && letters(g.text) >= letters(l.text) * 0.75) { l.text = again.lines.map((q) => q.text).join(' '); l.conf = g.conf; ws = []; }
    }
    let parts = null;
    if (cells.length > 1) {
      // كل عمود نقراه وحده: أدق بهواي للشعر والجداول الملونة
      parts = [];
      for (const [a, b] of cells.slice().reverse()) {
        const { c } = cropCanvas(pg, W, Math.max(0, a - 8), Math.max(0, l.y0 - 5), Math.min(W, b + 8), Math.min(H, l.y1 + 5), 18, 1);
        const inside = ws.filter((w) => { const cx = (w.x0 + w.x1) / 2; return cx >= a - 6 && cx <= b + 6; });
        const c0 = inside.length ? inside.reduce((s, w) => s + w.conf, 0) / inside.length : 0;
        let t = inside.map((w) => w.text).join(' '), cf = c0;
        const latin = inside.some((w) => /[A-Za-z]/.test(w.text)) && !inside.every((w) => /^[A-Za-z.,()\-]+$/.test(w.text));
        if (c0 < 90 || latin) for (const lang of latin ? ['ara'] : ['mix', 'ara']) { const g = await window.mz.ocr(await toPng(c), 7, lang), q = g.lines[0]; if (q && letters(q.text) >= Math.max(1, letters(t) * 0.7) && (q.conf > cf + 1 || (latin && q.conf > 40))) { t = g.lines.map((k) => k.text).join(' '); cf = q.conf; } }
        parts.push({ text: clean(t), x0: a, x1: b, conf: cf });
      }
      parts = parts.filter((q) => letters(q.text) > 0 || /\d|[٠-٩]/.test(q.text));
      if (parts.length < 2) parts = null; else l.text = parts.map((q) => q.text).join(' ');
    } else if (/[A-Za-z]/.test(l.text) && hasArabic([l])) {
      if (!ws.length) { // انقرى السطر مرة ثانية: نجرب القارئ العربي وحده على السطر كله
        const { c } = cropCanvas(pg, W, Math.max(0, l.x0 - 8), Math.max(0, l.y0 - 4), Math.min(W, l.x1 + 8), Math.min(H, l.y1 + 4), 16, 1.2);
        const g = await window.mz.ocr(await toPng(c), 7, 'ara');
        if (g.lines[0] && g.lines[0].conf > l.conf - 6 && letters(g.text) > letters(l.text) * 0.7 && isLatin(l.text) === false) l.text = g.lines.map((q) => q.text).join(' ');
      } else if (await fixLatin(pg, W, H, ws)) l.text = ws.map((w) => w.text).join(' ');
    }
    const text = clean(l.text);
    used.push(l);
    if (text) items.push({ kind: 'line', y: l.y0, yb: l.y1, text, h: l.y1 - l.y0, x0: cells.length ? cells[0][0] : l.x0, x1: cells.length ? cells[cells.length - 1][1] : l.x1, conf: l.conf, pageW: W, pageH: H, parts });
  }
  items.sort((a, b) => a.y - b.y);
  return { items, W, H, head, L: z.L, R: z.R };
}

// ---------- التنظيف والترتيب ----------
export const DEFAULT_REMOVE = ['قناة', 'نضمام', 'facebook', 'فيس بوك', 'الفيس بوك', 'telegram', 'تيليكرام', 'التليكرام', 'تلكرام', 'youtube', 'youtupe', 'يوتيوب', 'للانضمام', 'قناتنا', 'معرف القناة', 'المعرف التالي', 'instagram', 'انستكرام', 'واتساب', 'whatsapp'];
const JUNK_RE = /(https?:|www\.|\.com\b|com\/|\.me\/|\/groups\/|\/c\/|groups\/|@[a-z0-9_]{3,}|\b07\d{8,9}\b|\b\+?964\d{6,}\b|^[A-Za-z0-9_.]*\/[A-Za-z0-9_.\/]*$)/i;
const keyOf = (t) => t.replace(/[\d٠-٩\s.,:;!?()\-_\/|'"«»…]+/g, '').toLowerCase();
const letters = (t) => (t.match(/[ء-يA-Za-z]/g) || []).length;
// سطر أغلب كلماته مكسورة (من زخرفة أو صورة) = نشيله
const EN_WORDS = /^(the|and|of|to|a|in|is|you|that|it|he|was|for|on|are|as|with|his|they|i|at|be|this|have|from|or|one|had|by|word|but|not|what|all|were|we|when|your|can|said|there|use|an|each|which|she|do|how|their|if|will|up|other|about|out|many|then|them|these|so|some|her|would|make|like|him|into|time|has|look|two|more|go|see|no|way|could|my|than|first|been|call|who|its|now|find|long|down|day|did|get|come|made|may|part|where|why|whose|whom|often|much)$/i;
function gibberish(t) {
  const toks = t.split(/\s+/).filter(Boolean);
  if (toks.length < 4) return false;
  let bad = 0;
  const ar = (t.match(/[\u0621-\u064A]/g) || []).length, la = (t.match(/[A-Za-z]/g) || []).length;
  for (const w of toks) {
    const c = w.replace(/[^\u0621-\u064AA-Za-z]/g, '');
    if (!c) { bad += 0.5; continue; }
    const isLat = /[A-Za-z]/.test(c);
    if (c.length <= 2 && !EN_WORDS.test(c) && !/^(و|أو|في|من|عن|على|لا|ما|هو|هي|ان|إن|أن|ثم|او|كل|قد|لم|لن)$/.test(c)) bad++;
    else if (/[A-Z]{2,}[a-z]|[a-z][A-Z]/.test(c)) bad++;
    else if (isLat && /^[A-Z]{2,5}$/.test(c) && !/^(UN|USA|UK|TV|PC|OK|DNA|NASA|IRAQ)$/.test(c)) bad++;
    else if (isLat && ar > la * 2 && !EN_WORDS.test(c) && toks.length > 6) bad += 0.6;
  }
  return bad / toks.length > 0.45;
}
const isLatin = (t) => (t.match(/[A-Za-z]/g) || []).length > (t.match(/[ء-ي]/g) || []).length;

const west = (t) => t.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const PHONE = /(?:^|\D)(?:0|964)?7[3-9]\d{8}(?:\D|$)/g;
const SUBJECTS = ['اللغة العربية', 'اللغة الانكليزية', 'اللغة الإنكليزية', 'التربية الاسلامية', 'التربية الإسلامية', 'الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'الاحياء', 'التاريخ', 'الجغرافية', 'الجغرافيا', 'الاقتصاد', 'الاجتماعيات', 'الحاسوب', 'الفلسفة', 'علم النفس', 'المحاسبة', 'الاحصاء', 'الإحصاء', 'قواعد اللغة', 'الأدب'];
const GRADE = /(?:لل|ال)?صف\s+(?:ال[ء-ي]+\s*){1,3}/;
const QSTART = /^(علل|عدد|عرف|عرّف|اذكر|أذكر|ما |ماذا|ماهي|ماهو|مااسم|ما\S+ر |من هو|من هي|متى|أين|اين|كيف|لماذا|هل |كم |اشرح|وضح|قارن|احسب|أوجد|اوجد|بيّن|اثبت|أثبت|املأ|أكمل|اكمل|اختر|ارسم|استخرج|أعرب|اعرب|صحح|بماذا|لمن|الى أين|إلى أين|الى اين|لم |أي |اي )/;
const MARK = /^\s*(?:[*•●▪◆✱٭]+|[\-–—]+(?=\s))\s*/;
const NUM = /^\s*\(?\s*(\d{1,2})\s*[)\-–—.ـ:]+\s*(?=\S)/;
const BADNUM = /^\s*(?:["'؟?/\\»«*]{1,2}\s*[-–.]\s*|[0oO"'؟?]\s+|رذ\s+)(?=[ء-ي])/; // رقم انقرى غلط (٢ ← ؟)
const strip2 = (t) => t.replace(/^[\s(*«"]+(?=\S)/, (m) => (/\(\(|\*/.test(m) ? '' : m)).replace(/[\s)*»"]+$/, (m) => (/\)\)|\*/.test(m) ? '' : m)).trim();

/**
 * pages: نتائج readPage لكل الصفحات
 * opts.remove: كلمات/عبارات تنحذف الأسطر اللي بيها
 * يرجع نص بصيغة الملزمة
 */
export function pagesToMarkup(pages, opts = {}) {
  const remove = (opts.remove || DEFAULT_REMOVE).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const out = [];
  let author = '';
  // أسطر تتكرر بأغلب الصفحات (ترويسة/تذييل الملزمة الأصلية) حتى لو اختلفت قراءتها شوي
  const freq = new Map();
  pages.forEach((p) => {
    const seen = new Set();
    p.items.forEach((it) => { if (it.kind === 'line') { const k = keyOf(it.text); if (k.length > 3 && !seen.has(k)) { seen.add(k); freq.set(k, (freq.get(k) || 0) + 1); } } });
  });
  const near = (a, b) => {
    if (Math.abs(a.length - b.length) > 4) return false;
    const m = new Map(); for (let i = 0; i < a.length - 1; i++) m.set(a.slice(i, i + 2), (m.get(a.slice(i, i + 2)) || 0) + 1);
    let hit = 0; for (let i = 0; i < b.length - 1; i++) { const k = b.slice(i, i + 2), v = m.get(k); if (v) { hit++; m.set(k, v - 1); } }
    return hit * 2 / Math.max(1, a.length + b.length - 2) > 0.68;
  };
  const base = [...freq];
  if (base.length < 8000) for (const [k] of base) if (k.length > 5) { let s = 0; for (const [q, v] of base) if (q === k || (q.length > 5 && near(k, q))) s += v; freq.set(k, s); }
  const repeatMin = Math.max(2, Math.ceil(pages.length * 0.25));
  const allH = pages.flatMap((p) => p.items.filter((i) => i.kind === 'line' && letters(i.text) > 6).map((i) => i.h)).sort((a, b) => a - b);
  const medH = allH[Math.floor(allH.length / 2)] || 30;
  const isAd = (t) => (west(t).match(PHONE) || []).length > 0 || JUNK_RE.test(t) || remove.some((w) => t.toLowerCase().includes(w));
  const junkLine = (t) => isAd(t) || letters(t) < 2 || /^[\d٠-٩\s\-–.]+$/.test(t);
  // المادة والصف من الترويسة أو الغلاف
  const edgeText = pages.flatMap((p) => p.items.filter((i) => i.kind === 'line' && (i.y < i.pageH * 0.08)).map((i) => i.text));
  const heads = pages.map((p) => p.head || '').join('\n') + '\n' + edgeText.join('\n') + '\n' + pages.slice(0, 1).flatMap((p) => p.items.map((i) => i.text || '')).join('\n');
  const cover = (pages[0]?.items || []).map((i) => i.text || '').join('\n');
  const vote = (arr) => { const m = new Map(); arr.forEach((x) => x && m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || ''; };
  const subject = vote(SUBJECTS.flatMap((x) => Array(heads.replace(/مدرسة\s+\S+/g, '').split(x).length - 1).fill(x)));
  const grade = vote(heads.split('\n').map((l) => l.match(GRADE)?.[0]?.replace(/^لل?صف/, 'الصف').replace(/\s+/g, ' ').replace('المهنى', 'المهني').trim()));
  const headWords = new Set(); // كلمات الترويسة (اسم المدرس والمكتبة) المكررة
  { const m = new Map(); pages.forEach((p) => new Set((p.head || '').match(/[ء-ي]{4,}/g) || []).forEach((w) => m.set(w, (m.get(w) || 0) + 1))); m.forEach((n, w) => { if (n >= repeatMin && n > 1 && !(subject + ' ' + grade).includes(w)) headWords.add(w); }); }
  const authorRe = /(?:إعداد|اعداد|تأليف|تاليف)\s*(?:الأستاذ|الاستاذ|الست|المدرس|د\.?)?\s*[:：]?\s*([ء-ي\s]{4,40}?)(?=\s*[:：|]|\s*\d|$)/;

  // أسطر الحافة (أعلى/أسفل) بنفس المكان بأغلب الصفحات = ترويسة أو ترقيم، حتى لو انقرت مشوهة
  const band = (it) => (it.y > it.pageH * 0.925 || it.yb < it.pageH * 0.06) && letters(it.text) < 70 ? Math.round(it.y / it.pageH * 60) : 0;
  const bands = new Map(); pages.forEach((p) => new Set(p.items.filter((i) => i.kind === 'line').map(band)).forEach((b) => b && bands.set(b, (bands.get(b) || 0) + 1)));
  const atBand = (it) => { const b = band(it); return b && (bands.get(b) || 0) + (bands.get(b - 1) || 0) + (bands.get(b + 1) || 0) >= Math.max(2, pages.length * 0.3); };
  let lastNum = 0, exNo = 0;
  pages.forEach((p, pi) => {
    // صفحة غلاف أو إعلان: بيها أرقام هواتف أو كلام مكتبات ونصها قليل
    const all = p.items.map((i) => i.text || (i.rows || []).flat().join(' ')), joined = west(all.join('\n'));
    const phones = (joined.match(PHONE) || []).length, shop = (joined.match(/استنساخ|قرطاسية|طباعة|توصيل|للاستفسار|للحجز|مكتبة|دورات تقوية|فروعنا|اطلب نسختك/g) || []).length;
    if (opts.dropAdPages !== false && ((phones && shop) || phones > 1 || shop >= 3) && p.items.length < 26 && letters(p.items.filter((i) => i.rows || !(isAd(i.text || '') || /استنساخ|قرطاسية|طباعة|توصيل|مكتبة|نسختك|دورات/.test(i.text || ''))).map((i) => i.text || (i.rows || []).flat().join(' ')).join(' ')) < 230) return;

    // الغلاف القديم: نص قليل وعناوين كبيرة (نسوي غلاف جديد بداله)
    if (opts.dropAdPages !== false && pi === 0 && pages.length > 3 && letters(joined) < 420 && !/؟/.test(joined) && ((phones && !p.items.some((i) => i.kind === 'line' && i.x1 - i.x0 > p.W * 0.6)) || /اعداد|إعداد|الصف|للصف|ملزمة|قصائد|تأليف/.test(joined))) return;
    const lines = [];
    let kept = 0, total = 0, adHits = 0;
    for (const it of p.items) {
      total++;
      if (it.kind === 'table') {
        // اتجاه الجدول: إذا أغلب الخلايا عربي نخلي العمود الأول يمين
        const rows = it.rows.filter((r) => r.some((c) => letters(c) > 0)).map((r) => r.map((c) => c.replace(/\|/g, '/')));
        if (!rows.length) continue;
        const w = Math.max(...rows.map((r) => r.length)), pad = (r) => { r = r.slice(); while (r.length < w) r.push(''); return r; };
        const ar = rows.flat().filter((c) => !isLatin(c)).length >= rows.flat().length / 2;
        lines.push({ table: rows.map((r) => (ar ? pad(r) : pad(r).reverse())), y: it.y });
        kept++; continue;
      }
      let t = it.text;
      const am = (p === pages[0] || it.y < p.H * 0.1) && t.match(authorRe);
      if (am && !author) author = am[1].trim();
      if (it.kind === 'line') {
        const edge = it.y < it.pageH * 0.12 || it.y > it.pageH * 0.88;
        if (((freq.get(keyOf(t)) || 0) >= repeatMin && edge) || atBand(it)) continue;
        if (am && edge) continue;
        if ((it.conf < 35 && letters(t) < 12) || (it.conf < 62 && letters(t) < 9)) continue;
        const ws = t.match(/[ء-ي]{4,}/g) || [];
        if (t.length < 90 && ws.filter((w) => headWords.has(w)).length >= 2) { adHits++; continue; }
      }
      if (junkLine(t)) { if (isAd(t)) adHits++; continue; }
      if (!it.parts && gibberish(t)) continue;
      t = t.replace(/(\S)\s+؟\s*[-–]\s*(?=[ء-ي])/g, '$1 2- '); // «٢-» انقرت «؟-»
      kept++;
      lines.push({ ...it, t });
    }
    if (opts.dropAdPages !== false && ((total >= 4 && kept / total < 0.3) || (adHits >= 3 && kept <= 7))) return;

    // هوامش النص بالصفحة
    const xs = lines.filter((l) => l.kind === 'line' && l.x1 - l.x0 > p.W * 0.3);
    const q = (arr, f) => arr.sort((a, b) => a - b)[Math.floor(arr.length * f)];
    const left = xs.length ? q(xs.map((l) => l.x0), 0.1) : p.W * 0.08, right = xs.length ? q(xs.map((l) => l.x1), 0.9) : p.W * 0.92;
    const mid = (left + right) / 2, span = right - left;
    const push = (...a) => out.push('', ...a, '');

    // 1) مجموعات الأعمدة (قصيدة أو جدول بدون خطوط)
    const group = new Array(lines.length).fill(0);
    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].parts || group[i]) continue;
      const n = lines[i].parts.length; let j = i, miss = 0, end = i;
      while (j + 1 < lines.length && lines[j + 1].kind === 'line' && lines[j + 1].y - lines[end].y < medH * 6) {
        j++;
        const r = lines[j];
        if (r.parts && (r.parts.length === n || (n === 2 && r.parts.length === 3 && letters(r.t) > 26) || (n > 2 && Math.abs(r.parts.length - n) === 1))) { end = j; miss = 0; }
        else if (!r.parts && n === 2 && r.x0 < left + span * 0.3 && r.x1 > right - span * 0.3 && !/؟$/.test(r.t) && letters(r.t) > 14 && ++miss < 2) continue;
        else break;
      }
      if (end - i >= (n > 2 ? 1 : 2)) for (let k = i; k <= end; k++) group[k] = i + 1;
    }
    const emitGroup = (rows) => {
      // شطر انقسم بالغلط: ندمجه حسب مكان الفراغ الوسطي للأسطر الباقية
      const two = rows.filter((r) => r.parts && r.parts.length === 2);
      if (two.length > rows.length * 0.5) {
        const g = q(two.map((r) => (r.parts[0].x0 + r.parts[1].x1) / 2), 0.5);
        for (const r of rows) if (r.parts && r.parts.length > 2) {
          const side = (f) => r.parts.filter((c) => ((c.x0 + c.x1) / 2 > g) === f), join = (a) => ({ text: a.map((c) => c.text).join(' '), x0: Math.min(...a.map((c) => c.x0)), x1: Math.max(...a.map((c) => c.x1)) });
          const a = side(true), b = side(false); if (a.length && b.length) r.parts = [join(a), join(b)];
        }
      }
      const n = Math.max(...rows.map((r) => (r.parts ? r.parts.length : 0)));
      const ok = rows.filter((r) => r.parts);
      const long = ok.flatMap((r) => r.parts).filter((c) => letters(c.text) >= 9).length / Math.max(1, ok.flatMap((r) => r.parts).length);
      if (n === 2 && long > 0.6 && !rows.some((r) => /^\s*\(?\d+\s*[-.)]/.test(west(r.t)))) {
        push(...rows.map((r) => {
          let a, b;
          if (r.parts) [a, b] = r.parts.map((c) => c.text);
          else { const w = r.t.split(' '), k = Math.ceil(w.length / 2); a = w.slice(0, k).join(' '); b = w.slice(k).join(' '); } // شطرين التصقوا بالقراءة
          return `~ ${a.replace(/~/g, '')} ~~ ${(b || '').replace(/~/g, '')}`;
        }));
        return;
      }
      // أعمدة الجدول حسب مواقعها
      const cen = []; for (const r of ok) for (const c of r.parts) { const x = (c.x0 + c.x1) / 2; const g = cen.find((g) => Math.abs(g.x - x) < span * 0.09); if (g) { g.x = (g.x * g.n + x) / (g.n + 1); g.n++; } else cen.push({ x, n: 1 }); }
      const cols = cen.filter((c) => c.n >= Math.max(2, ok.length * 0.35)).sort((a, b) => b.x - a.x);
      if (cols.length < 2) { for (const r of rows) push(r.t); return; }
      const tb = rows.map((r) => { const row = cols.map(() => ''); for (const c of r.parts || [{ text: r.t, x0: r.x0, x1: r.x1 }]) { const x = (c.x0 + c.x1) / 2; let k = 0; cols.forEach((g, i) => { if (Math.abs(g.x - x) < Math.abs(cols[k].x - x)) k = i; }); row[k] = (row[k] + ' ' + c.text.replace(/\|/g, '/')).trim(); } return row; });
      push(tb.map((r, i) => '| ' + r.join(' | ') + ' |' + (i ? '' : '\n|' + r.map(() => '---').join('|') + '|')).join('\n'));
    };

    // 2) فقرات: السطر يكمل اللي قبله فقط إذا اللي قبله واصل للهامش اليسار
    let para = null;
    const flush = () => { if (para) emitPara(para.t); para = null; };
    // «تمرين ( ٢ )» والرقم ضاع بالقراءة: نكمل الترقيم بالتسلسل
    const exercise = (x) => { const m = west(x).match(/^(تمرين|التمرين|تمرير|تدريب)\s*[()\[\]\s]*(\d{1,2})?[()\[\]\s]*(.*)$/); if (!m || (!m[2] && !/[()]/.test(x.slice(0, 16)))) return west(x); exNo = m[2] && (+m[2] === exNo + 1 || !exNo) ? +m[2] : exNo + 1; return `تمرين (${exNo}) ${m[3]}`.trim(); };
    const emitPara = (raw) => {
      let t = raw.replace(/\s+([:.،؛؟!])/g, '$1').trim(), m;
      const star = MARK.test(t); t = t.replace(MARK, '');
      let w = west(t.slice(0, 7)) + t.slice(7);
      if (/^(ملاحظة|ملاحظه|تنبيه)(\s+مهمة)?\s*[:：\-/؛]/.test(t)) return push('>! ' + t.replace(/^(ملاحظة|ملاحظه|تنبيه)(\s+مهمة)?[\s:：\-/؛]*/, ''));
      if (/^(تمرين|تمرير(?=\s*[(\d])|التمرين|تدريب|نشاط|التمرينات|التمارين|التمريفات)(\s|$)/.test(t)) { lastNum = 0; const c = t.match(/^(.{6,120}?[:؟])\s*(\S.{12,})$/); push('## ' + exercise(c ? c[1] : t).replace(/[:：]$/, '')); if (c) push(c[2]); return; }
      const sq = w.match(/^س\s*(\d{0,2})\s*[\/\-:]\s*(.+)$/);
      if (sq || ((star || QSTART.test(w.replace(NUM, '')) || /؟/.test(t)) && /؟/.test(t) && t.indexOf('؟') < 230)) {
        const full = sq ? `س${sq[1]}/ ${sq[2]}` : w, k = full.lastIndexOf('؟');
        let qn = k > 0 ? full.slice(0, k + 1) : full, an = k > 0 ? full.slice(k + 1).trim() : '';
        if (k > 0 && letters(an) < 3) an = '';
        if (/^(او|أو)\s/.test(an) && an.length < 90) { qn += ' ' + an + '؟'; an = ''; }
        push('Q: ' + qn.replace(/\s*؟/g, '؟'));
        if (an) push(/^ج\s*[\/\-:]/.test(an) ? 'A: ' + an.replace(/^ج\s*[\/\-:]\s*/, '') : an);
        lastNum = 0; return;
      }
      if (/^ج\s*\d{0,2}\s*[\/:]/.test(w)) return push('A: ' + w.replace(/^ج\s*\d{0,2}\s*[\/:\-]+\s*/, ''));
      m = w.match(NUM);
      if (m || (BADNUM.test(t) && lastNum)) {
        const body = m ? w.slice(m[0].length) : t.replace(BADNUM, ''); let n = m ? +m[1] : lastNum + 1;
        if (n !== 1 && n !== lastNum + 1 && lastNum && n < 40) n = lastNum + 1; // الرقم انقرى غلط
        if (n !== 1 && !lastNum && !/^(علل|عدد|ما |من )/.test(body)) return push(label(body)); // بداية الترقيم ضاعت
        if (/^(علل|عدد|عرف|اذكر|أعرب|اعرب|استخرج|قارن|احسب|وضح|اشرح|بين |ما |من )/.test(body) && body.length < 150) { lastNum = n; return push(`Q: ${n}- ${body}`); }
        // «١- كذا ٢- كذا ٣- كذا» بسطر واحد تبقى سطر
        lastNum = n; out.push(`${n}. ${label(body)}`); return;
      }
      if (star) { out.push('- ' + label(t)); return; }
      const short = t.length < 70;
      if (/^(علل|أمثلة|امثلة|الشرح|الحل|الإعراب|الاعراب|مميزات [ء-ي ]{3,40}|شروط [ء-ي ]{3,40})\s*[:.]?$/.test(t)) { lastNum = 0; return push('## ' + t.replace(/[\s:.]+$/, '')); }
      if (short && /[:：]\s*[-–]?$/.test(t)) { lastNum = 0; return push('## ' + t.replace(/\s*[:：]\s*[-–]?$/, '')); }
      if (/^(أولا|أولاً|اولا|اولاً|ثانيا|ثانياً|ثالثا|ثالثاً|رابعا|رابعاً|خامسا|خامساً|سادسا|سادساً|سابعا|سابعاً|ثامنا|تاسعا|عاشرا)\s*[-:–/]/.test(t) && short) { lastNum = 0; return push('# ' + t); }
      if (/^(النوع|الفصل|الوحدة|الدرس|المحاضرة|الباب)\s/.test(t) && short) { lastNum = 0; return push('# ' + t); }
      if (isLatin(t) && (m = t.match(/^(.{4,}?\?)\s*(.{2,})$/)) && !/\?.*\?/.test(m[2])) return out.push(`EX: ${m[1].replace(/^[^A-Za-z(]+/, '')} => ${m[2]}`);
      push(label(t));
    };
    // «مدرسة الاحياء:- كذا» → التسمية غامقة
    const label = (t) => t.replace(/^([ء-ي][^:.،؟]{2,42}?)\s*[:：]\s*[-–]\s*(?=\S)/, (m, a) => `**${a}:** `);

    const starts = (t) => { const w = west(t.slice(0, 7)) + t.slice(7); return MARK.test(t) || NUM.test(w) || BADNUM.test(t) || /^(س|ج)\s*\d{0,2}\s*[\/:]/.test(w) || /^(ملاحظة|ملاحظه|تنبيه|تمرين|مثال|مثل|شرط|روادها|أولاً|ثانياً|ثالثاً|اولاً)(\s|[:/(\-]|$)/.test(t) || /^[ء-ي]\s*[-–.]\s/.test(t); };
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i], prev = lines[i - 1];
      if (group[i]) { flush(); const g = group[i], rows = []; while (i < lines.length && group[i] === g) rows.push(lines[i++]); i--; emitGroup(rows); lastNum = 0; continue; }
      if (L.table) { flush(); push(L.table.map((r, k) => '| ' + r.join(' | ') + ' |' + (k ? '' : '\n|' + r.map(() => '---').join('|') + '|')).join('\n')); continue; }
      if (L.kind === 'bar') { flush(); lastNum = 0; const t = strip2(L.t).replace(/[.،:]+$/, ''); push(/^(مدرسة|للشاعر|الشاعر|شاعر)/.test(t) ? '#### ' + t : '## ' + t); continue; }
      if (L.kind === 'box') { flush(); push((L.t.length < 110 ? '# ' : '> ') + L.t); continue; }
      const t = L.t, cx = (L.x0 + L.x1) / 2, wd = L.x1 - L.x0;
      if (/^\(\(.{2,60}\)\)$/.test(t) && !L.parts) { flush(); lastNum = 0; push('# ' + strip2(t)); continue; }
      // أبيات شطر واحد تحت بعض (شعر حر): نرتبها شطرين
      const verse = (l) => l && l.kind === 'line' && !l.parts && l.x1 - l.x0 < span * 0.55 && Math.abs((l.x0 + l.x1) / 2 - mid) < span * 0.16 && letters(l.t) > 8 && !starts(l.t) && !/^\(\(/.test(l.t);
      if (verse(L)) { let j = i; while (verse(lines[j + 1]) && lines[j + 1].y - lines[j].yb < medH * 1.6) j++; if (j - i >= 4) { flush(); lastNum = 0; const v = lines.slice(i, j + 1).map((l) => l.t.replace(/~/g, '')), r = []; for (let k = 0; k < v.length; k += 2) r.push(`~ ${v[k]} ~~ ${v[k + 1] || ''}`); push(...r); i = j; continue; } }
      const centered = Math.abs(cx - mid) < span * 0.06 && wd < span * 0.62 && L.x0 > left + span * 0.14 && L.x1 < right - span * 0.14;
      const huge = L.h > medH * 1.75, tall = L.h > medH * 1.35;
      if ((centered && t.length < 75) || (huge && t.length < 60)) {
        flush(); lastNum = 0;
        const c = strip2(t), lp = out.slice(-3).find((x) => x);
        // سطر ثاني تحت العنوان مباشرة بين قوسين = تكملة العنوان
        if (prev && L.y - prev.yb < medH * 0.9 && /^# /.test(lp || '') && /^\(/.test(t)) { for (let k = out.length - 1; k >= 0; k--) if (out[k] === lp) { out[k] += ' ' + c; break; } continue; }
        if (/\(\(|\)\)/.test(t) || huge) exNo = 0;
        push((/\(\(|\)\)/.test(t) || huge || L.y < p.H * 0.14 ? '# ' : '## ') + c.replace(/[:：]$/, '')); continue;
      }
      const full = para && para.last.x0 < left + span * 0.13;
      const gap = para ? L.y - para.last.yb : 0;
      if (!para || starts(t) || !full || /[؟?]\s*$/.test(para.t) || gap > medH * 1.5 || (tall && t.length < 60)) { flush(); para = { t, last: L }; } else { para.t += ' ' + t; para.last = L; }
    }
    flush();
    out.push('');
  });
  const md = out.join('\n').replace(/\n{3,}/g, '\n\n');
  const meta = [subject && `@title: ${subject}`, subject && `@subject: ${subject}`, grade && `@grade: ${grade}`, author && `@author: ${author}`].filter(Boolean).join('\n');
  return (meta ? meta + '\n\n' : '') + md;
}
