// ورق إبرا (IBRA WARAQ) — الواجهة
import { parse, toMarkup, toPlainText, blockToMarkup, buildSystemPrompt, chunkPrompt, emptyBooklet, uid } from './booklet.js';
import { renderBooklet, THEMES, FONTS, BACKGROUNDS, SHAPES, HEADS, COVERS, PRESETS, presetOf, themeColors, defaultDesign, inline } from './layout.js';
import { extractFile, makeChunks, kindOf, pdfToImages, offlineMarkup, parsePages } from './extract.js';
import { DEFAULT_REMOVE } from './ocr.js';
import { generate, aiConfig, PROVIDERS, listModels } from './ai.js';
import { getSettings, saveSettings } from './store.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clone = (o) => JSON.parse(JSON.stringify(o));
let toastT;
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast on' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast'), err ? 5000 : 2600);
}

// ================= المظهر والتنقل =================
function applyAppTheme() {
  const m = getSettings().appTheme;
  const dark = m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyAppTheme);
applyAppTheme();

function show(view) {
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === 'view-' + view));
  $$('.nav').forEach((n) => n.classList.toggle('on', n.dataset.view === view));
  if (view === 'library') loadLibrary();
  if (view === 'editor') queueRender(0);
}
$$('.nav').forEach((n) => n.addEventListener('click', () => !n.disabled && show(n.dataset.view)));
function engineBadge() {
  const c = aiConfig();
  $('#engineBadge').textContent = c.free ? 'المحرك: مجاني' : 'المحرك: ' + ({ gemini: 'Gemini', openrouter: 'OpenRouter', groq: 'Groq', openai: 'OpenAI', custom: 'خاص', deepseek: 'DeepSeek' }[c.provider] || c.provider);
}
window.mz.version().then((v) => { $('#ver').textContent = 'الإصدار ' + v; $('#aboutVer').textContent = 'الإصدار ' + v; });
$$('.lnk').forEach((b) => b.addEventListener('click', () => window.mz.openUrl(b.dataset.url)));

