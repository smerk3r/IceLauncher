const skinview3d = require('skinview3d');
const $ = id => document.getElementById(id);
const pages = ['home', 'builds', 'mods', 'skins', 'files', 'client', 'settings'];
let mods = [];
let builds = [];
let selectedBuildId = '';
let minecraftVersions = [];
let homeSkinViewer = null;
let pageSkinViewer = null;
let selectedSkinData = null;
let lastDeviceCode = null;
let busy = false;

const ICON_PATHS = {
  snowflake: ['M12 2v20','M2 12h20','M4.93 4.93l14.14 14.14','M4.93 19.07 19.07 4.93'],
  grid: ['M4 4h6v6H4z','M14 4h6v6h-6z','M4 14h6v6H4z','M14 14h6v6h-6z'],
  folder: ['M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  world: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z','M2 12h20','M12 2a15 15 0 0 1 0 20','M12 2a15 15 0 0 0 0 20']
};

function createIcon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  (ICON_PATHS[name] || ICON_PATHS.snowflake).forEach(d => {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  });
  return svg;
}

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value == null ? '' : String(value);
}

function showError(id, error) {
  const message = error?.message || String(error);
  setText(id, message);
  console.error(error);
}

function setBusy(value) {
  busy = Boolean(value);
  ['play', 'createBuild', 'selectSkin', 'applySkin'].forEach(id => {
    const button = $(id);
    if (button) button.disabled = busy;
  });
}

function selectedBuild() {
  return builds.find(build => build.id === selectedBuildId) || builds[0] || null;
}

function navigate(name) {
  if (!pages.includes(name)) return;
  pages.forEach(page => $(page)?.classList.toggle('show', page === name));
  document.querySelectorAll('[data-page]').forEach(button => {
    button.classList.toggle('active', button.dataset.page === name);
  });
  setText('crumb', ({
    home: 'ГЛАВНАЯ', builds: 'СБОРКИ', mods: 'МОДЫ', skins: 'СКИНЫ',
    files: 'ПАПКИ ИГРЫ', client: 'ICECLIENT', settings: 'НАСТРОЙКИ'
  })[name] || name.toUpperCase());
  if (name === 'builds') refreshBuilds();
  if (name === 'mods') refreshMods();
  if (name === 'files') refreshFolders();
  if (name === 'client') refreshIceClientStatus();
  if (name === 'settings') refreshSettings();
  if (name === 'skins') refreshSkinPage();
}

document.querySelectorAll('[data-page]').forEach(button => {
  button.addEventListener('click', () => navigate(button.dataset.page));
});

function makeButton(label, className, handler) {
  const button = document.createElement('button');
  button.className = className || 'secondary';
  button.textContent = label;
  button.addEventListener('click', handler);
  return button;
}

function makeInfo(title, subtitle) {
  const box = document.createElement('div');
  box.className = 'mod-meta';
  const name = document.createElement('b');
  name.textContent = title;
  const detail = document.createElement('small');
  detail.textContent = subtitle || '';
  box.append(name, detail);
  return box;
}

async function refreshBuilds() {
  try {
    const result = await window.ice.listBuilds();
    builds = result.builds || [];
    selectedBuildId = result.selectedBuildId || builds[0]?.id || '';
    renderBuilds();
    renderHomeBuild();
    if ($('buildMcVersion') && !$('buildMcVersion').options.length) await loadMinecraftVersions();
  } catch (error) {
    showError('buildStatus', error);
  }
}

function renderHomeBuild() {
  const build = selectedBuild();
  setText('homeBuildName', build?.name || 'Сборка не выбрана');
  setText('homeBuildVersion', build ? 'Minecraft ' + build.minecraftVersion + ' • ' + (build.loader === 'fabric' ? 'Fabric ' + (build.loaderVersion || '') : 'Vanilla') : 'Создай или выбери сборку');
  setText('playStatus', build?.installedVersionId ? 'Сборка установлена. Нажми «Играть».' : 'Сборка установится при первом запуске.');
  setText('homeAccountName', $('sideName')?.textContent || 'Гость');
}

