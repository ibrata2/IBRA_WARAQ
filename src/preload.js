// جسر آمن بين الواجهة والنظام
const { contextBridge, ipcRenderer, webUtils } = require('electron');
contextBridge.exposeInMainWorld('mz', {
  openFiles: () => ipcRenderer.invoke('file:open'),
  readPaths: (paths) => ipcRenderer.invoke('file:read', paths),
  pathOf: (file) => { try { return webUtils.getPathForFile(file); } catch { return ''; } },
  pickImage: () => ipcRenderer.invoke('file:pickImage'),
  pickFont: () => ipcRenderer.invoke('file:pickFont'),
  qr: (text) => ipcRenderer.invoke('qr', text),
  openUrl: (u) => ipcRenderer.invoke('shell:open', u),
  showItem: (p) => ipcRenderer.invoke('shell:show', p),
  openPath: (p) => ipcRenderer.invoke('shell:openPath', p),
  version: () => ipcRenderer.invoke('app:version'),
  pickFolder: (def) => ipcRenderer.invoke('dialog:folder', def),
  lib: {
    list: () => ipcRenderer.invoke('lib:list'),
    get: (id) => ipcRenderer.invoke('lib:get', id),
    save: (p) => ipcRenderer.invoke('lib:save', p),
    remove: (id) => ipcRenderer.invoke('lib:delete', id),
    saveAs: (p) => ipcRenderer.invoke('project:saveAs', p),
  },
  onOpenProject: (cb) => ipcRenderer.on('open-project', (_e, txt) => cb(txt)),
  ocr: (png, psm, lang) => ipcRenderer.invoke('ocr', png, psm, lang),
  ocrPool: () => ipcRenderer.invoke('ocr:pool'),
  pdfBuffer: (payload) => ipcRenderer.invoke('export:pdfBuffer', payload),
  exportRun: (args) => ipcRenderer.invoke('export:run', args),
  // نافذة الرسم المخفية
  renderPayload: () => ipcRenderer.invoke('render:payload'),
  renderDone: (r) => ipcRenderer.send('render:done', r),
});
