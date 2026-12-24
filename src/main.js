const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
const { constants: fsConstants } = require('node:fs');
const { randomUUID } = require('node:crypto');

const {
  MinecraftFolder,
  Version,
  launch,
} = require('@xmcl/core');
const {
  getVersionList,
  getLoaderArtifactListFor,
  createFabricInstallWorkflow,
  executeInstallWorkflow,
  executeInstallManifest,
  createDefaultNodeInstallRuntime,
  resolveMinecraftJarInstallFile,
  resolveLibraryInstallFiles,
  resolveAssetMetadataInstallManifest,
  resolveAssetObjectInstallFiles,
  scanLocalJava,
  resolveJava
} = require('@xmcl/installer');
const { PublicClientApplication } = require('@azure/msal-node');
const { MicrosoftAuthenticator, MojangClient } = require('@xmcl/user');

app.setAppUserModelId('dev.ice.launcher');
app.setPath('userData', path.join(app.getPath('appData'), 'IceLauncher'));

const dataDir = app.getPath('userData');
const configFile = path.join(dataDir, 'launcher.json');
const authFile = path.join(dataDir, 'account.enc');
const msalCacheFile = path.join(dataDir, 'msal-cache.enc');
const xboxDeviceFile = path.join(dataDir, 'xbox-device.enc');
const defaultGameDir = path.join(app.getPath('appData'), '.minecraft');
const ICECLIENT_VERSION = '0.1.1';
const ICECLIENT_FILE = 'iceclient-' + ICECLIENT_VERSION + '.jar';
const REQUIRED_SCOPES = ['XboxLive.signin', 'offline_access'];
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
let msalClient;
let msalClientId;
let cachedVersions;
let launchProcess;

function sendProgress(kind, message, percent) {
  if (win && !win.isDestroyed()) {
    win.webContents.send('launcher:progress', { kind, message, percent: Number.isFinite(percent) ? percent : null });
  }
}

async function secureReadText(file) {
  if (!safeStorage.isEncryptionAvailable()) return null;
  try {
    const encrypted = await fs.readFile(file);
    return safeStorage.decryptString(encrypted);
  } catch {
    return null;
  }
}

async function secureWriteText(file, value) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows secure storage is unavailable. Restart Windows and try again.');
  }
  await fs.mkdir(path.dirname(file), { recursive: true });
  const encrypted = safeStorage.encryptString(value);
  await fs.writeFile(file, encrypted);
}

async function secureReadJson(file) {
  const value = await secureReadText(file);
  if (!value) return null;
  try { return JSON.parse(value); } catch { return null; }
}

async function secureWriteJson(file, value) {
  await secureWriteText(file, JSON.stringify(value));
}

async function readConfig() {
  let config;
  try {
    config = JSON.parse(await fs.readFile(configFile, 'utf8'));
  } catch {
    config = {
      nickname: 'Player',
      minecraftVersion: '1.21.11',
      ram: 4096,
      gameDirectory: defaultGameDir,
      microsoftClientId: '',
      javaPath: '',
      builds: [],
      selectedBuildId: ''
    };
  }

  if (typeof config.gameDirectory !== 'string' || !config.gameDirectory.trim()) config.gameDirectory = defaultGameDir;
  config.gameDirectory = path.resolve(config.gameDirectory);
  if (!/^[A-Za-z0-9_]{1,16}$/.test(config.nickname || '')) config.nickname = 'Player';
  if (![2048, 4096, 6144, 8192, 12288, 16384].includes(Number(config.ram))) config.ram = 4096;
  if (typeof config.microsoftClientId !== 'string') config.microsoftClientId = '';
  if (typeof config.javaPath !== 'string') config.javaPath = '';
  if (!Array.isArray(config.builds)) config.builds = [];

  if (config.builds.length === 0) {
    config.builds.push({
      id: 'default',
      name: 'Основная сборка',
      minecraftVersion: config.minecraftVersion || '1.21.11',
      loader: 'fabric',
      loaderVersion: '0.18.1',
      directory: config.gameDirectory,
      installedVersionId: ''
    });
  }

  for (const build of config.builds) {
    if (!build.id || !/^[A-Za-z0-9_-]{1,64}$/.test(build.id)) build.id = randomUUID();
    if (typeof build.name !== 'string' || !build.name.trim()) build.name = 'Сборка';
    if (typeof build.minecraftVersion !== 'string') build.minecraftVersion = '1.21.11';
    if (!['vanilla', 'fabric'].includes(build.loader)) build.loader = 'vanilla';
    if (typeof build.loaderVersion !== 'string') build.loaderVersion = '';
    if (typeof build.directory !== 'string' || !build.directory.trim()) {
      build.directory = path.join(dataDir, 'instances', build.id);
    }
    build.directory = path.resolve(build.directory);
    if (typeof build.installedVersionId !== 'string') build.installedVersionId = '';
  }

  let selected = config.builds.find(build => build.id === config.selectedBuildId);
  if (!selected) {
    selected = config.builds[0];
    config.selectedBuildId = selected.id;
  }
  config.gameDirectory = selected.directory;
  config.minecraftVersion = selected.minecraftVersion;
  return config;
}

