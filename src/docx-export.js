// تصدير الملزمة لملف وورد (docx) قابل للتعديل
const d = require('docx');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle,
  ShadingType, Header, Footer, PageNumber, ImageRun, PageBreak, VerticalAlign, HeightRule,
} = d;

const THEMES = {
  emerald: ['0f4442', '1d6b61', 'c9a25e', 'e9f3ef'], royal: ['10284d', '1f5fa8', 'e0b04a', 'e8f0fb'],
  maroon: ['4b0e1c', '8c1c32', 'd6a85a', 'f7ebee'], violet: ['2e1858', '6a3fb5', 'f0b84d', 'f0eafb'],
  ibra: ['8f000b', 'e60012', '262626', 'fdecee'], charcoal: ['1c2127', '3d4855', 'e6b450', 'eef0f3'],
  teal: ['063a4a', '0e7f8f', 'f2a541', 'e5f5f6'], orange: ['5c2a08', 'd0661b', '2f6b5e', 'fcefe4'],
};
const LATIN = /[A-Za-z]/g, ARAB = /[؀-ۿ]/g;
const isRtl = (s) => { const t = String(s || ''); return !((t.match(LATIN) || []).length > (t.match(ARAB) || []).length * 1.3); };

function imageSize(b) {
  try {
    if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b[0] === 0x47 && b[1] === 0x49) return { w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
    if (b[0] === 0x42 && b[1] === 0x4d) return { w: b.readInt32LE(18), h: Math.abs(b.readInt32LE(22)) };
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1], len = b.readUInt16BE(i + 2);
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5) };
        i += 2 + len;
      }
    }
  } catch {}
  return { w: 4, h: 3 };
}
function dataUrlToImage(url) {
  const m = /^data:image\/(png|jpe?g|gif|bmp);base64,(.+)$/i.exec(url || '');
  if (!m) return null;
  const data = Buffer.from(m[2], 'base64');
  const { w, h } = imageSize(data);
  return { type: m[1].toLowerCase().replace('jpeg', 'jpg'), data, ratio: h / w || 0.75 };
}

