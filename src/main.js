// ورق إبرا (IBRA WARAQ) — العملية الرئيسية
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const { buildDocx } = require('./docx-export');

const isSelfTest = process.argv.includes('--selftest');
let win;

// أول تشغيل: ننسخ ملازم وإعدادات برنامج «مستودع» القديم (الأصل يبقى بمكانه)
function migrateOld() {
  const now = app.getPath('userData'), old = ['Mustawda', 'mustawda'].map((n) => path.join(app.getPath('appData'), n)).find((p) => fs.existsSync(p));
  if (!old || path.resolve(old) === path.resolve(now) || fs.existsSync(path.join(now, 'library'))) return;
  fs.mkdirSync(now, { recursive: true });
  for (const d of ['Local Storage', 'library']) { try { if (fs.existsSync(path.join(old, d))) fs.cpSync(path.join(old, d), path.join(now, d), { recursive: true, filter: (f) => path.basename(f) !== 'LOCK' }); } catch (e) { console.error('migrate', d, e.message); } }
}
if (!isSelfTest) migrateOld();

function libDir() {
  const d = path.join(app.getPath('userData'), 'library');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

// فتح ملف مشروع .waraq بالضغط عليه
function sendProject(argv) {
  const f = (argv || []).find((a) => /\.(waraq|mustawda)$/i.test(a) && fs.existsSync(a));
  if (f && win) win.webContents.send('open-project', fs.readFileSync(f, 'utf8'));
}

function createWindow() {
  win = new BrowserWindow({
    width: process.env.MZ_SHOT ? 1500 : 1440, height: process.env.MZ_SHOT ? 940 : 920, minWidth: 1080, minHeight: 680,
    title: 'ورق إبرا — IBRA WARAQ', backgroundColor: '#f6f6f8', show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.once('did-finish-load', () => setTimeout(() => sendProject(process.argv), 300));
  // للتطوير فقط: لقطة شاشة وتنفيذ أوامر تجريبية (MZ_SHOT / MZ_EVAL)
  if (process.env.MZ_SHOT) {
    win.webContents.on('console-message', (_e, lvl, msg, line, src) => { if (lvl >= 2) console.log('CONSOLE', msg, src + ':' + line); });
    win.webContents.once('did-finish-load', async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(1500);
      const steps = (process.env.MZ_EVAL || '').split('\n@@\n').filter(Boolean);
      let k = 0;
      for (const st of steps) {
        let [ms, ...rest] = st.split('::'); let code = rest.join('::');
        if (code.startsWith('FILE:')) code = fs.readFileSync(code.slice(5).trim(), 'utf8');
        try { const r = await win.webContents.executeJavaScript(code, true); if (r !== undefined) { console.log('EVAL', k, JSON.stringify(r).slice(0, 400)); fs.writeFileSync(process.env.MZ_SHOT.replace('.png', `-${k}.txt`), typeof r === 'string' ? r : JSON.stringify(r, null, 1)); } } catch (e) { console.log('EVAL ERR', k, e.message); }
        await wait(+ms || 800);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(process.env.MZ_SHOT.replace('.png', `-${k++}.png`), img.toPNG());
      }
      app.quit();
    });
  }
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });
}

if (!isSelfTest) {
  if (!app.requestSingleInstanceLock()) app.quit();
  else app.on('second-instance', (_e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); sendProject(argv); } });
  app.whenReady().then(createWindow);
  app.on('window-all-closed', () => app.quit());
}

// ---------------- الملفات ----------------
const FILTERS = [
  { name: 'كل الملفات المدعومة', extensions: ['pdf', 'docx', 'txt', 'md', 'html', 'htm', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'waraq', 'mustawda'] },
  { name: 'PDF', extensions: ['pdf'] }, { name: 'Word', extensions: ['docx'] },
  { name: 'نص', extensions: ['txt', 'md'] }, { name: 'صور', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] },
];
const readOne = (p) => ({ name: path.basename(p), path: p, ext: path.extname(p).slice(1).toLowerCase(), data: new Uint8Array(fs.readFileSync(p)) });