async function persistConfig(config) {
  await fs.mkdir(dataDir, { recursive: true });
  const selected = config.builds.find(build => build.id === config.selectedBuildId) || config.builds[0];
  if (selected) {
    config.gameDirectory = selected.directory;
    config.minecraftVersion = selected.minecraftVersion;
  }
  await fs.writeFile(configFile, JSON.stringify(config, null, 2), 'utf8');
}

async function ensureGameFolders(configOrPath) {
  const root = typeof configOrPath === 'string' ? configOrPath : configOrPath.gameDirectory;
  await fs.mkdir(root, { recursive: true });
  await Promise.all(folders.map(folder => fs.mkdir(path.join(root, folder.id), { recursive: true })));
  return root;
}

async function getReadyConfig() {
  const config = await readConfig();
  const selected = config.builds.find(build => build.id === config.selectedBuildId) || config.builds[0];
  config.gameDirectory = selected.directory;
  config.minecraftVersion = selected.minecraftVersion;
  await ensureGameFolders(config.gameDirectory);
  await persistConfig(config);
  return config;
}

function getSelectedBuild(config) {
  const build = config.builds.find(item => item.id === config.selectedBuildId);
  if (!build) throw new Error('Сначала выбери сборку.');
  return build;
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
  const config = await getReadyConfig();
  const build = getSelectedBuild(config);
  const bundledPath = getBundledIceClientPath();
  let bundledAvailable = false;
  try { await fs.access(bundledPath); bundledAvailable = true; } catch {}
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const installedFiles = entries
    .filter(entry => entry.isFile() && /^iceclient(?:-\d+\.\d+\.\d+)?\.jar(?:\.disabled)?$/i.test(entry.name))
    .map(entry => entry.name);
  const installed = installedFiles.includes(ICECLIENT_FILE);
  const disabled = installedFiles.includes(ICECLIENT_FILE + '.disabled');
  const oldFile = installedFiles.find(name => name !== ICECLIENT_FILE && name !== ICECLIENT_FILE + '.disabled');
  return {
    version: ICECLIENT_VERSION,
    bundledAvailable,
    installed,
    disabled,
    installedVersion: installed || disabled ? ICECLIENT_VERSION : oldFile ? (oldFile.match(/-(\d+\.\d+\.\d+)\.jar$/i) || [null, 'unknown'])[1] : null,
    compatible: build.minecraftVersion === '1.21.11' && build.loader === 'fabric',
    path: path.join(dir, ICECLIENT_FILE),
    gameDirectory: config.gameDirectory
  };
}

async function installIceClientToDirectory(gameDirectory) {
  const source = getBundledIceClientPath();
  try { await fs.access(source); }
  catch { throw new Error('В этой версии лаунчера нет встроенного IceClient. Установи последнюю сборку IceLauncher.'); }
  const dir = path.join(gameDirectory, 'mods');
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
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isFile() && /^iceclient(?:-\d+\.\d+\.\d+)?\.jar(?:\.disabled)?$/i.test(entry.name) && entry.name !== ICECLIENT_FILE) {
      await fs.rm(path.join(dir, entry.name), { force: true });
    }
  }
}

