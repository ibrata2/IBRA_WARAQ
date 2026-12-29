import { renderBooklet } from './layout.js';
(async () => {
  try {
    const p = await window.mz.renderPayload();
    const pages = await renderBooklet(document.getElementById('root'), p.bk, p.design, { qr: p.qr || [] });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.mz.renderDone({ pages });
  } catch (e) { window.mz.renderDone({ error: String(e && e.message || e) }); }
})();