ipcMain.handle('file:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'اختر ملفات الملزمة', properties: ['openFile', 'multiSelections'], filters: FILTERS });
  if (r.canceled) return [];
  return r.filePaths.map(readOne);
});
ipcMain.handle('file:read', (_e, paths) => paths.filter((p) => fs.existsSync(p) && fs.statSync(p).isFile()).map(readOne));
ipcMain.handle('file:pickImage', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'اختر صورة', properties: ['openFile'], filters: [{ name: 'صور', extensions: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'bmp'] }] });
  if (r.canceled) return null;
  const p = r.filePaths[0], ext = path.extname(p).slice(1).toLowerCase();
  const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' ? 'image/jpeg' : 'image/' + ext;
  return `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
});
ipcMain.handle('file:pickFont', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'اختر ملف خط', properties: ['openFile'], filters: [{ name: 'خطوط', extensions: ['ttf', 'otf', 'woff', 'woff2'] }] });
  if (r.canceled) return null;
  const p = r.filePaths[0], ext = path.extname(p).slice(1).toLowerCase();
  const name = path.basename(p, path.extname(p)).replace(/[-_]+/g, ' ').replace(/['"]/g, '').trim();
  return { name, src: `data:font/${ext};base64,${fs.readFileSync(p).toString('base64')}` };
});
ipcMain.handle('qr', (_e, text) => QRCode.toDataURL(String(text || ' '), { margin: 0, width: 300, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#ffffff' } }));
ipcMain.handle('shell:open', (_e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle('shell:show', (_e, p) => shell.showItemInFolder(p));
ipcMain.handle('shell:openPath', (_e, p) => shell.openPath(p));
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('dialog:folder', async (_e, def) => {
  const r = await dialog.showOpenDialog(win, { title: 'مكان حفظ الملفات', defaultPath: def || app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

// ---------------- المكتبة ----------------
ipcMain.handle('lib:list', () => {
  const d = libDir();
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'));
      return { id: j.id, title: j.bk?.meta?.title || 'بدون عنوان', subject: j.bk?.meta?.subject || '', grade: j.bk?.meta?.grade || '', theme: j.design?.theme, updated: j.updated, created: j.created, sources: j.sources || [], blocks: j.bk?.blocks?.length || 0 };
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => (b.updated || 0) - (a.updated || 0));
});
const safeId = (id) => String(id).replace(/[^a-z0-9_-]/gi, '');
ipcMain.handle('lib:get', (_e, id) => JSON.parse(fs.readFileSync(path.join(libDir(), safeId(id) + '.json'), 'utf8')));
ipcMain.handle('lib:save', (_e, proj) => {
  proj.updated = Date.now();
  proj.created = proj.created || proj.updated;
  fs.writeFileSync(path.join(libDir(), safeId(proj.id) + '.json'), JSON.stringify(proj));
  return proj.updated;
});
ipcMain.handle('lib:delete', (_e, id) => { try { fs.unlinkSync(path.join(libDir(), safeId(id) + '.json')); } catch {} return true; });
ipcMain.handle('project:saveAs', async (_e, proj) => {
  const r = await dialog.showSaveDialog(win, { title: 'حفظ مشروع الملزمة', defaultPath: cleanName(proj.bk?.meta?.title || 'ملزمة') + '.waraq', filters: [{ name: 'مشروع ورق إبرا', extensions: ['waraq'] }] });
  if (r.canceled) return null;
  fs.writeFileSync(r.filePath, JSON.stringify(proj));
  return r.filePath;
});

// ---------------- التصدير ----------------
function cleanName(s) {
  return String(s || 'ملزمة').replace(/[\\/:*?"<>|#&'%\u0000-\u001f]/g, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'ملزمة';
}
function uniquePath(dir, base, ext) {
  let p = path.join(dir, `${base}.${ext}`), i = 2;
  while (fs.existsSync(p)) p = path.join(dir, `${base} ${i++}.${ext}`);
  return p;
}

// نافذة مخفية ترسم الملزمة بنفس محرك المعاينة
const renderJobs = new Map();
ipcMain.handle('render:payload', (e) => renderJobs.get(e.sender.id)?.payload);
ipcMain.on('render:done', (e, r) => renderJobs.get(e.sender.id)?.done(r));

async function withRender(payload, fn) {
  const rw = new BrowserWindow({
    show: false, width: 794, height: 1123, useContentSize: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false, backgroundThrottling: false },
  });
  const wid = rw.webContents.id;
  try {
    const done = new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('انتهى وقت رسم الصفحات')), 180000);
      renderJobs.set(wid, { payload, done: (r) => { clearTimeout(t); r && r.error ? reject(new Error(r.error)) : resolve(r); } });
    });
    await rw.loadFile(path.join(__dirname, 'render.html'));
    const info = await done;
    return await fn(rw, info);
  } finally {
    renderJobs.delete(wid);
    if (!rw.isDestroyed()) rw.destroy();
  }
}

async function makePdf(payload) {
  return withRender(payload, async (rw, info) => {
    const buf = await rw.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, pageSize: 'A4', margins: { marginType: 'none' } });
    return { buf, pages: info.pages };
  });
}

async function makeHtml(payload) {
  return withRender(payload, async (rw) => {
    const body = await rw.webContents.executeJavaScript('document.getElementById("root").outerHTML');
    let css = fs.readFileSync(path.join(__dirname, 'fonts.css'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'booklet.css'), 'utf8').replace(/@import[^;]+;/, '');
    css = css.replace(/url\(fonts\/([^)]+)\)/g, (_m, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'fonts', f)).toString('base64')})`);
    const title = cleanName(payload.bk?.meta?.title);
    return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=820"><title>${title}</title><style>${css}\nbody{margin:0;padding:24px 0;background:#e8e8ea}@media print{body{padding:0;background:none}}</style></head><body>${body}</body></html>`;
  });
}