async function installIceClient() {
  const config = await getReadyConfig();
  const build = getSelectedBuild(config);
  if (build.minecraftVersion !== '1.21.11' || build.loader !== 'fabric') {
    throw new Error('Встроенный IceClient сейчас поддерживает только Fabric для Minecraft 1.21.11.');
  }
  await installIceClientToDirectory(build.directory);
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
    throw new Error('Недопустимое имя файла мода.');
  }
  return name;
}
async function safeModPath(name) { validateModName(name); return path.join(await modsPath(), name); }

async function chooseGameDirectory() {
  const config = await getReadyConfig();
  const build = getSelectedBuild(config);
  const result = await dialog.showOpenDialog(win, {
    title: 'Выбери папку Minecraft для текущей сборки',
    defaultPath: build.directory,
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return config;
  build.directory = path.resolve(result.filePaths[0]);
  await ensureGameFolders(build.directory);
  config.gameDirectory = build.directory;
  await persistConfig(config);
  return getReadyConfig();
}

async function getMinecraftVersions() {
  if (!cachedVersions) cachedVersions = await getVersionList();
  return {
    latest: cachedVersions.latest,
    versions: cachedVersions.versions.map(v => ({
      id: v.id,
      type: v.type,
      releaseTime: v.releaseTime
    }))
  };
}

async function getFabricLoaderVersion(minecraftVersion) {
  const available = await getLoaderArtifactListFor(minecraftVersion);
  const choice = available.find(item => item.loader?.stable) || available[0];
  if (!choice?.loader?.version) {
    throw new Error('Fabric не предлагает загрузчик для этой версии Minecraft.');
  }
  return choice.loader.version;
}

async function createBuild(data) {
  const config = await getReadyConfig();
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, 40) : '';
  const minecraftVersion = typeof data.minecraftVersion === 'string' ? data.minecraftVersion : '';
  const loader = data.loader === 'fabric' ? 'fabric' : 'vanilla';
  if (!name) throw new Error('Введи название сборки.');
  const versionList = await getMinecraftVersions();
  if (!versionList.versions.some(v => v.id === minecraftVersion)) throw new Error('Выбери настоящую версию из списка Minecraft.');
  const id = randomUUID();
  const directory = path.join(dataDir, 'instances', id);
  const loaderVersion = loader === 'fabric' ? await getFabricLoaderVersion(minecraftVersion) : '';
  const build = {
    id,
    name,
    minecraftVersion,
    loader,
    loaderVersion,
    directory,
    installedVersionId: ''
  };
  config.builds.push(build);
  config.selectedBuildId = id;
  config.gameDirectory = directory;
  config.minecraftVersion = minecraftVersion;
  await ensureGameFolders(directory);
  await persistConfig(config);
  return config.builds;
}

async function selectBuild(id) {
  const config = await getReadyConfig();
  const build = config.builds.find(item => item.id === id);
  if (!build) throw new Error('Сборка не найдена.');
  config.selectedBuildId = build.id;
  config.gameDirectory = build.directory;
  config.minecraftVersion = build.minecraftVersion;
  await ensureGameFolders(build.directory);
  await persistConfig(config);
  return { builds: config.builds, selectedBuildId: config.selectedBuildId, selectedBuild: build };
}

async function deleteBuild(id) {
  const config = await getReadyConfig();
  if (config.builds.length <= 1) throw new Error('Нельзя удалить последнюю сборку.');
  const build = config.builds.find(item => item.id === id);
  if (!build) throw new Error('Сборка не найдена.');
  const answer = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Отмена', 'Удалить только сборку'],
    defaultId: 0,
    cancelId: 0,
    message: 'Удалить сборку?',
    detail: 'Папка этой сборки и её моды/миры будут сохранены. Из списка будет убрана только сборка.'
  });
  if (answer.response !== 1) return config.builds;
  config.builds = config.builds.filter(item => item.id !== id);
  if (config.selectedBuildId === id) config.selectedBuildId = config.builds[0].id;
  await persistConfig(config);
  return config.builds;
}