function buildDocx(bk, design, qr = []) {
  let [c1, c2, accent, tint] = THEMES[design.theme] || THEMES.emerald;
  const cc = { ...(design.resolved || {}), ...(design.colors || {}) }, hx = (v, d) => (v ? String(v).replace('#', '') : d);
  c1 = hx(cc.c1, c1); c2 = hx(cc.c2, c2); accent = hx(cc.accent, accent); tint = hx(cc.tint, tint);
  const font = design.docxFont || 'Arial';
  const base = Math.round((design.size || 13) * 0.82 * 2); // نصف نقاط
  const meta = bk.meta || {};
  const brand = { ...(design.brand || {}) };
  if (brand.name === 'اسم القناة أو المكتبة') brand.name = '';
  if (brand.handle === '@channel') brand.handle = '';

  const runs = (text, opt = {}) => {
    const rtl = opt.rtl ?? isRtl(text);
    const out = [];
    const parts = String(text || '').split(/(\*\*.+?\*\*|==.+?==|\n)/g);
    for (const p of parts) {
      if (!p) continue;
      if (p === '\n') { out.push(new TextRun({ break: 1 })); continue; }
      const bold = /^\*\*.+\*\*$/.test(p), hl = /^==.+==$/.test(p);
      const t = bold ? p.slice(2, -2) : hl ? p.slice(2, -2) : p;
      out.push(new TextRun({
        text: t, font: { name: font, cs: font }, size: opt.size || base, sizeComplexScript: opt.size || base,
        bold: opt.bold || bold, boldComplexScript: opt.bold || bold, color: opt.color || (bold ? c1 : undefined),
        rightToLeft: rtl, highlight: hl ? 'yellow' : undefined,
      }));
    }
    return out;
  };
  const para = (text, opt = {}) => {
    const rtl = opt.rtl ?? isRtl(text);
    return new Paragraph({
      children: runs(text, { ...opt, rtl }), bidirectional: rtl,
      alignment: opt.align || (rtl ? AlignmentType.RIGHT : AlignmentType.LEFT),
      spacing: { after: opt.after ?? 120, before: opt.before ?? 0, line: opt.line || 300 },
      shading: opt.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: opt.fill } : undefined,
      border: opt.border, indent: opt.indent, keepNext: opt.keepNext, heading: opt.heading,
    });
  };
  const side = (rtl, color, size = 24) => (rtl ? { right: { style: BorderStyle.SINGLE, size, color, space: 6 } } : { left: { style: BorderStyle.SINGLE, size, color, space: 6 } });
  const box = (color) => ({ top: { style: BorderStyle.SINGLE, size: 4, color, space: 4 }, bottom: { style: BorderStyle.SINGLE, size: 4, color, space: 4 }, left: { style: BorderStyle.SINGLE, size: 4, color, space: 6 }, right: { style: BorderStyle.SINGLE, size: 4, color, space: 6 } });

  const children = [];
  const tableOf = (head, rows) => {
    const rtl = isRtl(head.join(' ') + rows.flat().join(' '));
    const cell = (t, h, i) => new TableCell({
      children: [para(t, { bold: h, color: h ? 'FFFFFF' : (i === 0 ? c1 : undefined), after: 0, size: base - 2 })],
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: h ? c1 : (i % 2 ? 'FFFFFF' : 'FFFFFF') },
      margins: { top: 60, bottom: 60, left: 100, right: 100 }, verticalAlign: VerticalAlign.CENTER,
    });
    return new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, visuallyRightToLeft: rtl,
      borders: { top: { style: BorderStyle.SINGLE, size: 4, color: c2 }, bottom: { style: BorderStyle.SINGLE, size: 4, color: c2 }, left: { style: BorderStyle.SINGLE, size: 4, color: c2 }, right: { style: BorderStyle.SINGLE, size: 4, color: c2 }, insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'CCCCCC' }, insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'CCCCCC' } },
      rows: [
        new TableRow({ tableHeader: true, children: head.map((h, i) => cell(h, true, i)) }),
        ...rows.map((r, ri) => new TableRow({ children: r.map((c, i) => { const x = cell(c, false, i); if (ri % 2) x.options = x.options; return x; }) })),
      ],
    });
  };

  // ---------- الغلاف ----------
  const logo = dataUrlToImage(brand.logo);
  if (design.cover) {
    if (logo) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: logo.type, data: logo.data, transformation: { width: 110, height: 110 } })], spacing: { after: 200 } }));
    if (brand.name) children.push(para(brand.name, { align: AlignmentType.CENTER, bold: true, size: 40, color: c1, after: 60 }));
    if (brand.handle) children.push(para(brand.handle, { align: AlignmentType.CENTER, size: 26, color: c2, rtl: false, after: 600 }));
    if (meta.subject) children.push(para(meta.subject, { align: AlignmentType.CENTER, bold: true, size: 28, color: 'FFFFFF', fill: c1, after: 300 }));
    children.push(para(meta.title || 'ملزمة', { align: AlignmentType.CENTER, bold: true, size: 64, color: c1, after: 160, line: 360 }));
    if (meta.subtitle) children.push(para(meta.subtitle, { align: AlignmentType.CENTER, bold: true, size: 36, color: c2, after: 120 }));
    if (meta.titleEn) children.push(para(meta.titleEn, { align: AlignmentType.CENTER, size: 26, rtl: false, after: 300 }));
    if (meta.grade) children.push(para(meta.grade, { align: AlignmentType.CENTER, bold: true, size: 30, color: c1, fill: tint, after: 300 }));
    if (meta.intro) children.push(para(meta.intro, { align: AlignmentType.CENTER, size: 24, after: 200 }));
    if (design.showAuthor && meta.author) children.push(para('إعداد: ' + meta.author, { align: AlignmentType.CENTER, bold: true, size: 26, color: c2 }));
    children.push(new Paragraph({ children: [new PageBreak()] }));
  }

  // ---------- المحتوى ----------
  for (const b of bk.blocks) {
    switch (b.type) {
      case 'h1': { const r = isRtl(b.text); children.push(para(b.text, { bold: true, size: base + 14, color: c1, fill: tint, before: 240, after: 200, keepNext: true, border: side(r, c1, 36), heading: d.HeadingLevel.HEADING_1 })); break; }
      case 'h2': children.push(para(b.text, { bold: true, size: base + 8, color: c1, before: 200, after: 120, keepNext: true, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: c2, space: 2 } }, heading: d.HeadingLevel.HEADING_2 })); break;
      case 'h3': children.push(para('◆ ' + b.text, { bold: true, size: base + 4, color: c2, before: 120, after: 80, keepNext: true, heading: d.HeadingLevel.HEADING_3 })); break;
      case 'tag': children.push(para(b.text, { align: AlignmentType.CENTER, bold: true, color: 'FFFFFF', fill: c2, after: 160, keepNext: true, indent: { left: 1800, right: 1800 } })); break;
      case 'poem': {
        const none = { style: BorderStyle.NONE, size: 0, color: 'auto' }, line = { style: BorderStyle.SINGLE, size: 8, color: accent };
        const cell = (t, i, span) => new TableCell({ columnSpan: span, children: [para(t, { align: AlignmentType.CENTER, after: 0, rtl: true })], shading: { type: ShadingType.CLEAR, color: 'auto', fill: i % 2 ? 'FFFFFF' : tint }, margins: { top: 60, bottom: 60, left: 80, right: 80 } });
        children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, visuallyRightToLeft: true, borders: { top: line, bottom: line, left: none, right: none, insideHorizontal: none, insideVertical: none }, rows: b.items.map((r, i) => new TableRow({ cantSplit: true, children: r[1] ? [cell(r[0], i), cell(r[1], i)] : [cell(r[0], i, 2)] })) }), para('', { after: 120 }));
        break;
      }
      case 'p': children.push(para(b.text, { align: isRtl(b.text) ? AlignmentType.JUSTIFIED : AlignmentType.LEFT })); break;
      case 'list': b.items.forEach((t, i) => children.push(para((b.ordered ? `${i + (b.start || 1)}. ` : '◆ ') + t, { after: 60, indent: isRtl(t) ? { right: 280 } : { left: 280 } }))); children.push(para('', { after: 60 })); break;
      case 'table': children.push(tableOf(b.head, b.rows), para('', { after: 120 })); break;
      case 'examples': b.items.forEach((r) => { const rtl = isRtl(r.q + r.a); children.push(new Paragraph({ bidirectional: rtl, alignment: rtl ? AlignmentType.RIGHT : AlignmentType.LEFT, shading: { type: ShadingType.CLEAR, color: 'auto', fill: tint }, spacing: { after: 40, line: 300 }, children: [...runs(r.q, { rtl }), ...runs(rtl ? '  ←  ' : '  →  ', { rtl, color: accent, bold: true }), ...runs(r.a, { rtl, bold: true, color: c1 })] })); }); children.push(para('', { after: 60 })); break;
      case 'note': { const w = b.tone === 'warn'; const r = isRtl(b.text); children.push(para((w ? (r ? '⚠ ملاحظة مهمة: ' : '⚠ Important: ') : (r ? 'ملاحظة: ' : 'Note: ')) + b.text, { fill: w ? 'FDF0E1' : 'FBF5E8', border: box(w ? 'E2A35A' : accent) })); break; }
      case 'passage': { const r = isRtl(b.text); if (b.title) children.push(para(b.title, { bold: true, color: c2, after: 40, keepNext: true })); children.push(para(b.text, { fill: 'FFFBF2', border: { ...box('EADFC6'), ...side(r, c2, 30) }, line: 330, after: 160 })); break; }
      case 'question': { const r = isRtl(b.text); children.push(para(b.text, { bold: true, color: c1, fill: tint, before: 160, after: 80, keepNext: true, border: side(r, c1, 30) })); break; }
      case 'answer': children.push(para('✔ ' + b.text, { bold: true, color: '1D4F2D', fill: 'E3F1E6', border: box('9BCDA9') })); break;
      case 'lines': for (let i = 0; i < (b.count || 2); i++) children.push(para('', { after: 0, line: 420, border: { bottom: { style: BorderStyle.DASHED, size: 4, color: '999999', space: 1 } } })); children.push(para('', { after: 80 })); break;
      case 'divider': children.push(para('◆ ◆ ◆', { align: AlignmentType.CENTER, color: accent })); break;
      case 'pagebreak': children.push(new Paragraph({ children: [new PageBreak()] })); break;
      case 'image': { const img = dataUrlToImage(b.src); if (img) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: img.type, data: img.data, transformation: (() => { let w = 600, h = 600 * img.ratio; if (h > 820) { h = 820; w = 820 / img.ratio; } return { width: Math.round(w), height: Math.round(h) }; })() })] })); if (b.caption) children.push(para(b.caption, { align: AlignmentType.CENTER, size: base - 4 })); break; }
      default: if (b.text) children.push(para(b.text));
    }
  }

  // ---------- الخاتمة ----------
  if (design.closing) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(para(brand.slogan || '', { align: AlignmentType.CENTER, bold: true, size: 52, color: c1, before: 1600, after: 400 }));
    if (brand.closingText) children.push(para((brand.name ? brand.name + ' ' : '') + brand.closingText, { align: AlignmentType.CENTER, size: 28, after: 500, line: 380 }));
    const qrs = [[brand.qr2, qr[1]], [brand.qr1, qr[0]]].filter(([q]) => q && (q.url || q.text));
    for (const [q, img] of qrs) {
      const im = dataUrlToImage(img);
      if (im) children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: im.type, data: im.data, transformation: { width: 110, height: 110 } })], spacing: { after: 60 } }));
      children.push(para(q.label || '', { align: AlignmentType.CENTER, bold: true, after: 20 }));
      children.push(para(q.text || q.url || '', { align: AlignmentType.CENTER, rtl: false, color: c1, bold: true, after: 300 }));
    }
    if (brand.copyright) children.push(para(brand.copyright + (brand.name ? ' لـ' + brand.name : ''), { align: AlignmentType.CENTER, size: 20, color: c1 }));
  }

  const header = new Header({ children: [new Paragraph({ bidirectional: true, alignment: AlignmentType.CENTER, border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: accent, space: 4 } }, children: runs(meta.subject || brand.name || meta.title || '', { bold: true, color: c1, size: base + 2, rtl: true }) })] });
  const footText = [brand.footer, brand.footerHandle || brand.handle].filter(Boolean).join('  •  ');
  const footer = new Footer({ children: [new Paragraph({ bidirectional: true, alignment: AlignmentType.CENTER, border: { top: { style: BorderStyle.SINGLE, size: 6, color: accent, space: 4 } }, children: [...runs(footText ? footText + '    —    ' : '', { size: base - 4, color: c1, rtl: true }), new TextRun({ children: [PageNumber.CURRENT], bold: true, color: c1, font, size: base })] })] });

  const doc = new Document({
    creator: 'IBRA WARAQ - IBRAPROGRAM', title: meta.title || 'ملزمة', description: 'تم التنظيم والتصميم ببرنامج ورق إبرا',
    styles: { default: { document: { run: { font: { name: font, cs: font }, size: base, sizeComplexScript: base }, paragraph: { spacing: { line: 300 } } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1200, left: 1100, right: 1100, header: 500, footer: 500 } }, titlePage: !!design.cover },
      headers: { default: header, first: new Header({ children: [new Paragraph('')] }) },
      footers: { default: footer, first: new Footer({ children: [new Paragraph('')] }) },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}

module.exports = { buildDocx };