function renderBuilds() {
  const list = $('buildList');
  if (!list) return;
  list.replaceChildren();
  if (!builds.length) {
    const empty = document.createElement('div');
    empty.className = 'build-empty';
    empty.textContent = 'Сборок пока нет. Создай первую сборку выше.';
    list.append(empty);
    return;
  }
  builds.forEach(build => {
    const card = document.createElement('article');
    card.className = 'build-card' + (build.id === selectedBuildId ? ' selected' : '');
    const mark = document.createElement('div');
    mark.className = 'build-card-mark';
    mark.append(createIcon(build.loader === 'fabric' ? 'snowflake' : 'grid'));
    const body = document.createElement('div');
    body.className = 'build-card-body';
    const title = document.createElement('b');
    title.textContent = build.name;
    const sub = document.createElement('small');
    sub.textContent = 'Minecraft ' + build.minecraftVersion + ' • ' + (build.loader === 'fabric' ? 'Fabric ' + (build.loaderVersion || '') : 'Vanilla');
    const folder = document.createElement('code');
    folder.textContent = build.directory;
    const status = document.createElement('span');
    status.className = build.installedVersionId ? 'build-installed' : 'build-not-installed';
    status.textContent = build.installedVersionId ? 'УСТАНОВЛЕНА' : 'НЕ УСТАНОВЛЕНА';
    body.append(title, sub, folder, status);
    const actions = document.createElement('div');
    actions.className = 'build-card-actions';
    if (build.id !== selectedBuildId) {
      actions.append(makeButton('ВЫБРАТЬ', 'secondary', () => chooseBuild(build.id)));
    } else {
      const current = document.createElement('span');
      current.className = 'pill';
      current.textContent = 'ВЫБРАНА';
      actions.append(current);
    }
    actions.append(
      makeButton(build.installedVersionId ? 'ПЕРЕУСТАНОВИТЬ' : 'УСТАНОВИТЬ', 'secondary', () => installBuild(build.id)),
      makeButton('ИГРАТЬ', 'primary', () => launchBuild(build.id)),
      makeButton('УДАЛИТЬ ИЗ СПИСКА', 'danger-button', () => removeBuild(build.id))
    );
    card.append(mark, body, actions);
    list.append(card);
  });
}

async function loadMinecraftVersions() {
  const select = $('buildMcVersion');
  if (!select) return;
  try {
    const response = await window.ice.getMinecraftVersions();
    minecraftVersions = response.versions || [];
    select.replaceChildren();
    const latest = response.latest?.release;
    minecraftVersions.forEach(version => {
      const option = document.createElement('option');
      option.value = version.id;
      const typeLabel = ({
        release: 'Релиз',
        snapshot: 'Снапшот',
        old_beta: 'Старая Beta',
        old_alpha: 'Старая Alpha'
      })[version.type] || version.type;
      option.textContent = version.id + ' — ' + typeLabel;
      if (version.id === latest) option.selected = true;
      select.append(option);
    });
    const first = minecraftVersions[0]?.id;
    if (!select.value && first) select.value = first;
    setText('buildCreateStatus', 'Загружено версий: ' + minecraftVersions.length + ' (включая снапшоты и старые версии).');
  } catch (error) {
    select.replaceChildren(new Option('Не удалось получить версии', ''));
    showError('buildCreateStatus', error);
  }
}

async function createBuild() {
  const name = $('buildName').value.trim();
  const minecraftVersion = $('buildMcVersion').value;
  const loader = $('buildLoader').value;
  if (!name) return showError('buildCreateStatus', new Error('Введи название сборки.'));
  if (!minecraftVersion) return showError('buildCreateStatus', new Error('Выбери версию Minecraft.'));
  setBusy(true);
  setText('buildCreateStatus', 'Создаю отдельную папку сборки и проверяю Fabric…');
  try {
    builds = await window.ice.createBuild({ name, minecraftVersion, loader });
    const result = await window.ice.listBuilds();
    selectedBuildId = result.selectedBuildId;
    builds = result.builds;
    $('buildName').value = '';
    setText('buildCreateStatus', 'Сборка создана. Установи её или нажми «Играть».');
    renderBuilds();
    renderHomeBuild();
  } catch (error) {
    showError('buildCreateStatus', error);
  } finally {
    setBusy(false);
  }
}