async function installBuild(id) {
  const config = await getReadyConfig();
  const build = config.builds.find(item => item.id === id);
  if (!build) throw new Error('Сборка не найдена.');
  await ensureGameFolders(build.directory);
  const versionList = await getVersionList();
  const versionInfo = versionList.versions.find(v => v.id === build.minecraftVersion);
  if (!versionInfo) throw new Error('Этой версии больше нет в официальном списке Mojang.');

  const runtime = createDefaultNodeInstallRuntime({ maxConcurrency: 12 });
  const folder = MinecraftFolder.from(build.directory);
  sendProgress('install', 'Загружаю официальную информацию Minecraft ' + build.minecraftVersion + '…', 4);

  const response = await fetch(versionInfo.url);
  if (!response.ok) throw new Error('Не удалось получить метаданные версии Minecraft: HTTP ' + response.status);
  const baseVersionJson = await response.json();
  const baseJsonPath = folder.getVersionJson(build.minecraftVersion);
  await fs.mkdir(path.dirname(baseJsonPath), { recursive: true });
  await fs.writeFile(baseJsonPath, JSON.stringify(baseVersionJson, null, 2), 'utf8');

  let versionId = build.minecraftVersion;
  if (build.loader === 'fabric') {
    if (!build.loaderVersion) build.loaderVersion = await getFabricLoaderVersion(build.minecraftVersion);
    sendProgress('install', 'Подготавливаю Fabric ' + build.loaderVersion + '…', 12);
    const workflow = createFabricInstallWorkflow({
      minecraftVersion: build.minecraftVersion,
      version: build.loaderVersion,
      minecraft: build.directory
    });
    versionId = await executeInstallWorkflow(workflow, runtime, {
      onEvent: event => sendProgress('install', 'Fabric: ' + event.type, 18)
    });
  }

  sendProgress('install', 'Проверяю библиотеки, Minecraft и ресурсы…', 24);
  const resolved = await Version.parse(build.directory, versionId);
  const clientJar = resolveMinecraftJarInstallFile(resolved);
  if (!clientJar) throw new Error('Для выбранной версии не найден клиентский JAR.');
  const assetMetadata = resolveAssetMetadataInstallManifest(resolved, folder, { useHashForAssetsIndex: true });
  const initialPlan = {
    schemaVersion: 1,
    tasks: [
      { id: 'minecraft-client-jar', type: 'files', files: [clientJar] },
      { id: 'minecraft-libraries', type: 'files', files: resolveLibraryInstallFiles(resolved.libraries, folder) },
      ...assetMetadata.tasks
    ]
  };
  await executeInstallManifest(initialPlan, runtime, {
    onEvent: event => sendProgress('install', event.type === 'task-start' ? 'Загрузка: ' + event.task.id : 'Проверка файлов…', 48)
  });

  if (resolved.assetIndex) {
    sendProgress('install', 'Загружаю игровые ресурсы…', 70);
    const assetFiles = await resolveAssetObjectInstallFiles(resolved, folder, { useHashForAssetsIndex: true });
    await executeInstallManifest({
      schemaVersion: 1,
      tasks: [{ id: 'minecraft-assets', type: 'files', files: assetFiles }]
    }, runtime, {
      onEvent: event => sendProgress('install', 'Ресурсы Minecraft…', 82)
    });
  }

  build.installedVersionId = versionId;
  await persistConfig(config);
  sendProgress('install', 'Сборка готова к запуску.', 100);
  return { id: build.id, versionId, minecraftVersion: build.minecraftVersion, directory: build.directory };
}

async function chooseJavaPath() {
  const config = await getReadyConfig();
  const result = await dialog.showOpenDialog(win, {
    title: 'Выбери java.exe',
    defaultPath: config.javaPath || process.env.JAVA_HOME || undefined,
    properties: ['openFile'],
    filters: [{ name: 'Java', extensions: ['exe'] }]
  });
  if (result.canceled || !result.filePaths[0]) return config;
  const javaInfo = await resolveJava(result.filePaths[0], { timeout: 5000 });
  if (!javaInfo) throw new Error('Этот файл не запустился как Java. Выбери настоящий java.exe.');
  config.javaPath = javaInfo.path;
  await persistConfig(config);
  return { javaPath: javaInfo.path, version: javaInfo.version, majorVersion: javaInfo.majorVersion };
}

