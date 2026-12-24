const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');

const root = path.join(app.getPath('userData'), 'instances', 'default');
const modsDir = path.join(root, 'mods');
const configFile = path.join(root, 'launcher.json');
let win;

async function ensure() { await fs.mkdir(modsDir, { recursive: true }); await fs.mkdir(root, { recursive: true }); }
async function readConfig() {
  try { return JSON.parse(await fs.readFile(configFile, 'utf8')); }
  catch { return { nickname: 'Player', minecraftVersion: '1.21.11', ram: 4096, gameDirectory: root }; }
}
async function writeConfig(data) {
  const old = await readConfig();
  const next = { ...old, ...data, ram: Math.max(2048, Math.min(16384, Number(data.ram || old.ram))) };
  await fs.writeFile(configFile, JSON.stringify(next, null, 2));
  return next;
}
async function listMods() {
  await ensure();
  return (await fs.readdir(modsDir, { withFileTypes: true }))
    .filter(x => x.isFile() && (x.name.endsWith('.jar') || x.name.endsWith('.jar.disabled')))
    .map(x => ({ file: x.name, name: x.name.replace(/\.jar(?:\.disabled)?$/, ''), enabled: x.name.endsWith('.jar') }))
    .sort((a,b) => a.name.localeCompare(b.name));
}
function safeMod(name) {
  if (typeof name !== 'string' || path.basename(name) !== name || !/^[\w .()+-]+\.jar(?:\.disabled)?$/.test(name)) throw new Error('Invalid mod filename');
  return path.join(modsDir, name);
}
function createWindow() {
  win = new BrowserWindow({ width: 1240, height: 780, minWidth: 980, minHeight: 640, backgroundColor: '#0b0f13',
    title: 'IceLauncher', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.loadFile(path.join(__dirname, 'index.html'));
}
app.whenReady().then(async () => { await ensure(); createWindow(); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); }); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('mods:list', listMods);
ipcMain.handle('mods:add', async () => {
  const result = await dialog.showOpenDialog(win, { title: 'Add Fabric mods', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Minecraft mods', extensions: ['jar'] }] });
  if (result.canceled) return listMods();
  for (const file of result.filePaths) await fs.copyFile(file, path.join(modsDir, path.basename(file)));
  return listMods();
});
ipcMain.handle('mods:toggle', async (_, name, enabled) => {
  const source = safeMod(name);
  const targetName = enabled ? name.replace(/\.jar\.disabled$/, '.jar') : name.replace(/\.jar$/, '.jar.disabled');
  await fs.rename(source, safeMod(targetName)); return listMods();
});
ipcMain.handle('mods:delete', async (_, name) => {
  const answer = await dialog.showMessageBox(win, { type: 'warning', buttons: ['Cancel', 'Delete'], defaultId: 0, cancelId: 0, message: 'Delete this mod?', detail: name });
  if (answer.response === 1) await fs.rm(safeMod(name), { force: true });
  return listMods();
});
ipcMain.handle('folder:open', async () => { await ensure(); return shell.openPath(modsDir); });
ipcMain.handle('config:get', readConfig);
ipcMain.handle('config:set', (_, data) => writeConfig(data));
ipcMain.handle('game:open', async () => {
  const result = await shell.openExternal('minecraft://');
  return { ok: !result, message: result || 'Minecraft Launcher protocol opened. Sign in and start your selected installation there.' };
});
ipcMain.handle('app:version', () => app.getVersion());