async function chooseBuild(id) {
  try {
    const result = await window.ice.selectBuild(id);
    selectedBuildId = result.selectedBuildId;
    builds = result.builds;
    await Promise.all([refreshBuilds(), refreshMods(), refreshFolders(), refreshIceClientStatus()]);
    setText('buildStatus', 'Выбрана сборка: ' + (result.selectedBuild?.name || ''));
  } catch (error) {
    showError('buildStatus', error);
  }
}

async function removeBuild(id) {
  try {
    builds = await window.ice.deleteBuild(id);
    const result = await window.ice.listBuilds();
    selectedBuildId = result.selectedBuildId;
    builds = result.builds;
    renderBuilds();
    renderHomeBuild();
  } catch (error) {
    showError('buildStatus', error);
  }
}

async function installBuild(id) {
  setBusy(true);
  const panel = $('progressPanel');
  if (panel) panel.hidden = false;
  setText('progressTitle', 'Установка Minecraft');
  setText('progressMessage', 'Подготовка сборки…');
  setText('progressPercent', '0%');
  $('progressBar')?.style.setProperty('width', '0%');
  try {
    const result = await window.ice.installBuild(id);
    setText('buildStatus', 'Сборка установлена: ' + result.versionId);
    await refreshBuilds();
    if (id === selectedBuildId) await refreshMods();
  } catch (error) {
    showError('buildStatus', error);
    setText('progressMessage', error.message);
  } finally {
    setBusy(false);
  }
}

async function launchBuild(id) {
  const build = builds.find(item => item.id === id) || selectedBuild();
  if (!build) return showError('playStatus', new Error('Сначала создай сборку.'));
  setBusy(true);
  setText('playStatus', 'Проверяю сборку, Java и аккаунт Minecraft…');
  try {
    const result = await window.ice.launchBuild(build.id);
    setText('playStatus', 'Minecraft запускается: ' + result.buildName + ' (' + result.version + ').');
    setText('homeBuildName', result.buildName);
    setText('homeBuildVersion', 'Minecraft ' + result.version);
    await refreshBuilds();
  } catch (error) {
    showError('playStatus', error);
    if (/Microsoft Client ID|Microsoft|Java|java.exe|лиценз|аккаунт/i.test(error.message || '')) {
      setText('saveStatus', error.message);
    }
  } finally {
    setBusy(false);
  }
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
    empty.textContent = query ? 'Совпадений нет.' : 'В этой сборке пока нет модов. Добавь .jar-файлы кнопкой справа.';
    list.append(empty);
    return;
  }
  visible.forEach(mod => {
    const row = document.createElement('div'); row.className = 'mod-row';
    const icon = document.createElement('div'); icon.className = 'mod-symbol'; icon.append(createIcon('snowflake'));
    const meta = makeInfo(mod.name, mod.file + ' • ' + (mod.enabled ? 'Включён' : 'Отключён'));
    const actions = document.createElement('div'); actions.className = 'mod-actions';
    actions.append(
      makeButton(mod.enabled ? 'ОТКЛЮЧИТЬ' : 'ВКЛЮЧИТЬ', 'secondary', async () => {
        try { mods = await window.ice.toggleMod(mod.file, !mod.enabled); renderMods(); }
        catch (error) { showError('modStatus', error); }
      }),
      makeButton('УДАЛИТЬ', 'danger-button', async () => {
        try { mods = await window.ice.deleteMod(mod.file); renderMods(); }
        catch (error) { showError('modStatus', error); }
      })
    );
    row.append(icon, meta, actions);
    list.append(row);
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
    $('settingsGamePath') && ($('settingsGamePath').textContent = config.gameDirectory);
    const grid = $('foldersGrid'); grid.replaceChildren();
    folders.forEach(folder => {
      const card = document.createElement('article'); card.className = 'folder-card';
      const icon = document.createElement('div'); icon.className = 'folder-icon';
      icon.append(createIcon(folder.id === 'mods' ? 'grid' : folder.id === 'saves' ? 'world' : 'folder'));
      const info = document.createElement('div'); info.className = 'folder-info';
      const title = document.createElement('b'); title.textContent = folder.label;
      const desc = document.createElement('small'); desc.textContent = folder.description;
      const location = document.createElement('code'); location.textContent = folder.path;
      const open = makeButton('ОТКРЫТЬ', 'secondary', async () => {
        try { await window.ice.openFolder(folder.id); }
        catch (error) { showError('folderStatus', error); }
      });
      info.append(title, desc, location);
      card.append(icon, info, open);
      grid.append(card);
    });
  } catch (error) {
    showError('foldersGrid', error);
  }
}

