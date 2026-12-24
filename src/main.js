const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { constants: fsConstants } = require('node:fs');

app.setAppUserModelId('dev.ice.launcher');
app.setPath('userData', path.join(app.getPath('appData'), 'IceLauncher'));

const dataDir = app.getPath('userData');
const configFile = path.join(dataDir, 'launcher.json');
const defaultGameDir = path.join(app.getPath('appData'), '.minecraft');
const ICECLIENT_VERSION = '0.1.0';
const ICECLIENT_FILE = 'iceclient-' + ICECLIENT_VERSION + '.jar';
const folders = [
  { id: 'mods', label: 'Mods', description: 'Fabric mods (.jar)' },
  { id: 'config', label: 'Config', description: 'Minecraft and mod settings' },
  { id: 'resourcepacks', label: 'Resource packs', description: 'Textures and resource packs' },
  { id: 'shaderpacks', label: 'Shader packs', description: 'Shaders for compatible clients' },
  { id: 'saves', label: 'Worlds', description: 'Single-player worlds' },
  { id: 'screenshots', label: 'Screenshots', description: 'In-game screenshots' },
  { id: 'logs', label: 'Logs', description: 'Game logs' },
  { id: 'crash-reports', label: 'Crash reports', description: 'Crash diagnostics' },
  { id: 'versions', label: 'Versions', description: 'Minecraft version files' }
];
let win;

async function readConfig() {
  let config;
  try { config = JSON.parse(await fs.readFile(configFile, 'utf8')); }
  catch { config = { nickname: 'Player', minecraftVersion: '1.21.11', ram: 4096, gameDirectory: defaultGameDir }; }
  if (typeof config.gameDirectory !== 'string' || !config.gameDirectory.trim()) config.gameDirectory = defaultGameDir;
  config.gameDirectory = path.resolve(config.gameDirectory);
  if (!/^[A-Za-z0-9_]{1,16}$/.test(config.nickname || '')) config.nickname = 'Player';
  if (![2048, 4096, 6144, 8192, 12288, 16384].includes(Number(config.ram))) config.ram = 4096;
  return config;
}

async function persistConfig(config) {
  await fs.mkdir(dataDir, { recursive: true });
  await fs.writeFile(configFile, JSON.stringify(config, null, 2), 'utf8');
}
async function ensureGameFolders(config) {
  await fs.mkdir(config.gameDirectory, { recursive: true });
  await Promise.all(folders.map(folder => fs.mkdir(path.join(config.gameDirectory, folder.id), { recursive: true })));
  return config.gameDirectory;
}
async function getReadyConfig() {
  const config = await readConfig();
  await ensureGameFolders(config);
  await persistConfig(config);
  return config;
}
async function modsPath() {
  const config = await getReadyConfig();
  return path.join(config.gameDirectory, 'mods');
}

function getBundledIceClientPath() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'iceclient', ICECLIENT_FILE);
  return path.resolve(__dirname, '..', 'iceclient', 'build', 'libs', ICECLIENT_FILE);
}

async function getIceClientStatus() {
  const dir = await modsPath();
  const bundledPath = getBundledIceClientPath();
  let bundledAvailable = false;
  try { await fs.access(bundledPath); bundledAvailable = true; } catch {}
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const installedFiles = entries
    .filter(entry => entry.isFile() && /^iceclient(?:-\d+\.\d+\.\d+)?\.jar(?:\.disabled)?$/i.test(entry.name))
    .map(entry => entry.name);
  const installed = installedFiles.includes(ICECLIENT_FILE);
  const disabledFile = ICECLIENT_FILE + '.disabled';
  const disabled = installedFiles.includes(disabledFile);
  const oldFile = installedFiles.find(name => name !== ICECLIENT_FILE && name !== disabledFile);
  return {
    version: ICECLIENT_VERSION,
    bundledAvailable,
    installed,
    disabled,
    installedVersion: installed || disabled ? ICECLIENT_VERSION : oldFile ? (oldFile.match(/-(\d+\.\d+\.\d+)\.jar$/i) || [null, 'unknown'])[1] : null,
    needsUpdate: bundledAvailable && !installed,
    path: path.join(dir, ICECLIENT_FILE),
    gameDirectory: (await getReadyConfig()).gameDirectory
  };
}

async function installIceClient() {
  const config = await getReadyConfig();
  if (config.minecraftVersion !== '1.21.11') throw new Error('This IceClient build supports Minecraft 1.21.11 only.');
  const source = getBundledIceClientPath();
  try { await fs.access(source); }
  catch { throw new Error('IceClient is not included in this launcher build. Build :iceclient:build before packaging IceLauncher.'); }

  const dir = path.join(config.gameDirectory, 'mods');
  await fs.mkdir(dir, { recursive: true });
  const target = path.join(dir, ICECLIENT_FILE);
  const temp = target + '.installing';
  try {
    await fs.copyFile(source, temp);
    await fs.rename(temp, target);
  } catch (error) {
    await fs.rm(temp, { force: true }).catch(() => {});
    throw error;
  }

  // Remove only older IceClient-named JARs to avoid duplicate mod IDs.
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && /^iceclient(?:-\d+\.\d+\.\d+)?\.jar(?:\.disabled)?$/i.test(entry.name) && entry.name !== ICECLIENT_FILE) {
      await fs.rm(path.join(dir, entry.name), { force: true });
    }
  }
  return getIceClientStatus();
}