// ================= ملزمة جديدة =================
let files = [];
const KIND_LABEL = { pdf: 'PDF', docx: 'وورد', txt: 'نص', html: 'صفحة ويب', image: 'صورة' };
function renderFiles() {
  $('#drop').classList.toggle('has', files.length > 0);
  $('#fileList').innerHTML = files.map((f, i) => {
    const k = kindOf(f.ext);
    const thumb = k === 'image' ? `<img src="${URL.createObjectURL(new Blob([f.data]))}">` : esc(f.ext);
    return `<div class="file"><div class="ft ${k}">${thumb}</div><div class="fn"><b>${esc(f.name)}</b><span>${KIND_LABEL[k] || f.ext} • ${(f.data.length / 1024 / 1024).toFixed(2)} MB</span></div><button class="x" data-i="${i}" title="حذف">✕</button></div>`;
  }).join('');
  $$('#fileList .x').forEach((b) => b.addEventListener('click', () => { files.splice(+b.dataset.i, 1); renderFiles(); }));
  $('#startBtn').disabled = !files.length;
  $('#drop .drop-in b').textContent = files.length ? `${files.length} ملف جاهز — تكدر تضيف بعد` : 'اسحب ملفات الملزمة هنا';
}
async function addFiles(list) {
  for (const f of list) {
    const k = kindOf(f.ext);
    if (k === 'project') { await openProjectData(JSON.parse(new TextDecoder().decode(f.data))); return; }
    if (k === 'other') { toast('صيغة غير مدعومة: ' + f.name, true); continue; }
    files.push(f);
  }
  // صور الصفحات نرتبها حسب الاسم (صفحة 1، 2، 3…)
  files.sort((a, b) => (kindOf(a.ext) === 'image' && kindOf(b.ext) === 'image') ? a.name.localeCompare(b.name, 'ar', { numeric: true }) : 0);
  renderFiles();
}
$('#pickBtn').addEventListener('click', async () => addFiles(await window.mz.openFiles()));
const drop = $('#drop');
['dragenter', 'dragover'].forEach((e) => document.addEventListener(e, (ev) => { ev.preventDefault(); if ($('#view-new').classList.contains('on')) drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((e) => document.addEventListener(e, (ev) => { ev.preventDefault(); if (e === 'drop' || ev.target === drop) drop.classList.remove('over'); }));
document.addEventListener('drop', async (ev) => {
  const paths = [...ev.dataTransfer.files].map((f) => window.mz.pathOf(f)).filter(Boolean);
  if (!paths.length) return;
  if (!$('#view-new').classList.contains('on')) show('new');
  addFiles(await window.mz.readPaths(paths));
});
function modeUI() {
  const m = $('input[name=mode]:checked').value;
  $('.ai-only').style.display = m === 'ai' ? '' : 'none';
  $('.off-only').style.display = m === 'offline' ? '' : 'none';
}
$$('input[name=mode]').forEach((r) => r.addEventListener('change', modeUI));
$('#oRemove').value = (getSettings().removeWords || DEFAULT_REMOVE).join('\n');
$('#oRemove').addEventListener('change', () => saveSettings({ removeWords: removeWords() }));
const removeWords = () => $('#oRemove').value.split(/[\n,،]/).map((x) => x.trim()).filter(Boolean);

let newPreset = getSettings().design.preset || '';
const startDesign = () => ({ ...clone(getSettings().design), ...(newPreset && PRESETS[newPreset] ? presetOf(newPreset) : {}) });
function swatches(el, cur, onPick) {
  el.innerHTML = Object.entries(THEMES).map(([k, t]) => `<button class="sw ${k === cur ? 'on' : ''}" data-k="${k}" title="${t.name}" style="background:linear-gradient(135deg,${t.c2},${t.c1});--a:${t.accent}"></button>`).join('');
  $$('.sw', el).forEach((b) => b.addEventListener('click', () => { $$('.sw', el).forEach((x) => x.classList.remove('on')); b.classList.add('on'); onPick(b.dataset.k); }));
}
// بطاقات التصاميم الجاهزة: صورة مصغرة لكل تصميم
function presetCards(el, cur, onPick) {
  el.innerHTML = Object.entries(PRESETS).map(([k, p]) => { const t = THEMES[p.theme]; return `<button class="pre ph-${p.shape} hd-${p.heads} ${k === cur ? 'on' : ''}" data-k="${k}" style="--c1:${t.c1};--c2:${t.c2};--a:${t.accent};--t:${t.tint};--p:${t.paper}"><i class="mini"><u></u><b></b><s></s><s></s><em></em><s></s><s></s><u class="ft"></u></i><span style="font-family:'${p.headFont}'">${p.name}</span></button>`; }).join('');
  $$('.pre', el).forEach((b) => b.addEventListener('click', () => { $$('.pre', el).forEach((x) => x.classList.toggle('on', x === b)); onPick(b.dataset.k); }));
}
presetCards($('#newThemes'), newPreset, (k) => (newPreset = k));

// ================= المعالجة =================
let abortCtl = null;
const proc = {
  open(t) { $('#procTitle').textContent = t; $('#procLog').textContent = ''; this.bar(0); this.step(''); $('#procModal').hidden = false; },
  close() { $('#procModal').hidden = true; },
  step(s) { $('#procStep').textContent = s; },
  bar(p) { $('#procBar').style.width = Math.round(p * 100) + '%'; },
  log(s) { const l = $('#procLog'); l.textContent += s; if (l.textContent.length > 20000) l.textContent = l.textContent.slice(-15000); l.scrollTop = l.scrollHeight; },
};
$('#procCancel').addEventListener('click', () => abortCtl?.abort());

function sourceFormats(list) {
  const map = { pdf: 'pdf', docx: 'docx', txt: 'txt', html: 'html', image: 'png' };
  const s = new Set();
  for (const f of list) { const k = kindOf(f.ext); if (f.ext === 'md') s.add('md'); else if (map[k]) s.add(map[k]); }
  return [...s];
}

$('#startBtn').addEventListener('click', async () => {
  const mode = $('input[name=mode]:checked').value;
  const opts = { fixSpelling: $('#oFix').checked, solve: $('#oSolve').checked, review: $('#oReview').checked, simplify: $('#oSimplify').checked, summary: $('#oSummary').checked, custom: $('#oCustom').value.trim() };
  const readMode = $('#oRead').value;
  abortCtl = new AbortController();
  const signal = abortCtl.signal;
  proc.open(mode === 'ai' ? 'جاري قراءة الملزمة وتنظيمها…' : mode === 'offline' ? 'جاري قراءة الملزمة وكتابتها من جديد (بدون إنترنت)…' : 'جاري تطبيق التصميم…');
  if (mode === 'offline') proc.log('القراءة تتم بالكامل على حاسبتك — ما يحتاج إنترنت.\nالصفحات المصورة: تنظيف الشعارات والعلامة المائية ← اكتشاف الجداول ← قراءة النص ← ترتيب الأقسام.\n');
  try {
    const results = [];
    for (let i = 0; i < files.length && mode !== 'offline'; i++) {
      proc.step(`قراءة ${files[i].name}`);
      results.push(await extractFile(files[i], { readMode, onStep: (s) => proc.step(s) }));
      proc.bar(0.1 * (i + 1) / files.length);
      if (signal.aborted) throw Object.assign(new Error('تم الإيقاف'), { aborted: true });
    }
    let md = '';
    if (mode === 'offline') {
      results.length = 0;
      md = await offlineMarkup(files, { remove: $('#oAds').checked ? removeWords() : [], readMode: 'auto', signal, skip: parsePages($('#oSkip').value), onStep: (st) => proc.step(st), onProgress: (f) => proc.bar(0.05 + 0.93 * f) });
      if (signal.aborted) throw Object.assign(new Error('تم الإيقاف'), { aborted: true });
    } else if (mode === 'quick') {
      md = results.map((r) => r.quick).join('\n\n[[صفحة جديدة]]\n\n');
    } else {
      const cfg = aiConfig();
      let units = results.flatMap((r) => r.units);
      const scanned = results.some((r) => r.scanned) || units.some((u) => u.kind === 'image');
      if (scanned && ['ollama', 'groq', 'openrouter', 'deepseek', 'custom'].includes(cfg.provider)) {
        proc.log('ℹ المحرك المختار يقرأ نص فقط — نقرأ الصفحات المصورة على حاسبتك أولاً…\n');
        const ocrText = await offlineMarkup(files, { remove: removeWords(), skip: parsePages($('#oSkip').value), onStep: (st) => proc.step(st), onProgress: (f) => proc.bar(0.05 + 0.3 * f) });
        units = [{ kind: 'text', text: ocrText, label: 'نص الملزمة' }];
      }
      if (scanned && cfg.free) proc.log('ℹ الملزمة مصورة — المحرك المجاني راح يحاول يقرأها. للقراءة الأدق فعّل Gemini المجاني من الإعدادات.\n\n');
      const chunks = makeChunks(units, cfg.free ? { maxChars: 6000, maxImages: 2 } : cfg.provider === 'gemini' ? { maxChars: 14000, maxImages: 4 } : { maxChars: 10000, maxImages: 2 });
      const system = buildSystemPrompt(opts);
      let heads = [];
      for (let i = 0; i < chunks.length; i++) {
        proc.step(`تنظيم الجزء ${i + 1} من ${chunks.length}  (${chunks[i].labels[0] || ''}${chunks[i].labels.length > 1 ? ' …' : ''})`);
        proc.log(`\n──── الجزء ${i + 1} ────\n`);
        let res, tries = 0;
        while (true) {
          try {
            res = await generate({
              system, parts: [chunkPrompt(i, chunks.length, heads), ...chunks[i].parts], maxTokens: 30000, signal,
              onDelta: (d) => proc.log(d), onWait: (s) => proc.step(`المحرك المجاني: انتظار ${s} ثانية…`), onContinue: () => proc.log('\n[إكمال تلقائي…]\n'),
            });
            break;
          } catch (e) {
            if (e.aborted || e.needsKey || ++tries > 1) throw e;
            proc.log('\n⚠ ' + e.message + ' — إعادة المحاولة…\n');
          }
        }
        md += '\n\n' + res.text;
        heads = heads.concat(res.text.split('\n').filter((l) => /^#{1,2}\s/.test(l)));
        proc.bar(0.1 + 0.88 * (i + 1) / chunks.length);
      }
    }
    proc.step('ترتيب الصفحات…');
    const bk = parse(mode === 'offline' ? flagDoubt(md) : md);
    if (!bk.meta.title) bk.meta.title = files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    if (!bk.blocks.length) throw new Error('ما طلع محتوى من الملف — جرب الوضع الثاني أو غيّر طريقة قراءة الـ PDF');
    const design = startDesign();
    proc.bar(1);
    await newProject(bk, design, sourceFormats(files), files.map((f) => f.name));
    proc.close();
    files = []; renderFiles();
    if (mode === 'offline') { tabTo('meta'); setTimeout(() => $('#m-title')?.focus(), 400); toast('تم! اكتب عنوان الملزمة ومادتها بتبويب «المعلومات»، وراجع النص وعدّل أي كلمة، وبعدين صدّرها'); }
    else toast('تم! راجع الملزمة وعدّل أي شي تريده، وبعدين صدّرها');
  } catch (e) {
    proc.close();
    if (e.aborted || e.name === 'AbortError') return toast('تم الإيقاف');
    if (e.needsKey) { toast(e.message, true); show('settings'); return; }
    toast(e.message || String(e), true);
    console.error(e);
  }
});
$('#blankBtn').addEventListener('click', async () => {
  const bk = emptyBooklet();
  bk.meta.title = 'ملزمة جديدة';
  bk.blocks.push({ id: uid(), type: 'h1', text: 'أولاً: عنوان القسم' }, { id: uid(), type: 'p', text: 'اكتب الشرح هنا…' });
  const design = startDesign();
  await newProject(bk, design, ['pdf'], []);
});

// ملزمة عربية بيها كلمات لاتينية متفرقة = قراءة مشكوك بيها: نظللها حتى تراجعها بسرعة
function flagDoubt(md) {
  const ar = (md.match(/[ء-ي]/g) || []).length, la = (md.match(/[A-Za-z]/g) || []).length;
  if (la > ar * 0.06) return md;
  return md.split('\n').map((l) => {
    if (/^(@|!\[|:::|\|-)/.test(l) || !/[ء-ي]/.test(l)) return l;
    const m = l.match(/^(EX:|Q:|A:)\s*/), h = m ? m[0] : '';
    return h + l.slice(h.length).replace(/[A-Za-z][A-Za-z0-9&$'"]*(?:[ .,][A-Za-z][A-Za-z0-9&$'"]*)*/g, (w) => `==${w}==`);
  }).join('\n');
}
const doubtful = () => (proj ? proj.bk.blocks.filter((b) => b.type !== 'image' && /==(؟|[^=]*[A-Za-z][^=]*)==/.test(blockToMarkup(b))) : []);
let doubtAt = 0;
function doubtUI() {
  const n = doubtful().length, b = $('#doubtBtn');
  b.hidden = !n; b.textContent = `راجع الكلمات المشكوكة (${n})`;
}
$('#doubtBtn').addEventListener('click', () => { const l = doubtful(); if (l.length) selectBlock(l[doubtAt++ % l.length].id, true); });

// ================= المشروع =================
let proj = null, undo = [], redo = [], selId = null, zoom = 0.8, dirty = false, saveT;
async function newProject(bk, design, formats, sources) {
  proj = { id: 'p' + Date.now().toString(36), bk, design, formats, sources, created: Date.now() };
  undo = []; redo = []; selId = null;
  $('#navEditor').disabled = false;
  await window.mz.lib.save(proj);
  openEditor();
}
async function openProjectData(p) {
  if (!p || !p.bk) return toast('ملف المشروع غير صالح', true);
  const d0 = defaultDesign();
  if (p.design && !p.design.shape) p.design = { shape: 'waves', heads: 'soft', coverStyle: 'art', preset: '', ...p.design }; // ملزمة من النسخة القديمة تبقى بشكلها
  p.design = { ...d0, ...p.design, brand: { ...d0.brand, ...(p.design?.brand || {}) } };
  p.id = p.id || 'p' + Date.now().toString(36);
  proj = p; undo = []; redo = []; selId = null;
  $('#navEditor').disabled = false;
  openEditor();
}
function openEditor() {
  $('#edTitle').value = proj.bk.meta.title || '';
  buildDesignTab(); buildMetaTab(); buildBrandTab(); showBlockEditor();
  $('#savedState').textContent = 'محفوظ بمكتبتي';
  show('editor');
}
function commit(fn, { render = true, structural = true } = {}) {
  undo.push(JSON.stringify({ bk: proj.bk, design: proj.design })); if (undo.length > 80) undo.shift();
  redo = [];
  fn();
  markDirty();
  if (render) queueRender();
  if (structural) showBlockEditor();
}
function markDirty() {
  dirty = true; $('#savedState').textContent = 'تعديلات غير محفوظة…';
  clearTimeout(saveT); saveT = setTimeout(saveNow, 1500);
}
async function saveNow() {
  if (!proj) return;
  await window.mz.lib.save(proj);
  dirty = false; $('#savedState').textContent = 'محفوظ بمكتبتي ✓';
}
function restore(snap) { const s = JSON.parse(snap); proj.bk = s.bk; proj.design = s.design; buildDesignTab(); buildMetaTab(); buildBrandTab(); showBlockEditor(); queueRender(); markDirty(); }
$('#undoBtn').addEventListener('click', () => { if (!undo.length) return; redo.push(JSON.stringify({ bk: proj.bk, design: proj.design })); restore(undo.pop()); });
$('#redoBtn').addEventListener('click', () => { if (!redo.length) return; undo.push(JSON.stringify({ bk: proj.bk, design: proj.design })); restore(redo.pop()); });
document.addEventListener('keydown', (e) => {
  if (!$('#view-editor').classList.contains('on') || !e.ctrlKey) return;
  const inField = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (e.key.toLowerCase() === 'z' && !inField) { e.preventDefault(); $('#undoBtn').click(); }
  if (e.key.toLowerCase() === 'y' && !inField) { e.preventDefault(); $('#redoBtn').click(); }
  if (e.key.toLowerCase() === 's') { e.preventDefault(); saveNow().then(() => toast('تم الحفظ')); }
});
$('#saveBtn').addEventListener('click', async () => { await saveNow(); toast('تم الحفظ بمكتبتي'); });
$('#edTitle').addEventListener('input', (e) => { proj.bk.meta.title = e.target.value; markDirty(); queueRender(); const f = $('#m-title'); if (f) f.value = e.target.value; });

// ---------- QR ----------
const qrCache = new Map();
async function qrFor(q) {
  const v = q && (q.url || q.text);
  if (!v) return '';
  if (!qrCache.has(v)) qrCache.set(v, await window.mz.qr(v));
  return qrCache.get(v);
}
async function qrList(d) { return [await qrFor(d.brand.qr1), await qrFor(d.brand.qr2)]; }

// ---------- المعاينة ----------
let renderT, rendering = false, again = false;
function queueRender(ms = 350) { clearTimeout(renderT); renderT = setTimeout(doRender, ms); }
async function doRender() {
  if (!proj || !$('#view-editor').classList.contains('on')) return;
  if (rendering) { again = true; return; }
  rendering = true;
  const wrap = $('#pagesWrap'), top = wrap.scrollTop;
  const host = document.createElement('div');
  host.style.cssText = 'position:absolute;visibility:hidden;left:-99999px;top:0;width:794px';
  document.body.appendChild(host);
  try {
    await renderBooklet(host, proj.bk, proj.design, { qr: await qrList(proj.design) });
    const pages = $('#pages');
    pages.replaceChildren(...host.childNodes);
    pages.setAttribute('style', host.getAttribute('style'));
    pages.className = 'pages bk-root';
    pages.dataset.heads = host.dataset.heads;
    applyZoom();
    wrap.scrollTop = top;
    markSel(); doubtUI();
  } catch (e) { console.error(e); toast('خطأ بالرسم: ' + e.message, true); }
  host.remove();
  rendering = false;
  if (again) { again = false; doRender(); }
}
function applyZoom() {
  const p = $('#pages');
  p.style.zoom = zoom;
  $('#zoomVal').textContent = Math.round(zoom * 100) + '%';
}
$('#zoomIn').addEventListener('click', () => { zoom = Math.min(1.6, +(zoom + 0.1).toFixed(2)); applyZoom(); });
$('#zoomOut').addEventListener('click', () => { zoom = Math.max(0.4, +(zoom - 0.1).toFixed(2)); applyZoom(); });
$('#pages').addEventListener('click', (e) => {
  const b = e.target.closest('.b[data-id]');
  if (b) { selectBlock(b.dataset.id); return; }
  if (e.target.closest('.cover')) tabTo('meta');
  else if (e.target.closest('.closing') || e.target.closest('.pg-foot') || e.target.closest('.pg-head') || e.target.closest('.pg-ribbon')) tabTo('brand');
});
function markSel() {
  $$('#pages .b.sel').forEach((x) => x.classList.remove('sel'));
  if (selId) $$(`#pages .b[data-id="${selId}"]`).forEach((x) => x.classList.add('sel'));
}
function selectBlock(id, scroll = false) {
  selId = id; markSel(); tabTo('block'); showBlockEditor();
  if (scroll) $(`#pages .b[data-id="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function tabTo(t) { $$('.tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === t)); $$('.tabp').forEach((x) => x.classList.toggle('on', x.id === 'tab-' + t)); }
$$('.tab').forEach((t) => t.addEventListener('click', () => tabTo(t.dataset.tab)));

// ---------- محرر الجزء ----------
const TYPE_NAMES = { h1: 'عنوان رئيسي', h2: 'عنوان فرعي', h3: 'عنوان صغير', tag: 'شارة (كبسولة)', poem: 'قصيدة (شطرين)', p: 'فقرة', list: 'قائمة', table: 'جدول', examples: 'أمثلة (سؤال ← جواب)', note: 'ملاحظة', passage: 'قطعة / نص بإطار', question: 'سؤال', answer: 'جواب', lines: 'أسطر للإجابة', divider: 'فاصل', pagebreak: 'صفحة جديدة', image: 'صورة' };
const TEXT_TYPES = ['h1', 'h2', 'h3', 'tag', 'p', 'note', 'passage', 'question', 'answer'];
function blockText(b) {
  if (TEXT_TYPES.includes(b.type)) return b.text || '';
  if (b.type === 'poem') return b.items.map((r) => r[0] + ' ~~ ' + (r[1] || '')).join('\n');
  if (b.type === 'list') return b.items.join('\n');
  if (b.type === 'examples') return b.items.map((r) => r.q + ' => ' + r.a).join('\n');
  if (b.type === 'table') return [b.head, ...b.rows].map((r) => r.join(' | ')).join('\n');
  return b.caption || '';
}
const poemRows = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const [a, ...z] = l.split(/\s*~~\s*/); return [a.trim(), z.join(' ').trim()]; });
function convert(b, type) {
  const t = blockText(b), lines = t.split('\n').map((x) => x.trim()).filter(Boolean);
  const n = { id: b.id, type };
  if (TEXT_TYPES.includes(type)) { n.text = t; if (type === 'note') n.tone = 'info'; }
  else if (type === 'poem') n.items = poemRows((lines.length ? lines : ['الصدر ~~ العجز']).join('\n').replace(/ (\||=>) /g, ' ~~ '));
  else if (type === 'list') { n.items = lines.length ? lines : ['عنصر']; n.ordered = false; }
  else if (type === 'examples') n.items = (lines.length ? lines : ['سؤال => جواب']).map((l) => { const [q, ...a] = l.split(/\s*(?:=>|→|←)\s*/); return { q, a: a.join(' ') }; });
  else if (type === 'table') { const rows = (lines.length ? lines : ['عمود 1 | عمود 2', 'خلية | خلية']).map((l) => l.split('|').map((c) => c.trim())); const w = Math.max(...rows.map((r) => r.length)); const pad = (r) => { while (r.length < w) r.push(''); return r; }; n.head = pad(rows[0]); n.rows = rows.slice(1).map(pad); }
  else if (type === 'lines') n.count = 2;
  else if (type === 'image') { n.src = b.src || ''; n.caption = t; }
  return n;
}
function newBlock(type) {
  const base = { id: uid(), type };
  return Object.assign(base, {
    h1: { text: 'عنوان القسم' }, h2: { text: 'عنوان فرعي' }, h3: { text: 'عنوان صغير' }, tag: { text: 'مدرسة الإحياء — للشاعر فلان' }, poem: { items: [['صدر البيت الأول', 'عجز البيت الأول'], ['صدر البيت الثاني', 'عجز البيت الثاني']] }, p: { text: 'اكتب النص هنا…' },
    list: { items: ['العنصر الأول', 'العنصر الثاني'], ordered: false }, table: { head: ['العمود 1', 'العمود 2', 'العمود 3'], rows: [['', '', ''], ['', '', '']] },
    examples: { items: [{ q: 'Question?', a: 'Answer.' }] }, note: { text: 'ملاحظة…', tone: 'info' }, passage: { title: '', text: 'نص القطعة…' },
    question: { text: 'السؤال؟' }, answer: { text: 'الجواب.' }, lines: { count: 2 }, divider: {}, pagebreak: {}, image: { src: '', caption: '' },
  }[type] || {});
}
const idx = (id) => proj.bk.blocks.findIndex((b) => b.id === id);
function addGrid(afterId) {
  return `<div class="addgrid">${Object.entries(TYPE_NAMES).map(([k, v]) => `<button class="btn sm" data-add="${k}" data-after="${afterId || ''}">${v}</button>`).join('')}</div>`;
}
function wireAdd(root) {
  $$('[data-add]', root).forEach((b) => b.addEventListener('click', async () => {
    const nb = newBlock(b.dataset.add);
    if (nb.type === 'image') { const src = await window.mz.pickImage(); if (!src) return; nb.src = src; }
    commit(() => { const i = b.dataset.after ? idx(b.dataset.after) + 1 : proj.bk.blocks.length; proj.bk.blocks.splice(i, 0, nb); selId = nb.id; });
    setTimeout(() => selectBlock(nb.id, true), 450);
  }));
}
function showBlockEditor() {
  const host = $('#blockEditor');
  const b = proj && selId ? proj.bk.blocks.find((x) => x.id === selId) : null;
  if (!b) {
    host.innerHTML = `<div class="empty-sel"><b>اضغط على أي جزء بالصفحات لتعديله</b>اضغط على الغلاف لتعديل العنوان، أو على الترويسة والتذييل لتعديل الهوية.</div><div class="sec-t">إضافة جزء جديد بنهاية الملزمة</div>${addGrid('')}`;
    wireAdd(host); return;
  }
  const typeSel = `<div class="fld"><label>نوع الجزء</label><select id="bType">${Object.entries(TYPE_NAMES).map(([k, v]) => `<option value="${k}" ${k === b.type ? 'selected' : ''}>${v}</option>`).join('')}</select></div>`;
  let fields = '';
  if (TEXT_TYPES.includes(b.type)) {
    if (b.type === 'passage') fields += `<div class="fld"><label>عنوان القطعة (اختياري)</label><input data-f="title" value="${esc(b.title || '')}"></div>`;
    if (b.type === 'note') fields += `<div class="fld"><label>نوع الملاحظة</label><select data-f="tone"><option value="info" ${b.tone !== 'warn' ? 'selected' : ''}>عادية</option><option value="warn" ${b.tone === 'warn' ? 'selected' : ''}>مهمة ⚠</option></select></div>`;
    fields += `<div class="fld"><label>النص <small>(**غامق** و ==تظليل==)</small></label><textarea data-f="text" rows="${b.type.startsWith('h') ? 2 : 8}" dir="auto">${esc(b.text)}</textarea></div>`;
  } else if (b.type === 'poem') {
    fields += `<div class="fld"><label>الأبيات — كل بيت بسطر، وبين الشطرين ~~</label><textarea data-f="poem" rows="12" dir="rtl">${esc(blockText(b))}</textarea></div>`;
  } else if (b.type === 'list') {
    fields += `<div class="fld inline"><label>قائمة مرقمة</label><input type="checkbox" data-f="ordered" ${b.ordered ? 'checked' : ''}></div><div class="fld"><label>العناصر (كل عنصر بسطر)</label><textarea data-f="items" rows="10" dir="auto">${esc(b.items.join('\n'))}</textarea></div>`;
  } else if (b.type === 'table') {
    fields += `<div class="fld tbl-ed"><label>الجدول — أول سطر هو العناوين، وافصل الخلايا بـ |</label><textarea data-f="table" rows="12" dir="auto">${esc([b.head, ...b.rows].map((r) => r.join(' | ')).join('\n'))}</textarea></div>`;
  } else if (b.type === 'examples') {
    fields += `<div class="fld"><label>الأمثلة</label><div id="exRows">${b.items.map((r, i) => `<div class="ex-row"><input data-q="${i}" value="${esc(r.q)}" dir="auto" placeholder="السؤال"><input data-a="${i}" value="${esc(r.a)}" dir="auto" placeholder="الجواب"><button data-del="${i}" title="حذف">✕</button></div>`).join('')}</div><button class="btn sm" id="exAdd">+ مثال</button></div>`;
  } else if (b.type === 'lines') {
    fields += `<div class="fld"><label>عدد الأسطر</label><input type="number" min="1" max="12" data-f="count" value="${b.count || 2}"></div>`;
  } else if (b.type === 'image') {
    fields += `<div class="fld">${b.src ? `<img src="${esc(b.src)}" style="max-width:100%;border-radius:10px">` : ''}<button class="btn sm" id="imgRep">تغيير الصورة</button></div><div class="fld"><label>وصف تحت الصورة</label><input data-f="caption" value="${esc(b.caption || '')}"></div>`;
  }
  host.innerHTML = `${typeSel}${fields}
    <div class="tools">
      <button class="btn sm" data-t="up">▲ أعلى</button><button class="btn sm" data-t="down">▼ أسفل</button>
      <button class="btn sm" data-t="dup">⧉ نسخ</button><button class="btn sm danger" data-t="del">🗑 حذف</button>
      ${b.type !== 'divider' && b.type !== 'pagebreak' && b.type !== 'lines' && b.type !== 'image' ? '<button class="btn sm" data-t="ai">✨ تحسين بالذكاء</button>' : ''}
      <button class="btn sm" data-t="none">إلغاء التحديد</button>
    </div>
    <div class="sec-t">إضافة جزء بعد هذا</div>${addGrid(b.id)}`;
  wireAdd(host);
  $('#bType').addEventListener('change', (e) => commit(() => { proj.bk.blocks[idx(b.id)] = convert(b, e.target.value); }));
  let typing;
  const live = (fn) => { clearTimeout(typing); if (!typing || typing.done) { undo.push(JSON.stringify({ bk: proj.bk, design: proj.design })); redo = []; } fn(); markDirty(); queueRender(500); typing = setTimeout(() => { typing.done = true; }, 1200); };
  $$('[data-f]', host).forEach((el) => el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => live(() => {
    const f = el.dataset.f, v = el.type === 'checkbox' ? el.checked : el.value;
    if (f === 'items') b.items = v.split('\n').map((x) => x.trim()).filter(Boolean);
    else if (f === 'poem') b.items = poemRows(v);
    else if (f === 'table') { const rows = v.split('\n').filter((l) => l.trim()).map((l) => l.split('|').map((c) => c.trim())); const w = Math.max(1, ...rows.map((r) => r.length)); const pad = (r) => { r = r.slice(); while (r.length < w) r.push(''); return r; }; b.head = pad(rows[0] || ['']); b.rows = rows.slice(1).map(pad); }
    else if (f === 'count') b.count = Math.max(1, Math.min(12, +v || 2));
    else b[f] = v;
  })));
  $$('#exRows input', host).forEach((el) => el.addEventListener('input', () => live(() => { const i = +(el.dataset.q ?? el.dataset.a); b.items[i][el.dataset.q !== undefined ? 'q' : 'a'] = el.value; })));
  $$('#exRows [data-del]', host).forEach((el) => el.addEventListener('click', () => commit(() => { b.items.splice(+el.dataset.del, 1); if (!b.items.length) proj.bk.blocks.splice(idx(b.id), 1); })));
  $('#exAdd', host)?.addEventListener('click', () => commit(() => b.items.push({ q: '', a: '' })));
  $('#imgRep', host)?.addEventListener('click', async () => { const s = await window.mz.pickImage(); if (s) commit(() => { b.src = s; }); });
  $$('[data-t]', host).forEach((el) => el.addEventListener('click', () => blockTool(b, el.dataset.t, el)));
}
async function blockTool(b, t, btn) {
  const i = idx(b.id), arr = proj.bk.blocks;
  if (t === 'up' && i > 0) commit(() => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; });
  if (t === 'down' && i < arr.length - 1) commit(() => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; });
  if (t === 'dup') commit(() => { const c = clone(b); c.id = uid(); arr.splice(i + 1, 0, c); selId = c.id; });
  if (t === 'del') commit(() => { arr.splice(i, 1); selId = arr[i]?.id || arr[i - 1]?.id || null; });
  if (t === 'none') { selId = null; markSel(); showBlockEditor(); }
  if (t === 'ai') {
    btn.disabled = true; btn.textContent = '… جاري التحسين';
    try {
      const r = await generate({
        system: buildSystemPrompt({ fixSpelling: true }) + '\n\nالمطلوب الآن: حسّن هذا الجزء فقط (صحح الأخطاء، رتب الصياغة، حوّله لجدول أو قائمة إذا أنسب). لا تكتب أسطر @. احتفظ بنفس المعلومات واللغة.',
        parts: [blockToMarkup(b)], maxTokens: 6000,
      });
      const nb = parse(r.text).blocks;
      if (!nb.length) throw new Error('ما رجع المحرك نتيجة');
      commit(() => { arr.splice(idx(b.id), 1, ...nb); selId = nb[0].id; });
      toast('تم تحسين الجزء — تكدر تتراجع بـ Ctrl+Z');
    } catch (e) { toast(e.message, true); btn.disabled = false; btn.textContent = '✨ تحسين بالذكاء'; }
  }
}

// ---------- تبويب التصميم ----------
function field(label, html, cls = '') { return `<div class="fld ${cls}"><label>${label}</label>${html}</div>`; }
function buildDesignTab() {
  const d = proj.design;
  const tg = (k, label) => field(label, `<input type="checkbox" data-d="${k}" ${d[k] ? 'checked' : ''}>`, 'inline');
  const sel = (label, k, opts, cur) => field(label, `<select data-d="${k}">${Object.entries(opts).map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`).join('')}</select>`);
  $('#tab-design').innerHTML = `
    <div class="sec-t">تصاميم جاهزة</div><div class="presets" id="edPresets"></div>
    <div class="sec-t">الأشكال</div>
    ${sel('شكل الصفحة', 'shape', SHAPES, d.shape || 'waves')}${sel('شكل العناوين والأسئلة', 'heads', HEADS, d.heads || 'soft')}${sel('الغلاف', 'coverStyle', COVERS, d.coverStyle || 'art')}
    <div class="sec-t">الألوان</div><div class="swatches" id="edThemes"></div>
    <div class="sec-t">تخصيص الألوان</div>
    <div class="colors">${[['c1', 'الأساسي'], ['c2', 'الثانوي'], ['accent', 'الذهبي/المميز'], ['paper', 'لون الورقة'], ['ink', 'لون النص']].map(([k, l]) => `<label class="cpick"><input type="color" data-c="${k}" value="${themeColors(d)[k]}"><span>${l}</span></label>`).join('')}</div>
    <button class="btn sm" id="colorsReset">رجوع لألوان القالب</button>
    <div class="sec-t">خلفية الصفحات</div>
    <div class="bgs">${Object.entries(BACKGROUNDS).map(([k, l]) => `<button class="bgb bgp-${k} ${(d.bg || 'none') === k ? 'on' : ''}" data-bg="${k}"><i></i>${l}</button>`).join('')}</div>
    <div class="sec-t">الخطوط</div>
    ${field('خط العناوين', `<select data-d="headFont">${allFonts(d).map((f) => `<option ${f === d.headFont ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>`)}
    ${field('خط النص', `<select data-d="font">${allFonts(d).map((f) => `<option ${f === d.font ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>`)}
    <div class="fld"><button class="btn sm" id="addFont">+ إضافة خط من حاسبتك (ttf / otf / woff)</button>${(d.userFonts || []).length ? `<div class="hint">خطوطك: ${d.userFonts.map((f) => esc(f.name)).join('، ')}</div>` : ''}</div>
    ${field('حجم النص: <b id="sizeV">' + d.size + '</b>', `<input type="range" min="11" max="17" step="0.5" data-d="size" value="${d.size}" style="width:100%;accent-color:var(--red)">`)}
    ${field('خط ملف الوورد', `<select data-d="docxFont">${['Arial', 'Segoe UI', 'Tahoma', 'Sakkal Majalla', 'Traditional Arabic', 'Simplified Arabic', 'Cairo'].map((f) => `<option ${f === (d.docxFont || 'Arial') ? 'selected' : ''}>${f}</option>`).join('')}</select>`)}
    <div class="sec-t">أجزاء التصميم</div>
    ${tg('cover', 'صفحة غلاف')}${tg('closing', 'صفحة خاتمة')}${tg('decor', 'زخارف الترويسة والتذييل')}
    ${tg('watermark', 'علامة مائية (الشعار بالوسط)')}${tg('ribbon', 'الشريط الجانبي')}${tg('headerQr', 'رمز QR بالتذييل')}${tg('showAuthor', 'إظهار اسم مُعِد الملزمة')}
    <div class="sec-t">حفظ</div>
    <button class="btn sm" id="designDefault">اجعل هذا التصميم الافتراضي للملازم الجديدة</button>`;
  swatches($('#edThemes'), d.theme, (k) => { commit(() => { d.theme = k; d.colors = {}; }, { structural: false }); buildDesignTab(); });
  presetCards($('#edPresets'), d.preset, (k) => { commit(() => { Object.assign(d, presetOf(k)); }, { structural: false }); buildDesignTab(); });
  let colT;
  $$('#tab-design [data-c]').forEach((el) => el.addEventListener('input', () => {
    clearTimeout(colT);
    if (!colT || colT.done) { undo.push(JSON.stringify({ bk: proj.bk, design: proj.design })); redo = []; }
    d.colors = { ...(d.colors || {}), [el.dataset.c]: el.value };
    markDirty(); queueRender(250);
    colT = setTimeout(() => { colT.done = true; }, 1200);
  }));
  $('#colorsReset').addEventListener('click', () => { commit(() => { d.colors = {}; }, { structural: false }); buildDesignTab(); });
  $$('#tab-design [data-bg]').forEach((el) => el.addEventListener('click', () => { commit(() => { d.bg = el.dataset.bg; }, { structural: false }); $$('#tab-design [data-bg]').forEach((x) => x.classList.toggle('on', x === el)); }));
  $('#addFont').addEventListener('click', async () => {
    const f = await window.mz.pickFont();
    if (!f) return;
    commit(() => { d.userFonts = (d.userFonts || []).filter((x) => x.name !== f.name).concat(f); d.headFont = f.name; d.font = f.name; }, { structural: false });
    const s2 = getSettings(); s2.design.userFonts = (s2.design.userFonts || []).filter((x) => x.name !== f.name).concat(f); saveSettings({ design: s2.design });
    buildDesignTab(); toast('تمت إضافة الخط «' + f.name + '» وتطبيقه');
  });
  $$('#tab-design [data-d]').forEach((el) => el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
    const k = el.dataset.d;
    commit(() => { d[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value; }, { structural: false });
    if (k === 'size') $('#sizeV').textContent = el.value;
  }));
  $('#designDefault').addEventListener('click', () => { saveSettings({ design: clone(proj.design) }); buildBrandDefaults(); toast('صار هذا التصميم والهوية افتراضيين'); });
}

const allFonts = (d) => [...FONTS, ...(d.userFonts || []).map((f) => f.name)];

// ---------- تبويب المعلومات ----------
function buildMetaTab() {
  const m = proj.bk.meta;
  const F = [['title', 'العنوان الرئيسي'], ['subtitle', 'العنوان الفرعي'], ['titleEn', 'العنوان بالإنكليزي'], ['subject', 'المادة (تظهر بترويسة الصفحات)'], ['grade', 'الصف / المرحلة'], ['author', 'إعداد (اسم الأستاذ)'], ['intro', 'وصف الملزمة (بالغلاف)']];
  $('#tab-meta').innerHTML = F.map(([k, l]) => field(l, k === 'intro' ? `<textarea id="m-${k}" data-m="${k}" rows="3" dir="auto">${esc(m[k] || '')}</textarea>` : `<input id="m-${k}" data-m="${k}" value="${esc(m[k] || '')}" dir="auto">`)).join('') +
    `<div class="sec-t">الصور</div><button class="btn sm" id="addImgEnd">+ إضافة صورة لنهاية الملزمة</button>`;
  $$('#tab-meta [data-m]').forEach((el) => el.addEventListener('input', () => {
    proj.bk.meta[el.dataset.m] = el.value; if (el.dataset.m === 'title') $('#edTitle').value = el.value;
    markDirty(); queueRender(500);
  }));
  $('#addImgEnd').addEventListener('click', async () => { const s = await window.mz.pickImage(); if (s) commit(() => proj.bk.blocks.push({ id: uid(), type: 'image', src: s, caption: '' })); });
}

// ---------- تبويب الهوية (مشترك مع الإعدادات) ----------
function brandForm(brand, onChange, prefix) {
  const f = (k, l, ph = '', ta = false) => field(l, ta ? `<textarea data-b="${k}" rows="2" dir="auto" placeholder="${ph}">${esc(brand[k] || '')}</textarea>` : `<input data-b="${k}" value="${esc(brand[k] || '')}" dir="auto" placeholder="${ph}">`);
  const q = (n, l) => `<div class="sec-t">${l}</div>${field('العنوان', `<input data-q="${n}.label" value="${esc(brand[n].label || '')}">`)}${field('الرابط (يصير رمز QR)', `<input data-q="${n}.url" value="${esc(brand[n].url || '')}" dir="ltr" placeholder="https://t.me/...">`)}${field('النص الظاهر', `<input data-q="${n}.text" value="${esc(brand[n].text || '')}" dir="ltr" placeholder="@channel">`)}`;
  const html = `
    <div class="sec-t">الشعار والاسم</div>
    <div class="fld logo-pick">${brand.logo ? `<img src="${esc(brand.logo)}">` : '<img alt="">'}<button class="btn sm" data-logo="1">اختيار شعار</button>${brand.logo ? '<button class="btn sm" data-logo="0">حذف</button>' : ''}</div>
    ${f('name', 'اسم القناة / المكتبة')}${f('handle', 'المعرّف', '@channel')}
    <div class="sec-t">الترويسة والتذييل</div>
    ${f('footer', 'نص التذييل')}${f('footerHandle', 'معرّف التذييل', '@bot')}${f('ribbon', 'نص الشريط الجانبي')}
    <div class="sec-t">صفحة الخاتمة</div>
    ${f('slogan', 'العبارة الكبيرة')}${f('closingText', 'نص الخاتمة', '', true)}${f('copyright', 'سطر الحقوق')}
    ${q('qr1', 'رمز QR الأول')}${q('qr2', 'رمز QR الثاني')}`;
  return { html, wire(root) {
    $$('[data-b]', root).forEach((el) => el.addEventListener('input', () => { brand[el.dataset.b] = el.value; onChange(false); }));
    $$('[data-q]', root).forEach((el) => el.addEventListener('input', () => { const [n, k] = el.dataset.q.split('.'); brand[n][k] = el.value; onChange(false); }));
    $$('[data-logo]', root).forEach((el) => el.addEventListener('click', async () => {
      if (el.dataset.logo === '0') brand.logo = ''; else { const s = await window.mz.pickImage(); if (!s) return; brand.logo = s; }
      onChange(true);
    }));
  } };
}
function buildBrandTab() {
  const host = $('#tab-brand');
  const form = brandForm(proj.design.brand, (rebuild) => { markDirty(); queueRender(500); if (rebuild) buildBrandTab(); }, 'p');
  host.innerHTML = form.html + '<div class="sec-t">حفظ</div><button class="btn sm" id="brandDefault">اجعل هذه الهوية افتراضية</button><button class="btn sm" id="brandLoad">استرجاع الهوية الافتراضية</button>';
  form.wire(host);
  $('#brandDefault').addEventListener('click', () => { const s = getSettings(); s.design.brand = clone(proj.design.brand); saveSettings({ design: s.design }); buildBrandDefaults(); toast('تم حفظ الهوية كافتراضية'); });
  $('#brandLoad').addEventListener('click', () => commit(() => { proj.design.brand = clone(getSettings().design.brand); buildBrandTab(); }, { structural: false }));
}

// ---------- النص الكامل ----------
$('#rawBtn').addEventListener('click', () => {
  $('#rawText').value = toMarkup(proj.bk).replace(/\]\(data:image\/[^)]{40,}\)/g, (m) => { const k = 'img' + Math.random().toString(36).slice(2, 8); rawImgs.set(k, m.slice(2, -1)); return `](صورة:${k})`; });
  $('#raw').hidden = false; $('#pagesWrap').hidden = true;
});
const rawImgs = new Map();
$('#rawClose').addEventListener('click', () => { $('#raw').hidden = true; $('#pagesWrap').hidden = false; queueRender(0); });
$('#rawApply').addEventListener('click', () => {
  const src = $('#rawText').value.replace(/\]\(صورة:(img[a-z0-9]+)\)/g, (m, k) => rawImgs.has(k) ? `](${rawImgs.get(k)})` : m);
  commit(() => { proj.bk = parse(src); selId = null; });
  $('#edTitle').value = proj.bk.meta.title || ''; buildMetaTab();
  $('#rawClose').click(); toast('تم تطبيق التعديلات');
});

// ================= التصدير =================
const FMTS = { pdf: ['PDF', 'للطباعة والنشر'], docx: ['Word', 'قابل للتعديل'], png: ['صور PNG', 'صورة لكل صفحة'], jpg: ['صور JPG', 'حجم أصغر'], txt: ['نص TXT', 'نص بدون تصميم'], md: ['Markdown', 'نص مرتب'], html: ['HTML', 'صفحة ويب'] };
$('#exportBtn').addEventListener('click', () => {
  const src = proj.formats?.length ? proj.formats : ['pdf'];
  $('#fmts').innerHTML = Object.entries(FMTS).map(([k, [a, b]]) => `<label class="fmt"><input type="checkbox" value="${k}" ${src.includes(k) ? 'checked' : ''}>${src.includes(k) ? '<span class="same">نفس الأصل</span>' : ''}<b>${a}</b><span>${b}</span></label>`).join('');
  $('#expHint').textContent = proj.sources?.length ? `الملف الأصلي: ${proj.sources.join('، ')} — اخترنا لك نفس صيغته، وتكدر تضيف صيغ ثانية.` : 'اختر الصيغ اللي تريدها.';
  $('#expName').value = proj.bk.meta.title || 'ملزمة';
  $('#expDir').value = getSettings().outDir || '';
  $('#expDone').innerHTML = ''; $('#expGo').disabled = false;
  $('#expModal').hidden = false;
});
$('#expClose').addEventListener('click', () => ($('#expModal').hidden = true));
$('#expPick').addEventListener('click', async () => { const d = await window.mz.pickFolder($('#expDir').value); if (d) { $('#expDir').value = d; saveSettings({ outDir: d }); } });
$('#expGo').addEventListener('click', async () => {
  const formats = $$('#fmts input:checked').map((i) => i.value);
  if (!formats.length) return toast('اختر صيغة وحدة على الأقل', true);
  let dir = $('#expDir').value;
  if (!dir) { dir = await window.mz.pickFolder(); if (!dir) return; $('#expDir').value = dir; saveSettings({ outDir: dir }); }
  const btn = $('#expGo'); btn.disabled = true; btn.textContent = 'جاري التصدير…';
  try {
    await saveNow();
    const payload = { bk: proj.bk, design: { ...proj.design, resolved: themeColors(proj.design) }, qr: await qrList(proj.design) };
    const images = {};
    if (formats.includes('png') || formats.includes('jpg')) {
      btn.textContent = 'جاري تجهيز الصور…';
      const pdf = await window.mz.pdfBuffer(payload);
      for (const f of ['png', 'jpg']) if (formats.includes(f)) images[f] = await pdfToImages(pdf, f, 2.2, (s) => (btn.textContent = s));
    }
    btn.textContent = 'جاري الحفظ…';
    const out = await window.mz.exportRun({ payload, formats, dir, baseName: $('#expName').value, plain: toPlainText(proj.bk), markup: toMarkup(proj.bk), images });
    $('#expDone').innerHTML = `<div class="done-list">${out.map((p, i) => `<div class="done-item">✔ <span title="${esc(p)}">${esc(p.split(/[\\/]/).pop())}</span><button class="btn sm" data-open="${i}">فتح</button><button class="btn sm" data-show="${i}">بالمجلد</button></div>`).join('')}</div>`;
    $$('[data-open]').forEach((b) => b.addEventListener('click', () => window.mz.openPath(out[+b.dataset.open])));
    $$('[data-show]').forEach((b) => b.addEventListener('click', () => window.mz.showItem(out[+b.dataset.show])));
    toast('تم تصدير ' + out.length + ' ملف');
  } catch (e) { console.error(e); toast('فشل التصدير: ' + e.message, true); }
  btn.disabled = false; btn.textContent = 'تصدير';
});

// ================= المكتبة =================
let libItems = [];
async function loadLibrary() {
  libItems = await window.mz.lib.list();
  drawLibrary();
}
function drawLibrary() {
  const q = $('#libSearch').value.trim();
  const list = libItems.filter((x) => !q || (x.title + ' ' + x.subject + ' ' + x.grade).includes(q));
  const fmt = (t) => t ? new Date(t).toLocaleString('ar-IQ', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  $('#lib').innerHTML = list.length ? list.map((x) => {
    const t = THEMES[x.theme] || THEMES.emerald;
    return `<div class="lcard"><div class="lthumb" data-open="${x.id}" style="background:linear-gradient(140deg,${t.c2},${t.c1});--a:${t.accent}"><small>${esc(x.subject || 'ملزمة')}</small><b>${esc(x.title)}</b></div>
      <div class="linfo">${esc(x.grade || '')}${x.grade ? '<br>' : ''}آخر تعديل: ${fmt(x.updated)} • ${x.blocks} جزء${x.sources?.length ? '<br>الأصل: ' + esc(x.sources.join('، ')) : ''}</div>
      <div class="lact"><button class="btn" data-open="${x.id}">فتح</button><button class="btn" data-copy="${x.id}">نسخة</button><button class="btn" data-file="${x.id}">ملف</button><button class="btn danger" data-del="${x.id}">حذف</button></div></div>`;
  }).join('') : `<div class="lib-empty"><b>${q ? 'ما لكينا نتائج' : 'مكتبتك فارغة'}</b>${q ? '' : 'أول ملزمة تسويها راح تنحفظ هنا تلقائياً.'}</div>`;
  $$('#lib [data-open]').forEach((b) => b.addEventListener('click', async () => openProjectData(await window.mz.lib.get(b.dataset.open))));
  $$('#lib [data-copy]').forEach((b) => b.addEventListener('click', async () => { const p = await window.mz.lib.get(b.dataset.copy); p.id = 'p' + Date.now().toString(36); p.bk.meta.title += ' (نسخة)'; p.created = 0; await window.mz.lib.save(p); loadLibrary(); toast('تم عمل نسخة'); }));
  $$('#lib [data-file]').forEach((b) => b.addEventListener('click', async () => { const p = await window.mz.lib.get(b.dataset.file); const r = await window.mz.lib.saveAs(p); if (r) toast('تم الحفظ كملف'); }));
  $$('#lib [data-del]').forEach((b) => b.addEventListener('click', async () => {
    const x = libItems.find((i) => i.id === b.dataset.del);
    if (!confirm(`حذف «${x.title}» من مكتبتك نهائياً؟`)) return;
    await window.mz.lib.remove(x.id);
    if (proj && proj.id === x.id) { proj = null; $('#navEditor').disabled = true; }
    loadLibrary();
  }));
}
$('#libSearch').addEventListener('input', drawLibrary);
$('#importProj').addEventListener('click', async () => {
  const fs = (await window.mz.openFiles()).filter((f) => ['waraq', 'mustawda'].includes(f.ext));
  if (!fs.length) return toast('اختر ملف مشروع بصيغة .waraq', true);
  const p = JSON.parse(new TextDecoder().decode(fs[0].data));
  p.id = 'p' + Date.now().toString(36);
  await window.mz.lib.save(p);
  openProjectData(p);
});

// ================= الإعدادات =================
const KEY_LINKS = { gemini: 'https://aistudio.google.com/apikey', openrouter: 'https://openrouter.ai/keys', groq: 'https://console.groq.com/keys', openai: 'https://platform.openai.com/api-keys', deepseek: 'https://openrouter.ai/keys' };
function buildSettings() {
  const s = getSettings();
  $('#sProvider').value = s.provider; $('#sKey').value = s.key; $('#sModel').value = s.model; $('#sBase').value = s.baseUrl;
  $('#sAppTheme').value = s.appTheme; $('#sOut').value = s.outDir || '';
  providerUI();
  buildBrandDefaults();
  engineBadge();
}
function providerUI() {
  const p = $('#sProvider').value;
  $('#sHint').textContent = (PROVIDERS[p] || {}).hint || '';
  $('#rowKey').style.display = p === 'free' ? 'none' : '';
  $('#rowModel').style.display = p === 'free' ? 'none' : '';
  $('#rowBase').style.display = p === 'custom' ? '' : 'none';
  $('#getKey').style.display = KEY_LINKS[p] ? '' : 'none';
}
const saveAi = () => { saveSettings({ provider: $('#sProvider').value, key: $('#sKey').value.trim(), model: $('#sModel').value.trim(), baseUrl: $('#sBase').value.trim() }); engineBadge(); };
$('#sProvider').addEventListener('change', () => { $('#sModel').value = ''; providerUI(); saveAi(); });
['#sKey', '#sModel', '#sBase'].forEach((s) => $(s).addEventListener('change', saveAi));
$('#getKey').addEventListener('click', () => window.mz.openUrl(KEY_LINKS[$('#sProvider').value]));
$('#fetchModels').addEventListener('click', async () => {
  saveAi();
  try { const m = await listModels(); $('#modelList').innerHTML = m.map((x) => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join(''); toast(`لكينا ${m.length} نموذج — اختار من القائمة`); }
  catch (e) { toast(e.message, true); }
});
$('#testAi').addEventListener('click', async () => {
  saveAi(); $('#testRes').textContent = 'جاري التجربة…';
  try { const r = await generate({ parts: ['اكتب جملة ترحيب قصيرة جداً بالعربي.'], maxTokens: 200 }); $('#testRes').textContent = '✔ يشتغل: ' + r.text.trim().slice(0, 80); }
  catch (e) { $('#testRes').textContent = '✖ ' + e.message; }
});
$('#sAppTheme').addEventListener('change', () => { saveSettings({ appTheme: $('#sAppTheme').value }); applyAppTheme(); });
$('#pickOut').addEventListener('click', async () => { const d = await window.mz.pickFolder($('#sOut').value); if (d) { saveSettings({ outDir: d }); $('#sOut').value = d; } });
function buildBrandDefaults() {
  const s = getSettings();
  const host = $('#brandDefaults');
  const form = brandForm(s.design.brand, (rebuild) => { saveSettings({ design: s.design }); if (rebuild) buildBrandDefaults(); }, 's');
  host.innerHTML = form.html;
  form.wire(host);
}
buildSettings();
window.mz.onOpenProject(async (txt) => { try { const p = JSON.parse(txt); p.id = p.id || 'p' + Date.now().toString(36); await window.mz.lib.save(p); openProjectData(p); } catch { toast('ملف المشروع غير صالح', true); } });

// للتجربة الآلية
window.__mz = { addFiles, show, get proj() { return proj; } };