async function chooseGameFolder() {
  try {
    await window.ice.chooseGameDirectory();
    await Promise.all([refreshFolders(), refreshMods(), refreshIceClientStatus()]);
    setText('folderStatus', 'Папка текущей сборки обновлена. Данные прежней папки не удалялись.');
  } catch (error) {
    showError('folderStatus', error);
  }
}

async function refreshIceClientStatus() {
  const button = $('installIceClient');
  if (!button) return;
  button.disabled = true;
  try {
    const status = await window.ice.getIceClientStatus();
    setText('iceClientPath', status.path);
    if (!status.compatible) {
      setText('iceClientBadge', 'НЕ СОВМЕСТИМ');
      setText('iceClientStatus', 'IceClient в этой версии работает только на Fabric 1.21.11.');
      button.textContent = 'НЕТ СОВМЕСТИМОСТИ';
      return;
    }
    if (!status.bundledAvailable) {
      setText('iceClientBadge', 'НЕТ В СБОРКЕ');
      setText('iceClientStatus', 'IceClient не включён в эту установку лаунчера.');
      button.textContent = 'МОД НЕ ВКЛЮЧЁН';
      return;
    }
    setText('iceClientBadge', status.installed ? (status.disabled ? 'ОТКЛЮЧЁН' : 'УСТАНОВЛЕН') : 'НЕ УСТАНОВЛЕН');
    $('iceClientBadge').className = 'iceclient-state ' + (status.installed && !status.disabled ? 'is-installed' : 'is-missing');
    setText('iceClientStatus', status.installed && !status.disabled
      ? 'IceClient ' + status.version + ' установлен в папке выбранной сборки.'
      : status.disabled
        ? 'IceClient найден, но отключён. Включи его на странице «Моды».'
        : 'IceClient ' + status.version + ' встроен и готов к установке.');
    button.textContent = status.installed ? 'ПЕРЕУСТАНОВИТЬ / ОБНОВИТЬ' : 'УСТАНОВИТЬ ICECLIENT';
    button.disabled = false;
  } catch (error) {
    setText('iceClientBadge', 'ОШИБКА');
    setText('iceClientStatus', error.message);
    button.textContent = 'ПОВТОРИТЬ';
    button.disabled = false;
  }
}

async function installIceClient() {
  const button = $('installIceClient');
  button.disabled = true;
  button.textContent = 'УСТАНОВКА…';
  setText('iceClientMessage', 'Копирую IceClient в mods выбранной сборки…');
  try {
    const status = await window.ice.installIceClient();
    setText('iceClientMessage', 'IceClient ' + status.version + ' установлен. Перезапусти Minecraft, чтобы загрузить мод.');
    await Promise.all([refreshIceClientStatus(), refreshMods()]);
  } catch (error) {
    showError('iceClientMessage', error);
    await refreshIceClientStatus();
  }
}

