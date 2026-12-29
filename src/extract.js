// قراءة الملفات: PDF / وورد / نص / صور / HTML → وحدات (نص أو صور صفحات)
import * as pdfjs from '../node_modules/pdfjs-dist/legacy/build/pdf.mjs';
import { htmlToMarkup, textToMarkup } from './booklet.js';
import { readPage, pagesToMarkup, DEFAULT_REMOVE } from './ocr.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs', import.meta.url).href;
const PDF_OPTS = {
  cMapUrl: new URL('../node_modules/pdfjs-dist/cmaps/', import.meta.url).href, cMapPacked: true,
  standardFontDataUrl: new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url).href,
};

export const IMG_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'];
export const kindOf = (ext) => ext === 'pdf' ? 'pdf' : ext === 'docx' ? 'docx' : ['txt', 'md'].includes(ext) ? 'txt' : ['html', 'htm'].includes(ext) ? 'html' : IMG_EXT.includes(ext) ? 'image' : ext === 'waraq' || ext === 'mustawda' ? 'project' : 'other';

const b64 = (u8) => {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const decodeText = (u8) => {
  for (const enc of ['utf-8', 'windows-1256']) {
    try { return new TextDecoder(enc, { fatal: true }).decode(u8); } catch {}
  }
  return new TextDecoder('utf-8').decode(u8);
};

// هل نص الـ PDF مكسور (مسح ضوئي أو خط عربي بدون ترميز صحيح)؟
export function textQuality(t) {
  const ar = (t.match(/[ء-ي]/g) || []).length;
  const odd = (t.match(/[ٮٯںڡی٠-٩ﭐ-﷿ﹰ-﻿]/g) || []).length;
  const latin = (t.match(/[A-Za-z]/g) || []).length;
  const repl = (t.match(/[�\u0000-\u0008]/g) || []).length;
  return { len: t.replace(/\s/g, '').length, broken: ar > 20 ? odd / ar : 0, latin, repl };
}

async function pageImage(page, scale = 1.7) {
  const vp = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const url = c.toDataURL('image/jpeg', 0.82);
  return url.split(',')[1];
}

function pageText(content) {
  // نجمع العناصر بأسطر حسب موقعها العمودي
  const rows = [];
  for (const it of content.items) {
    if (!it.str) continue;
    const y = Math.round(it.transform[5]);
    let r = rows.find((x) => Math.abs(x.y - y) <= 3);
    if (!r) rows.push(r = { y, items: [] });
    r.items.push({ x: it.transform[4], s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    const rtl = r.items.some((i) => /[؀-ۿ]/.test(i.s));
    r.items.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x));
    return r.items.map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim();
  }).filter(Boolean).join('\n');
}

/**
 * يرجع { units:[{kind:'text',text,label}|{kind:'image',mimeType,data,label}], quick: markup, pages }
 * readMode: auto | text | images
 */
export async function extractFile(file, { readMode = 'auto', onStep } = {}) {
  const kind = kindOf(file.ext);
  if (kind === 'pdf') {
    const pdf = await pdfjs.getDocument({ data: file.data.slice(), ...PDF_OPTS }).promise;
    const n = pdf.numPages;
    const texts = [];
    for (let i = 1; i <= n; i++) {
      onStep?.(`قراءة نص الصفحة ${i} من ${n}`);
      const p = await pdf.getPage(i);
      texts.push(pageText(await p.getTextContent()));
    }
    const all = texts.join('\n');
    const q = textQuality(all);
    const perPage = q.len / n;
    const bad = q.broken > 0.04 || perPage < 120 || q.repl > 20;
    const useImages = readMode === 'images' || (readMode === 'auto' && bad);
    const units = [];
    if (useImages) {
      for (let i = 1; i <= n; i++) {
        onStep?.(`تصوير الصفحة ${i} من ${n} للقراءة`);
        const p = await pdf.getPage(i);
        units.push({ kind: 'image', mimeType: 'image/jpeg', data: await pageImage(p), label: `${file.name} — صفحة ${i}` });
      }
    } else {
      texts.forEach((t, i) => units.push({ kind: 'text', text: t, label: `${file.name} — صفحة ${i + 1}` }));
    }
    // الوضع السريع: إذا النص سليم نستخدمه، وإلا نحط صور الصفحات بالتصميم الجديد
    let quick;
    if (!bad) quick = texts.map(textToMarkup).join('\n\n');
    else {
      const imgs = useImages ? units.map((u) => u.data) : [];
      if (!imgs.length) for (let i = 1; i <= n; i++) imgs.push(await pageImage(await pdf.getPage(i), 1.5));
      quick = imgs.map((d) => `![](data:image/jpeg;base64,${d})`).join('\n\n[[صفحة جديدة]]\n\n');
    }
    return { units, quick, pages: n, scanned: bad };
  }
  if (kind === 'docx') {
    onStep?.('قراءة ملف الوورد');
    const r = await window.mammoth.convertToHtml({ arrayBuffer: file.data.slice().buffer });
    const md = htmlToMarkup(r.value);
    const textOnly = md.replace(/!\[[^\]]*\]\(data:[^)]+\)/g, '[صورة]');
    return { units: [{ kind: 'text', text: textOnly, label: file.name }], quick: md, pages: 1, images: (md.match(/!\[/g) || []).length };
  }
  if (kind === 'html') {
    const md = htmlToMarkup(decodeText(file.data));
    return { units: [{ kind: 'text', text: md.replace(/!\[[^\]]*\]\(data:[^)]+\)/g, ''), label: file.name }], quick: md, pages: 1 };
  }
  if (kind === 'txt') {
    const t = decodeText(file.data);
    return { units: [{ kind: 'text', text: t, label: file.name }], quick: file.ext === 'md' ? t : textToMarkup(t), pages: 1 };
  }
  if (kind === 'image') {
    onStep?.('تجهيز الصورة');
    const mime = file.ext === 'jpg' ? 'image/jpeg' : 'image/' + file.ext;
    // نصغّر الصور الكبيرة حتى تكون أسرع بالقراءة
    const data = await shrinkImage(new Blob([file.data], { type: mime }));
    return { units: [{ kind: 'image', mimeType: 'image/jpeg', data, label: file.name }], quick: `![](data:image/jpeg;base64,${data})`, pages: 1 };
  }
  throw new Error('صيغة غير مدعومة: ' + file.ext);
}

