// «Что нового» — краткие патчноуты для админов (кнопка «?» справа в шапке).
// При выпуске версии: добавить запись СВЕРХУ, коротко и понятным языком — что появилось и как этим пользоваться.
var DH_CHANGELOG = [
  { v: '15.22', d: '05.12.2026', items: ['Карта рекламы запоминает найденные РК после закрытия, обновления и смены месяца. Сохранённые заявки сразу окрашиваются; повторно проверяются только новые и ещё не определённые РК. Первый поиск выполняется быстрее.'] },
  { v: '15.21', d: '05.12.2026', items: ['Карта своей рекламы: вместо улиц — рейтинг рекламных кампаний по количеству заявок. Цвет каждой метки соответствует РК; нажмите на кампанию, чтобы оставить только её точки на карте.', 'В карточке заявки видно название РК. Если CRM не определила кампанию, заявка остаётся в отдельной серой группе.'] },
  { v: '15.17.2', d: '03.12.2026', items: ['Карта своей рекламы: автоматически проверяет все уникальные адреса, без остановки после 15; быстрее показывает метки, использует кэш и бережно ограничивает запросы к геокодеру.', 'Диагностика карты скрыта до нажатия кнопки; в легенде одна простая подпись «Заявка».'] },
  { v: '15.17', d: '18.11.2026', items: ['В цветных темах статус «В работе СД» отличается от «В работе»: янтарный оттенок и золотой контур.', 'Кнопка «Компьютеры» рядом с «?» показывает версии, последний сигнал и состояние бота на подключённых ПК. Для общего списка подключите отдельный закрытый канал Telegram через настройки этой кнопки.'] },
  { v: '15.16', d: '16.11.2026', items: ['Раздача: рядом с мастерами появился ориентировочный счётчик заявок за день с учётом заявок, созданных раньше, но закрытых сегодня. Добавлена диагностика подсчёта.', 'В отчёте «Сегодня» появилась карточка «Создано сегодня»: наши заявки (без отметки «П») и партнёрские (с отметкой «П»).', 'В карточке «Заявок закрыто» видно, сколько из них наши. На круговой диаграмме наши заявки выделены отдельным цветом.', 'В отчёте Telegram /сегодня также показываются созданные сегодня заявки с разбивкой на наши и партнёрские.'] },
  { v: '15.15', d: '11.11.2026', items: ['Список заявок обновляется раз в минуту без перезагрузки страницы. Панель и аналитика остаются открытыми; при выборе заявки и работе с фильтрами обновление откладывается.'] },
  { v: '15.14', d: '11.11.2026', items: ['Новая анимация разворачивания и закрытия панели. На защищённых страницах панель открывается от значка Firefox с анимацией. На обычных сайтах — справа поверх страницы.', 'Основные показатели отчёта отображаются до окончания загрузки детализации заявок. Убраны повторные одновременные запросы; фоновая загрузка уступает открытому отчёту. Зарплата сразу показывается из памяти и затем обновляется.'] },
  { v: '15.13', d: '11.11.2026', items: ['Единое оформление всех тем: переключение меняет цвета, сохраняя размеры, отступы и скругления. Карточки аналитики расположены в две колонки; улучшены шапка отчётов и читаемость кнопок.'] },
  { v: '15.12', d: '07.11.2026', items: ['Мастера загружаются из актуального списка назначения CRM вместо старого встроенного справочника. Под списком появилась кнопка «Обновить мастеров из CRM». При ошибке загрузки старые фамилии не подставляются.'] },
  { v: '15.11', d: '07.11.2026', items: ['Rose Dream — новая пудрово-розовая гамма: светлые карточки, ягодные акценты, мягкие тени и деликатные рамки. Контраст текста и цвета статусов сохранены.'] },
  { v: '15.10', d: '07.11.2026', items: ['Усилена читаемость цветных карточек, шапки аналитики и кнопок во всех темах: контрастный текст вместо бледных подписей и тёмных цифр на ярком фоне.'] },
  { v: '15.9', d: '07.11.2026', items: ['Панель и аналитика запускаются без токена Telegram: выключенный или ненастроенный бот больше не блокирует интерфейс CRM.'] },
  { v: '15.8', d: '07.11.2026', items: ['Более насыщенные цвета таблеток: зелёные статусы ожидания, бирюзовые «В пути», янтарные «В работе», розовые гарантийные и голубые обычные даты. Усилен контраст в светлых и тёмных темах.'] },
  { v: '15.7', d: '07.11.2026', items: ['Тестовый интерфейс: меню тем и настройки в цветах палитры, заметный фокус клавиатуры и удобное меню на небольшом экране.', 'Бот при первом запуске этой версии и после переноса настроек выключен. Включите его вручную кнопкой «Бот» или в настройках.'] },
  { v: '15.6', d: '03.11.2026', items: [
    'Аналитика, ЗП, реклама и рейтинг теперь в цветах выбранной темы: шапка, заголовки, цифры, графики и кольцо больше не остаются старыми зелёными.',
  ] },
  { v: '15.5', d: '03.11.2026', items: [
    'В новых темах снова видно выделение текста мышью и строку под курсором (подсветка в цвет темы с полоской слева).',
  ] },
  { v: '15.4', d: '03.11.2026', items: [
    'Список заявок сам обновляется раз в полторы минуты. Не мешает работе: ждёт, пока вы печатаете, выбираете, отметили заявки или открыта раздача/аналитика; прокрутка сохраняется.',
    'У «Срочной» время остаётся красным и в новых темах; тип «Срочная» — красная таблетка.',
  ] },
  { v: '15.3', d: '03.11.2026', items: [
    'Убраны кружочки перед словами в таблетках статусов.',
  ] },
  { v: '15.2', d: '03.11.2026', items: [
    'Простые даты в колонке «Время заявки» тоже в таблетках — спокойного серо-голубого цвета.',
  ] },
  { v: '15.1', d: '03.11.2026', items: [
    'Таблетки статусов теперь во всю ширину ячейки, с закруглёнными углами.',
  ] },
  { v: '15.0', d: '03.11.2026', items: [
    'Все цветные пункты в списке заявок теперь «таблетки» — и те, что CRM перекрашивает уже после загрузки (например, просроченное время), и тип «Впервые».',
    'Текст в таблетках больше не обрезается и не наезжает на соседние колонки: если колонка узкая, дата и время переносятся на две строки.',
  ] },
  { v: '14.9', d: '03.11.2026', items: [
    'Статусы заявок теперь аккуратные «таблетки» с цветной точкой — в светлых и тёмных темах (в «Обычной» — как раньше).',
    'Светлые темы обновлены: Light Breeze, Sky White, Rose Dream, Lavender Cloud, а также Sage Light и Sunny Glow.',
  ] },
  { v: '14.8', d: '03.11.2026', items: [
    'В тёмных темах статусы заявок больше не горят яркими заливками: спокойный цветной фон и светлый цветной текст. Ожидает — зелёный, В пути — бирюзовый, В работе — янтарный, Гарантия — красно-розовый, Готов — синий, Повтор — бронзовый, Выдан — серо-синий.',
  ] },
  { v: '14.7', d: '03.11.2026', items: [
    'В меню темы (кнопка ☀/☾) добавлены светлые палитры: Sky Breeze, Sage Light, Rose Dream, Sunny Glow, Lavender Sky. «Обычная» — прежний вид без изменений.',
  ] },
  { v: '14.6', d: '03.11.2026', items: [
    'Выбор темы: нажмите кнопку ☀/☾ рядом с «?» — откроется меню. Светлая, «Ночной Telegram» и 5 новых тёмных: Midnight, Forest Night, Obsidian, Emerald Shadow, Purple Eclipse. Тема сразу меняется во всех вкладках и окнах.',
  ] },
  { v: '14.5', d: '03.11.2026', items: [
    '«⟳ Обновить» теперь работает: если вышла новая версия, появится ссылка «⬇ Установить» — нажмите её, затем в окне Firefox «Продолжить установку» и «Добавить». Настройки сохранятся.',
    'Когда выходит новая версия, на кнопке «?» загорается красная точка.',
  ] },
  { v: '14.4', d: '03.11.2026', items: [
    'Новая тёмная тема — в стиле ночного Telegram: тёмно-синий фон, светлый текст, зелёные кнопки. Цветные статусы заявок остаются цветными, текст в них читается.',
  ] },
  { v: '14.3', d: '03.11.2026', items: [
    '«⟳ Обновить» ставит новую версию через Firefox: появится окно — нажмите «Продолжить установку» и «Добавить». Вкладка закроется сама.',
    'При запуске Firefox DIR HELPER сам проверяет обновления и, если вышла новая версия, сразу предлагает обновиться.',
  ] },
  { v: '14.2', d: '03.11.2026', items: [
    'Тёмная тема для CRM и DIR HELPER: кнопка рядом с «?» (☀ — сейчас светлая, ☾ — тёмная). Включается сразу во всех вкладках и окнах, фото в заявках остаются в обычных цветах.',
  ] },
  { v: '14.1', d: '03.11.2026', items: [
    'Кнопка «⟳ Обновить» в «?» работает: если вышла новая версия, откроется её установка — нажмите «Разрешить» и «Добавить». Настройки сохраняются.',
  ] },
  { v: '14.0', d: '03.11.2026', items: [
    'Из шапки окна DIR HELPER убрана кнопка ⟳. Обновиться: «?» → «⟳ Обновить».',
  ] },
  { v: '13.9', d: '03.11.2026', items: [
    'Исправлено: кнопки «⟳ Обновить» и ⟳ писали «Не удалось проверить» — теперь проверяют и ставят обновление.',
  ] },
  { v: '13.8', d: '02.11.2026', items: [
    'Когда выходит новая версия DIR HELPER, бот присылает «🆕 Доступно обновление» — обновиться можно через «?» → «⟳ Обновить».',
  ] },
  { v: '13.7', d: '02.11.2026', items: [
    'Кнопка «Выдача» в шапке переименована в «Раздача» — открывает панель раздачи и проведения заявок, как и раньше.',
  ] },
  { v: '13.6', d: '02.11.2026', items: [
    'В «Что нового» кнопка «⟳ Обновить» — проверяет и сразу ставит новую версию DIR HELPER.',
  ] },
  { v: '13.5', d: '02.11.2026', items: [
    'Кнопка «?» справа в шапке — здесь кратко описано, что появилось в новых версиях. Красная точка на ней — есть непрочитанные новости.',
  ] },
  { v: '13.4', d: '02.11.2026', items: [
    'Значок DIR HELPER на любом сайте открывает CRM в окне справа, страница остаётся слева. Закрыть — ✕ или ещё раз на значок.',
    'Бот: кнопка «⏯ Бот вкл/выкл» — выключить и включить бота может только @tveruga.',
    'Бот после включения не выполняет старые команды и не рассылает накопившееся.',
    'Настройки бота (тексты, время, кнопки в ⚙️) меняет только @tveruga.',
  ] },
  { v: '13.3', d: '02.11.2026', items: [
    'Бот работает на любом включённом компьютере: если главный выключили, через несколько минут бота подхватывает другой.',
    'Сумма к сдаче по проведённой заявке уходит мастеру один раз — по старым заказам повторов больше нет.',
  ] },
  { v: '13.2', d: '02.11.2026', items: [
    'Боковая панель: кнопки меню начинаются слева, лишний логотип убран.',
  ] },
  { v: '13.1', d: '27.10.2026', items: [
    'Уведомление о неразданной заявке — за 30 минут до времени заказа.',
  ] },
  { v: '13.0', d: '27.10.2026', items: [
    'Аналитика и Реклама: сравнение с прошлой неделей.',
  ] },
  { v: '12.8', d: '26.10.2026', items: [
    'Служебные сообщения бота удаляются сами, чтобы не засорять чат.',
    'Шапка DIR HELPER больше не наезжает на страницу CRM.',
  ] },
  { v: '12.6', d: '26.10.2026', items: [
    'Кнопка «Бот» в шапке — включить/выключить бота на этом компьютере.',
  ] },
  { v: '12.1', d: '25.10.2026', items: [
    'Кнопка ⟳ — проверить обновление и сразу установить.',
  ] },
];

