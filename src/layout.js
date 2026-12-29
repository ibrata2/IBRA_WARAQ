// رسم الملزمة على صفحات A4 وتقسيمها تلقائياً
import { waveTop, waveBottom, coverArt, closingArt, starPattern, cornerFrame, defaultLogo, tgIcon, bookIcon } from './art.js';

export const THEMES = {
  emerald: { name: 'زمردي ذهبي', c1: '#0f4442', c2: '#1d6b61', accent: '#c9a25e', tint: '#e9f3ef', paper: '#fcfaf4', ink: '#1d2b2a', ans: '#e3f1e6' },
  royal: { name: 'أزرق ملكي', c1: '#10284d', c2: '#1f5fa8', accent: '#e0b04a', tint: '#e8f0fb', paper: '#fbfcff', ink: '#16233a', ans: '#e4f1e7' },
  maroon: { name: 'عنابي', c1: '#4b0e1c', c2: '#8c1c32', accent: '#d6a85a', tint: '#f7ebee', paper: '#fdf9f7', ink: '#2b1519', ans: '#eef3e3' },
  violet: { name: 'بنفسجي', c1: '#2e1858', c2: '#6a3fb5', accent: '#f0b84d', tint: '#f0eafb', paper: '#fcfbff', ink: '#221838', ans: '#e6f2e7' },
  ibra: { name: 'أحمر IBRA', c1: '#8f000b', c2: '#e60012', accent: '#262626', tint: '#fdecee', paper: '#ffffff', ink: '#1d1d1d', ans: '#e9f4ea' },
  charcoal: { name: 'فحمي', c1: '#1c2127', c2: '#3d4855', accent: '#e6b450', tint: '#eef0f3', paper: '#fdfdfc', ink: '#1c2127', ans: '#e6f2e6' },
  teal: { name: 'فيروزي', c1: '#063a4a', c2: '#0e7f8f', accent: '#f2a541', tint: '#e5f5f6', paper: '#fbfefe', ink: '#11303a', ans: '#eaf4e3' },
  crimson: { name: 'أسود وأحمر', c1: '#141414', c2: '#c4000f', accent: '#e60012', tint: '#f6eeee', paper: '#ffffff', ink: '#191919', ans: '#eaf4ea' },
  gold: { name: 'أسود وذهبي', c1: '#15120c', c2: '#4a3b18', accent: '#d4af37', tint: '#f7f1df', paper: '#fffdf7', ink: '#1c1810', ans: '#ecf3e2' },
  wine: { name: 'خمري كلاسيك', c1: '#4d1426', c2: '#7d2b3f', accent: '#c8a165', tint: '#f8efe6', paper: '#fffdfb', ink: '#2a171b', ans: '#eef3e3' },
  sky: { name: 'سماوي', c1: '#0b4a73', c2: '#2a93cf', accent: '#ffb03a', tint: '#e6f4fc', paper: '#fcfeff', ink: '#12303f', ans: '#e6f4e8' },
  olive: { name: 'زيتوني', c1: '#333d18', c2: '#6b7d2f', accent: '#c98b2b', tint: '#f1f4e2', paper: '#fefef9', ink: '#262b15', ans: '#e5f1e0' },
  rose: { name: 'وردي', c1: '#6d1740', c2: '#c93f7d', accent: '#f0b36a', tint: '#fdeaf3', paper: '#fffbfd', ink: '#361323', ans: '#e9f4e9' },
  coffee: { name: 'قهوائي', c1: '#3a241a', c2: '#7a4f38', accent: '#d9a566', tint: '#f6ede6', paper: '#fffcf9', ink: '#2a1c15', ans: '#eaf2e3' },
  indigo: { name: 'نيلي', c1: '#1d1f56', c2: '#4549b8', accent: '#46c2b0', tint: '#ebecfb', paper: '#fcfcff', ink: '#1b1c3a', ans: '#e4f4ef' },
  ink: { name: 'أبيض وأسود (للطباعة)', c1: '#111111', c2: '#444444', accent: '#777777', tint: '#f1f1f1', paper: '#ffffff', ink: '#111111', ans: '#f1f1f1' },
  orange: { name: 'برتقالي', c1: '#5c2a08', c2: '#d0661b', accent: '#2f6b5e', tint: '#fcefe4', paper: '#fffcf8', ink: '#2e1a0c', ans: '#e6f2ec' },
};

