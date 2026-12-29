// صيغة الملزمة: نص مرتب (يكتبه الذكاء أو المستخدم) ⇄ هيكل كتل
// الصيغة:
//  @title: / @subtitle: / @title_en: / @subject: / @grade: / @author: / @intro:
//  # عنوان قسم   ## عنوان فرعي   ### عنوان صغير
//  #### شارة (مثل: مدرسة الإحياء — للشاعر فلان)
//  ~ صدر البيت ~~ عجز البيت   (قصيدة)
//  - عنصر قائمة   1. عنصر مرقم
//  | جدول | ... |  (سطر |---| اختياري بعد العنوان)
//  > ملاحظة    >! ملاحظة مهمة
//  :::قطعة  ... :::      (نص داخل إطار، مثل القطعة الخارجية)
//  Q: سؤال    A: جواب    __ 3  (أسطر فارغة للإجابة)
//  EX: سؤال => جواب
//  ---  فاصل      [[صفحة جديدة]]
//  نص عادي = فقرة   **غامق**   ==تظليل==

export const META_KEYS = { title: 'title', subtitle: 'subtitle', title_en: 'titleEn', subject: 'subject', grade: 'grade', author: 'author', intro: 'intro' };

let seq = 0;
export const uid = () => 'b' + Date.now().toString(36) + (seq++).toString(36);

export function emptyBooklet() {
  return { meta: { title: '', subtitle: '', titleEn: '', subject: '', grade: '', author: '', intro: '' }, blocks: [] };
}

const isTableRow = (l) => /^\|.*\|\s*$/.test(l);
const isSepRow = (l) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());