function getRequiredJavaMajor(resolved) {
  if (Number.isFinite(resolved.javaVersion?.majorVersion)) return resolved.javaVersion.majorVersion;
  const match = String(resolved.minecraftVersion || '').match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return 21;
  const minor = Number(match[2]);
  const patch = Number(match[3] || 0);
  if (minor >= 21 || (minor === 20 && patch >= 5)) return 21;
  if (minor >= 18) return 17;
  if (minor === 17) return 16;
  return 8;
}

async function findJavaForVersion(resolved, config) {
  const requiredMajor = getRequiredJavaMajor(resolved);
  if (config.javaPath) {
    const selected = await resolveJava(config.javaPath, { timeout: 5000 });
    if (selected && selected.majorVersion === requiredMajor) return selected;
    if (selected) throw new Error('Для этой версии нужен Java ' + requiredMajor + ', а выбран Java ' + selected.majorVersion + '. Укажи подходящий java.exe в настройках.');
  }
  const candidates = await scanLocalJava([], { timeout: 5000 });
  const selected = candidates.find(java => java.majorVersion === requiredMajor);
  if (!selected) {
    throw new Error('Не найден Java ' + requiredMajor + '. Установи Java ' + requiredMajor + ' и укажи java.exe в настройках IceLauncher.');
  }
  config.javaPath = selected.path;
  await persistConfig(config);
  return selected;
}

function getBundledIceClientAvailable() {
  return fs.access(getBundledIceClientPath()).then(() => true, () => false);
}

async function launchBuild(id) {
  if (launchProcess && launchProcess.exitCode === null && !launchProcess.killed) {
    throw new Error('Minecraft уже запущен.');
  }
  const config = await getReadyConfig();
  const build = config.builds.find(item => item.id === id) || getSelectedBuild(config);
  if (config.selectedBuildId !== build.id) {
    config.selectedBuildId = build.id;
    await persistConfig(config);
  }
  if (!build.installedVersionId) {
    await installBuild(build.id);
  }

  if (build.loader === 'fabric' && build.minecraftVersion === '1.21.11' && await getBundledIceClientAvailable()) {
    await installIceClientToDirectory(build.directory);
  }

  const resolved = await Version.parse(build.directory, build.installedVersionId || build.minecraftVersion);
  const javaInfo = await findJavaForVersion(resolved, config);
  const session = await getValidMinecraftSession();
  sendProgress('launch', 'Запускаю Minecraft ' + build.minecraftVersion + '…', 100);

  const child = await launch({
    version: resolved,
    gamePath: build.directory,
    resourcePath: build.directory,
    javaPath: javaInfo.path,
    gameProfile: { id: session.id, name: session.name },
    accessToken: session.accessToken,
    userType: 'mojang',
    maxMemory: Number(config.ram),
    launcherName: 'IceLauncher',
    launcherBrand: 'IceLauncher',
    versionName: 'IceLauncher ' + build.name,
    versionType: 'IceLauncher',
    extraExecOption: {
      detached: true,
      windowsHide: true,
      cwd: build.directory,
      stdio: 'ignore'
    }
  });

  launchProcess = child;
  if (typeof child.unref === 'function') child.unref();
  const pid = child.pid || null;
  if (win && !win.isDestroyed()) win.webContents.send('game:status', { running: true, pid });
  child.once('exit', (code, signal) => {
    if (launchProcess === child) launchProcess = null;
    if (win && !win.isDestroyed()) win.webContents.send('game:status', { running: false, code, signal });
  });
  return { ok: true, pid, buildName: build.name, version: build.minecraftVersion };
}