async function refreshSettings() {
  try {
    const [config, install, account] = await Promise.all([
      window.ice.getConfig(),
      window.ice.accountInfo(),
      window.ice.accountStatus()
    ]);
    $('nickname').value = config.nickname || '';
    $('ram').value = String(config.ram || 4096);
    $('microsoftClientId').value = config.microsoftClientId || '';
    setText('installPath', install.installPath);
    setText('appDataPath', install.appData);
    setText('settingsGamePath', install.gameDirectory);
    setText('javaPath', config.javaPath || 'Java будет обнаружена автоматически при запуске.');
    setText('accountName', account.name || 'Не выполнен вход');
    setText('accountScope', account.loggedIn ? 'Minecraft Java Edition подключён' : 'Подключи аккаунт Microsoft');
    setText('accountPill', account.loggedIn ? 'ПОДКЛЮЧЁН' : 'ГОСТЬ');
    $('disconnectAccount').hidden = !account.loggedIn;
    $('accountButton').textContent = account.loggedIn ? 'АККАУНТ ПОДКЛЮЧЁН' : 'ВОЙТИ ЧЕРЕЗ MICROSOFT';
    $('accountButton').disabled = account.loggedIn;
    $('sideName').textContent = account.name || config.nickname || 'Player';
    $('homeAccountName').textContent = account.name || 'Гость';
    setText('homeAccountStatus', account.loggedIn ? 'Minecraft Java Edition подключён' : 'Войди через Microsoft, чтобы играть');
    setText('homeAccountButton', account.loggedIn ? 'АККАУНТ' : 'ВОЙТИ');
    setText('clientIdStatus', account.clientIdConfigured ? 'Client ID сохранён' : 'Нужен Microsoft Client ID');
  } catch (error) {
    showError('saveStatus', error);
  }
}

async function saveSettings() {
  const data = {
    nickname: $('nickname').value.trim(),
    ram: Number($('ram').value)
  };
  if (!/^[A-Za-z0-9_]{1,16}$/.test(data.nickname)) return showError('saveStatus', new Error('Ник должен содержать 1–16 букв, цифр или _.'));
  try {
    const config = await window.ice.setConfig(data);
    setText('sideName', config.nickname);
    setText('saveStatus', 'Сохранено');
  } catch (error) {
    showError('saveStatus', error);
  }
}

async function saveMicrosoftClientId() {
  const microsoftClientId = $('microsoftClientId').value.trim();
  if (!microsoftClientId) return showError('clientIdStatus', new Error('Введи Client ID публичного приложения Microsoft.'));
  try {
    await window.ice.setConfig({ microsoftClientId });
    setText('clientIdStatus', 'Client ID сохранён в настройках.');
  } catch (error) {
    showError('clientIdStatus', error);
  }
}

async function connectAccount() {
  setBusy(true);
  $('accountButton').disabled = true;
  $('deviceCodePanel').hidden = false;
  setText('deviceCodeMessage', 'Запрашиваю код входа Microsoft…');
  setText('deviceCodeValue', '…');
  try {
    const account = await window.ice.connectAccount();
    $('deviceCodePanel').hidden = true;
    setText('homeAccountName', account.name);
    await refreshSettings();
    await Promise.all([refreshHomeSkin(), refreshSkinPage()]);
  } catch (error) {
    showError('deviceCodeMessage', error);
  } finally {
    setBusy(false);
    await refreshAccountStatus();
  }
}

async function refreshAccountStatus() {
  try {
    const account = await window.ice.accountStatus();
    if ($('homeAccountName')) setText('homeAccountName', account.name || 'Гость');
    if ($('homeAccountStatus')) setText('homeAccountStatus', account.loggedIn ? 'Minecraft Java Edition подключён' : 'Войди через Microsoft, чтобы играть');
    if ($('homeAccountButton')) setText('homeAccountButton', account.loggedIn ? 'АККАУНТ' : 'ВОЙТИ');
    if ($('accountName')) setText('accountName', account.name || 'Не выполнен вход');
    if ($('accountScope')) setText('accountScope', account.loggedIn ? 'Minecraft Java Edition подключён' : 'Подключи аккаунт Microsoft');
    if ($('accountPill')) setText('accountPill', account.loggedIn ? 'ПОДКЛЮЧЁН' : 'ГОСТЬ');
    if ($('disconnectAccount')) $('disconnectAccount').hidden = !account.loggedIn;
    if ($('accountButton')) {
      $('accountButton').textContent = account.loggedIn ? 'АККАУНТ ПОДКЛЮЧЁН' : 'ВОЙТИ ЧЕРЕЗ MICROSOFT';
      $('accountButton').disabled = account.loggedIn;
    }
  } catch (error) {
    showError('accountScope', error);
  }
}

