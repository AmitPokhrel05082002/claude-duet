const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('duet', {
  state: () => ipcRenderer.invoke('state'),
  layout: (l) => ipcRenderer.invoke('layout', l),
  pane: (id, action) => ipcRenderer.invoke('pane', id, action),
  broadcast: (text, targets, send) => ipcRenderer.invoke('broadcast', text, targets, send),
  launch: (kind, id, folder) => ipcRenderer.invoke('launch', kind, id, folder),
  refreshUsage: () => ipcRenderer.invoke('refresh-usage'),
  overlay: (open) => ipcRenderer.invoke('overlay', open),
  pickDir: () => ipcRenderer.invoke('pick-dir'),
  saveSettings: (s) => ipcRenderer.invoke('save-settings', s),
  on: (channel, fn) => {
    if (!['state', 'rects', 'toast', 'open-settings'].includes(channel)) return;
    ipcRenderer.on(channel, (_e, data) => fn(data));
  },
});