function getMsalClient(clientId) {
  if (!clientId) throw new Error('Сначала укажи Microsoft Client ID в настройках. Без него Microsoft не разрешает авторизовать аккаунт лаунчера.');
  if (msalClient && msalClientId === clientId) return msalClient;
  msalClientId = clientId;
  msalClient = new PublicClientApplication({
    auth: {
      clientId,
      authority: 'https://login.microsoftonline.com/consumers'
    },
    cache: {
      cachePlugin: {
        beforeCacheAccess: async context => {
          const serialized = await secureReadText(msalCacheFile);
          if (serialized) context.tokenCache.deserialize(serialized);
        },
        afterCacheAccess: async context => {
          if (context.cacheHasChanged) await secureWriteText(msalCacheFile, context.tokenCache.serialize());
        }
      }
    }
  });
  return msalClient;
}

async function getXboxDeviceStorage() {
  return {
    get: async () => await secureReadJson(xboxDeviceFile) || undefined,
    put: async state => secureWriteJson(xboxDeviceFile, state)
  };
}

async function getMicrosoftAccessToken(config, allowDeviceCode) {
  const pca = getMsalClient(config.microsoftClientId);
  const tokenCache = pca.getTokenCache();
  const accounts = await tokenCache.getAllAccounts();
  if (accounts.length) {
    try {
      const silent = await pca.acquireTokenSilent({ scopes: REQUIRED_SCOPES, account: accounts[0] });
      if (silent?.accessToken) return silent.accessToken;
    } catch {}
  }
  if (!allowDeviceCode) throw new Error('Сессия Microsoft истекла. Нажми «Войти через Microsoft» и подтверди вход.');
  const response = await pca.acquireTokenByDeviceCode({
    scopes: REQUIRED_SCOPES,
    deviceCodeCallback: async device => {
      const verificationUri = device.verificationUri || device.verification_uri || 'https://microsoft.com/devicelogin';
      if (win && !win.isDestroyed()) {
        win.webContents.send('auth:device-code', {
          message: device.message,
          userCode: device.userCode,
          verificationUri
        });
      }
      shell.openExternal(verificationUri).catch(() => {});
    }
  });
  if (!response?.accessToken) throw new Error('Microsoft не вернул токен входа.');
  return response.accessToken;
}