async function refreshSkinPage() {
  const preview = await window.ice.getSkinPreview().catch(() => ({ dataUrl: null }));
  const account = await window.ice.accountStatus().catch(() => ({ loggedIn: false }));
  if (preview.dataUrl) {
    selectedSkinData = preview.dataUrl;
    setText('skinFileStatus', preview.local ? 'Загружен локальный PNG-скин' : 'Текущий скин Minecraft');
  } else {
    selectedSkinData = null;
    setText('skinFileStatus', 'Скин не выбран. Выбери PNG-файл 64×64 или 64×32.');
  }
  setText('skinStatus', account.loggedIn ? 'Аккаунт готов к применению скина.' : 'Войди через Microsoft, чтобы применить скин к профилю.');
  createSkinViewers(selectedSkinData);
}

async function refreshHomeSkin() {
  const preview = await window.ice.getSkinPreview().catch(() => ({ dataUrl: null }));
  createOneSkinViewer('homeSkinViewer', preview.dataUrl);
}

function destroyViewer(viewer) {
  if (viewer && typeof viewer.dispose === 'function') viewer.dispose();
}

function createOneSkinViewer(canvasId, skinData) {
  const canvas = $(canvasId);
  if (!canvas || !skinview3d) return null;
  const previous = canvasId === 'homeSkinViewer' ? homeSkinViewer : pageSkinViewer;
  destroyViewer(previous);
  if (!skinData) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0c1730';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#9bb8e8';
    ctx.font = '14px Segoe UI';
    ctx.textAlign = 'center';
    ctx.fillText('ЗАГРУЗИ СКИН', canvas.width / 2, canvas.height / 2);
    return null;
  }
  try {
    const viewer = new skinview3d.SkinViewer({
      canvas,
      width: canvas.clientWidth || canvas.width,
      height: canvas.clientHeight || canvas.height,
      skin: skinData
    });
    viewer.autoRotate = true;
    viewer.autoRotateSpeed = 0.6;
    viewer.controls.enableRotate = true;
    viewer.controls.enableZoom = true;
    viewer.controls.enablePan = false;
    viewer.zoom = 0.75;
    if (canvasId === 'homeSkinViewer') homeSkinViewer = viewer;
    else pageSkinViewer = viewer;
    return viewer;
  } catch (error) {
    console.error('Skin preview error', error);
    return null;
  }
}

function createSkinViewers(dataUrl) {
  createOneSkinViewer('homeSkinViewer', dataUrl);
  createOneSkinViewer('skinViewer', dataUrl);
}

async function selectSkin() {
  try {
    const preview = await window.ice.selectSkin();
    if (preview.dataUrl) {
      selectedSkinData = preview.dataUrl;
      setText('skinFileStatus', 'PNG-скин загружен: ' + preview.width + '×' + preview.height);
      createSkinViewers(selectedSkinData);
    }
  } catch (error) {
    showError('skinStatus', error);
  }
}

async function applySkin() {
  const variant = $('skinVariant').value;
  setBusy(true);
  setText('skinStatus', 'Отправляю скин в официальный профиль Minecraft…');
  try {
    const result = await window.ice.applySkin(variant);
    setText('skinStatus', 'Скин применён к аккаунту ' + result.name + '.');
    await Promise.all([refreshSkinPage(), refreshHomeSkin()]);
  } catch (error) {
    showError('skinStatus', error);
  } finally {
    setBusy(false);
  }
}

