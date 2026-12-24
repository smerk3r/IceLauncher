const $ = id => document.getElementById(id);
const pages = ['home', 'mods', 'files', 'client', 'settings'];
let mods = [];

function navigate(name) {
  pages.forEach(page => $(page).classList.toggle('show', page === name));
  document.querySelectorAll('[data-page]').forEach(button => button.classList.toggle('active', button.dataset.page === name));
  $('crumb').textContent = name.toUpperCase();
  if (name === 'mods') refreshMods();
  if (name === 'files') refreshFolders();
  if (name === 'client') refreshIceClientStatus();
  if (name === 'settings') refreshAccountInfo();
}

document.querySelectorAll('[data-page]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.page)));

function showError(target, error) {
  const element = $(target);
  if (element) element.textContent = error?.message || String(error);
}

function renderMods() {
  const query = $('modSearch').value.toLowerCase();
  const list = $('modList');
  list.replaceChildren();
  const visible = mods.filter(mod => mod.name.toLowerCase().includes(query));
  $('modCount').textContent = mods.length;
  if (!visible.length) {
    const empty = document.createElement('div');
    empty.className = 'mod-row empty-state';
    empty.textContent = query ? 'No matching mods.' : 'No mods installed. Click ADD MODS to import .jar files into your Minecraft mods folder.';
    list.append(empty);
    return;
  }
  visible.forEach(mod => {
    const row = document.createElement('div'); row.className = 'mod-row';
    const icon = document.createElement('div'); icon.className = 'mod-symbol'; icon.textContent = '❄';
    const meta = document.createElement('div'); meta.className = 'mod-meta';
    const name = document.createElement('b'); name.textContent = mod.name;
    const detail = document.createElement('small'); detail.textContent = mod.file + ' • ' + (mod.enabled ? 'Enabled' : 'Disabled');
    meta.append(name, detail);
    const actions = document.createElement('div'); actions.className = 'mod-actions';
    const toggle = document.createElement('button'); toggle.textContent = mod.enabled ? 'DISABLE' : 'ENABLE';
    toggle.addEventListener('click', async () => {
      try { mods = await window.ice.toggleMod(mod.file, !mod.enabled); renderMods(); }
      catch (error) { showError('modStatus', error); }
    });
    const del = document.createElement('button'); del.className = 'delete'; del.textContent = 'DELETE';
    del.addEventListener('click', async () => {
      try { mods = await window.ice.deleteMod(mod.file); renderMods(); }
      catch (error) { showError('modStatus', error); }
    });
    actions.append(toggle, del); row.append(icon, meta, actions); list.append(row);
  });
}

async function refreshMods() {
  try { mods = await window.ice.listMods(); renderMods(); }
  catch (error) { showError('modList', error); }
}

async function refreshFolders() {
  try {
    const [folders, config] = await Promise.all([window.ice.listFolders(), window.ice.getConfig()]);
    $('gamePath').textContent = config.gameDirectory;
    $('settingsGamePath').textContent = config.gameDirectory;
    const grid = $('foldersGrid'); grid.replaceChildren();
    folders.forEach(folder => {
      const card = document.createElement('article'); card.className = 'folder-card';
      const icon = document.createElement('div'); icon.className = 'folder-icon'; icon.textContent = folder.id === 'mods' ? '▦' : folder.id === 'saves' ? '▣' : '▤';
      const info = document.createElement('div'); info.className = 'folder-info';
      const title = document.createElement('b'); title.textContent = folder.label;
      const desc = document.createElement('small'); desc.textContent = folder.description;
      const path = document.createElement('code'); path.textContent = folder.path;
      const open = document.createElement('button'); open.className = 'secondary'; open.textContent = 'OPEN FOLDER';
      open.addEventListener('click', async () => { try { await window.ice.openFolder(folder.id); } catch (error) { showError('folderStatus', error); } });
      info.append(title, desc, path);
      card.append(icon, info, open); grid.append(card);
    });
  } catch (error) { showError('foldersGrid', error); }
}

async function chooseGameFolder() {
  try {
    await window.ice.chooseGameDirectory();
    await refreshFolders();
    await refreshMods();
    await refreshIceClientStatus();
    $('folderStatus').textContent = 'Minecraft folder updated. Existing files in the previous folder were not moved.';
  } catch (error) { showError('folderStatus', error); }
}


async function refreshIceClientStatus() {
  const button = $('installIceClient');
  if (!button) return;
  button.disabled = true;
  try {
    const status = await window.ice.getIceClientStatus();
    $('iceClientPath').textContent = status.path;
    if (!status.bundledAvailable) {
      $('iceClientBadge').textContent = 'NOT BUNDLED';
      $('iceClientStatus').textContent = 'This launcher build does not contain the IceClient JAR. Rebuild the installer with the Fabric client task.';
      button.textContent = 'MOD NOT INCLUDED';
      return;
    }
    $('iceClientBadge').textContent = status.installed ? 'INSTALLED' : 'NOT INSTALLED';
    $('iceClientBadge').className = 'iceclient-state ' + (status.installed ? 'is-installed' : 'is-missing');
    $('iceClientStatus').textContent = status.installed
      ? 'IceClient v' + status.version + ' is installed in this Minecraft folder.'
      : (status.installedVersion
        ? 'Found an older IceClient (' + status.installedVersion + '). Update it to v' + status.version + '.'
        : 'IceClient v' + status.version + ' is bundled and ready to install.');
    button.textContent = status.installed ? 'REINSTALL / UPDATE' : 'INSTALL ICECLIENT';
    button.disabled = false;
  } catch (error) {
    $('iceClientBadge').textContent = 'ERROR';
    $('iceClientStatus').textContent = error.message;
    button.textContent = 'TRY AGAIN';
    button.disabled = false;
  }
}
async function installIceClient() {
  const button = $('installIceClient');
  button.disabled = true;
  button.textContent = 'INSTALLING…';
  $('iceClientMessage').textContent = 'Copying IceClient into the selected Minecraft mods folder…';
  try {
    const status = await window.ice.installIceClient();
    $('iceClientMessage').textContent = 'IceClient v' + status.version + ' installed successfully. Restart Minecraft to load it.';
    await Promise.all([refreshIceClientStatus(), refreshMods()]);
  } catch (error) {
    $('iceClientMessage').textContent = 'Installation failed: ' + error.message;
    await refreshIceClientStatus();
  }
}

async function refreshAccountInfo() {
  try {
    const info = await window.ice.accountInfo();
    $('accountName').textContent = info.windowsUser;
    $('accountScope').textContent = info.installScope;
    $('installMode').textContent = info.installMode;
    $('installPath').textContent = info.installPath;
    $('appDataPath').textContent = info.appData;
    $('settingsGamePath').textContent = info.gameDirectory;
  } catch (error) { $('accountScope').textContent = error.message; }
}

$('modSearch').addEventListener('input', renderMods);
$('refreshMods').addEventListener('click', refreshMods);
$('addMods').addEventListener('click', async () => {
  try { mods = await window.ice.addMods(); renderMods(); }
  catch (error) { showError('modStatus', error); }
});
$('openFolder').addEventListener('click', () => window.ice.openFolder('mods'));
$('play').addEventListener('click', async () => {
  try { const result = await window.ice.openGame(); $('playStatus').textContent = result.message; }
  catch (error) { $('playStatus').textContent = error.message; }
});
$('saveSettings').addEventListener('click', async () => {
  const nickname = $('nickname').value.trim();
  if (!/^[A-Za-z0-9_]{1,16}$/.test(nickname)) { $('saveStatus').textContent = 'Use 1–16 letters, numbers or _'; return; }
  try {
    const config = await window.ice.setConfig({ nickname, minecraftVersion: $('mcVersion').value, ram: Number($('ram').value) });
    $('sideName').textContent = config.nickname;
    $('saveStatus').textContent = 'Settings saved';
  } catch (error) { $('saveStatus').textContent = error.message; }
});
$('chooseGameFolder').addEventListener('click', chooseGameFolder);
$('settingsChooseGameFolder').addEventListener('click', chooseGameFolder);
$('openRootFolder').addEventListener('click', () => window.ice.openFolder('root'));
$('installIceClient').addEventListener('click', installIceClient);

(async () => {
  try {
    const [config, version] = await Promise.all([window.ice.getConfig(), window.ice.version()]);
    $('nickname').value = config.nickname;
    $('sideName').textContent = config.nickname;
    $('mcVersion').value = config.minecraftVersion;
    $('ram').value = String(config.ram);
    $('version').textContent = 'IceLauncher v' + version;
    await Promise.all([refreshMods(), refreshFolders(), refreshAccountInfo(), refreshIceClientStatus()]);
  } catch (error) {
    $('playStatus').textContent = 'Launcher initialization failed: ' + error.message;
  }
})();