async function shrinkImage(blob, max = 2000) {
  const bmp = await createImageBitmap(blob);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

// تقسيم الوحدات لأجزاء يرسلها للذكاء جزء جزء
export function makeChunks(units, { maxChars = 9000, maxImages = 3 } = {}) {
  const chunks = [];
  let cur = { parts: [], chars: 0, imgs: 0, labels: [] };
  const push = () => { if (cur.parts.length) chunks.push(cur); cur = { parts: [], chars: 0, imgs: 0, labels: [] }; };
  for (const u of units) {
    if (u.kind === 'image') {
      if (cur.imgs >= maxImages || cur.chars) push();
      cur.parts.push({ mimeType: u.mimeType, data: u.data }); cur.imgs++; cur.labels.push(u.label);
    } else {
      let t = u.text || '';
      if (cur.imgs) push();
      while (t.length) {
        const room = maxChars - cur.chars;
        if (room < 800 && cur.chars) { push(); continue; }
        let piece = t.slice(0, room);
        if (piece.length < t.length) { const cut = piece.lastIndexOf('\n'); if (cut > room * 0.5) piece = piece.slice(0, cut); }
        cur.parts.push(piece); cur.chars += piece.length; cur.labels.push(u.label);
        t = t.slice(piece.length);
        if (t.length) push();
      }
    }
  }
  push();
  return chunks;
}

// صفحات PDF → صور PNG/JPG (لتصدير الصور بدقة عالية)
export async function pdfToImages(buf, fmt = 'png', scale = 2.2, onStep) {
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf), ...PDF_OPTS }).promise;
  const out = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    onStep?.(`تصدير صورة الصفحة ${i} من ${pdf.numPages}`);
    const p = await pdf.getPage(i);
    const vp = p.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await p.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob = await new Promise((r) => c.toBlob(r, fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.92));
    out.push(new Uint8Array(await blob.arrayBuffer()));
  }
  return out;
}

// ================= بدون إنترنت =================

