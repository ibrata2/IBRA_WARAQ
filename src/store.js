// الإعدادات المحفوظة على الجهاز
import { defaultDesign } from './layout.js';
const KEY = 'waraq.settings.v1', OLD = 'mustawda.settings.v1';
const DEF = { provider: 'free', key: '', model: '', baseUrl: '', appTheme: 'light', outDir: '', design: null };
let cache = null;
// إعدادات «مستودع» القديم (الهوية والشعار والمفاتيح) تنتقل، والتصميم ياخذ الشكل الجديد
function fromOld() {
  const o = JSON.parse(localStorage.getItem(OLD) || '{}');
  if (o.design) o.design = { ...defaultDesign(), userFonts: o.design.userFonts || [], brand: o.design.brand || defaultDesign().brand };
  return JSON.stringify(o);
}
export function getSettings() {
  if (cache) return cache;
  try { cache = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || fromOld()) }; } catch { cache = { ...DEF }; }
  if (!cache.design) cache.design = defaultDesign();
  const d0 = defaultDesign();
  cache.design = { ...d0, ...cache.design, brand: { ...d0.brand, ...(cache.design.brand || {}), qr1: { ...d0.brand.qr1, ...(cache.design.brand?.qr1 || {}) }, qr2: { ...d0.brand.qr2, ...(cache.design.brand?.qr2 || {}) } } };
  return cache;
}
export function saveSettings(patch) {
  cache = { ...getSettings(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {}
  return cache;
}