export const FONTS = ['Cairo', 'Tajawal', 'IBM Plex Sans Arabic', 'Almarai', 'Noto Naskh Arabic', 'Amiri', 'Readex Pro', 'Changa', 'El Messiri', 'Reem Kufi', 'Aref Ruqaa', 'Lalezar', 'Marhey'];

// أشكال الصفحة والعناوين والغلاف
export const SHAPES = { bars: 'أشرطة', waves: 'أمواج', frame: 'إطار زخرفي', line: 'خط بسيط', side: 'عمود جانبي' };
export const HEADS = { ribbon: 'أشرطة ملونة', soft: 'مربعات ناعمة', line: 'خط تحت العنوان', chip: 'كبسولات' };
export const COVERS = { art: 'كتاب وعدسة', geo: 'زخرفة هندسية', bold: 'ألوان قوية', clean: 'بسيط أنيق' };
// تصاميم جاهزة بضغطة وحدة
export const PRESETS = {
  adab: { name: 'أدب', theme: 'wine', shape: 'bars', heads: 'ribbon', coverStyle: 'geo', bg: 'none', headFont: 'Cairo', font: 'Noto Naskh Arabic' },
  ibra: { name: 'أسود وأحمر', theme: 'crimson', shape: 'bars', heads: 'ribbon', coverStyle: 'bold', bg: 'diagonal', headFont: 'Cairo', font: 'IBM Plex Sans Arabic' },
  royal: { name: 'ملكي', theme: 'royal', shape: 'waves', heads: 'soft', coverStyle: 'art', bg: 'soft', headFont: 'Cairo', font: 'IBM Plex Sans Arabic' },
  gold: { name: 'فخم ذهبي', theme: 'gold', shape: 'frame', heads: 'ribbon', coverStyle: 'geo', bg: 'stars', headFont: 'El Messiri', font: 'Almarai' },
  islamic: { name: 'إسلامي', theme: 'emerald', shape: 'frame', heads: 'chip', coverStyle: 'geo', bg: 'stars', headFont: 'Aref Ruqaa', font: 'Amiri' },
  science: { name: 'علمي', theme: 'teal', shape: 'side', heads: 'soft', coverStyle: 'bold', bg: 'hex', headFont: 'Changa', font: 'Readex Pro' },
  math: { name: 'رياضيات', theme: 'indigo', shape: 'line', heads: 'ribbon', coverStyle: 'bold', bg: 'grid', headFont: 'Tajawal', font: 'Tajawal' },
  notebook: { name: 'دفتر', theme: 'sky', shape: 'side', heads: 'chip', coverStyle: 'clean', bg: 'lines', headFont: 'Marhey', font: 'Tajawal' },
  kids: { name: 'ابتدائي مرح', theme: 'rose', shape: 'waves', heads: 'chip', coverStyle: 'art', bg: 'bubbles', headFont: 'Lalezar', font: 'Marhey' },
  print: { name: 'طباعة اقتصادية', theme: 'ink', shape: 'line', heads: 'line', coverStyle: 'clean', bg: 'none', headFont: 'Tajawal', font: 'Tajawal' },
};
export const presetOf = (k) => { const { name, ...d } = PRESETS[k]; return { ...d, colors: {}, preset: k }; };

export function defaultDesign() {
  return {
    theme: 'wine', shape: 'bars', heads: 'ribbon', coverStyle: 'geo', preset: 'adab', bg: 'none', colors: {}, userFonts: [], font: 'Noto Naskh Arabic', headFont: 'Cairo', size: 14,
    cover: true, closing: true, decor: true, watermark: true, ribbon: true, showAuthor: true, headerQr: true,
    brand: {
      name: 'اسم القناة أو المكتبة', handle: '@channel', logo: '',
      footer: 'المكتبة الإلكترونية', footerHandle: '',
      ribbon: 'تم إعدادها مجاناً للطلاب ولا نسمح باستخدامها لأغراض تجارية',
      slogan: 'معاً نحو التفوق والنجاح',
      closingText: 'ليست مجرد ملزمة للنشر\nبل منظومة تعليمية ومكتبة مجانية صُممت لأجلكم.',
      copyright: 'جميع الحقوق محفوظة',
      qr1: { label: 'قناتنا', url: '', text: '' },
      qr2: { label: 'المكتبة الإلكترونية', url: '', text: '' },
    },
  };
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/==(.+?)==/g, '<mark>$1</mark>')
  .replace(/\n/g, '<br>');