ipcMain.handle('export:pdfBuffer', async (_e, payload) => (await makePdf(payload)).buf);

ipcMain.handle('export:run', async (_e, { payload, formats, dir, baseName, plain, markup, images }) => {
  const base = cleanName(baseName || payload.bk?.meta?.title);
  const out = [];
  fs.mkdirSync(dir, { recursive: true });
  for (const f of formats) {
    if (f === 'pdf') {
      const { buf } = await makePdf(payload);
      const p = uniquePath(dir, base, 'pdf'); fs.writeFileSync(p, buf); out.push(p);
    } else if (f === 'docx') {
      const buf = await buildDocx(payload.bk, payload.design, payload.qr);
      const p = uniquePath(dir, base, 'docx'); fs.writeFileSync(p, buf); out.push(p);
    } else if (f === 'txt') {
      const p = uniquePath(dir, base, 'txt'); fs.writeFileSync(p, '﻿' + plain.replace(/\n/g, '\r\n'), 'utf8'); out.push(p);
    } else if (f === 'md') {
      const p = uniquePath(dir, base, 'md'); fs.writeFileSync(p, markup, 'utf8'); out.push(p);
    } else if (f === 'html') {
      const html = await makeHtml(payload);
      const p = uniquePath(dir, base, 'html'); fs.writeFileSync(p, html, 'utf8'); out.push(p);
    } else if ((f === 'png' || f === 'jpg') && images && images[f]) {
      const tag = f.toUpperCase();
      let sub = path.join(dir, `${base} - صور ${tag}`), i = 2;
      while (fs.existsSync(sub)) sub = path.join(dir, `${base} - صور ${tag} ${i++}`);
      fs.mkdirSync(sub, { recursive: true });
      images[f].forEach((data, k) => fs.writeFileSync(path.join(sub, `صفحة ${String(k + 1).padStart(2, '0')}.${f}`), Buffer.from(data)));
      out.push(sub);
    }
  }
  return out;
});