async function canvasFromPdfPage(page, targetW = 2200) {
  const vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(4, targetW / vp1.width) });
  const c = document.createElement('canvas');
  c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return c;
}
async function canvasFromImage(u8, mime, targetW = 2200) {
  const bmp = await createImageBitmap(new Blob([u8], { type: mime }));
  const s = Math.min(3, Math.max(1, targetW / bmp.width));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

// تنظيف نص الملفات النصية (روابط، أرقام هواتف، أسطر إعلانية، ترويسة متكررة)
export function cleanTextMarkup(md, remove = DEFAULT_REMOVE) {
  const words = remove.map((w) => w.trim().toLowerCase()).filter(Boolean);
  const lines = md.split('\n');
  const count = new Map();
  lines.forEach((l) => { const k = l.replace(/[\d\s]+/g, ''); if (k.length > 6) count.set(k, (count.get(k) || 0) + 1); });
  return lines.filter((l) => {
    if (/^!\[/.test(l)) return true;
    const low = l.toLowerCase();
    if (/(https?:\/\/|www\.|@[a-z0-9_]{3,}|\b07\d{8,9}\b)/i.test(l) && l.length < 160) return false;
    if (words.some((w) => low.includes(w)) && l.length < 160) return false;
    const k = l.replace(/[\d\s]+/g, '');
    if (k.length > 6 && count.get(k) >= 4 && l.length < 120) return false;
    if (/^\s*\d{1,3}\s*$/.test(l)) return false;
    return true;
  }).join('\n');
}

/**
 * يقرأ الملفات بدون إنترنت ويرجع نص الملزمة المرتب
 * الملفات النصية تنقرى مباشرة، والمصورة تنقرى بالـ OCR المحلي بعد تنظيفها من الشعارات
 */
export function parsePages(str) {
  const set = new Set();
  String(str || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).split(/[,،\s]+/).forEach((part) => {
    const m = part.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (m) for (let i = +m[1]; i <= +m[2] && i - +m[1] < 2000; i++) set.add(i);
    else if (/^\d+$/.test(part)) set.add(+part);
  });
  return set;
}
export async function offlineMarkup(files, { remove = DEFAULT_REMOVE, readMode = 'auto', skip = new Set(), onStep, onProgress, debug, signal } = {}) {
  const segs = [];
  // نحسب عدد الصفحات المصورة لشريط التقدم
  let done = 0, totalPages = 0;
  const plan = [];
  for (const f of files) {
    const k = kindOf(f.ext);
    if (k === 'pdf') {
      const pdf = await pdfjs.getDocument({ data: f.data.slice(), ...PDF_OPTS }).promise;
      const texts = [];
      for (let i = 1; i <= pdf.numPages; i++) texts.push(pageText(await (await pdf.getPage(i)).getTextContent()));
      const q = textQuality(texts.join('\n'));
      const bad = readMode === 'images' || (readMode !== 'text' && (q.broken > 0.04 || q.len / pdf.numPages < 120 || q.repl > 20));
      plan.push({ f, k, pdf, texts, bad });
      if (bad) totalPages += pdf.numPages - [...skip].filter((n) => n <= pdf.numPages).length;
    } else { plan.push({ f, k }); if (k === 'image') totalPages++; }
  }
  const tick = () => { done++; onProgress?.(totalPages ? done / totalPages : 1); };
  const groups = []; let imgGroup = null, imgNo = 0;
  for (const p of plan) {
    if (p.k === 'pdf' && !p.bad) { segs.push(cleanTextMarkup(p.texts.filter((_, i) => !skip.has(i + 1)).map(textToMarkup).join('\n\n'), remove)); continue; }
    if (p.k === 'pdf') {
      const pages = [], todo = [];
      for (let i = 1; i <= p.pdf.numPages; i++) if (!skip.has(i)) todo.push(i);
      // كم صفحة بنفس الوقت (كل صفحة تستعمل قارئ)
      const lanes = Math.min(todo.length, (await window.mz.ocrPool?.()) || 1);
      let at = 0;
      await Promise.all(Array.from({ length: lanes }, async () => {
        while (at < todo.length && !signal?.aborted) {
          const k = at++, i = todo[k], label = `${p.f.name} — صفحة ${i} من ${p.pdf.numPages}`;
          const c = await canvasFromPdfPage(await p.pdf.getPage(i));
          pages[k] = await readPage(c, (s) => onStep?.(`${label}: ${s}`));
          c.width = c.height = 0;
          tick();
        }
      }));
      if (signal?.aborted) return '';
      pages.forEach((x) => debug?.(x));
      segs.push(pagesToMarkup(pages, { remove }));
      continue;
    }
    if (p.k === 'image') {
      imgNo++;
      if (skip.has(imgNo)) { tick(); continue; }
      onStep?.(`${p.f.name}: تجهيز الصورة`);
      const c = await canvasFromImage(p.f.data, p.f.ext === 'jpg' ? 'image/jpeg' : 'image/' + p.f.ext);
      const pg = await readPage(c, (s) => onStep?.(`${p.f.name}: ${s}`));
      tick();
      // صور الصفحات المتتالية نعاملها كملزمة وحدة (حتى نكتشف الترويسة المتكررة)
      if (!imgGroup) { imgGroup = []; groups.push(imgGroup); segs.push({ group: imgGroup }); }
      imgGroup.push(pg);
      continue;
    }
    imgGroup = null;
    const r = await extractFile(p.f, { onStep });
    segs.push(cleanTextMarkup(r.quick, remove));
  }
  return segs.map((s) => typeof s === 'string' ? s : pagesToMarkup(s.group, { remove })).join('\n\n');
}
