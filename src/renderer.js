const $ = id => document.getElementById(id);
const pages = ['home','mods','client','settings'];
function navigate(name) {
  pages.forEach(p => $(p).classList.toggle('show', p === name));
  document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === name));
  $('crumb').textContent = name.toUpperCase();
  if (name === 'mods') refreshMods();
}
document.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => navigate(b.dataset.page)));
let mods = [];
function renderMods() {
  const query = $('modSearch').value.toLowerCase();
  const list = $('modList'); list.replaceChildren();
  const visible = mods.filter(m => m.name.toLowerCase().includes(query));
  $('modCount').textContent = mods.length;
  if (!visible.length) { const empty=document.createElement('div'); empty.className='mod-row'; empty.textContent=query?'No matching mods':'No mods installed yet. Use ADD MODS to select .jar files.'; list.append(empty); return; }
  visible.forEach(mod => {
    const row=document.createElement('div'); row.className='mod-row';
    const icon=document.createElement('div'); icon.className='mod-symbol'; icon.textContent='❄';
    const meta=document.createElement('div'); meta.className='mod-meta';
    const name=document.createElement('b'); name.textContent=mod.name;
    const detail=document.createElement('small'); detail.textContent=mod.file+' • '+(mod.enabled?'Enabled':'Disabled');
    meta.append(name,detail);
    const actions=document.createElement('div'); actions.className='mod-actions';
    const toggle=document.createElement('button'); toggle.textContent=mod.enabled?'DISABLE':'ENABLE';
    toggle.addEventListener('click',async()=>{mods=await window.ice.toggleMod(mod.file,!mod.enabled);renderMods();});
    const del=document.createElement('button'); del.className='delete'; del.textContent='DELETE';
    del.addEventListener('click',async()=>{mods=await window.ice.deleteMod(mod.file);renderMods();});
    actions.append(toggle,del); row.append(icon,meta,actions); list.append(row);
  });
}
async function refreshMods(){try{mods=await window.ice.listMods();renderMods();}catch(e){$('modList').textContent=e.message;}}
$('modSearch').addEventListener('input',renderMods);
$('refreshMods').addEventListener('click',refreshMods);
$('addMods').addEventListener('click',async()=>{mods=await window.ice.addMods();renderMods();});
$('openFolder').addEventListener('click',()=>window.ice.openModsFolder());
$('play').addEventListener('click',async()=>{const r=await window.ice.openGame();$('playStatus').textContent=r.message;});
$('saveSettings').addEventListener('click',async()=>{
  const nickname=$('nickname').value.trim();
  if(!/^[A-Za-z0-9_]{1,16}$/.test(nickname)){ $('saveStatus').textContent='Use 1–16 letters, numbers or _'; return; }
  const c=await window.ice.setConfig({nickname,minecraftVersion:$('mcVersion').value,ram:Number($('ram').value)});
  $('sideName').textContent=c.nickname; $('saveStatus').textContent='Settings saved';
});
(async()=>{
  const [config,version]=await Promise.all([window.ice.getConfig(),window.ice.version()]);
  $('nickname').value=config.nickname; $('sideName').textContent=config.nickname;
  $('mcVersion').value=config.minecraftVersion; $('ram').value=String(config.ram);
  $('version').textContent='IceLauncher v'+version;
  await refreshMods();
})();