export function parse(src) {
  const bk = emptyBooklet();
  const lines = String(src || '').replace(/\r/g, '').replace(/^```[a-z]*\n?|```\s*$/gim, '').split('\n');
  let para = [];
  const flushPara = () => {
    if (para.length) bk.blocks.push({ id: uid(), type: 'p', text: para.join(' ').trim() });
    para = [];
  };
  const last = () => bk.blocks[bk.blocks.length - 1];
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const l = raw.trim();
    if (!l) { flushPara(); continue; }
    let m;
    if ((m = l.match(/^@([a-z_]+)\s*:\s*(.*)$/i)) && META_KEYS[m[1].toLowerCase()]) {
      flushPara(); bk.meta[META_KEYS[m[1].toLowerCase()]] = m[2].trim(); continue;
    }
    if (/^:::/.test(l)) {
      flushPara();
      const title = l.replace(/^:::\s*/, '').replace(/^(passage|قطعة)\s*/i, '').trim();
      const body = [];
      for (i++; i < lines.length && !/^:::\s*$/.test(lines[i].trim()); i++) body.push(lines[i].trim());
      bk.blocks.push({ id: uid(), type: 'passage', title, text: body.filter(Boolean).join('\n') });
      continue;
    }
    if ((m = l.match(/^#{4}\s+(.+)$/))) { flushPara(); bk.blocks.push({ id: uid(), type: 'tag', text: m[1].trim() }); continue; }
    if ((m = l.match(/^~\s+(.*)$/))) {
      flushPara();
      const [a, ...z] = m[1].split(/\s*~~\s*/), row = [a.trim(), z.join(' ').trim()], b = last();
      if (b && b.type === 'poem' && b._open) b.items.push(row); else bk.blocks.push({ id: uid(), type: 'poem', items: [row], _open: true });
      continue;
    }
    if ((m = l.match(/^(#{1,3})\s+(.+)$/))) { flushPara(); bk.blocks.push({ id: uid(), type: 'h' + m[1].length, text: m[2].trim() }); continue; }
    if (/^\[\[\s*(صفحة جديدة|pagebreak|page)\s*\]\]$/i.test(l)) { flushPara(); bk.blocks.push({ id: uid(), type: 'pagebreak' }); continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(l)) { flushPara(); bk.blocks.push({ id: uid(), type: 'divider' }); continue; }
    if (isTableRow(l)) {
      flushPara();
      const rows = [];
      for (; i < lines.length && isTableRow(lines[i].trim()); i++) {
        if (!isSepRow(lines[i].trim())) rows.push(cells(lines[i]));
      }
      i--;
      const head = rows.shift() || [];
      const n = Math.max(head.length, ...rows.map((r) => r.length));
      const pad = (r) => { const x = r.slice(0, n); while (x.length < n) x.push(''); return x; };
      bk.blocks.push({ id: uid(), type: 'table', head: pad(head), rows: rows.map(pad) });
      continue;
    }
    if ((m = l.match(/^>\s*!\s*(.*)$/))) { flushPara(); bk.blocks.push({ id: uid(), type: 'note', tone: 'warn', text: m[1].trim() }); continue; }
    if ((m = l.match(/^>\s?(.*)$/))) {
      flushPara();
      const b = last();
      if (b && b.type === 'note' && b.tone === 'info' && b._open) b.text += '\n' + m[1].trim();
      else bk.blocks.push({ id: uid(), type: 'note', tone: 'info', text: m[1].trim(), _open: true });
      continue;
    }
    if ((m = l.match(/^EX\s*:\s*(.*)$/i))) {
      flushPara();
      const [q, ...a] = m[1].split(/\s*(?:=>|→|⇐|->)\s*/);
      const row = { q: (q || '').trim(), a: a.join(' → ').trim() };
      const b = last();
      if (b && b.type === 'examples' && b._open) b.items.push(row);
      else bk.blocks.push({ id: uid(), type: 'examples', items: [row], _open: true });
      continue;
    }
    if ((m = l.match(/^Q\s*:\s*(.*)$/i))) { flushPara(); bk.blocks.push({ id: uid(), type: 'question', text: m[1].trim() }); continue; }
    if ((m = l.match(/^A\s*:\s*(.*)$/i))) { flushPara(); bk.blocks.push({ id: uid(), type: 'answer', text: m[1].trim() }); continue; }
    if ((m = l.match(/^_{2}\s*(\d+)?\s*$/))) { flushPara(); bk.blocks.push({ id: uid(), type: 'lines', count: Math.min(12, parseInt(m[1] || '2', 10) || 2) }); continue; }
    if ((m = l.match(/^!\[([^\]]*)\]\((data:image\/[^)]+)\)$/))) { flushPara(); bk.blocks.push({ id: uid(), type: 'image', caption: m[1], src: m[2] }); continue; }
    if ((m = l.match(/^[-•*◆♦▪●]\s+(.+)$/)) || (m = l.match(/^(\d+)[.)-]\s+(.+)$/))) {
      flushPara();
      const ordered = /^\d/.test(l);
      const text = (ordered ? m[2] : m[1]).trim();
      const b = last();
      if (b && b.type === 'list' && b.ordered === ordered && b._open && !(ordered && m[1] === '1' && b.items.length > 1)) b.items.push(text);
      else bk.blocks.push({ id: uid(), type: 'list', ordered, items: [text], ...(ordered && +m[1] > 1 && +m[1] < 200 ? { start: +m[1] } : {}), _open: true });
      continue;
    }
    // سطر عادي: نكسر تجميع القوائم والأمثلة
    para.push(l);
    const b = last(); if (b) delete b._open;
  }
  flushPara();
  for (const b of bk.blocks) delete b._open;
  return bk;
}

export function blockToMarkup(b) {
  switch (b.type) {
    case 'h1': return '# ' + b.text;
    case 'h2': return '## ' + b.text;
    case 'h3': return '### ' + b.text;
    case 'tag': return '#### ' + b.text;
    case 'poem': return b.items.map((r) => `~ ${r[0]} ~~ ${r[1] || ''}`).join('\n');
    case 'p': return b.text;
    case 'list': return b.items.map((t, i) => (b.ordered ? `${i + (b.start || 1)}. ` : '- ') + t).join('\n');
    case 'table': {
      const row = (r) => '| ' + r.join(' | ') + ' |';
      return [row(b.head), '|' + b.head.map(() => '---').join('|') + '|', ...b.rows.map(row)].join('\n');
    }
    case 'note': return b.text.split('\n').map((t) => (b.tone === 'warn' ? '>! ' : '> ') + t).join('\n');
    case 'passage': return ':::قطعة ' + (b.title || '') + '\n' + b.text + '\n:::';
    case 'question': return 'Q: ' + b.text;
    case 'answer': return 'A: ' + b.text;
    case 'lines': return '__ ' + (b.count || 2);
    case 'examples': return b.items.map((r) => `EX: ${r.q} => ${r.a}`).join('\n');
    case 'divider': return '---';
    case 'pagebreak': return '[[صفحة جديدة]]';
    case 'image': return `![${b.caption || ''}](${b.src})`;
    default: return b.text || '';
  }
}

export function toMarkup(bk, { withMeta = true } = {}) {
  const out = [];
  if (withMeta) {
    for (const [k, v] of Object.entries(META_KEYS)) if (bk.meta[v]) out.push(`@${k}: ${bk.meta[v]}`);
    if (out.length) out.push('');
  }
  for (const b of bk.blocks) out.push(blockToMarkup(b), '');
  return out.join('\n').trim() + '\n';
}

const plain = (t) => String(t || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/==(.+?)==/g, '$1');

export function toPlainText(bk) {
  const m = bk.meta, out = [];
  if (m.title) out.push(m.title);
  if (m.subtitle) out.push(m.subtitle);
  if (m.titleEn) out.push(m.titleEn);
  if (m.grade || m.subject) out.push([m.subject, m.grade].filter(Boolean).join(' — '));
  if (m.author) out.push('إعداد: ' + m.author);
  if (m.intro) out.push(m.intro);
  if (out.length) out.push('', '════════════════════', '');
  for (const b of bk.blocks) {
    switch (b.type) {
      case 'h1': out.push('', '■ ' + plain(b.text), '─'.repeat(30)); break;
      case 'h2': out.push('', '◆ ' + plain(b.text)); break;
      case 'h3': out.push('• ' + plain(b.text)); break;
      case 'table': {
        out.push([b.head, ...b.rows].map((r) => r.map(plain).join('  |  ')).join('\n')); break;
      }
      case 'tag': out.push('【 ' + plain(b.text) + ' 】'); break;
      case 'poem': out.push(b.items.map((r) => plain(r[0]) + (r[1] ? '    ***    ' + plain(r[1]) : '')).join('\n')); break;
      case 'list': out.push(b.items.map((t, i) => (b.ordered ? `${i + (b.start || 1)}. ` : '- ') + plain(t)).join('\n')); break;
      case 'examples': out.push(b.items.map((r) => `${plain(r.q)}  ←  ${plain(r.a)}`).join('\n')); break;
      case 'note': out.push((b.tone === 'warn' ? '⚠ ملاحظة مهمة: ' : 'ملاحظة: ') + plain(b.text)); break;
      case 'passage': out.push('┌────────', plain(b.text), '└────────'); break;
      case 'question': out.push('', '❓ ' + plain(b.text)); break;
      case 'answer': out.push('✔ ' + plain(b.text)); break;
      case 'lines': out.push(Array.from({ length: b.count || 2 }, () => '..............................................').join('\n')); break;
      case 'divider': out.push('────────────'); break;
      case 'pagebreak': out.push('', '\f'); break;
      case 'image': out.push('[صورة' + (b.caption ? ': ' + b.caption : '') + ']'); break;
      default: out.push(plain(b.text));
    }
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

// ---------------- تعليمات الذكاء ----------------
export function buildSystemPrompt(opts = {}) {
  const extra = [];
  if (opts.fixSpelling !== false) extra.push('- صحّح الأخطاء الإملائية والنحوية وأخطاء المسح الضوئي (الحروف المكسورة، النقاط الناقصة، الكلمات الملتصقة) بالعربي والإنكليزي، بدون تغيير المعنى.');
  if (opts.solve) extra.push('- إذا كان هناك تمرين أو سؤال بدون حل، اكتب حله الصحيح بسطر A: تحته مباشرة. إذا كانت الملزمة تريد من الطالب الحل بنفسه، ضع الحل بعد أسطر الإجابة.');
  if (opts.review) extra.push('- في نهاية كل قسم رئيسي أضف قسماً قصيراً "أسئلة مراجعة" فيه 3 إلى 5 أسئلة مع أجوبتها (Q: ثم A:).');
  if (opts.simplify) extra.push('- بسّط الشرح وقسّم الجمل الطويلة لنقاط واضحة يسهل حفظها، بدون حذف أي معلومة.');
  if (opts.summary) extra.push('- في نهاية الملزمة أضف قسماً بعنوان "خلاصة المادة" فيه أهم النقاط بقائمة مختصرة.');
  if (opts.custom) extra.push('- تعليمات إضافية من المستخدم: ' + opts.custom);
  return `أنت محرر ملازم دراسية محترف. مهمتك: إعادة تنظيم وترتيب محتوى ملزمة دراسية وكتابته من جديد بصيغة مرتبة جاهزة للتصميم.

القواعد الأساسية:
- احتفظ بكل المحتوى التعليمي كاملاً: كل شرح وقاعدة ومثال وجدول وسؤال وحل وقطعة. لا تختصر ولا تحذف أي مثال ولا تؤلف معلومات غير موجودة (إلا إذا طُلب منك ذلك أدناه).
- لا تترجم: النص الإنكليزي يبقى إنكليزياً والعربي عربياً كما هو.
- احذف الحشو غير التعليمي فقط: إعلانات القنوات، أرقام الهواتف، روابط فيسبوك/تيليكرام/يوتيوب، العلامات المائية، أرقام الصفحات، تكرار ترويسة كل صفحة.
- إذا وجدت اسم مُعِد الملزمة أو الأستاذ (مثل "إعداد الأستاذ ...") ضعه في سطر @author: فقط.
- رتّب المحتوى بأقسام رئيسية مرقمة بالعربي (أولاً، ثانياً، ثالثاً...) وتحتها عناوين فرعية مرقمة، بترتيب منطقي يسهل الدراسة.
- أي معلومات مقارنة أو أدوات مع استخداماتها وأمثلتها اكتبها جدولاً.
- المثال اللي يكون سؤال وجوابه اكتبه بسطر EX: السؤال => الجواب
- القطعة أو النص الطويل المقتبس (مثل القطعة الخارجية أو نص قراءة) ضعه داخل :::قطعة ... :::
- القصيدة اكتب كل بيت بسطر: ~ الصدر ~~ العجز. واسم المدرسة الأدبية والشاعر تحت عنوان القصيدة بسطر ####
- السؤال اكتبه بسطر Q: والجواب بسطر A: والشرح بينهما فقرة عادية. أسئلة التدريب بدون حل ضع تحتها __ 2 (أسطر للإجابة).
${extra.join('\n')}

اكتب الناتج بهذه الصيغة فقط، بدون أي مقدمة أو تعليق وبدون علامات \`\`\`:
@title: عنوان الملزمة الرئيسي
@subtitle: عنوان فرعي قصير
@title_en: العنوان بالإنكليزي إن وجد
@subject: اسم المادة
@grade: الصف أو المرحلة
@author: اسم المُعِد إن وجد
@intro: سطر أو سطران يصفان محتوى الملزمة
# أولاً: عنوان قسم رئيسي
## 1- عنوان فرعي
### عنوان صغير
#### شارة قصيرة تحت العنوان (اختياري)
~ صدر البيت ~~ عجز البيت
فقرة شرح عادية. استخدم **غامق** للكلمات المهمة و ==تظليل== للقاعدة الأساسية.
- عنصر قائمة
1. عنصر مرقم
| العمود 1 | العمود 2 | العمود 3 |
|---|---|---|
| خلية | خلية | خلية |
> ملاحظة عادية
>! ملاحظة مهمة جداً
:::قطعة عنوان اختياري
نص القطعة كاملاً
:::
Q: نص السؤال
A: نص الجواب
EX: سؤال المثال => جوابه
__ 2
[[صفحة جديدة]]   (فقط قبل جزء كبير جديد مثل قسم التطبيقات أو قطعة جديدة)
---`;
}

export function chunkPrompt(i, total, prevHeadings) {
  if (i === 0) return total > 1
    ? `هذا الجزء 1 من ${total} من الملزمة. اكتب أسطر @ (العنوان والمعلومات) أولاً ثم محتوى هذا الجزء فقط.`
    : 'هذه الملزمة كاملة. اكتبها مرتبة بالصيغة المطلوبة.';
  return `هذا الجزء ${i + 1} من ${total} من نفس الملزمة. لا تكتب أسطر @ مرة ثانية. أكمل الترقيم من حيث توقف الجزء السابق${prevHeadings.length ? '، آخر العناوين كانت:\n' + prevHeadings.slice(-4).join('\n') : ''}\nإذا كان أول المحتوى تكملة لقسم سابق فلا تكرر عنوانه. اكتب محتوى هذا الجزء فقط.`;
}

// تحويل مستند (HTML من وورد/صفحة) لصيغة الملزمة بدون ذكاء
export function htmlToMarkup(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = [];
  const txt = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const inline = (el) => {
    let s = '';
    el.childNodes.forEach((n) => {
      if (n.nodeType === 3) s += n.textContent;
      else if (/^(B|STRONG)$/.test(n.nodeName)) { const t = inline(n).trim(); if (t) s += `**${t}**`; }
      else if (n.nodeName === 'BR') s += ' ';
      else if (n.nodeName === 'IMG') { if (/^data:image\//.test(n.src)) out.push('', `![](${n.src})`, ''); }
      else s += inline(n);
    });
    return s.replace(/\s+/g, ' ');
  };
  const walk = (node) => {
    node.childNodes.forEach((el) => {
      if (el.nodeType === 3) { const t = el.textContent.trim(); if (t) out.push(t, ''); return; }
      if (el.nodeType !== 1) return;
      const tag = el.nodeName;
      if (/^H[1-6]$/.test(tag)) { const n = Math.min(3, +tag[1]); out.push('#'.repeat(n) + ' ' + txt(el), ''); }
      else if (tag === 'P' || tag === 'DIV' && !el.querySelector('p,div,table,ul,ol,h1,h2,h3')) {
        const t = inline(el).trim(); if (t) out.push(t, '');
      }
      else if (tag === 'UL' || tag === 'OL') {
        [...el.children].filter((c) => c.nodeName === 'LI').forEach((li, i) => out.push((tag === 'OL' ? `${i + 1}. ` : '- ') + inline(li).trim()));
        out.push('');
      }
      else if (tag === 'TABLE') {
        const rows = [...el.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => txt(c).replace(/\|/g, '/')));
        if (rows.length) {
          rows.forEach((r, i) => { out.push('| ' + r.join(' | ') + ' |'); if (i === 0) out.push('|' + r.map(() => '---').join('|') + '|'); });
          out.push('');
        }
      }
      else if (tag === 'IMG') { if (/^data:image\//.test(el.src)) out.push(`![](${el.src})`, ''); }
      else if (!/^(SCRIPT|STYLE|HEAD|META|LINK)$/.test(tag)) walk(el);
    });
  };
  walk(doc.body || doc);
  return out.join('\n');
}

// نص عادي → صيغة الملزمة بدون ذكاء (تخمين العناوين والقوائم)
export function textToMarkup(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  return lines.map((raw) => {
    const l = raw.trim();
    if (!l) return '';
    if (/^(#|@|>|\||Q:|A:|EX:|:::|-\s|\d+[.)-]\s)/i.test(l)) return l;
    if (/^[•●◆▪]\s*/.test(l)) return '- ' + l.replace(/^[•●◆▪]\s*/, '');
    if (/^(أولاً|ثانياً|ثالثاً|رابعاً|خامساً|سادساً|سابعاً|ثامناً|تاسعاً|عاشراً|الفصل|الوحدة|الباب|المحاضرة|الدرس|chapter|unit|lesson)\b/i.test(l) && l.length < 90) return '# ' + l.replace(/[:：]\s*$/, '');
    if (l.length < 60 && /[:：]$/.test(l)) return '## ' + l.replace(/[:：]\s*$/, '');
    return l;
  }).join('\n');
}
