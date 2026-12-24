const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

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
  listBuilds: () => ipcRenderer.invoke('builds:list'),
  createBuild: data => ipcRenderer.invoke('builds:create', data),
  selectBuild: id => ipcRenderer.invoke('builds:select', id),
  deleteBuild: id => ipcRenderer.invoke('builds:delete', id),
  getMinecraftVersions: () => ipcRenderer.invoke('builds:versions'),
  installBuild: id => ipcRenderer.invoke('builds:install', id),
  launchBuild: id => ipcRenderer.invoke('builds:launch', id),
  chooseJava: () => ipcRenderer.invoke('java:choose'),
  accountStatus: () => ipcRenderer.invoke('account:status'),
  openExternal: url => ipcRenderer.invoke('shell:openExternal', url),
  connectAccount: () => ipcRenderer.invoke('account:connect'),
  disconnectAccount: () => ipcRenderer.invoke('account:disconnect'),
  selectSkin: () => ipcRenderer.invoke('skin:select'),
  getSkinPreview: () => ipcRenderer.invoke('skin:preview'),
  applySkin: variant => ipcRenderer.invoke('skin:apply', variant),
  onProgress: callback => subscribe('launcher:progress', callback),
  onDeviceCode: callback => subscribe('auth:device-code', callback),
  onGameStatus: callback => subscribe('game:status', callback),
  getConfig: () => ipcRenderer.invoke('config:get'),
  setConfig: data => ipcRenderer.invoke('config:set', data),
  accountInfo: () => ipcRenderer.invoke('account:info'),
  version: () => ipcRenderer.invoke('app:version')
});