async function normalizedMojangFetch(input, init) {
  const response = await fetch(input, init);
  const contentType = response.headers.get('content-type') || '';
  if (contentType.toLowerCase().startsWith('application/json') && contentType.toLowerCase() !== 'application/json') {
    const headers = new Headers(response.headers);
    headers.set('content-type', 'application/json');
    return new Response(await response.arrayBuffer(), {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
  return response;
}

function createMojangClient() {
  return new MojangClient({ fetch: normalizedMojangFetch });
}

async function exchangeMicrosoftToken(msAccessToken) {
  const authenticator = new MicrosoftAuthenticator({ xboxDeviceTokenStorage: await getXboxDeviceStorage() });
  const { minecraftXstsResponse } = await authenticator.acquireXBoxToken(msAccessToken);
  const claims = minecraftXstsResponse?.DisplayClaims?.xui?.[0];
  if (!claims?.uhs || !minecraftXstsResponse?.Token) {
    throw new Error('Microsoft/Xbox не вернул данные для входа в Minecraft.');
  }
  const minecraft = await authenticator.loginMinecraftWithXBox(claims.uhs, minecraftXstsResponse.Token);
  const mojang = createMojangClient();
  const ownership = await mojang.checkGameOwnership(minecraft.access_token);
  const ownsMinecraft = ownership.items?.some(item => item.name === 'game_minecraft' || item.name === 'product_minecraft');
  if (!ownsMinecraft) {
    throw new Error('У этого Microsoft-аккаунта не найдена лицензия Minecraft Java Edition.');
  }
  const profile = await mojang.getProfile(minecraft.access_token);
  const activeSkin = profile.skins?.find(skin => skin.state === 'ACTIVE') || profile.skins?.[0];
  const session = {
    name: profile.name,
    id: profile.id,
    accessToken: minecraft.access_token,
    expiresAt: Date.now() + (minecraft.expires_in || 3600) * 1000,
    skinUrl: activeSkin?.url || null,
    skinVariant: activeSkin?.variant || 'CLASSIC'
  };
  await secureWriteJson(authFile, session);
  return session;
}

async function connectMicrosoftAccount() {
  const config = await getReadyConfig();
  sendProgress('auth', 'Ожидаю подтверждение входа Microsoft…', null);
  const msAccessToken = await getMicrosoftAccessToken(config, true);
  const session = await exchangeMicrosoftToken(msAccessToken);
  sendProgress('auth', 'Аккаунт Minecraft подключён.', 100);
  return {
    loggedIn: true,
    name: session.name,
    id: session.id,
    skinUrl: session.skinUrl,
    skinVariant: session.skinVariant
  };
}

async function getValidMinecraftSession() {
  const config = await getReadyConfig();
  let session = await secureReadJson(authFile);
  if (session?.accessToken && session.expiresAt > Date.now() + 120000) return session;
  const msAccessToken = await getMicrosoftAccessToken(config, false);
  session = await exchangeMicrosoftToken(msAccessToken);
  return session;
}

async function getAccountStatus() {
  const config = await getReadyConfig();
  const session = await secureReadJson(authFile);
  return {
    loggedIn: Boolean(session?.accessToken && session.expiresAt > Date.now() + 120000),
    name: session?.name || null,
    id: session?.id || null,
    skinUrl: session?.skinUrl || null,
    clientIdConfigured: Boolean(config.microsoftClientId),
    secureStorageAvailable: safeStorage.isEncryptionAvailable()
  };
}

async function disconnectMicrosoftAccount() {
  const config = await getReadyConfig();
  const clientId = config.microsoftClientId;
  await fs.rm(authFile, { force: true }).catch(() => {});
  await fs.rm(xboxDeviceFile, { force: true }).catch(() => {});
  if (clientId) {
    const pca = getMsalClient(clientId);
    const accounts = await pca.getTokenCache().getAllAccounts();
    for (const account of accounts) await pca.getTokenCache().removeAccount(account);
  }
  return getAccountStatus();
}

async function selectSkinFile() {
  const result = await dialog.showOpenDialog(win, {
    title: 'Выбери PNG-скин Minecraft',
    properties: ['openFile'],
    filters: [{ name: 'Minecraft skin PNG', extensions: ['png'] }]
  });
  if (result.canceled || !result.filePaths[0]) return await getSkinPreview();
  const buffer = await fs.readFile(result.filePaths[0]);
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('Файл не является PNG-изображением.');
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width !== 64 || (height !== 64 && height !== 32)) {
    throw new Error('Размер скина должен быть 64×64 или 64×32 пикселя.');
  }
  const skinDir = path.join(dataDir, 'skins');
  await fs.mkdir(skinDir, { recursive: true });
  const skinPath = path.join(skinDir, 'selected.png');
  await fs.writeFile(skinPath, buffer);
  return {
    dataUrl: 'data:image/png;base64,' + buffer.toString('base64'),
    variant: 'classic',
    width,
    height,
    local: true
  };
}

async function getSkinPreview() {
  const skinPath = path.join(dataDir, 'skins', 'selected.png');
  try {
    const buffer = await fs.readFile(skinPath);
    return { dataUrl: 'data:image/png;base64,' + buffer.toString('base64'), local: true };
  } catch {}
  const session = await secureReadJson(authFile);
  if (session?.skinUrl) {
    try {
      const response = await fetch(session.skinUrl);
      if (response.ok) {
        const buffer = Buffer.from(await response.arrayBuffer());
        return { dataUrl: 'data:image/png;base64,' + buffer.toString('base64'), local: false };
      }
    } catch {}
  }
  return { dataUrl: null, local: false };
}

async function applySkin(variant) {
  const session = await getValidMinecraftSession();
  const skinPath = path.join(dataDir, 'skins', 'selected.png');
  const buffer = await fs.readFile(skinPath).catch(() => null);
  if (!buffer) throw new Error('Сначала загрузи PNG-скин для предпросмотра.');
  if (!['classic', 'slim'].includes(variant)) throw new Error('Выбери модель рук Classic или Slim.');
  const mojang = createMojangClient();
  await mojang.setSkin('ice-skin.png', buffer, variant, session.accessToken);
  const profile = await mojang.getProfile(session.accessToken);
  const activeSkin = profile.skins?.find(skin => skin.state === 'ACTIVE') || profile.skins?.[0];
  session.skinUrl = activeSkin?.url || null;
  session.skinVariant = activeSkin?.variant || variant.toUpperCase();
  await secureWriteJson(authFile, session);
  return { ok: true, name: profile.name, skinUrl: session.skinUrl, skinVariant: session.skinVariant };
}

function createWindow() {
  win = new BrowserWindow({
    width: 1380,
    height: 900,
    minWidth: 1050,
    minHeight: 700,
    backgroundColor: '#080d1c',
    title: 'IceLauncher',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(async () => {
  await getReadyConfig();
  createWindow();
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow();
  });
});
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('mods:list', listMods);
ipcMain.handle('mods:add', async () => {
  const result = await dialog.showOpenDialog(win, {
    title: 'Добавить Fabric-моды',
    properties: ['openFile', 'multiSelections'],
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
    type: 'warning',
    buttons: ['Отмена', 'Удалить'],
    defaultId: 0,
    cancelId: 0,
    message: 'Удалить этот мод?',
    detail: name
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
ipcMain.handle('shell:openExternal', async (_, value) => {
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('Недопустимая ссылка.'); }
  const allowedHosts = ['microsoft.com', 'www.microsoft.com', 'login.microsoftonline.com', 'login.live.com', 'aka.ms'];
  if (parsed.protocol !== 'https:' || !allowedHosts.includes(parsed.hostname)) {
    throw new Error('Разрешены только официальные страницы входа Microsoft.');
  }
  return shell.openExternal(parsed.toString());
});
ipcMain.handle('iceclient:status', getIceClientStatus);
ipcMain.handle('iceclient:install', installIceClient);

ipcMain.handle('builds:list', async () => {
  const config = await getReadyConfig();
  return { builds: config.builds, selectedBuildId: config.selectedBuildId };
});
ipcMain.handle('builds:create', async (_, data) => createBuild(data));
ipcMain.handle('builds:select', async (_, id) => selectBuild(id));
ipcMain.handle('builds:delete', async (_, id) => deleteBuild(id));
ipcMain.handle('builds:versions', getMinecraftVersions);
ipcMain.handle('builds:install', async (_, id) => installBuild(id));
ipcMain.handle('builds:launch', async (_, id) => launchBuild(id));

ipcMain.handle('java:choose', chooseJavaPath);
ipcMain.handle('account:status', getAccountStatus);
ipcMain.handle('account:connect', connectMicrosoftAccount);
ipcMain.handle('account:disconnect', disconnectMicrosoftAccount);
ipcMain.handle('skin:select', selectSkinFile);
ipcMain.handle('skin:preview', getSkinPreview);
ipcMain.handle('skin:apply', async (_, variant) => applySkin(variant));

ipcMain.handle('config:get', getReadyConfig);
ipcMain.handle('config:set', async (_, data) => {
  const config = await getReadyConfig();
  if (typeof data.nickname === 'string') {
    if (!/^[A-Za-z0-9_]{1,16}$/.test(data.nickname)) throw new Error('Ник должен содержать 1–16 букв, цифр или _.');
    config.nickname = data.nickname;
  }
  if (typeof data.microsoftClientId === 'string') config.microsoftClientId = data.microsoftClientId.trim();
  if (typeof data.ram !== 'undefined') {
    const ram = Number(data.ram);
    if (![2048, 4096, 6144, 8192, 12288, 16384].includes(ram)) throw new Error('Выбери доступный размер памяти.');
    config.ram = ram;
  }
  await persistConfig(config);
  msalClient = null;
  msalClientId = null;
  return config;
});
ipcMain.handle('account:info', async () => {
  const installPath = app.isPackaged ? path.dirname(app.getPath('exe')) : 'Development mode';
  const programRoots = [process.env.ProgramW6432, process.env.ProgramFiles, process.env['ProgramFiles(x86)']]
    .filter(Boolean).map(value => path.resolve(value));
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
ipcMain.handle('app:version', () => app.getVersion());