const nl = (s) => inline(s);
const LATIN = /[A-Za-z]/g, ARAB = /[؀-ۿ]/g;
const dirOf = (s) => { const t = String(s || ''); return (t.match(LATIN) || []).length > (t.match(ARAB) || []).length * 1.3 ? 'ltr' : 'rtl'; };

function blockHTML(b) {
  const id = `data-id="${b._src || b.id}"`;
  switch (b.type) {
    case 'h1': return `<div class="b b-h1" ${id} dir="${dirOf(b.text)}"><span>${nl(b.text)}</span></div>`;
    case 'h2': return `<div class="b b-h2" ${id} dir="${dirOf(b.text)}"><i></i><span>${nl(b.text)}</span></div>`;
    case 'h3': return `<div class="b b-h3" ${id} dir="${dirOf(b.text)}">${nl(b.text)}</div>`;
    case 'tag': return `<div class="b b-tag" ${id} dir="${dirOf(b.text)}"><span>${nl(b.text)}</span></div>`;
    case 'poem': return `<div class="b b-poem${b.items.some((r) => r[1]) ? '' : ' one'}" ${id}>${b.items.map((r) => `<div class="bt"><span>${nl(r[0])}</span>${r[1] ? `<i>✦</i><span>${nl(r[1])}</span>` : ''}</div>`).join('')}</div>`;
    case 'p': return `<p class="b b-p" ${id} dir="${dirOf(b.text)}">${nl(b.text)}</p>`;
    case 'list': {
      const tag = b.ordered ? 'ol' : 'ul';
      const start = (b._start || b.start) ? ` style="--start:${b._start || b.start}"` : '';
      return `<${tag} class="b b-list" ${id}${start} dir="${dirOf(b.items.join(' '))}">${b.items.map((t) => `<li>${nl(t)}</li>`).join('')}</${tag}>`;
    }
    case 'table': {
      const d = dirOf(b.head.join(' ') + b.rows.flat().join(' '));
      return `<div class="b b-table" ${id}><table dir="${d}"><thead><tr>${b.head.map((h) => `<th dir="${dirOf(h)}">${nl(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c) => `<td dir="${dirOf(c)}">${nl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    case 'examples': return `<div class="b b-ex" ${id}>${b.items.map((r) => {
      const d = dirOf(r.q + ' ' + r.a);
      return `<div class="ex" dir="${d}"><span class="q">${nl(r.q)}</span><i class="arr">${d === 'rtl' ? '⟵' : '⟶'}</i><b class="a">${nl(r.a)}</b></div>`;
    }).join('')}</div>`;
    case 'note': return `<div class="b b-note ${b.tone === 'warn' ? 'warn' : ''}" ${id} dir="${dirOf(b.text)}">${nl(b.text)}</div>`;
    case 'passage': return `<div class="b b-passage" ${id} dir="${dirOf(b.text)}">${b.title && !b._cont ? `<div class="pt">${nl(b.title)}</div>` : ''}${nl(b.text)}</div>`;
    case 'question': return `<div class="b b-q" ${id} dir="${dirOf(b.text)}"><span>${nl(b.text)}</span></div>`;
    case 'answer': return `<div class="b b-a" ${id} dir="${dirOf(b.text)}">${nl(b.text)}</div>`;
    case 'lines': return `<div class="b b-lines" ${id}>${'<i></i>'.repeat(b.count || 2)}</div>`;
    case 'divider': return `<div class="b b-div" ${id}><i></i><b>◆</b><i></i></div>`;
    case 'image': return `<figure class="b b-img" ${id}><img src="${esc(b.src)}" alt="">${b.caption ? `<figcaption>${nl(b.caption)}</figcaption>` : ''}</figure>`;
    case 'pagebreak': return `<div class="b b-pb" ${id}></div>`;
    default: return `<p class="b" ${id}>${nl(b.text || '')}</p>`;
  }
}

const logoHTML = (d) => d.brand.logo ? `<img src="${esc(d.brand.logo)}" alt="">` : defaultLogo;

export const BACKGROUNDS = { none: 'سادة', grid: 'مربعات', dots: 'نقاط', lines: 'أسطر دفتر', soft: 'تدرج ناعم', frame: 'إطار', diagonal: 'خطوط مائلة', stars: 'نجوم هندسية', hex: 'خلايا', bubbles: 'فقاعات', paper: 'ورق قديم', margin: 'هامش أحمر', corners: 'زوايا' };
export function themeColors(d) {
  const t = { ...(THEMES[d.theme] || THEMES.emerald) };
  for (const [k, v] of Object.entries(d.colors || {})) if (v) t[k] = v;
  return t;
}
function injectUserFonts(d) {
  const list = d.userFonts || [];
  let st = document.getElementById('mz-user-fonts');
  if (!st) { st = document.createElement('style'); st.id = 'mz-user-fonts'; document.head.appendChild(st); }
  const css = list.map((f) => `@font-face{font-family:'${f.name.replace(/'/g, '')}';src:url(${f.src});font-display:block;}`).join('\n');
  if (st.textContent !== css) st.textContent = css;
}
function themeVars(d) {
  const t = themeColors(d);
  return `--c1:${t.c1};--c2:${t.c2};--accent:${t.accent};--tint:${t.tint};--paper:${t.paper};--ink:${t.ink};--ans:${t.ans};--fb:'${d.font}';--fh:'${d.headFont}';--fs:${d.size || 13}px;`;
}

function pageShell(d, meta, n, qr) {
  const b = d.brand, shape = d.decor ? d.shape || 'waves' : 'plain', waves = shape === 'waves';
  const title = meta.subject || b.name || meta.title || '';
  const el = document.createElement('section');
  el.className = 'bk-page body s-' + shape + (d.decor ? '' : ' plain') + ' bg-' + (d.bg || 'none');
  el.innerHTML = `
    ${waves ? waveTop : ''}${shape === 'frame' ? cornerFrame : ''}${shape === 'side' ? '<div class="pg-side"></div>' : ''}
    <header class="pg-head">
      <div class="ph-logo">${logoHTML(d)}</div>
      <div class="ph-title">${inline(title)}</div>
    </header>
    ${d.ribbon && b.ribbon ? `<div class="pg-ribbon"><span>${inline(b.ribbon)}</span></div>` : ''}
    ${d.watermark ? `<div class="pg-wm">${logoHTML(d)}</div>` : ''}
    <main class="pg-body"></main>
    ${waves ? waveBottom : ''}
    <footer class="pg-foot">
      <div class="pf-card">${b.footer ? `<b>${inline(b.footer)}</b>` : ''}${b.footerHandle || b.handle ? `<span dir="ltr">${inline(b.footerHandle || b.handle)}</span>` : ''}</div>
      <div class="pf-num">${n}</div>
      ${d.headerQr && qr ? `<div class="pf-qr"><img src="${qr}" alt=""><span dir="ltr">${inline(b.handle)}</span></div>` : '<div class="pf-qr empty"></div>'}
    </footer>`;
  return el;
}

function coverPage(d, meta) {
  const b = d.brand, cs = d.coverStyle || 'art';
  if (cs !== 'art') {
    const el = document.createElement('section');
    el.className = 'bk-page cover c-' + cs;
    el.innerHTML = `
      ${cs === 'geo' ? starPattern : ''}${cs === 'bold' ? '<div class="cb-a"></div><div class="cb-b"></div><div class="cb-c"></div>' : ''}${cs === 'clean' ? '<div class="cc-l"></div>' : ''}
      <div class="cx-top"${b.name || b.handle || b.logo ? '' : ' hidden'}><div class="cx-logo">${logoHTML(d)}</div><div><b>${inline(b.name)}</b>${b.handle ? `<span dir="ltr">${inline(b.handle)}</span>` : ''}</div></div>
      <div class="cx-card">
        <div class="cx-kind">ملزمة مادة</div>
        <h1 style="font-size:${(meta.title || '').length > 34 ? 42 : (meta.title || '').length > 20 ? 54 : 70}px">${inline(meta.title || 'عنوان الملزمة')}</h1>
        ${meta.subtitle ? `<div class="cx-sub">${inline(meta.subtitle)}</div>` : ''}
        ${meta.titleEn ? `<div class="cx-en" dir="ltr">${inline(meta.titleEn)}</div>` : ''}
        ${meta.grade ? `<div class="cx-grade">${inline(meta.grade)}</div>` : ''}
        ${meta.intro ? `<p>${inline(meta.intro)}</p>` : ''}
      </div>
      ${d.showAuthor && meta.author ? `<div class="cx-author">إعداد<b>${inline(meta.author)}</b></div>` : ''}
      <div class="cx-foot">${inline(b.footer || '')}</div>`;
    return el;
  }
  const el = document.createElement('section');
  el.className = 'bk-page cover';
  el.innerHTML = `
    <div class="cv-grid"></div>
    <div class="cv-top">
      <div class="cv-logo">${logoHTML(d)}</div>
      <div class="cv-brand"><b>${inline(b.name)}</b>${b.handle ? `<span class="pill" dir="ltr">${tgIcon}${inline(b.handle)}</span>` : ''}</div>
    </div>
    <svg class="cv-band" viewBox="0 0 794 120" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 30C160 90 330 0 520 40C640 66 720 60 794 36V120H0Z" fill="var(--c1)" opacity=".95"/>
      <path d="M0 22C160 82 330 -8 520 32C640 58 720 52 794 28" fill="none" stroke="var(--accent)" stroke-width="3"/>
      <path d="M0 56C170 110 340 30 530 66C650 90 730 84 794 62V120H0Z" fill="var(--c2)" opacity=".9"/>
    </svg>
    <div class="cv-main">
      ${meta.subject ? `<div class="cv-subject">${inline(meta.subject)}</div>` : ''}
      <h1 class="cv-title">${inline(meta.title || 'عنوان الملزمة')}</h1>
      ${meta.subtitle ? `<div class="cv-sub">${inline(meta.subtitle)}</div>` : ''}
      ${meta.titleEn ? `<div class="cv-en" dir="ltr">${inline(meta.titleEn)}</div>` : ''}
      ${meta.grade ? `<div class="cv-grade">${inline(meta.grade)}</div>` : ''}
      ${meta.intro || (d.showAuthor && meta.author) ? `<div class="cv-intro">${meta.intro ? inline(meta.intro) : ''}${d.showAuthor && meta.author ? `<div class="cv-author">إعداد: <b>${inline(meta.author)}</b></div>` : ''}</div>` : ''}
    </div>
    <div class="cv-bottom">
      <svg viewBox="0 0 794 560" preserveAspectRatio="none" class="cv-bg" aria-hidden="true">
        <defs><radialGradient id="cvg" cx=".25" cy=".2" r="1"><stop offset="0" stop-color="var(--c2)"/><stop offset="1" stop-color="var(--c1)"/></radialGradient></defs>
        <path d="M0 70C150 0 300 10 430 60C560 110 680 120 794 70V560H0Z" fill="url(#cvg)"/>
        <path d="M0 62C150 -8 300 2 430 52C560 102 680 112 794 62" fill="none" stroke="var(--accent)" stroke-width="4"/>
        <path d="M0 84C150 16 300 26 430 76C560 126 680 136 794 86" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="2"/>
        <path d="M0 470C180 420 380 520 560 470C660 444 730 450 794 470V560H0Z" fill="var(--c1)"/>
        <path d="M0 462C180 412 380 512 560 462C660 436 730 442 794 462" fill="none" stroke="var(--accent)" stroke-width="3"/>
      </svg>
      ${coverArt}
    </div>`;
  return el;
}

function closingPage(d, qr) {
  const b = d.brand;
  const el = document.createElement('section');
  el.className = 'bk-page closing';
  const card = (q, img) => q && (q.url || q.text) ? `<div class="cl-card">${img ? `<div class="cl-qr"><img src="${img}" alt=""></div>` : ''}<div class="cl-label"><span class="ic-w">${q === b.qr2 ? bookIcon : tgIcon}</span><div><b>${inline(q.label)}</b><span dir="ltr">${inline(q.text || q.url.replace(/^https?:\/\/(www\.)?/, ''))}</span></div></div></div>` : '';
  el.innerHTML = `
    <svg class="cl-top" viewBox="0 0 794 140" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 0H794V40C640 110 500 20 330 60C200 90 90 70 0 100Z" fill="var(--c1)"/>
      <path d="M0 108C90 78 200 98 330 68C500 28 640 118 794 48" fill="none" stroke="var(--accent)" stroke-width="3"/>
    </svg>
    <h2 class="cl-slogan">${inline(b.slogan)}</h2>
    <div class="cl-rule"></div>
    <div class="cl-mid">
      <svg viewBox="0 0 794 420" preserveAspectRatio="none" class="cl-bg" aria-hidden="true">
        <path d="M0 60C200 0 360 60 520 40C640 26 720 30 794 50V420H0Z" fill="var(--tint)"/>
        <path d="M0 330C180 280 400 390 600 340C690 318 750 320 794 330V420H0Z" fill="var(--c1)"/>
        <path d="M0 322C180 272 400 382 600 332C690 310 750 312 794 322" fill="none" stroke="var(--accent)" stroke-width="3"/>
      </svg>
      ${closingArt}
    </div>
    <div class="cl-text">${b.name ? `<b>${inline(b.name)}</b> ` : ''}${inline(b.closingText)}</div>
    <div class="cl-cards">${card(b.qr2, qr && qr[1])}${card(b.qr1, qr && qr[0])}</div>
    ${b.copyright ? `<div class="cl-copy">${inline(b.copyright)}${b.name ? ' لـ' + inline(b.name) : ''}</div>` : ''}`;
  return el;
}

// ---------------- تقسيم الكتل على الصفحات ----------------
const overflow = (body) => body.scrollHeight > body.clientHeight + 1;
const SPLITTABLE_ITEMS = { list: 'items', poem: 'items', examples: 'items', table: 'rows' };
const SPLITTABLE_TEXT = new Set(['p', 'passage', 'note', 'answer']);
const KEEP_WITH_NEXT = new Set(['h1', 'h2', 'h3', 'question', 'tag']);

function tryFit(body, b, max) {
  // يرجع [الجزء اللي يكفي، الباقي] أو null إذا ما يكفي شي
  const node = (blk) => { const t = document.createElement('div'); t.innerHTML = blockHTML(blk); return t.firstElementChild; };
  if (SPLITTABLE_ITEMS[b.type]) {
    const key = SPLITTABLE_ITEMS[b.type];
    const all = b[key];
    if (all.length < 2) return null;
    let best = 0;
    for (let k = 1; k < all.length; k++) {
      const el = node({ ...b, [key]: all.slice(0, k) });
      body.appendChild(el);
      const bad = overflow(body);
      el.remove();
      if (bad) break;
      best = k;
    }
    if (!best || (b.type === 'poem' && best < 2 && all.length > 2)) return null;
    const first = { ...b, [key]: all.slice(0, best), _src: b._src || b.id };
    const rest = { ...b, [key]: all.slice(best), _src: b._src || b.id };
    if (b.type === 'list' && b.ordered) rest._start = (b._start || b.start || 1) + best;
    return [first, rest];
  }
  if (SPLITTABLE_TEXT.has(b.type)) {
    const words = b.text.split(/(\s+)/);
    if (words.length < 6) return null;
    let lo = 1, hi = words.length - 1, best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const el = node({ ...b, text: words.slice(0, mid).join('').trim() });
      body.appendChild(el);
      const bad = overflow(body);
      el.remove();
      if (bad) hi = mid - 1; else { best = mid; lo = mid + 1; }
    }
    if (best < 4) return null;
    return [
      { ...b, text: words.slice(0, best).join('').trim(), _src: b._src || b.id },
      { ...b, text: words.slice(best).join('').trim(), _src: b._src || b.id, _cont: true },
    ];
  }
  return null;
}

export async function renderBooklet(root, bk, d, { qr = [] } = {}) {
  // إذا الهوية بعدها ما انكتبت، ما نطبع النص التجريبي بالملزمة
  { const b = { ...d.brand }; if (b.name === 'اسم القناة أو المكتبة') b.name = ''; if (b.handle === '@channel') b.handle = ''; d = { ...d, brand: b }; }
  root.innerHTML = '';
  root.className = 'bk-root';
  root.setAttribute('style', themeVars(d));
  root.dataset.heads = d.heads || 'soft';
  root.dir = 'rtl';
  injectUserFonts(d);
  try { await document.fonts.load(`700 16px "${d.headFont}"`); await document.fonts.load(`400 16px "${d.font}"`); await document.fonts.ready; } catch {}
  const meta = bk.meta || {};
  if (d.cover) root.appendChild(coverPage(d, meta));
  let n = 0;
  const newPage = () => { n++; const p = pageShell(d, meta, n, qr[0]); root.appendChild(p); return p.querySelector('.pg-body'); };
  let body = null;
  const queue = bk.blocks.map((b) => ({ ...b }));
  let guard = 0;
  while (queue.length && guard++ < 20000) {
    const b = queue.shift();
    if (!body) body = newPage();
    if (b.type === 'pagebreak') { if (body.childElementCount) body = newPage(); continue; }
    const t = document.createElement('div'); t.innerHTML = blockHTML(b);
    const el = t.firstElementChild;
    body.appendChild(el);
    if (!overflow(body)) continue;
    el.remove();
    // جرب نكمل جزء منه بنفس الصفحة إذا بقت مساحة
    if (body.childElementCount && (SPLITTABLE_ITEMS[b.type] || SPLITTABLE_TEXT.has(b.type))) {
      const parts = tryFit(body, b);
      if (parts) {
        const t2 = document.createElement('div'); t2.innerHTML = blockHTML(parts[0]); body.appendChild(t2.firstElementChild);
        queue.unshift(parts[1]); body = newPage(); continue;
      }
    }
    // العنوان ما يبقى وحده آخر الصفحة
    const carry = [];
    while (body.lastElementChild && KEEP_WITH_NEXT.has(blockTypeOf(body.lastElementChild)) && body.childElementCount > carry.length + 1) {
      carry.unshift(body.lastElementChild); body.lastElementChild.remove();
    }
    if (body.childElementCount || carry.length) {
      body = newPage();
      carry.forEach((c) => body.appendChild(c));
      body.appendChild(el);
      if (!overflow(body)) continue;
      el.remove();
    }
    // صفحة جديدة وما يكفي بعد → نقسمه
    const parts = tryFit(body, b);
    if (parts) {
      const t3 = document.createElement('div'); t3.innerHTML = blockHTML(parts[0]); body.appendChild(t3.firstElementChild);
      queue.unshift(parts[1]); body = newPage();
    } else {
      // ما ينقسم (صورة كبيرة أو كتلة طويلة جداً): نحطه ونصغّره حتى يكفي
      body.appendChild(el);
      el.classList.add('squeeze');
      let s = 1;
      while (overflow(body) && s > 0.45) { s -= 0.05; el.style.zoom = s; }
      body = newPage();
    }
  }
  // نشيل آخر صفحة إذا فاضية
  const pages = root.querySelectorAll('.bk-page.body');
  const lastP = pages[pages.length - 1];
  if (lastP && !lastP.querySelector('.pg-body').childElementCount && pages.length > 1) lastP.remove();
  if (!pages.length || (pages.length === 1 && !pages[0].querySelector('.pg-body').childElementCount && !bk.blocks.length)) { /* ملزمة فاضية */ }
  if (d.closing) root.appendChild(closingPage(d, qr));
  return root.querySelectorAll('.bk-page').length;
}

function blockTypeOf(el) {
  const c = el.classList;
  if (c.contains('b-h1')) return 'h1';
  if (c.contains('b-h2')) return 'h2';
  if (c.contains('b-h3')) return 'h3';
  if (c.contains('b-tag')) return 'tag';
  if (c.contains('b-q')) return 'question';
  return '';
}