function handleProgress(event) {
  if (!event) return;
  const panel = $('progressPanel');
  if (panel) panel.hidden = false;
  setText('progressTitle', event.kind === 'auth' ? 'Вход Microsoft' : event.kind === 'launch' ? 'Запуск Minecraft' : 'Установка Minecraft');
  setText('progressMessage', event.message || '');
  if (Number.isFinite(event.percent)) {
    setText('progressPercent', Math.round(event.percent) + '%');
    $('progressBar')?.style.setProperty('width', Math.max(0, Math.min(100, event.percent)) + '%');
  } else {
    setText('progressPercent', '');
    $('progressBar')?.style.setProperty('width', '30%');
  }
}

function handleDeviceCode(event) {
  if (!event) return;
  lastDeviceCode = event;
  $('deviceCodePanel').hidden = false;
  setText('deviceCodeMessage', event.message || 'Открой сайт Microsoft и введи код.');
  setText('deviceCodeValue', event.userCode || '');
}

function bindEvents() {
  window.ice.onProgress(handleProgress);
  window.ice.onDeviceCode(handleDeviceCode);
  window.ice.onGameStatus(event => {
    if (event.running) {
      setText('playStatus', 'Minecraft запущен (PID ' + event.pid + ').');
    } else {
      setText('playStatus', 'Minecraft завершился. Код выхода: ' + event.code);
    }
  });
}

$('modSearch').addEventListener('input', renderMods);
$('refreshMods').addEventListener('click', refreshMods);
$('addMods').addEventListener('click', async () => {
  try { mods = await window.ice.addMods(); renderMods(); }
  catch (error) { showError('modStatus', error); }
});
$('openFolder').addEventListener('click', () => window.ice.openFolder('mods'));
$('play').addEventListener('click', () => launchBuild(selectedBuildId));
$('saveSettings').addEventListener('click', saveSettings);
$('saveClientId').addEventListener('click', saveMicrosoftClientId);
$('createBuild').addEventListener('click', createBuild);
$('refreshBuilds').addEventListener('click', refreshBuilds);
$('installIceClient').addEventListener('click', installIceClient);
$('chooseGameFolder').addEventListener('click', chooseGameFolder);
$('settingsChooseGameFolder').addEventListener('click', chooseGameFolder);
$('openRootFolder').addEventListener('click', () => window.ice.openFolder('root'));
$('accountButton').addEventListener('click', connectAccount);
$('homeAccountButton').addEventListener('click', () => navigate('settings'));
$('disconnectAccount').addEventListener('click', async () => {
  try {
    await window.ice.disconnectAccount();
    await Promise.all([refreshSettings(), refreshSkinPage()]);
  } catch (error) { showError('accountScope', error); }
});
$('chooseJava').addEventListener('click', async () => {
  try {
    const info = await window.ice.chooseJava();
    setText('javaPath', info.path + ' (Java ' + info.version + ')');
  } catch (error) { showError('javaPath', error); }
});
$('selectSkin').addEventListener('click', selectSkin);
$('applySkin').addEventListener('click', applySkin);
$('refreshSkin').addEventListener('click', refreshSkinPage);
$('openDeviceCode').addEventListener('click', () => {
  if (lastDeviceCode?.verificationUri) window.ice.openExternal(lastDeviceCode.verificationUri);
});

(async () => {
  bindEvents();
  try {
    const [config, version] = await Promise.all([window.ice.getConfig(), window.ice.version()]);
    $('nickname').value = config.nickname || '';
    $('ram').value = String(config.ram || 4096);
    $('microsoftClientId').value = config.microsoftClientId || '';
    setText('version', 'IceLauncher v' + version);
    await Promise.all([
      refreshBuilds(),
      refreshMods(),
      refreshFolders(),
      refreshSettings(),
      refreshAccountStatus(),
      refreshHomeSkin(),
      refreshIceClientStatus()
    ]);
    renderHomeBuild();
  } catch (error) {
    setText('playStatus', 'Ошибка запуска лаунчера: ' + error.message);
    console.error(error);
  }
})();