// окно «Что нового»
function dhShowNews(doc) {
  doc = doc || document;
  if (doc.getElementById('dh-news')) return;
  if (!doc.getElementById('dh-news-css')) {
    const st = doc.createElement('style'); st.id = 'dh-news-css';
    st.textContent = `
#dh-news{position:fixed;inset:0;z-index:2147483646;background:rgba(15,35,26,.35);display:flex;align-items:flex-start;justify-content:flex-end;padding:56px 14px 14px;box-sizing:border-box;font:13px "Segoe UI",system-ui,sans-serif;color:#10231a;animation:dhNewsFade .18s ease}
#dh-news .dhn-card{background:#fff;border-radius:14px;box-shadow:0 18px 50px rgba(11,46,32,.3),0 0 0 1px #dbe8df;width:min(420px,100%);max-height:calc(100vh - 80px);display:flex;flex-direction:column;overflow:hidden;transform-origin:100% 0;animation:dhNewsPop .22s cubic-bezier(.2,.8,.25,1)}
#dh-news .dhn-head{display:flex;align-items:center;justify-content:space-between;padding:12px 12px 10px 16px;border-bottom:1px solid #e6efe9}
#dh-news .dhn-head b{font:700 15px "Segoe UI",sans-serif;color:#0f3d2b}
#dh-news .dhn-x{all:unset;cursor:pointer;width:28px;height:28px;border-radius:7px;display:grid;place-items:center;font-size:15px;color:#4f6b5c}
#dh-news .dhn-x:hover{background:#eaf5ee}
#dh-news .dhn-body{overflow:auto;padding:6px 16px 14px}
#dh-news .dhn-ver{margin-top:12px}
#dh-news .dhn-ver h4{margin:0 0 6px;font:700 13px "Segoe UI",sans-serif;color:#166534;display:flex;gap:8px;align-items:baseline}
#dh-news .dhn-ver h4 span{font-weight:400;color:#6b8577;font-size:12px}
#dh-news .dhn-ver h4 em{font-style:normal;font-size:10px;font-weight:700;background:#166534;color:#fff;border-radius:6px;padding:1px 6px}
#dh-news .dhn-foot{display:flex;align-items:center;gap:10px;padding:10px 16px;border-top:1px solid #e6efe9;background:#f7fbf8}
#dh-news .dhn-upd{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 14px;border-radius:8px;background:#166534;color:#fff;font:600 13px "Segoe UI",sans-serif;white-space:nowrap}
#dh-news .dhn-upd:hover{background:#14532d}
#dh-news .dhn-upd[disabled]{opacity:.6;cursor:default}
#dh-news .dhn-msg{font-size:12px;color:#4f6b5c;line-height:1.4}
#dh-news .dhn-msg a{color:#166534;cursor:pointer;text-decoration:underline}
#dh-news ul{margin:0;padding-left:18px}
#dh-news li{margin:3px 0;line-height:1.45}
@keyframes dhNewsFade{from{opacity:0}}
@keyframes dhNewsPop{from{opacity:0;transform:scale(.92)}}`;
    (doc.head || doc.documentElement).appendChild(st);
  }
  let cur = ''; try { cur = browser.runtime.getManifest().version; } catch (e) {}
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const w = doc.createElement('div'); w.id = 'dh-news';
  w.innerHTML = `<div class="dhn-card" role="dialog" aria-label="Что нового"><div class="dhn-head"><b>Что нового в DIR HELPER</b><button class="dhn-x" title="Закрыть" aria-label="Закрыть">✕</button></div><div class="dhn-body">` +
    DH_CHANGELOG.map((r) => `<div class="dhn-ver"><h4>Версия ${esc(r.v)} <span>${esc(r.d)}</span>${r.v === cur ? '<em>у вас</em>' : ''}</h4><ul>${r.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('') + '</div>' +
    `<div class="dhn-foot"><button class="dhn-upd" title="Проверить и установить новую версию">⟳ Обновить</button><span class="dhn-msg">Сейчас у вас версия ${esc(cur)}</span></div></div>`;
  // «Обновить»: то же, что about:addons → ⚙ → «Проверить наличие обновлений» (саму about:addons дополнениям открывать Firefox не даёт)
  const ub = w.querySelector('.dhn-upd'), um = w.querySelector('.dhn-msg');
  ub.onclick = async () => {
    ub.disabled = true; um.textContent = 'Проверяю…';
    const r = await browser.runtime.sendMessage({ dhUpdate: true }).catch((e) => ({ status: 'error', text: e.message }));
    ub.disabled = false;
    um.textContent = (r && r.text) || 'Не удалось проверить';
    if (r && r.link) um.append(' · ', dhUpdLink(doc, r, () => { um.textContent = 'Firefox спросит про установку: «Продолжить установку» → «Добавить». Настройки сохранятся.'; }));
    if (!r || r.status === 'error') {
      const a = doc.createElement('a'); a.textContent = 'Обновить вручную';
      a.title = 'Скопирует адрес about:addons — вставьте его в адресную строку, затем ⚙ → «Проверить наличие обновлений»';
      a.onclick = async () => { try { await navigator.clipboard.writeText('about:addons'); } catch (e) {} um.textContent = 'Адрес about:addons скопирован: вставьте его в адресную строку (Ctrl+V, Enter), затем ⚙ → «Проверить наличие обновлений».'; };
      um.append(' · ', a);
    }
  };
  // уже известно, что вышла новая версия, — сразу показываем ссылку «Установить»
  try { browser.storage.local.get('dhUpdAvail').then((r) => { if (r.dhUpdAvail && r.dhUpdAvail !== cur) ub.onclick(); }).catch(() => {}); } catch (e) {}
  const close = () => { w.remove(); doc.removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('.dhn-x')) close(); });
  doc.addEventListener('keydown', onKey, true);
  (doc.body || doc.documentElement).appendChild(w);
  try { browser.storage.local.set({ dhNewsSeen: DH_CHANGELOG[0].v }); } catch (e) {}
}
// ссылка «⬇ Установить X» на подписанный .xpi. Firefox ставит дополнение, только если переход начат кликом
// человека — поэтому ставим не сами (tabs.create), а этой ссылкой. r — ответ dhUpdate: { next, link }.
function dhUpdLink(doc, r, onGo) {
  const a = doc.createElement('a');
  a.href = r.link; a.target = '_blank'; a.rel = 'noopener'; a.className = 'dh-upd-go';
  a.textContent = `⬇ Установить ${r.next}`;
  a.title = 'Firefox спросит про установку — нажмите «Продолжить установку» и «Добавить». Настройки и токен сохранятся.';
  a.style.cssText = 'font-weight:600;cursor:pointer;text-decoration:underline';
  a.addEventListener('click', (e) => { e.stopPropagation(); if (onGo) setTimeout(onGo, 0); });
  return a;
}
// всплывашка внизу справа; если вышла новая версия — со ссылкой «Установить» (живёт дольше, чтобы успеть нажать)
function dhUpdToast(doc, r) {
  const t = doc.createElement('div'); t.className = 'dh-toast';
  t.textContent = (r && r.text) || 'Ошибка проверки';
  if (r && r.link) { t.append(' · ', dhUpdLink(doc, r, () => t.remove())); t.style.color = '#fff'; t.querySelector('a').style.color = '#8ff0b5'; }
  (doc.body || doc.documentElement).appendChild(t); setTimeout(() => t.remove(), r && r.link ? 20000 : 4500);
}
// красная точка на кнопке, пока последние новости не открывали или пока есть неустановленное обновление
function dhNewsDot(btn) {
  let seen = '', avail = '';
  const upd = () => {
    let cur = ''; try { cur = browser.runtime.getManifest().version; } catch (e) {}
    const hasUpd = !!avail && avail !== cur;
    btn.classList.toggle('dhb-new-unseen', seen !== DH_CHANGELOG[0].v || hasUpd);
    if (hasUpd) btn.title = `Вышла версия ${avail} — нажмите, затем «⟳ Обновить»`;
  };
  try {
    browser.storage.local.get(['dhNewsSeen', 'dhUpdAvail']).then((r) => { seen = r.dhNewsSeen; avail = r.dhUpdAvail || ''; upd(); }).catch(() => {});
    browser.storage.onChanged.addListener((ch) => {
      if (ch.dhNewsSeen) seen = ch.dhNewsSeen.newValue;
      if (ch.dhUpdAvail) avail = ch.dhUpdAvail.newValue || '';
      if (ch.dhNewsSeen || ch.dhUpdAvail) upd();
    });
  } catch (e) {}
}


// Список компьютеров: отдельное окно, не меняет состояние Telegram-бота.
function dhShowDevices(doc) {
  doc=doc||document;
  if(doc.getElementById('dh-pcs')) return;
  if(!doc.getElementById('dh-pcs-css')) {
    const st=doc.createElement('style'); st.id='dh-pcs-css';
    st.textContent='#dh-pcs{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:flex-start;justify-content:flex-end;padding:54px 14px 14px;background:rgba(0,0,0,.32);box-sizing:border-box;color:#10231a;font:13px "Segoe UI",system-ui,sans-serif}#dh-pcs .pc-box{width:min(440px,100%);max-height:calc(100vh - 70px);overflow:auto;border-radius:14px;padding:16px;background:#fff;box-sizing:border-box;box-shadow:0 16px 42px #0003}#dh-pcs .pc-head,#dh-pcs .pc-row{display:flex;align-items:center;gap:8px;justify-content:space-between}#dh-pcs .pc-head{font-size:16px;font-weight:700}#dh-pcs button{cursor:pointer;border:1px solid #ccdcd2;border-radius:8px;background:#f0f7f3;color:#166534;padding:7px 10px;font:600 12px "Segoe UI",sans-serif}#dh-pcs button:disabled{opacity:.5;cursor:default}#dh-pcs .pc-list{margin:10px 0}#dh-pcs .pc-item{padding:10px 0;border-bottom:1px solid #dce7df}#dh-pcs .pc-sub{font-size:11px;opacity:.75;margin-top:4px;line-height:1.38}#dh-pcs .pc-status{font-weight:600;font-size:11px;white-space:nowrap}#dh-pcs .pc-online{color:#15803d}#dh-pcs input{width:100%;box-sizing:border-box;padding:8px;border:1px solid #ccdcd2;border-radius:7px;margin:5px 0 9px;background:inherit;color:inherit;font:13px "Segoe UI",sans-serif}#dh-pcs .pc-actions{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}#dh-pcs .pc-msg{color:#a14c23;margin:8px 0;font-size:12px}#dh-pcs details{margin-top:12px}#dh-pcs summary{cursor:pointer;font-weight:600}html.dh-dark #dh-pcs{color:var(--dh-ink,#e4eee9)}html.dh-dark #dh-pcs .pc-box{background:var(--dh-bg1,#17212b)}html.dh-dark #dh-pcs button{color:var(--dh-ink,#d6eade);background:var(--dh-bg2,#243342);border-color:var(--dh-line,#394653)}html.dh-dark #dh-pcs .pc-item,html.dh-dark #dh-pcs input{border-color:var(--dh-line,#394653)}html.dh-dark #dh-pcs .pc-online{color:#70dca2}html.dh-dark #dh-pcs .pc-msg{color:#ffc4a0}';
    (doc.head||doc.documentElement).append(st);
  }
  const w=doc.createElement('div');w.id='dh-pcs';
  w.innerHTML='<div class="pc-box" role="dialog" aria-label="Компьютеры DIR HELPER"><div class="pc-head"><span>Компьютеры DIR HELPER</span><button class="pc-close" aria-label="Закрыть">✕</button></div><div class="pc-sub pc-summary">Загрузка…</div><div class="pc-list"></div><div class="pc-msg" role="status"></div><div class="pc-actions"><button class="pc-refresh">⟳ Обновить</button></div><details class="pc-settings"><summary>Настройки подключения</summary><label class="pc-sub">Название этого компьютера</label><input class="pc-name" maxlength="32" placeholder="Например, офис / дом"><label class="pc-sub">ID закрытого Telegram-канала или ссылка на сообщение</label><input class="pc-channel" placeholder="-100… или https://t.me/c/…"><div class="pc-sub">Создайте отдельный закрытый канал, добавьте общего бота администратором с правом публикации и редактирования, отправьте тестовое сообщение и скопируйте ссылку на него. Реестр создаётся один раз на первом ПК, остальные подключаются к тому же каналу. Не используйте группы мастеров. Передаются только код, заданное имя ПК, версия, состояние бота и время связи.</div><div class="pc-actions"><button class="pc-connect">Подключить</button><button class="pc-create">Создать реестр</button><button class="pc-rename">Сохранить имя</button><button class="pc-off">Отключить этот ПК</button></div></details></div>';
  const $=s=>w.querySelector(s), list=$('.pc-list'), msg=$('.pc-msg'), name=$('.pc-name'), ch=$('.pc-channel');
  let busy=false, initial=true;
  const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const state={off:'Бот выключен',on:'Бот включён · нет подтверждения',standby:'Бот ожидает',active:'Бот отвечает',paused:'Бот на паузе'};
  async function run(op,extra={}) {
    if (busy) return; busy=true;
    w.querySelectorAll('button:not(.pc-close)').forEach(b=>b.disabled=true);
    msg.textContent='Проверяю…';
    try {
      const r=await browser.runtime.sendMessage(Object.assign({dhPc:op},extra));
      if(!r) throw new Error('Нет ответа расширения');
      if(!r.self) throw new Error(r.err||'Нет данных');
      if(initial) {name.value=r.self.name.startsWith('ПК '+r.self.id)?'':r.self.name;ch.value=r.channel||'';$('.pc-settings').open=!r.configured;initial=false;}
      const now=Date.now(), pcs=(r.pcs||[]).filter(x=>x.id!==r.self.id).concat([r.self]).sort((a,b)=>Number(b.id===r.self.id)-Number(a.id===r.self.id)||b.last-a.last);
      // Устаревшие данные при ошибке сети не выдаём за актуальный онлайн.
      const online=x=>x.id===r.self.id || (r.ok && now-x.last<240000 && x.last<=now+300000);
      $('.pc-summary').textContent=r.configured?(r.ok?'На связи: '+pcs.filter(online).length+' из '+pcs.length:'Нет актуальных данных реестра · известны '+pcs.length+' ПК'):'Сейчас виден только этот компьютер. Подключите общий реестр.';
      list.innerHTML=pcs.map(x=>'<div class="pc-item"><div class="pc-row"><b>'+esc(x.name)+(x.id===r.self.id?' <small>· этот ПК</small>':'')+'</b><span class="pc-status '+(online(x)?'pc-online':'')+'">'+(online(x)?'● На связи':!r.ok?'○ Не проверено':'○ Нет связи')+'</span></div><div class="pc-sub">'+esc(x.id)+' · v'+esc(x.ver)+' · '+esc(state[x.bot]||'Бот: неизвестно')+'<br>Последний сигнал: '+esc(new Date(x.last).toLocaleString('ru-RU'))+'</div></div>').join('');
      msg.textContent=r.err|| (r.pending?'Одновременное обновление: запись будет повторно синхронизирована.':'');
      if(op==='disconnect'){ch.value='';$('.pc-settings').open=true;}
    }catch(e){msg.textContent=e.message;}
    finally{busy=false;w.querySelectorAll('button:not(.pc-close)').forEach(b=>b.disabled=false);}
  }
  $('.pc-refresh').onclick=()=>run('list');
  $('.pc-connect').onclick=()=>run('setup',{name:name.value,channel:ch.value});
  $('.pc-create').onclick=()=>{if(confirm('Создать служебный реестр в указанном отдельном закрытом канале? Делается только один раз.'))run('setup',{name:name.value,channel:ch.value,create:true});};
  $('.pc-rename').onclick=()=>run('name',{name:name.value});
  $('.pc-off').onclick=()=>{if(confirm('Прекратить отправку сигналов с этого ПК?'))run('disconnect');};
  const close=()=>{clearInterval(timer);doc.removeEventListener('keydown',key,true);w.remove();};
  const key=e=>{if(e.key==='Escape')close();};
  w.addEventListener('click',e=>{if(e.target===w||e.target.closest('.pc-close'))close();});
  doc.addEventListener('keydown',key,true);
  (doc.body||doc.documentElement).append(w);
  const timer=setInterval(()=>run('list'),75000);
  run('list');
}
