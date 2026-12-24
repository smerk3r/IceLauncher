const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ice', {
  listMods: () => ipcRenderer.invoke('mods:list'),
  addMods: () => ipcRenderer.invoke('mods:add'),
  toggleMod: (name, enabled) => ipcRenderer.invoke('mods:toggle', name, enabled),
  deleteMod: name => ipcRenderer.invoke('mods:delete', name),
  listFolders: () => ipcRenderer.invoke('folders:list'),
  openFolder: id => ipcRenderer.invoke('folders:open', id),
  chooseGameDirectory: () => ipcRenderer.invoke('folders:choose'),
  getIceClientStatus: () => ipcRenderer.invoke('iceclient:status'),
  installIceClient: () => ipcRenderer.invoke('iceclient:install'),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: data => ipcRenderer.invoke('config:set', data),
  accountInfo: () => ipcRenderer.invoke('account:info'),
  openGame: () => ipcRenderer.invoke('game:open'),
  version: () => ipcRenderer.invoke('app:version')
});