// ---------------- القراءة بدون إنترنت (OCR محلي) ----------------
// قارئين: «mix» عربي+إنكليزي للصفحة، و«ara» عربي فقط لتصليح الكلمات. كم نسخة تشتغل بالتوازي حسب قوة الحاسبة
const LANGS = { mix: ['ara', 'eng'], ara: ['ara'] };
const CORES = require('os').cpus().length, MEM = require('os').totalmem() / 2 ** 30;
const POOL = { mix: MEM < 6 ? 1 : Math.max(1, Math.min(4, Math.floor(CORES / 2))), ara: MEM < 6 || CORES < 6 ? 1 : 2 };
const pools = { mix: { all: [], idle: [], wait: [] }, ara: { all: [], idle: [], wait: [] } };
let ocrIdle = null, ocrBusy = 0;
async function newWorker(lang) {
  const { createWorker } = require('tesseract.js');
  const dir = path.join(__dirname, 'tessdata');
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('تعذر تشغيل محرك القراءة المحلي')), 90000));
  return Promise.race([timeout, createWorker(LANGS[lang], 1, { langPath: dir, cachePath: dir, cacheMethod: 'readOnly', gzip: false, errorHandler: (e) => console.error('OCR', e) })]);
}
async function takeWorker(lang) {
  const p = pools[lang];
  if (p.idle.length) return p.idle.pop();
  if (p.all.length < POOL[lang]) { const slot = {}; p.all.push(slot); try { slot.w = await newWorker(lang); } catch (e) { p.all.splice(p.all.indexOf(slot), 1); throw e; } return slot; }
  return new Promise((r) => p.wait.push(r));
}
function giveWorker(lang, slot) {
  const p = pools[lang], next = p.wait.shift();
  if (next) next(slot); else p.idle.push(slot);
}
ipcMain.handle('ocr:pool', () => POOL.mix);
ipcMain.handle('ocr', async (_e, png, psm, lang) => {
  lang = LANGS[lang] ? lang : 'mix';
  clearTimeout(ocrIdle); ocrBusy++;
  let slot;
  try {
    slot = await takeWorker(lang);
    const w = slot.w;
    await w.setParameters({ tessedit_pageseg_mode: String(psm || 3), user_defined_dpi: '300' });
    const r = await Promise.race([w.recognize(Buffer.from(png), {}, { blocks: true, text: true }), new Promise((_, rej) => setTimeout(() => rej(new Error('قراءة الصفحة أخذت وقت طويل')), 240000))]);
    const lines = [], words = [];
    for (const b of r.data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
      lines.push({ text: l.text.trim(), conf: l.confidence, x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 });
      for (const w of l.words || []) words.push({ text: w.text, conf: w.confidence, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1, line: lines.length - 1 });
    }
    return { text: r.data.text, conf: r.data.confidence, lines, words };
  } finally {
    if (slot) giveWorker(lang, slot);
    // بعد دقيقتين بدون شغل نفرغ الذاكرة
    if (--ocrBusy === 0) ocrIdle = setTimeout(() => { for (const p of Object.values(pools)) { const old = p.all; p.all = []; p.idle = []; old.forEach((s) => s.w && s.w.terminate().catch(() => {})); } }, 120000);
  }
});

module.exports = { makePdf, makeHtml, withRender };

// ---------------- فحص ذاتي (للتطوير): يصدّر ملزمة تجريبية بدون واجهة ----------------
if (isSelfTest) {
  app.on('window-all-closed', () => {}); // لا تطلع بين رسم ورسم
  app.whenReady().then(async () => {
    try {
      const i = process.argv.indexOf('--selftest');
      const input = JSON.parse(fs.readFileSync(process.argv[i + 1], 'utf8'));
      const outDir = process.argv[i + 2];
      fs.mkdirSync(outDir, { recursive: true });
      const { buf, pages } = await makePdf(input);
      fs.writeFileSync(path.join(outDir, 'test.pdf'), buf);
      fs.writeFileSync(path.join(outDir, 'test.docx'), await buildDocx(input.bk, input.design, input.qr));
      fs.writeFileSync(path.join(outDir, 'test.html'), await makeHtml(input));
      console.log('SELFTEST OK pages=' + pages);
    } catch (e) { console.error('SELFTEST FAIL', e); process.exitCode = 1; }
    app.quit();
  });
}