async function listMods() {
  const dir = await modsPath();
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries.filter(entry => entry.isFile() && (entry.name.endsWith('.jar') || entry.name.endsWith('.jar.disabled')))
    .map(entry => ({ file: entry.name, name: entry.name.replace(/\.jar(?:\.disabled)?$/, ''), enabled: entry.name.endsWith('.jar') }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
function validateModName(name) {
  if (typeof name !== 'string' || path.basename(name) !== name || !/^[\w .()+-]+\.jar(?:\.disabled)?$/.test(name)) {
    throw new Error('Invalid mod filename');
  }
  return name;
}
async function safeModPath(name) { validateModName(name); return path.join(await modsPath(), name); }

async function chooseGameDirectory() {
  const config = await getReadyConfig();
  const result = await dialog.showOpenDialog(win, {
    title: 'Choose Minecraft game folder',
    defaultPath: config.gameDirectory,
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return config;
  config.gameDirectory = path.resolve(result.filePaths[0]);
  await ensureGameFolders(config);
  await persistConfig(config);
  return config;
}

function createWindow() {
  win = new BrowserWindow({
    width: 1260, height: 800, minWidth: 1000, minHeight: 660,
    backgroundColor: '#0b0f13', title: 'IceLauncher', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}
app.whenReady().then(async () => {
  await getReadyConfig();
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('mods:list', listMods);
ipcMain.handle('mods:add', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Add Fabric mods', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Minecraft mods', extensions: ['jar'] }]
  });
  if (result.canceled) return listMods();
  const dir = await modsPath();
  for (const source of result.filePaths) {
    const ext = path.extname(source);
    const base = path.basename(source, ext);
    let target = path.join(dir, path.basename(source));
    let index = 2;
    while (true) {
      try { await fs.copyFile(source, target, fsConstants.COPYFILE_EXCL); break; }
      catch (error) {
        if (error.code !== 'EEXIST') throw error;
        target = path.join(dir, base + ' (' + index++ + ')' + ext);
      }
    }
  }
  return listMods();
});
ipcMain.handle('mods:toggle', async (_, name, enabled) => {
  const source = await safeModPath(name);
  const targetName = enabled ? name.replace(/\.jar\.disabled$/, '.jar') : name.replace(/\.jar$/, '.jar.disabled');
  await fs.rename(source, await safeModPath(targetName));
  return listMods();
});
ipcMain.handle('mods:delete', async (_, name) => {
  const answer = await dialog.showMessageBox(win, {
    type: 'warning', buttons: ['Cancel', 'Delete'], defaultId: 0, cancelId: 0,
    message: 'Delete this mod?', detail: name
  });
  if (answer.response === 1) await fs.rm(await safeModPath(name), { force: true });
  return listMods();
});
ipcMain.handle('folders:list', async () => {
  const config = await getReadyConfig();
  return folders.map(folder => ({ ...folder, path: path.join(config.gameDirectory, folder.id) }));
});
ipcMain.handle('folders:open', async (_, id) => {
  const config = await getReadyConfig();
  if (id === 'root') return shell.openPath(config.gameDirectory);
  const folder = folders.find(item => item.id === id);
  if (!folder) throw new Error('Unknown folder');
  const target = path.join(config.gameDirectory, folder.id);
  await fs.mkdir(target, { recursive: true });
  return shell.openPath(target);
});
ipcMain.handle('folders:choose', chooseGameDirectory);
ipcMain.handle('iceclient:status', getIceClientStatus);
ipcMain.handle('iceclient:install', installIceClient);
ipcMain.handle('config:get', getReadyConfig);
ipcMain.handle('config:set', async (_, data) => {
  const config = await getReadyConfig();
  if (typeof data.nickname === 'string') {
    if (!/^[A-Za-z0-9_]{1,16}$/.test(data.nickname)) throw new Error('Nickname must contain 1–16 letters, numbers or underscores.');
    config.nickname = data.nickname;
  }
  if (typeof data.minecraftVersion === 'string' && data.minecraftVersion === '1.21.11') config.minecraftVersion = data.minecraftVersion;
  if (Number.isFinite(Number(data.ram))) config.ram = Math.max(2048, Math.min(16384, Number(data.ram)));
  await persistConfig(config);
  return config;
});
ipcMain.handle('account:info', async () => {
  const installPath = app.isPackaged ? path.dirname(app.getPath('exe')) : 'Development mode';
  const programRoots = [process.env.ProgramW6432, process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map(value => path.resolve(value));
  const isMachineInstall = app.isPackaged && programRoots.some(root => {
    const relative = path.relative(root, installPath);
    return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
  });
  return {
    windowsUser: os.userInfo().username,
    installScope: isMachineInstall ? 'Available to all Windows users' : 'Installed for this Windows account',
    installMode: isMachineInstall ? 'ALL USERS' : 'CURRENT USER',
    appData: dataDir,
    gameDirectory: (await getReadyConfig()).gameDirectory,
    installPath
  };
});
ipcMain.handle('game:open', async () => {
  try {
    await shell.openExternal('minecraft://');
    return { ok: true, message: 'Minecraft Launcher was opened. Sign in there and start the Fabric installation using the selected game folder.' };
  } catch (error) {
    return { ok: false, message: 'Minecraft Launcher could not be opened: ' + error.message };
  }
});
ipcMain.handle('app:version', () => app.getVersion());
