const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('ice', {
  listMods: () => ipcRenderer.invoke('mods:list'),
  addMods: () => ipcRenderer.invoke('mods:add'),
  toggleMod: (name, enabled) => ipcRenderer.invoke('mods:toggle', name, enabled),
  deleteMod: name => ipcRenderer.invoke('mods:delete', name),
  openModsFolder: () => ipcRenderer.invoke('folder:open'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: data => ipcRenderer.invoke('config:set', data),
  openGame: () => ipcRenderer.invoke('game:open'),
  version: () => ipcRenderer.invoke('app:version')
});
