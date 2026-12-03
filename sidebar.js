// Мини-CRM в боковой панели Firefox или в окне поверх вкладки (#ov — открыто через overlay.js)
const crm = document.getElementById('crm');
if (location.hash === '#popup') {
  document.documentElement.classList.add('dh-popup');
  document.body.classList.add('ov');
  const opening = dhGenie(document.body);
  opening.onfinish = () => opening.cancel();
  document.getElementById('ovx').onclick = () => {
    opening.cancel();
    dhGenie(document.body, true).onfinish = () => window.close();
  };
}
if (location.hash === '#ov') {
  document.body.classList.add('ov');
  document.getElementById('ovx').onclick = () => parent.postMessage({ dhOv: 'close' }, '*');
}
const BASE = 'https://mnc-lead-centre.ru';
let zoom = 0.7;
try { const z = parseFloat(localStorage.getItem('dhZoom')); if (z) zoom = z; } catch (e) {}
function applyZoom() {
  zoom = Math.min(1, Math.max(0.4, Math.round(zoom * 20) / 20));
  crm.style.transform = `scale(${zoom})`;
  crm.style.width = (100 / zoom) + '%';
  crm.style.height = (100 / zoom) + '%';
  document.getElementById('zv').textContent = Math.round(zoom * 100) + '%';
  try { localStorage.setItem('dhZoom', zoom); } catch (e) {}
}
applyZoom();
document.querySelectorAll('[data-z]').forEach((b) => b.onclick = () => { zoom += b.dataset.z === '+' ? 0.05 : -0.05; applyZoom(); });
document.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => {
  try {
    const rect=b.getBoundingClientRect(),iframe=crm.getBoundingClientRect();
    const scale=zoom||1;
    const anchor={
      x:(rect.left+rect.width/2-iframe.left)/scale,
      y:(rect.top+rect.height/2-iframe.top)/scale
    };
    crm.contentWindow.postMessage({dirHelper:'toggle',mode:b.dataset.mode,anchor},BASE);
  }catch(e){}
});
const goList = document.querySelector('[data-go="list"]'); if (goList) goList.onclick = () => { crm.src = BASE + '/admin/domain/customer-request/index'; };
const mapButton = document.getElementById('mapbtn');
mapButton.onclick = () => {
  if(location.hash === '#ov'){
    // The mini-CRM is inside an iframe on ordinary websites. Let the top
    // window animate a full-sized map from the real button in this iframe.
    const r=mapButton.getBoundingClientRect();
    parent.postMessage({dhMapOverlay:'toggle',anchor:{
      x:r.left+r.width/2,y:r.top+r.height/2
    }}, '*');
  }else if(typeof window.__dhMapOverlay === 'function'){
    window.__dhMapOverlay(mapButton);
  }else toast('Карта недоступна: переоткрой DIR HELPER');
};
document.getElementById('tab').onclick = () => {
  let url = BASE + '/admin/domain/customer-request/index';
  try { url = crm.contentWindow.location.href; } catch (e) {}
  browser.tabs.create({ url });
};

// выдвинуть панель выдачи заявки внутри окна
document.getElementById('give').onclick = () => { try { crm.contentWindow.postMessage({ dirHelper: 'panel' }, BASE); } catch (e) {} };

// ☀/☾ — светлая / тёмная тема
dhThemeButton(document.getElementById('theme'));

// «?» — что нового
const news = document.getElementById('news');
news.onclick = () => dhShowNews(document);
document.getElementById('pcs').onclick = () => dhShowDevices(document);
dhNewsDot(news);
// версия — в подсказке «?» (обновиться: «?» → «⟳ Обновить»)
try { news.title = 'Что нового и обновление (сейчас ' + browser.runtime.getManifest().version + ')'; } catch (e) {}

function toast(t) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 4000);
}

// кнопка «Бот»: Telegram-бот на этом компьютере вкл/выкл
const bot = document.getElementById('bot');
const botShow = (on) => { bot.classList.toggle('bot-on', on); bot.setAttribute('aria-pressed', String(on)); const label = bot.querySelector('.dhb-l'); if (label) label.textContent = on ? 'Бот вкл.' : 'Бот выкл.'; bot.title = on ? 'Бот включён на этом компьютере — нажмите, чтобы выключить' : 'Бот выключен на этом компьютере — нажмите, чтобы включить'; };
browser.storage.local.get('tgHere').then((r) => botShow(r.tgHere === true));
browser.storage.onChanged.addListener((ch) => { if (ch.tgHere) botShow(ch.tgHere.newValue === true); });
bot.onclick = async () => {
  const r = await browser.storage.local.get('tgHere'); const on = r.tgHere !== true;
  if (!on && !confirm('Выключить Telegram-бота на этом компьютере?')) return;
  await browser.storage.local.set({ tgHere: on }); toast(on ? '🟢 Бот включён на этом компьютере' : '⚪ Бот выключен на этом компьютере');
};
