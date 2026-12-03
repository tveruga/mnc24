// ================= Telegram-бот DIR HELPER =================
// Хранит: tg = { token, owner, chats: { фамилия: { id, title } }, offset, opts: { notifyNew, toMaster, sumToMaster } }
const TG_ALIAS = { 'сергин': 'серегин', 'трохов': 'тархов', 'аресений': 'арсений' };
const tgNorm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
let TG = { token: '', owner: null, chats: {}, offset: 0, opts: { notifyNew: true, toMaster: true, sumToMaster: true } };
let tgPolling = false;
// несколько копий DIR HELPER на одном боте: работает одна «главная», остальные молчат
let tgOkSince = 0, tgLastConflict = 0;
const tgLeader = () => tgOkSince && Date.now() - tgOkSince > 120000;
// бот (приём команд, уведомления, напоминания) работает только на компьютере, где это включено в настройках
let TG_HERE = false;
const tgEnableReady = browser.storage.local.get(['tgHere', 'dhManualBot157']).then(async (r) => {
  if (!r.dhManualBot157) await browser.storage.local.set({ tgHere: false, dhManualBot157: true });
  else TG_HERE = r.tgHere === true;
}).catch(() => {});
browser.storage.onChanged.addListener((ch) => { if (ch.tgHere) TG_HERE = ch.tgHere.newValue === true; });
// бот можно включить на всех компьютерах: работает один (тот, что занял бота раньше), остальные ждут и раз в 2,5–4 мин
// проверяют, жив ли он; если работающий выключили — следующая проверка проходит, и бота подхватывает ждущий
const tgActive = () => TG_HERE && !TG_PAUSED && ((tgOkSince && Date.now() - tgOkSince > 30e3) || Date.now() - tgLastConflict > 5 * 60e3);
// при включении бота (запуск Firefox, бот подхвачен с другого компьютера, включена галочка) старые накопившиеся команды не выполняем
let tgFresh = true;

// ---- пауза бота: «⏯ Бот вкл/выкл» (менять может только @tveruga) ----
// общая для всех компьютеров: хранится закреплённым сообщением бота в личном чате — его видят все копии DIR HELPER
let TG_PAUSED = false;
const PAUSE_MARK = '⏸ DIR HELPER выключен';
const tgBoss = (from) => !!(from && ((from.username && String(from.username).toLowerCase() === 'tveruga') || (TG.bossId && from.id === TG.bossId)));
const tgPauseChats = () => [...new Set([...tgUsers(), TG.bossId].filter(Boolean).map(Number))];
async function tgPauseFind() {
  const out = [];
  for (const u of tgPauseChats()) {
    try { const c = await tgApi('getChat', { chat_id: u }); const pm = c.pinned_message; if (pm && pm.from && pm.from.is_bot && String(pm.text || '').startsWith(PAUSE_MARK)) out.push({ chat: u, mid: pm.message_id }); } catch (e) {}
  }
  return out;
}
async function tgPauseLoad() { if (!TG.token) return; TG_PAUSED = (await tgPauseFind()).length > 0; }
async function tgBotToggle(from, chatId) {
  if (!tgBoss(from)) return tgSend(chatId, '⛔ Включать и выключать бота может только @tveruga');
  if (TG.bossId !== from.id) { TG.bossId = from.id; await tgSave(); }
  const pins = await tgPauseFind();
  if (!pins.length) {
    const m = await tgApi('sendMessage', { chat_id: from.id, text: PAUSE_MARK + '\nНичего не отправляет сам (сдача, утро, сводки, напоминания), команды и кнопки не выполняет.\nВключить: «⏯ Бот вкл/выкл» или /бот', reply_markup: MENU }).catch(() => null);
    if (!m) return;
    await tgApi('pinChatMessage', { chat_id: from.id, message_id: m.message_id, disable_notification: true }).catch(() => {});
    TG_PAUSED = true;
    tgUsers().filter((u) => Number(u) !== from.id).forEach((u) => tgSend(u, '⏸ @tveruga выключил бота'));
  } else {
    for (const p of pins) { await tgApi('unpinChatMessage', { chat_id: p.chat, message_id: p.mid }).catch(() => {}); await tgApi('deleteMessage', { chat_id: p.chat, message_id: p.mid }).catch(() => {}); }
    TG_PAUSED = false; tgFresh = true; // накопившееся за время паузы не выполняем
    await tgSend(from.id, '▶️ DIR HELPER включён', MENU);
    tgUsers().filter((u) => Number(u) !== from.id).forEach((u) => tgSend(u, '▶️ @tveruga включил бота'));
  }
}
const isBotToggle = (t) => /^\s*⏯|^\/(бот|bot)(@\w+)?\s*$/i.test(t || '');

// бот и владелец, указанные при сборке (можно поменять в настройках ⚙)
const TG_DEFAULT = { token: '' /* токен хранится только в настройках Firefox */, owner: 7191750835, users: [7191750835, 7892790601] };
async function tgLoad() {
  const r = await browser.storage.local.get('tg');
  if (r.tg && r.tg.chats && !r.tg.groups) { r.tg.groups = {}; Object.values(r.tg.chats).forEach((c) => { r.tg.groups[c.id] = { title: c.title, person: c.title.replace(/^мнч\s+/i, '') }; }); }
  const saved = r.tg || {};
  if (!saved.token) saved.token = TG_DEFAULT.token;
  if (!saved.owner) saved.owner = TG_DEFAULT.owner;
  saved.users = [...new Set([...(saved.users || []), ...TG_DEFAULT.users, saved.owner].filter(Boolean).map(Number))];
  const off = Math.max(TG.offset || 0, saved.offset || 0); TG = Object.assign(TG, saved); TG.offset = off; TG.opts = Object.assign({ notifyNew: true, toMaster: true, sumToMaster: true }, TG.opts || {}); return TG; }
const tgSave = () => browser.storage.local.set({ tg: TG });
async function tgApi(method, params) {
  if (!TG.token) throw new Error('нет токена бота');
  const r = await fetch(`https://api.telegram.org/bot${TG.token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params || {}) });
  const j = await r.json();
  if (!j.ok && j.error_code === 409) { const e = new Error('бот одновременно запущен в другом Firefox (другой компьютер или вторая копия расширения) — оставьте DIR HELPER только в одном месте'); e.conflict = true; throw e; }
  if (!j.ok) { const e = new Error(j.description || 'ошибка Telegram'); e.code = j.error_code; e.params = j.parameters || {}; throw e; }
  if (!j.ok) throw new Error(j.error_code === 409 ? 'бот одновременно запущен в другом Firefox (другой компьютер или вторая копия расширения) — оставьте DIR HELPER только в одном месте' : (j.description || 'ошибка Telegram'));
  return j.result;
}
const MENU = { keyboard: [[{ text: '⏳ Ждут' }, { text: '📊 Сегодня' }, { text: '📅 Месяц' }], [{ text: '🔄 Статус' }, { text: '✅ Провести' }, { text: '💰 Сдача' }], [{ text: '👥 Группы' }, { text: '⚙️ Настройки' }, { text: '❓ Помощь' }], [{ text: '⏯ Бот вкл/выкл' }]], resize_keyboard: true, is_persistent: true };
const tgSend = (chat_id, text, markup) => tgApi('sendMessage', Object.assign({ chat_id, text: String(text).slice(0, 4000), disable_web_page_preview: true }, markup ? { reply_markup: markup } : {})).catch(() => null);
async function tgToGroup(chatId, text) {
  const send = (id) => tgApi('sendMessage', { chat_id: id, text: String(text).slice(0, 4000), disable_web_page_preview: true });
  try { await send(chatId); return { ok: true }; }
  catch (e) {
    const nid = e.params && e.params.migrate_to_chat_id;
    if (nid) {                                   // группа стала супергруппой — новый номер
      TG.groups = TG.groups || {};
      if (TG.groups[chatId]) { TG.groups[nid] = TG.groups[chatId]; delete TG.groups[chatId]; await tgSave(); }
      try { await send(nid); return { ok: true }; } catch (e2) { return { ok: false, err: e2.message }; }
    }
    const why = /not enough rights|have no rights/i.test(e.message) ? 'у бота нет права писать в группе — сделайте его админом с правом «Отправка сообщений»'
      : /kicked|not a member|chat not found/i.test(e.message) ? 'бота нет в группе (удалён) — добавьте заново и напишите /start'
      : e.message;
    return { ok: false, err: why };
  }
}
const tgUsers = () => (TG.users && TG.users.length ? TG.users : [TG.owner]).filter(Boolean);
const tgOwner = (text, markup) => Promise.all(tgUsers().map((u) => tgSend(u, text, markup)));
let REPLY_TO = null; // кому отвечаем на команду
let REPLY_FROM = null; // кто прислал команду
const tgReply = (text, markup) => REPLY_TO ? tgSend(REPLY_TO, text, markup) : tgOwner(text, markup);

// чат мастера по фамилии (из названия группы «МНЧ Фамилия Имя …»)
// ---- группы мастеров ↔ мастера CRM ----
// TG.groups = { chatId: { title, person, empId, how: 'name'|'free'|'manual' } }
const GROUP_SKIP = /красноярск|электроярск|дисп|админ|групп|офис|team|команд|мастера|общ|чат/i;
const cyr = (t) => tgNorm(t).replace(/[^a-zа-я ]/g, ' ').replace(/\s+/g, ' ').trim();
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let p = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[n];
}
// насколько имя группы похоже на мастера CRM (0 — не похоже)
function nameScore(person, crmName) {
  const A = cyr(person).split(' ').filter(Boolean), B = cyr(crmName).split(' ').filter(Boolean);
  if (!A.length || !B.length) return 0;
  const near = (x, y) => { x = TG_ALIAS[x] || x; y = TG_ALIAS[y] || y; if (x === y) return 1; if (x.length >= 4 && y.length >= 4 && (x.startsWith(y.slice(0, 4)) || y.startsWith(x.slice(0, 4))) && lev(x, y) <= 3) return 0.85; return lev(x, y) <= (Math.min(x.length, y.length) > 5 ? 2 : 1) ? 0.8 : 0; };
  let best = 0;
  for (const a of A) for (const b of B) { const sc = near(a, b); if (sc && a.length >= 3) best = Math.max(best, sc + (B.indexOf(b) === 0 ? 0.3 : 0)); }
  if (!best) return 0;
  // второе слово (имя) совпало — ещё увереннее
  const rest = A.filter((x) => B.some((y) => near(x, y))).length;
  return best + (rest >= 2 ? 0.5 : 0);
}
// запоминаем Telegram-аккаунт мастера в его группе (кто пишет в группе, кроме директора и ботов)
const IGNORE_USERS = ['tveruga'];
// кто может вызывать /тест в группах мастеров
const tgTester = (from) => !!(from && (tgUsers().includes(from.id) || (from.username && String(from.username).toLowerCase() === 'tveruga')));
const tgIgnored = (from) => !!(from && from.username && IGNORE_USERS.includes(String(from.username).toLowerCase()));
function tgLearnMember(chat, from) {
  if (!chat || !from || from.is_bot || tgUsers().includes(from.id) || tgIgnored(from)) return;
  const g = TG.groups && TG.groups[chat.id];
  if (!g) return;
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ');
  const score = nameScore(g.person, name + ' ' + (from.username || ''));
  const cur = g.tgUser;
  // перезаписываем, только если новый человек похож на мастера по имени не хуже прежнего
  if (cur && cur.id !== from.id && (cur.score || 0) > score) return;
  if (cur && cur.id === from.id && cur.username === from.username && cur.name === name) return;
  g.tgUser = { id: from.id, username: from.username || '', name, score };
  tgSave(); tgPushGroups();
}
// тегнуть мастера в группе: «@ник, Пиши принял»
async function tgAskAccept(chatId, customTail, reqId) {
  const g = (TG.groups || {})[chatId] || {};
  if (g.tgUser && tgIgnored(g.tgUser)) { delete g.tgUser; tgSave(); }
  const u = g.tgUser;
  const tail = customTail || cfg().tAccept;
  const kb = reqId ? { reply_markup: { inline_keyboard: [[{ text: '✅ Принял', callback_data: 'ac:' + reqId }]] } } : {};
  try {
    if (u && u.username) return await tgApi('sendMessage', Object.assign({ chat_id: chatId, text: `@${u.username} ${tail}` }, kb));
    if (u && u.id) { const nm = u.name || g.person || 'Мастер'; return await tgApi('sendMessage', Object.assign({ chat_id: chatId, text: `${nm} ${tail}`, entities: [{ type: 'text_mention', offset: 0, length: nm.length, user: { id: u.id } }] }, kb)); }
    return await tgApi('sendMessage', Object.assign({ chat_id: chatId, text: tail }, kb));
  } catch (e) { return null; }
}
// ===== /тест в группе мастера: кнопки проверки реакций бота (CRM не меняется) =====
const TEST_KB = { inline_keyboard: [
  [{ text: '📨 Заявка мастеру', callback_data: 't:req' }, { text: '✅ Принял', callback_data: 't:acc' }],
  [{ text: '🔧 В работе', callback_data: 't:work' }, { text: '💵 Сдал 1000', callback_data: 't:paid' }],
  [{ text: '☀️ Утро', callback_data: 't:morn' }, { text: '⏰ Напоминание', callback_data: 't:rem' }],
  [{ text: '📊 /стат', callback_data: 't:stat' }, { text: '💰 /сдача', callback_data: 't:sd' }]] };
async function tgTestPanel(chat) {
  const g = (TG.groups || {})[chat.id];
  const who = g ? g.person + (g.tgUser ? ` · тег: ${g.tgUser.username ? '@' + g.tgUser.username : g.tgUser.name}` : ' · тег: не известен') : ((TG.common || {})[chat.id] ? 'общий чат' : 'группа не привязана');
  return tgSend(chat.id, `🧪 Проверка бота — ${who}\nКнопки показывают, что ответит бот. В CRM ничего не меняется.`, TEST_KB);
}
async function tgTestCb(q) {
  const chat = q.message.chat.id, a = q.data, g = (TG.groups || {})[chat] || {};
  tgApi('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
  const T = (t, kb) => tgSend(chat, '🧪 ' + t, kb);
  if (a === 't:req') { const id = (g.lastReq && g.lastReq.id) || '1000000'; const tag = g.tgUser ? (g.tgUser.username ? '@' + g.tgUser.username : g.tgUser.name) : 'мастер'; return T(`Так мастер получает заявку №${id} (текст из CRM), затем сообщение:\n«${tag} Пиши принял» (в тесте мастер не тегается)`, { inline_keyboard: [[{ text: '✅ Принял', callback_data: 'ta:acc' }]] }); }
  if (a === 't:acc' || a === 'ta:acc') return T(cfg().tWork);
  if (a === 't:work') {
    const rows = await listRows().catch(() => []);
    const mine = rows.filter((r) => /^в пути/i.test(r.st) && r.master && g.person && nameScore(g.person, r.master) >= 1);
    const last = g.lastReq && g.lastReq.id;
    const id = last && (!rows.find((r) => r.id === last) || /^в пути/i.test((rows.find((r) => r.id === last) || {}).st)) ? last : (mine.length === 1 ? mine[0].id : null);
    return T(id ? `На «В работе» бот поставил бы заявку №${id} и ответил: ✅ №${id} — статус «В работе»` : (mine.length > 1 ? `Несколько заявок «В пути» (${mine.map((r) => '№' + r.id).join(', ')}) — бот попросит номер` : 'Заявки «В пути» у этого мастера нет — бот попросит номер'));
  }
  if (a === 't:paid') return T('🕓 Сдача 1 000 р. — ждёт подтверждения директора\n(директору пришли бы кнопки «Подтвердить» / «Не сдал»)');
  if (a === 't:morn') return T(cfg().tMorning);
  if (a === 't:rem') return T(`Через 10 мин без «Принял»: «№… — Пиши принял» с кнопкой, через 20 мин — сообщение директору`);
  if (a === 't:stat') return (TG.common || {})[chat] ? tgDayStat({ id: chat }) : tgGroupStat(q.message.chat);
  if (a === 't:sd') return tgGroupSdacha(q.message.chat);
}
// мастер нажал «✅ Принял» под заявкой в своей группе
async function tgAcceptBtn(q) {
  const id = q.data.slice(3), chat = q.message.chat.id;
  const who = [q.from.first_name, q.from.last_name].filter(Boolean).join(' ') || q.from.username || 'мастер';
  const g = (TG.groups || {})[chat] || {};
  tgApi('answerCallbackQuery', { callback_query_id: q.id, text: '✅ Принято' }).catch(() => {});
  tgApi('editMessageText', { chat_id: chat, message_id: q.message.message_id, text: `✅ ${who} принял заявку №${id}` }).catch(() => {});
  await ctlAccepted(chat).catch(() => {});
  if (g.lastReq) { g.lastReq.acc = Date.now(); tgSave(); }
  tgSend(chat, cfg().tWork);
}
function tgLearnChat(chat, announce) {
  if (!chat || !chat.title || chat.type === 'private' || chat.type === 'channel') return;
  const person = chat.title.replace(/^\s*мнч[\s_\-:|.]*/i, '').trim();
  if ((TG.common || {})[chat.id]) { if (announce) tgSend(chat.id, 'ℹ️ Общий чат мастеров: /стат — статистика за день.'); return; }
  if (!person || GROUP_SKIP.test(person)) { if (announce) tgSend(chat.id, 'ℹ️ Общий чат мастеров: /стат — статистика за день.\n(Если это группа одного мастера — назовите её «МНЧ Фамилия Имя».)'); return; }
  TG.groups = TG.groups || {};
  const g = TG.groups[chat.id] || {};
  const isNew = !TG.groups[chat.id];
  if (g.title !== chat.title) { if (g.how !== 'manual') { delete g.empId; delete g.how; } }
  TG.groups[chat.id] = Object.assign(g, { title: chat.title, person });
  tgSave();
  tgRelink().then(async () => {
    if (!(announce || isNew)) return;
    const ms = await tgMasters();
    const gg = TG.groups[chat.id] || {};
    const crm = (ms.find((m) => String(m.id) === String(gg.empId)) || {}).name;
    tgSend(chat.id, `✅ DIR HELPER: группа привязана — ${person}` + (crm ? (gg.how === 'free' ? `\nВ CRM: свободный аккаунт «${crm}»` : `\nВ CRM: ${crm}`) : '\n(мастер CRM подберётся, когда в CRM откроют любую заявку)'));
  });
}
// ---- общая память групп для всех копий DIR HELPER: закреплённое служебное сообщение у владельца ----
const SYNC_MARK = '📌 DIR HELPER · группы мастеров (служебное, не удаляйте)';
let syncPulledAt = 0, syncPushT = null;
async function tgPullGroups(force) {
  if (!TG.owner || (!force && Date.now() - syncPulledAt < 60000)) return;
  syncPulledAt = Date.now();
  try {
    const ch = await tgApi('getChat', { chat_id: TG.owner });
    const pm = ch.pinned_message;
    if (!pm || !pm.text || !pm.text.startsWith(SYNC_MARK)) return;
    TG.syncMsg = pm.message_id;
    const data = JSON.parse(pm.text.slice(pm.text.indexOf('{')));
    TG.groups = TG.groups || {};
    Object.entries(data).forEach(([cid, v]) => {
      const g = TG.groups[cid] || {};
      if (!g.title) g.title = v.t; if (!g.person) g.person = v.p;
      if (v.e && (!g.empId || v.h === 'manual')) { g.empId = String(v.e); g.how = v.h || g.how || 'name'; }
      TG.groups[cid] = g;
    });
    await tgSave();
  } catch (e) {}
}
function tgPushGroups() {
  clearTimeout(syncPushT);
  syncPushT = setTimeout(async () => {
    if (!TG.owner) return;
    const data = {}; Object.entries(TG.groups || {}).forEach(([cid, g]) => { data[cid] = { t: g.title, p: g.person, e: g.empId || '', h: g.how || '' }; });
    const text = SYNC_MARK + '\n' + JSON.stringify(data);
    try {
      if (TG.syncMsg) { try { await tgApi('editMessageText', { chat_id: TG.owner, message_id: TG.syncMsg, text }); return; } catch (e) { if (/not modified/i.test(e.message)) return; } }
      const m = await tgApi('sendMessage', { chat_id: TG.owner, text, disable_notification: true });
      TG.syncMsg = m.message_id; await tgSave();
      await tgApi('pinChatMessage', { chat_id: TG.owner, message_id: m.message_id, disable_notification: true }).catch(() => {});
    } catch (e) {}
  }, 1500);
}
// автопривязка: похожее имя → этот мастер; нет в базе → свободный мастер без группы
async function tgRelink() {
  await tgPullGroups();
  const ms = await tgMasters(); if (!ms.length) return;
  TG.groups = TG.groups || {};
  const G = Object.entries(TG.groups);
  const taken = new Set(G.filter(([, g]) => g.empId && (g.how === 'manual' || g.how === 'name')).map(([, g]) => String(g.empId)));
  // 1) по имени
  const pairs = [];
  G.forEach(([cid, g]) => { if (g.how === 'manual' || g.how === 'name') return; ms.forEach((m) => { const sc = nameScore(g.person, m.name); if (sc >= 1) pairs.push([sc, cid, m]); }); });
  pairs.sort((a, b) => b[0] - a[0]).forEach(([, cid, m]) => { const g = TG.groups[cid]; if ((g.how === 'name') || taken.has(String(m.id))) return; g.empId = String(m.id); g.how = 'name'; taken.add(String(m.id)); });
  // 2) свободные мастера — тем, кого нет в базе
  G.forEach(([, g]) => { if (g.how === 'free' && g.empId && !taken.has(String(g.empId))) taken.add(String(g.empId)); });
  const free = ms.filter((m) => !taken.has(String(m.id)));
  G.forEach(([, g]) => { if (g.empId && g.how) return; const f = free.shift(); if (f) { g.empId = String(f.id); g.how = 'free'; taken.add(String(f.id)); } });
  await tgSave();
  tgPushGroups();
}
// группа, куда слать текст заявки: по ID мастера CRM (или по имени)
function tgMasterChat(name, empId) {
  const G = Object.entries(TG.groups || {});
  let hit = empId ? G.find(([, g]) => String(g.empId) === String(empId)) : null;
  if (!hit && name) { let best = null, bs = 0; G.forEach(([cid, g]) => { const sc = nameScore(g.person, name); if (sc > bs) { bs = sc; best = [cid, g]; } }); if (bs >= 1) hit = best; }
  return hit ? { id: Number(hit[0]), title: hit[1].title, person: hit[1].person } : null;
}

// ---- команды из личного чата директора ----
async function crmTab() {
  let tabs = await browser.tabs.query({ url: '*://*.mnc-lead-centre.ru/*' });
  let t = tabs.find((x) => !x.discarded) || tabs[0];
  if (!t) {
    t = await browser.tabs.create({ url: 'https://mnc-lead-centre.ru/admin/domain/customer-request/index', active: false });
    await new Promise((res) => { const h = (id, info) => { if (id === t.id && info.status === 'complete') { browser.tabs.onUpdated.removeListener(h); res(); } }; browser.tabs.onUpdated.addListener(h); setTimeout(res, 20000); });
    await new Promise((r) => setTimeout(r, 1500));
  }
  return t;
}
async function crmCall(msg, ms = 120000) {
  const t = await crmTab();
  const go = () => Promise.race([browser.tabs.sendMessage(t.id, msg), new Promise((_, rej) => setTimeout(() => rej(new Error('CRM не ответила за ' + Math.round(ms / 1000) + ' с')), ms))]);
  try {
    const r = await go();
    if (r === undefined) throw new Error('no-receiver');
    return r;
  } catch (e) {
    // вкладка CRM открыта со старой версией расширения — перезагружаем её и повторяем
    if (!/receiving end|no-receiver|could not establish/i.test(e.message)) throw e;
    await browser.tabs.reload(t.id);
    await new Promise((res) => { const h = (id, info) => { if (id === t.id && info.status === 'complete') { browser.tabs.onUpdated.removeListener(h); res(); } }; browser.tabs.onUpdated.addListener(h); setTimeout(res, 20000); });
    await new Promise((r) => setTimeout(r, 2000));
    const r = await go();
    if (r === undefined) throw new Error('вкладка CRM не отвечает — обновите её (F5)');
    return r;
  }
}
const LOCKED = /^(готов|отказ|отмен)/i;   // эти статусы менять нельзя
const ST_NAMES = { 0: 'Ожидает', 1: 'В пути', 2: 'В работе' };
const stBtn = (id, st) => ({ inline_keyboard: [[{ text: '⏳ Ожидает', callback_data: `c:${id}:0` }, { text: '🚕 В пути', callback_data: `c:${id}:1` }, { text: '🔧 В работе', callback_data: `c:${id}:2` }], [{ text: 'ℹ️ Инфо', callback_data: 'i:' + id }].concat(/^[^а-яё]*в\s*работе/i.test(String(st || '').replace(/[\u00a0\u200b-\u200f]/g, ' ')) ? [{ text: '✅ Провести заказ', callback_data: 'w:s:' + id }] : [])] });
const HELP = `DIR HELPER — кнопки внизу чата или команды:
/бот (⏯) — выключить / включить бота (только @tveruga)
/статус — сменить статус заявок на сегодня (Ожидает / В пути / В работе)
/статус 1087478 — сменить статус конкретной заявки
/группы — привязанные группы мастеров
/версия — какая версия отвечает
/стат — статистика мастера за месяц
/сдача — сколько каждый мастер должен сдать за сегодня
/настройки — тексты, время, напоминания
Поиск: просто напишите адрес, телефон, фамилию клиента или номер заявки
/провести — провести (закрыть) заявку: сумма, фото БСО, отзыв, ЗПЧ
/провести 1087208 — провести конкретную заявку

В группе мастера: /стат — его статистика, /сдача — его сдача за сегодня, «Сдал 3000» — сдача денег (вы подтверждаете)
/ждет — ожидающие заявки на сегодня
/сегодня — показатели за сегодня
/месяц — показатели за месяц`;

// заявка на сегодня? (по «Время заявки»: 23.10.26 10:00)
function isToday(time) {
  const t = String(time || '');
  const n = new Date();
  let m = t.match(/(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})/);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return +m[1] === n.getDate() && +m[2] === n.getMonth() + 1 && y === n.getFullYear(); }
  m = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return +m[3] === n.getDate() && +m[2] === n.getMonth() + 1 && +m[1] === n.getFullYear();
  return false;
}
const assignBtn = (id) => ({ inline_keyboard: [[{ text: '👷 Отдать мастеру', callback_data: 'a:' + id }, { text: 'ℹ️ Инфо', callback_data: 'i:' + id }]] });
async function tgMasters(force = false, requestId = '') {
  const r = await browser.storage.local.get(['masters', 'mastersAt', 'mastersSource']);
  let list = r.mastersSource === 'crm-live-v2' ? (r.masters || []) : [];
  if (force || !list.length || !r.mastersAt || Date.now() - r.mastersAt > 10 * 60e3) {
    list = []; // При ошибке не подставляем уволенных из старого кэша.
    const read = async url => {
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
      try { return await fetch(url, { credentials: 'include', cache: 'no-store', signal: controller.signal }); }
      finally { clearTimeout(timer); }
    };
    try {
      let id = /^\d+$/.test(String(requestId)) ? String(requestId) : '';
      if (!id) {
        const lr = await read('https://mnc-lead-centre.ru/admin/domain/customer-request/index');
        if (!lr.ok || /\/login/.test(lr.url)) return [];
        const ld = new DOMParser().parseFromString(await lr.text(), 'text/html');
        id = [...ld.querySelectorAll('table tbody td')].map(td => td.textContent.trim()).find(t => /^\d{5,}$/.test(t)) || '';
      }
      if (id) {
        const ur = await read('https://mnc-lead-centre.ru/admin/domain/customer-request/update?id=' + encodeURIComponent(id));
        if (!ur.ok || /\/login/.test(ur.url)) return [];
        const ud = new DOMParser().parseFromString(await ur.text(), 'text/html');
        const sel = ud.querySelector('[name="CustomerRequest[employee_id]"]');
        const got = sel ? [...sel.options].filter(o => o.value && o.value !== '0' && !o.disabled && !o.hidden && !o.closest('optgroup[disabled],optgroup[hidden]') && o.text.trim() && !/уволен|неактив/i.test(o.text)).map(o => ({ id: o.value, name: o.text.trim() })) : [];
        if (sel) { list = got; await browser.storage.local.set({ masters: got, mastersAt: Date.now(), mastersSource: 'crm-live-v2' }); }
      }
    } catch (e) {}
  }
  return list.map((m) => ({ id: m.id, name: String(m.name).replace(/\s*\(.*$/, '').trim() })).filter((m) => m.name);
}
// Список CRM доступен интерфейсу даже при выключенном или ненастроенном боте.
browser.runtime.onMessage.addListener(m => { if (m && m.dhMasters) return tgMasters(true, m.id).then(masters => ({ masters })); });
async function tgCommand(text) {
  const t = text.trim();
  if (/^\/(start|help|помощь)|^❓/i.test(t)) return tgTemp(REPLY_TO || TG.owner, HELP, MENU);
  if (/^\/(ждет|ждёт|ожидает)|^⏳/i.test(t)) {
    const all = await waitingRows();
    const rows = all.filter((r) => isToday(r.time));
    const other = all.length - rows.length;
    if (!rows.length) return tgReply('На сегодня ожидающих заявок нет ✓' + (other ? `\n(на другие дни ожидает: ${other})` : ''), MENU);
    await tgReply(`⏳ Ожидает сегодня: ${rows.length}` + (other ? ` · на другие дни: ${other}` : ''), MENU);
    for (const r of rows.slice(0, 15)) await tgReply(`№${r.id}${r.time ? ' · 🕒 ' + r.time : ''}${r.type ? ' · ' + r.type : ''}${r.addr ? '\n📍 ' + r.addr : ''}${r.client ? '\n👤 ' + r.client : ''}`, assignBtn(r.id));
    return;
  }
  let m;
  if ((m = t.match(/^(?:\/(?:статус|status)(?:@\w+)?|🔄\s*статус)(?:\s+(\d{5,}))?\s*$/i))) {
    if (m[1]) { const cur = await reqStatus(m[1]); return tgReply(`🔄 №${m[1]} · ${cur || '?'}\n\nКакой статус поставить? (Готов, Отказ и Отмена не меняются)`, stBtn(m[1], cur)); }
    const rows = (await listRows()).filter((r) => isToday(r.time) && !LOCKED.test(r.st));
    if (!rows.length) return tgReply('На сегодня нет заявок, которым можно сменить статус.\nДругой день: /статус 1087478', MENU);
    await tgReply(`🔄 Заявки на сегодня: ${rows.length}\nГотов, Отказ и Отмена не показаны — их менять нельзя.`, MENU);
    const show = rows.slice(0, 20);
    await Promise.all(show.filter((r) => !r.master).map(async (r) => { r.master = await reqMaster(r.id); }));
    for (const r of show) await tgReply(`№${r.id} · ${r.st || '—'}\n👷 ${r.master || 'мастер не назначен'}${r.time ? '\n🕒 ' + r.time : ''}${r.addr ? '\n📍 ' + r.addr : ''}`, stBtn(r.id, r.st));
    return;
  }
  if ((m = t.match(/^(?:\/(?:провести|закрыть|close)(?:@\w+)?|✅\s*провести)(?:\s+(\d{5,}))?\s*$/i))) {
    if (m[1]) return wizStartChecked(REPLY_TO || TG.owner, m[1]);
    const rows = (await todayRows()).filter((r) => /^в работе/i.test(r.st));
    if (!rows.length) return tgReply('Нет сегодняшних заявок «В работе».\nДругая заявка: /провести 1087208', MENU);
    await tgReply(`✅ Какую заявку провести? (${rows.length})`, MENU);
    for (const r of rows.slice(0, 20)) await tgReply(`№${r.id} · ${r.st}${r.master ? '\n👷 ' + r.master : ''}${r.addr ? '\n📍 ' + r.addr : ''}`, { inline_keyboard: [[{ text: '✅ Провести заказ', callback_data: 'w:s:' + r.id }, { text: 'ℹ️ Инфо', callback_data: 'i:' + r.id }]] });
    return;
  }
  if (/^\/(сдача|sdacha)(@\w+)?(\s|$)|^💰/i.test(t)) {
    tgTemp(REPLY_TO || TG.owner, '⏳ Считаю сдачу за сегодня…');
    return tgReply(await ctlCashReport(), MENU);
  }
  if (/^\/(стат|stat)(\s|$)/i.test(t)) {
    await tgRelink();
    const people = Object.values(TG.groups || {}).filter((g) => g.empId).sort((x, y) => x.person.localeCompare(y.person, 'ru'));
    const list = people.length ? people.map((g) => ({ id: g.empId, name: g.person })) : (await tgMasters());
    if (!list.length) return tgReply('Список мастеров пуст', MENU);
    const rows = []; for (let i = 0; i < list.length; i += 2) rows.push(list.slice(i, i + 2).map((x) => ({ text: x.name.split(' ').slice(0, 2).join(' '), callback_data: 'st:' + x.id })));
    return tgReply('📊 Чью статистику за месяц показать?', { inline_keyboard: rows });
  }
  if (/^\/(код|code)(@\w+)?\s*$/i.test(t)) {
    const code = 'DH1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ token: TG.token, owner: TG.owner, users: TG.users, opts: TG.opts, cfg: TG.cfg }))));
    const to = REPLY_TO || TG.owner;
    await tgReply('🔑 Код настроек для другого компьютера. Там: about:addons → DIR HELPER → Настройки → «Перенос на другой компьютер» → вставить → «Применить».\nКод содержит токен бота — никому не пересылайте. Это сообщение удалится через 5 минут.');
    const m = await tgSend(to, code);
    if (m) setTimeout(() => tgApi('deleteMessage', { chat_id: to, message_id: m.message_id }).catch(() => {}), 5 * 60e3);
    return;
  }
  if (/^\/(версия|version)/i.test(t)) {
    let inst = (await browser.storage.local.get('dhInstance')).dhInstance;
    if (!inst) { inst = Math.random().toString(36).slice(2, 7).toUpperCase(); browser.storage.local.set({ dhInstance: inst }); }
    return tgTemp(REPLY_TO || TG.owner, `DIR HELPER ${browser.runtime.getManifest().version} · компьютер ${inst}\n(бот отвечает с этого компьютера)`, MENU);
  }
  if (/^\/(группы|groups)|^👥/i.test(t)) {
    await tgRelink();
    const ms = await tgMasters();
    const G = Object.values(TG.groups || {});
    if (!G.length) return tgReply('👥 Бот пока не знает ни одной группы мастера.\n\nЧто сделать:\n1) @BotFather → /mybots → бот → Bot Settings → Group Privacy → Turn off\n2) удалите бота из группы мастера и добавьте заново\n3) напишите в группе /start — бот ответит «✅ группа привязана»', MENU);
    const how = { name: '', free: ' · свободный аккаунт', manual: ' · вручную' };
    return tgReply('👥 Группы мастеров:\n\n' + G.map((g) => { const crm = (ms.find((m) => String(m.id) === String(g.empId)) || {}).name; return `• ${g.person} → ${crm ? crm + (how[g.how] || '') : 'нет мастера CRM'}\n   тег: ${g.tgUser ? (g.tgUser.username ? '@' + g.tgUser.username : g.tgUser.name) : '— (мастеру написать любое сообщение в группе)'}`; }).join('\n'), MENU);
  }
  if (/^\/(сегодня|месяц)|^📊|^📅/i.test(t)) {
    const month = /месяц|📅/i.test(t);
    tgTemp(REPLY_TO || TG.owner, '⏳ Собираю отчёт…');
    const r = await crmCall({ dhSummary: month ? 'month' : 'today' }).catch((e) => ({ err: e.message }));
    return tgReply(r && r.text ? r.text : '❌ ' + ((r && r.err) || 'нет данных'), MENU);
  }
  const cr = await cfgCommand(t); if (cr !== null) return cr;
  if (!/^\//.test(t)) return tgSearch(t);
  return tgReply('Не понял. Нажмите кнопку внизу или ❓ Помощь.', MENU);
}
// «ℹ️ Инфо»: текст заявки (как «Копировать информацию») во всплывающем окне
async function tgInfo(q) {
  const id = (q.data.match(/^i:(\d+)/) || [])[1];
  const r = await crmCall({ dhInfo: { id } }, 40000).catch((e) => ({ err: e.message }));
  const text = r && r.info ? r.info.trim() : '';
  if (!text) return tgApi('answerCallbackQuery', { callback_query_id: q.id, text: '❌ ' + ((r && r.err) || 'нет информации по заявке'), show_alert: true }).catch(() => {});
  // окно Telegram вмещает 200 символов — длинный текст дополнительно присылаем сообщением
  const short = text.length <= 200 ? text : text.slice(0, 196) + '…';
  await tgApi('answerCallbackQuery', { callback_query_id: q.id, text: short, show_alert: true }).catch(() => {});
  if (text.length > 200) tgApi('sendMessage', { chat_id: q.message.chat.id, text: `ℹ️ №${id}\n${text}`.slice(0, 4000), reply_to_message_id: q.message.message_id, allow_sending_without_reply: true, disable_web_page_preview: true }).catch(() => {});
}
// нажатия на кнопки под сообщениями
async function tgCallback(q) {
  // одно и то же нажатие никогда не выполняется дважды (даже после перезапуска Firefox)
  try {
    const st = (await browser.storage.local.get('tgCbDone')).tgCbDone || {};
    if (st[q.id]) return;
    st[q.id] = Date.now();
    Object.keys(st).forEach((k) => { if (Date.now() - st[k] > 2 * 864e5) delete st[k]; });
    await browser.storage.local.set({ tgCbDone: st });
  } catch (e) {}
  const chat = q.message.chat.id, mid = q.message.message_id, data = q.data || '';
  if (/^i:/.test(data)) return tgInfo(q);
  if (/^cf:/.test(data)) return cfgCallback(q);
  if (data === 'bot:t') { tgApi('answerCallbackQuery', { callback_query_id: q.id, text: tgBoss(q.from) ? '' : '⛔ Только @tveruga' }).catch(() => {}); if (tgBoss(q.from)) await tgBotToggle(q.from, q.message.chat.id); return; }
  if (/^p[dn]:/.test(data)) { tgApi('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {}); return ctlPaidCb(q, (text, kb) => tgApi('editMessageText', Object.assign({ chat_id: q.message.chat.id, message_id: q.message.message_id, text }, kb ? { reply_markup: kb } : {})).catch(() => {})); }
  if (/^w:s:\d+$/.test(data)) { tgApi('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {}); return wizStartChecked(q.message.chat.id, data.slice(4)); }
  if (/^w:/.test(data)) { tgApi('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {}); return wizCallback(q, (text, kb) => tgApi('editMessageText', Object.assign({ chat_id: q.message.chat.id, message_id: q.message.message_id, text }, kb ? { reply_markup: kb } : {})).catch(() => {})); }
  tgApi('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
  const edit = (text, kb) => tgApi('editMessageText', Object.assign({ chat_id: chat, message_id: mid, text }, kb ? { reply_markup: kb } : {})).catch(() => {});
  const base = q.message.text.split('\n\n👷')[0];
  let m;
  if ((m = data.match(/^a:(\d+)$/))) {
    await tgRelink();
    const ms = await tgMasters();
    const people = Object.values(TG.groups || {}).filter((g) => g.empId).map((g) => ({ id: g.empId, name: g.person })).sort((x, y) => x.name.localeCompare(y.name, 'ru'));
    const list = people.length ? people : ms;
    if (!list.length) return edit(base + '\n\n⚠️ Список мастеров ещё не загружен — откройте любую заявку в CRM');
    // загрузка: 🚕 в пути, 🔧 в работе; свободные — первыми
    let ld = null; if (cfg().onLoad) { await edit(base + '\n\n👷 Смотрю загрузку мастеров…'); ld = await masterLoad().catch(() => null); }
    const items = list.map((x) => { const l = ld ? ld(x.name) : null; const busy = l ? l.way + l.work : 0; return { x, l, busy }; });
    if (ld) items.sort((p, q2) => p.busy - q2.busy || p.x.name.localeCompare(q2.x.name, 'ru'));
    const lbl = ({ x, l }) => x.name.split(' ').slice(0, 2).join(' ') + (l ? (l.way || l.work ? ` · ${l.way ? '🚕' + l.way : ''}${l.work ? '🔧' + l.work : ''}` : ' · ✅') : '');
    const rows = []; for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2).map((it) => ({ text: lbl(it), callback_data: `m:${m[1]}:${it.x.id}` })));
    rows.push([{ text: '✕ Отмена', callback_data: 'x:' + m[1] }]);
    return edit(base + '\n\n👷 Кому отдать?' + (ld ? '\n✅ свободен · 🚕 в пути · 🔧 в работе' : ''), { inline_keyboard: rows });
  }
  if ((m = data.match(/^m:(\d+):(\d+)$/))) {
    const ms = await tgMasters(); const ch = tgMasterChat('', m[2]); const who = ch ? ch.person : ((ms.find((x) => x.id === m[2]) || {}).name || m[2]);
    return edit(base + `\n\n👷 ${who} — статус?`, { inline_keyboard: [[{ text: '⏳ Ожидает', callback_data: `s:${m[1]}:${m[2]}:0` }, { text: '🚕 В пути', callback_data: `s:${m[1]}:${m[2]}:1` }, { text: '🔧 В работе', callback_data: `s:${m[1]}:${m[2]}:2` }], [{ text: '← Назад', callback_data: 'a:' + m[1] }]] });
  }
  if ((m = data.match(/^s:(\d+):(\d+):(\d)$/))) {
    const st = ST_NAMES[m[3]] || 'В пути';
    if (tgBusy[m[1]] && Date.now() - tgBusy[m[1]] < 3 * 60e3) return; // уже отдаётся
    tgBusy[m[1]] = Date.now();
    const ms = await tgMasters(); const ch = tgMasterChat('', m[2]); const who = ch ? ch.person : ((ms.find((x) => x.id === m[2]) || {}).name || m[2]);
    await edit(base + `\n\n⏳ Отдаю: ${who}, ${st}…`);
    REPLY_TO = chat;
    const r = await crmCall({ dhAssign: { id: m[1], empId: m[2], st } }).catch((e) => ({ err: e.message }));
    delete tgBusy[m[1]];
    return edit(base + (r && r.err ? `\n\n❌ ${r.err}` : `\n\n✅ Отдано: ${who}, ${st}`), r && r.err ? assignBtn(m[1]) : stBtn(m[1], st));
  }
  if ((m = data.match(/^c:(\d+):(\d)$/))) {
    // сначала спрашиваем подтверждение — статус меняется только по явному «Да»
    const st = ST_NAMES[m[2]] || 'В пути';
    const head = q.message.text.split('\n\n')[0];
    return edit(head + `\n\n❓ Поставить заявке №${m[1]} статус «${st}»?`, { inline_keyboard: [[{ text: `✅ Да, «${st}»`, callback_data: `cc:${m[1]}:${m[2]}` }, { text: '✕ Нет', callback_data: `cn:${m[1]}` }]] });
  }
  if ((m = data.match(/^cn:(\d+)$/))) { const head = q.message.text.split('\n\n')[0]; const cur = (head.match(/·\s*([^\n]+)/) || [])[1] || ''; return edit(head, stBtn(m[1], cur)); }
  if ((m = data.match(/^cc:(\d+):(\d)$/))) {
    const st = ST_NAMES[m[2]] || 'В пути';
    const key = 'c' + m[1];
    if (tgBusy[key] && Date.now() - tgBusy[key] < 3 * 60e3) return;
    tgBusy[key] = Date.now();
    const who = [q.from.first_name, q.from.last_name].filter(Boolean).join(' ') || q.from.username || q.from.id;
    const head = q.message.text.split('\n\n')[0];
    await edit(head + `\n\n⏳ Ставлю «${st}»… (нажал: ${who})`);
    let r = await crmCall({ dhStatus: { id: m[1], st } }).catch((e) => ({ err: e.message }));
    // итоговая проверка по списку заявок CRM (независимо от расширения)
    const real = await reqStatus(m[1]);
    if ((!r || r.err) && real && stKey(real) === stKey(st)) r = { ok: true, cur: '', master: '' };
    if (r && !r.err && real && stKey(real) !== stKey(st)) r = { err: `CRM не сохранила: в списке заявок статус «${real}»` };
    delete tgBusy[key];
    if (!r || r.err) return edit(head + `\n\n❌ ${(r && r.err) || 'нет ответа от CRM'}`, r && r.err && /менять нельзя/.test(r.err) ? null : stBtn(m[1], real));
    if (r.same) return edit(head + `\n\n✅ Уже «${r.cur}»`, stBtn(m[1], r.cur));
    const extra = (r.via ? '\n(через «Выберите мастера» → «Ожидает», мастер возвращён)' : '') + (r.blocking && r.blocking.length ? `\n⚠️ CRM просит закрыть заказ №${r.blocking.join(', №')}` : '');
    if (String(q.from.id) !== String(TG.owner)) tgOwner(`ℹ️ ${who} поменял статус №${m[1]} → «${st}»`);
    return edit(head + `\n\n✅ №${m[1]}: ${r.cur ? r.cur + ' → ' : ''}${st}${r.master ? ' · ' + r.master : ''} (нажал: ${who})${extra}`, stBtn(m[1], st));
  }
  if ((m = data.match(/^x:(\d+)$/))) return edit(base, assignBtn(m[1]));
  if ((m = data.match(/^st:(\d+)$/))) {
    const ms = await tgMasters(); const crm = (ms.find((x) => String(x.id) === m[1]) || {}).name || '';
    const g = Object.values(TG.groups || {}).find((x) => String(x.empId) === m[1]);
    await edit('⏳ Считаю статистику…');
    const r = await crmCall({ dhMasterStat: { empId: m[1], name: crm, person: g ? g.person : crm } }).catch((e) => ({ err: e.message }));
    return edit(r && r.text ? r.text : '❌ ' + ((r && r.err) || 'нет данных'));
  }
}

const tgSeen = new Set();
const tgBusy = {};   // заявки, которые сейчас отдаются
async function tgPoll() {
  if (tgPolling) return; tgPolling = true;
  while (true) {
    await tgLoad();
    if (!TG.token || !TG_HERE) { tgFresh = true; await new Promise((r) => setTimeout(r, 10000)); continue; }
    try {
      if (tgFresh) {
        // пропускаем всё, что накопилось, пока бот здесь не работал: берём номер последнего обновления и начинаем после него
        const last = await tgApi('getUpdates', { offset: -1, timeout: 0 });
        if (last.length) { TG.offset = last[last.length - 1].update_id + 1; await tgSave(); }
        tgFresh = false;
      }
      const ups = await tgApi('getUpdates', { offset: TG.offset || 0, timeout: 25, allowed_updates: ['message', 'my_chat_member', 'channel_post', 'callback_query'] });
      if (!tgOkSince) tgOkSince = Date.now();
      if (tgLeader()) tgMenuNotice().catch(() => {});
      // сразу запоминаем, что эти обновления получены — Telegram не пришлёт их повторно
      if (ups.length) { TG.offset = Math.max(TG.offset || 0, ups[ups.length - 1].update_id + 1); await tgSave(); }
      for (const u of ups) {
        if (tgSeen.has(u.update_id)) continue; tgSeen.add(u.update_id); if (tgSeen.size > 500) tgSeen.delete(tgSeen.values().next().value);
        if (TG_PAUSED) { // бот выключен: только @tveruga может включить, остальное молча пропускаем (в личке — короткий ответ)
          const q = u.callback_query, pm = u.message && u.message.chat && u.message.chat.type === 'private' ? u.message : null;
          if (q) { if (q.data === 'bot:t' && tgBoss(q.from)) { tgApi('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {}); await tgBotToggle(q.from, q.message.chat.id); } else tgApi('answerCallbackQuery', { callback_query_id: q.id, text: '⏸ Бот выключен' }).catch(() => {}); }
          else if (pm && isBotToggle(pm.text) && tgBoss(pm.from)) await tgBotToggle(pm.from, pm.chat.id);
          else if (pm && (tgUsers().includes(pm.from && pm.from.id) || tgBoss(pm.from))) tgSend(pm.chat.id, '⏸ Бот выключен.' + (tgBoss(pm.from) ? ' Включить: «⏯ Бот вкл/выкл»' : ' Включить может @tveruga'), MENU);
          continue;
        }
        if (u.callback_query && /^(t|ta):/.test(u.callback_query.data || '')) { if (tgTester(u.callback_query.from)) tgTestCb(u.callback_query).catch(() => {}); else tgApi('answerCallbackQuery', { callback_query_id: u.callback_query.id, text: '⛔ Только для директора' }).catch(() => {}); continue; }
        if (u.callback_query && /^ac:\d+$/.test(u.callback_query.data || '')) { if (!tgIgnored(u.callback_query.from)) tgAcceptBtn(u.callback_query).catch(() => {}); else tgApi('answerCallbackQuery', { callback_query_id: u.callback_query.id }).catch(() => {}); continue; }
        if (u.callback_query && /^(c|cc|cn|i|w|pd|pn):/.test(u.callback_query.data || '')) { if (tgUsers().includes(u.callback_query.from.id)) tgCallback(u.callback_query).catch(() => {}); continue; }
        if (u.callback_query) { if (tgUsers().includes(u.callback_query.from.id)) { REPLY_TO = u.callback_query.message.chat.id; await tgCallback(u.callback_query).catch(() => {}); REPLY_TO = null; } continue; }
        const msg = u.message || u.channel_post;
        if (u.my_chat_member) { const st = u.my_chat_member.new_chat_member && u.my_chat_member.new_chat_member.status; if (/left|kicked/.test(st || '')) { if (TG.groups) { delete TG.groups[u.my_chat_member.chat.id]; await tgSave(); tgPushGroups(); } } else tgLearnChat(u.my_chat_member.chat, true); }
        if (!msg) continue;
        if (msg.new_chat_title || msg.migrate_to_chat_id) { if (msg.migrate_to_chat_id && TG.groups && TG.groups[msg.chat.id]) { TG.groups[msg.migrate_to_chat_id] = TG.groups[msg.chat.id]; delete TG.groups[msg.chat.id]; await tgSave(); } }
        if (msg.chat && msg.chat.type !== 'private') {
          // @tveruga: обычные сообщения в группах мастеров игнорируем, команды (/…) выполняем
          if (/^\/(тест|test)(@\w+)?(\s|$)/i.test(msg.text || '')) { if (tgTester(msg.from)) tgTestPanel(msg.chat).catch(() => {}); continue; } // остальным — молчим
          if (tgIgnored(msg.from) && !/^\s*\//.test(msg.text || '')) continue;
          tgLearnMember(msg.chat, msg.from);
          if (msg.from && !msg.from.is_bot && TG.groups && TG.groups[msg.chat.id] && /^\s*сдал[аи]?\s+(\d[\d\s.,]*)/i.test(msg.text || '')) { const amt = sdNum((msg.text.match(/^\s*сдал[аи]?\s+(\d[\d\s.,]*)/i) || [])[1]); if (amt > 0) { ctlPaidMsg(msg, amt).catch(() => {}); continue; } }
          if (msg.from && !msg.from.is_bot && TG.groups && TG.groups[msg.chat.id] && /^\s*(принял|в\s*работе)/i.test(msg.text || '')) { tgGroupWork(msg).catch((e) => tgSend(msg.chat.id, '❌ ' + e.message)); continue; }
          // /общий — директор отмечает чат как общий (не группа мастера)
          if (/^\/(общий|common)(@\w+)?(\s|$)/i.test(msg.text || '') && tgUsers().includes(msg.from && msg.from.id)) { TG.common = TG.common || {}; TG.common[msg.chat.id] = msg.chat.title || true; if (TG.groups) delete TG.groups[msg.chat.id]; await tgSave(); tgPushGroups(); tgSend(msg.chat.id, '✅ Это общий чат мастеров. /стат — статистика за день.'); continue; }
          if ((TG.common || {})[msg.chat.id]) { if (/^\/(стат|stat)(@\w+)?(\s|$)/i.test(msg.text || '')) tgDayStat(msg.chat).catch((e) => tgSend(msg.chat.id, '❌ ' + e.message)); continue; }
          if (/^\/(сдача|sdacha)(@\w+)?(\s|$)/i.test(msg.text || '')) { tgGroupSdacha(msg.chat).catch((e) => tgSend(msg.chat.id, '❌ ' + e.message)); continue; }
          if (/^\/(стат|stat)(@\w+)?(\s|$)/i.test(msg.text || '')) { await tgGroupStat(msg.chat).catch((e) => tgSend(msg.chat.id, '❌ ' + e.message)); continue; }
          tgLearnChat(msg.chat, /^\/(start|привязать|bind)/i.test(msg.text || '')); continue;
        }
        if (!TG.owner && /^\/start/.test(msg.text || '')) { TG.owner = msg.chat.id; await tgSave(); await tgSend(TG.owner, '✅ DIR HELPER привязан к этому чату.\n\n' + HELP); continue; }
        if (isBotToggle(msg.text)) { await tgBotToggle(msg.from, msg.chat.id); continue; }
        if (!tgUsers().includes(msg.from && msg.from.id)) { await tgSend(msg.chat.id, '⛔ У вас нет доступа к этому боту.'); continue; }
        if (await wizMsg(msg).catch(() => false)) continue;
        REPLY_TO = msg.chat.id; REPLY_FROM = msg.from;
        if (msg.text) await tgCommand(msg.text).catch((e) => tgReply('❌ ' + e.message));
        REPLY_TO = null; REPLY_FROM = null;
      }
      await tgSave();
      browser.storage.local.set({ tgDiag: { ok: Date.now(), err: '' } });
    } catch (e) {
      if (e.conflict) {
        if (tgLeader()) { await new Promise((r) => setTimeout(r, 300)); continue; } // работает здесь давно — оставляем бота себе
        // бот занят другим компьютером — ждём; проверяем реже, чем за 2 мин, иначе мешали бы ему закрепиться
        tgOkSince = 0; tgLastConflict = Date.now(); tgFresh = true;
        browser.storage.local.set({ tgDiag: { ok: 0, err: 'бот работает на другом компьютере — этот ждёт и подхватит, если тот выключат', at: Date.now(), standby: true } });
        await new Promise((r) => setTimeout(r, 150e3 + Math.random() * 90e3));
        continue;
      }
      browser.storage.local.set({ tgDiag: { ok: 0, err: e.message, at: Date.now() } }); await new Promise((r) => setTimeout(r, 5000));
    }
  }
}


// ================= Проведение заявки через бота (пошагово) =================
const WIZ = {}; // chatId → { id, step, o, msg }
const WX = { text: '✕ Отмена', callback_data: 'w:x' };
const wizKb = (rows) => ({ inline_keyboard: rows.concat([[WX]]) });
const wizNum = (t) => String(t || '').replace(/[^\d]/g, '');
async function tgFileData(fileId) {
  const f = await tgApi('getFile', { file_id: fileId });
  const r = await fetch(`https://api.telegram.org/file/bot${TG.token}/${f.file_path}`);
  const b = await r.blob();
  const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
  const name = (f.file_path.split('/').pop() || 'photo.jpg');
  return { data, name: /\.(jpe?g|png|webp|heic)$/i.test(name) ? name : name + '.jpg', type: b.type && /^image\//.test(b.type) ? b.type : 'image/jpeg' };
}
const PH_STEP = { bso: ['bso_ph', '📄 Фото БСО'], revph: ['rev_ph', '⭐ Фото отзыва'], chk: ['chk_ph', '🧾 Фото чеков на ЗПЧ'] };
function wizAsk(chat) {
  const w = WIZ[chat]; if (!w) return;
  const h = `✅ Проведение №${w.id}\n\n`;
  const nxt = [[{ text: '➡️ Дальше', callback_data: 'w:n' }]];
  const ph = (k) => { const [key, title] = PH_STEP[k]; return tgSend(chat, h + `${title}: пришлите фото (можно несколько), затем «Дальше».\nДобавлено: ${w.o[key].length}`, wizKb(nxt)); };
  switch (w.step) {
    case 'sum': return tgSend(chat, h + '💳 Сколько оплатил клиент? Напишите число.', wizKb([]));
    case 'bso': return ph('bso');
    case 'bsohas': return tgSend(chat, h + '📄 БСО есть?', wizKb([[{ text: 'Есть', callback_data: 'w:b1' }, { text: 'Нет', callback_data: 'w:b0' }]]));
    case 'rev': return tgSend(chat, h + '⭐ Отзыв написан?', wizKb([[{ text: 'Да', callback_data: 'w:r1' }, { text: 'Нет', callback_data: 'w:r0' }, { text: 'Нет возможности', callback_data: 'w:r2' }]]));
    case 'revph': return ph('revph');
    case 'parts': return tgSend(chat, h + '🔩 Запчасти (ЗПЧ)?', wizKb([[{ text: 'Есть', callback_data: 'w:p1' }, { text: 'Нет', callback_data: 'w:p0' }]]));
    case 'pcost': return tgSend(chat, h + '🔩 Сумма ЗПЧ? Напишите число.', wizKb([]));
    case 'chk': return ph('chk');
    case 'confirm': {
      const o = w.o;
      const t = h + `Проверьте:\n💳 Оплачено клиентом: ${(+o.sum).toLocaleString('ru-RU')} р.\n📄 Фото БСО: ${o.bso_ph.length} · БСО: ${o.bsoHas}\n⭐ Отзыв: ${o.rev}${o.rev === 'Да' ? ` · фото: ${o.rev_ph.length}` : ''}\n🔩 ЗПЧ: ${o.parts}${o.parts === 'Есть' ? ` · ${(+o.pcost).toLocaleString('ru-RU')} р. · чеков: ${o.chk_ph.length}` : ''}`;
      return tgSend(chat, t, wizKb([[{ text: '✅ Провести', callback_data: 'w:go' }]]));
    }
  }
}
// провести можно только заявку в статусе «В работе»
async function wizStartChecked(chat, id) {
  const st = await reqStatus(id);
  if (!/^в работе/i.test(st)) return tgSend(chat, `⛔ №${id}: провести можно только заявку «В работе»` + (st ? ` (сейчас «${st}»)` : ' (не нашёл её в списке CRM)'));
  return wizStart(chat, id);
}
function wizStart(chat, id) {
  WIZ[chat] = { id: String(id), step: 'sum', o: { sum: '', bso_ph: [], rev_ph: [], chk_ph: [], bsoHas: 'Есть', rev: 'Нет', parts: 'Нет', pcost: '' } };
  return wizAsk(chat);
}
// текст или фото во время мастера проведения; true — сообщение обработано
async function wizMsg(msg) {
  const chat = msg.chat.id, w = WIZ[chat];
  if (!w) return false;
  const text = String(msg.text || '').trim();
  if (text && (/^\//.test(text) || /^(⏳|📊|📅|🔄|💰|👥|❓|✅ Провести)/.test(text))) { delete WIZ[chat]; return false; } // другая команда — выходим из мастера
  const photo = msg.photo && msg.photo.length ? msg.photo[msg.photo.length - 1].file_id : (msg.document && /^image\//.test(msg.document.mime_type || '') ? msg.document.file_id : null);
  if (photo) {
    const st = PH_STEP[w.step];
    if (!st) { tgSend(chat, 'Сейчас фото не нужно — ответьте на вопрос выше.'); return true; }
    try { w.o[st[0]].push(await tgFileData(photo)); } catch (e) { tgSend(chat, '❌ Не скачал фото: ' + e.message); return true; }
    // одно сообщение-счётчик вместо ответа на каждое фото
    const t = `📷 ${st[1]}: добавлено ${w.o[st[0]].length}`;
    if (w.cnt && w.cnt.step === w.step) tgApi('editMessageText', { chat_id: chat, message_id: w.cnt.mid, text: t, reply_markup: wizKb([[{ text: '➡️ Дальше', callback_data: 'w:n' }]]) }).catch(() => {});
    else { const m = await tgSend(chat, t, wizKb([[{ text: '➡️ Дальше', callback_data: 'w:n' }]])); if (m) w.cnt = { step: w.step, mid: m.message_id }; }
    return true;
  }
  if (w.step === 'sum' || w.step === 'pcost') {
    const n = wizNum(text);
    if (!n) { tgSend(chat, 'Нужно число, например 3500'); return true; }
    if (w.step === 'sum') { w.o.sum = n; w.step = 'bso'; } else { w.o.pcost = n; w.step = 'chk'; }
    wizAsk(chat); return true;
  }
  tgSend(chat, 'Ответьте кнопками под вопросом выше или пришлите фото.');
  return true;
}
async function wizCallback(q, edit) {
  const chat = q.message.chat.id, w = WIZ[chat], a = q.data.slice(2);
  if (a === 'x') { delete WIZ[chat]; return edit(q.message.text + '\n\n✕ Проведение отменено'); }
  if (!w) return edit(q.message.text + '\n\n(устарело — начните заново)');
  const done = (t) => edit(q.message.text + (t ? '\n\n→ ' + t : ''));
  if (a === 'n') {
    if (w.step === 'bso') { done('дальше'); w.step = 'bsohas'; }
    else if (w.step === 'revph') { if (!w.o.rev_ph.length) return tgSend(chat, 'Пришлите хотя бы одно фото отзыва.'); done('дальше'); w.step = 'parts'; }
    else if (w.step === 'chk') { done('дальше'); w.step = 'confirm'; }
    else return;
    w.cnt = null; return wizAsk(chat);
  }
  if (/^b[01]$/.test(a) && w.step === 'bsohas') { w.o.bsoHas = a === 'b1' ? 'Есть' : 'Нет'; done(w.o.bsoHas); w.step = 'rev'; return wizAsk(chat); }
  if (/^r[012]$/.test(a) && w.step === 'rev') { w.o.rev = { r1: 'Да', r0: 'Нет', r2: 'Нет возможности' }[a]; done(w.o.rev); w.step = w.o.rev === 'Да' ? 'revph' : 'parts'; return wizAsk(chat); }
  if (/^p[01]$/.test(a) && w.step === 'parts') { w.o.parts = a === 'p1' ? 'Есть' : 'Нет'; done(w.o.parts); w.step = w.o.parts === 'Есть' ? 'pcost' : 'confirm'; return wizAsk(chat); }
  if (a === 'go' && w.step === 'confirm') {
    delete WIZ[chat];
    await edit(q.message.text + '\n\n⏳ Провожу заявку… (до 1–2 минут)');
    const r = await crmCall({ dhClose: { id: w.id, o: w.o } }, 240000).catch((e) => ({ err: e.message }));
    if (!r || r.err) return tgSend(chat, `❌ №${w.id} не проведена: ${(r && r.err) || 'нет ответа CRM'}`, { inline_keyboard: [[{ text: '🔁 Заново', callback_data: 'w:s:' + w.id }]] });
    return tgSend(chat, `✅ №${w.id} проведена${r.master ? ' · ' + r.master : ''}\n\n${r.out || ''}`);
  }
}

// ---- события из расширения ----
// ВАЖНО: обработчик не async — иначе он отвечал бы пустым ответом на ЧУЖИЕ сообщения (⟳ «Обновить», активация и т.п.)
browser.runtime.onMessage.addListener((m) => { if (!m || !m.tg) return; return tgOnMsg(m); });
async function tgOnMsg(m) {
  await tgLoad();
  if (m.tg === 'dhRecordAssignment') return dhRecordAssignment(m);
  if (m.tg === 'dhTodayCounts') return dhTodayCounts(m.force === true);
  if (m.tg === 'dhTodayCountsReset') { dhTodayCountsCache = null; return { ok: true }; }
  if (TG_PAUSED && (m.tg === 'assigned' || m.tg === 'closed')) return { sent: false, paused: true }; // бот выключен @tveruga — мастерам из панели тоже не пишем
  if (m.tg === 'assigned') {
    // мастеру заявка уходит только при статусе «В пути»
    if (!/^в пути/i.test(String(m.st || '').trim())) {
      (REPLY_TO ? tgReply : tgOwner)(`✅ №${m.id} → ${m.name}, ${m.st}\n(статус «${m.st}» — мастеру не отправлено)`);
      return { sent: false, waiting: true };
    }
    // одна и та же заявка тому же мастеру — только один раз за 30 минут
    const key = m.id + ':' + m.empId;
    const sentA = (await browser.storage.local.get('tgAssignSent')).tgAssignSent || {};
    Object.keys(sentA).forEach((k) => { if (Date.now() - sentA[k] > 864e5) delete sentA[k]; });
    if (sentA[key] && Date.now() - sentA[key] < 30 * 60e3) return { sent: true, dup: true };
    sentA[key] = Date.now(); await browser.storage.local.set({ tgAssignSent: sentA });
    await tgRelink();
    let chat = tgMasterChat(m.name, m.empId);
    if (!chat) { await tgPullGroups(true); await tgRelink(); chat = tgMasterChat(m.name, m.empId); }
    let res = { ok: false, err: chat ? '' : 'группа мастера не найдена — напишите в его группе /start (см. «👥 Группы»)' };
    if (TG.opts.toMaster && chat && m.info) res = await tgToGroup(chat.id, m.info);
    if (res.ok) { const c2 = tgMasterChat(m.name, m.empId) || chat; if (TG.groups[c2.id]) { TG.groups[c2.id].lastReq = { id: String(m.id), t: Date.now() }; tgSave(); } await tgAskAccept(c2.id, null, String(m.id)); ctlAssigned(String(m.id), c2.id, (TG.groups[c2.id] || {}).person || m.name).catch(() => {}); }
    if (!res.ok) { delete sentA[key]; await browser.storage.local.set({ tgAssignSent: sentA }); }
    const who = chat ? chat.person + (tgNorm(chat.person).split(' ')[0] !== tgNorm(m.name).split(' ')[0] ? ` (в CRM: ${m.name})` : '') : m.name;
    (REPLY_TO ? tgReply : tgOwner)(`✅ №${m.id} → ${who}, ${m.st}` + (TG.opts.toMaster ? (res.ok ? `\n📨 заявка отправлена в «${chat.title}»` : `\n⚠️ не отправлено мастеру: ${res.err}`) : ''));
    return { sent: res.ok };
  }
  // сдачу шлёт только работающий бот (иначе с двух компьютеров уходило дважды); здесь — ждущий: бот на другом ПК увидит «Готов» и отправит сам
  if (m.tg === 'closed') { if (!tgActive()) return { sent: false, standby: true }; return tgSumToMaster(m.id, m.out, m.master, m.empId); }
  if (m.tg === 'relink') { await tgRelink(); return { ok: true }; }
  if (m.tg === 'setLink') { TG.groups = TG.groups || {}; const g = TG.groups[m.chatId]; if (g) { if (m.empId) { g.empId = String(m.empId); g.how = 'manual'; } else { delete g.empId; delete g.how; } await tgSave(); await tgRelink(); tgPushGroups(); } return { ok: true }; }
  if (m.tg === 'test') { try { const me = await tgApi('getMe'); return { ok: true, name: me.username }; } catch (e) { return { ok: false, err: e.message }; } }
}

// мастер в своей группе: «Принял» → подсказка; «В работе» → статус «В пути» → «В работе»
const tgWorkBusy = {};
async function tgGroupWork(msg) {
  const chatId = msg.chat.id, text = String(msg.text || '');
  const say = (t) => tgApi('sendMessage', { chat_id: chatId, text: t, reply_to_message_id: msg.message_id, allow_sending_without_reply: true }).catch(() => null);
  if (/^\s*принял/i.test(text)) { ctlAccepted(chatId).catch(() => {}); return say(cfg().tWork); }
  if (tgWorkBusy[chatId] && Date.now() - tgWorkBusy[chatId] < 2 * 60e3) return;
  tgWorkBusy[chatId] = Date.now();
  try {
    await tgRelink();
    const g = TG.groups[chatId] || {};
    const ms = await tgMasters();
    const crm = (ms.find((x) => String(x.id) === String(g.empId)) || {}).name || '';
    // какая заявка: номер в сообщении → последняя отправленная в группу → единственная «В пути» у этого мастера
    let id = (text.match(/\d{6,}/) || [])[0];
    const rows = await listRows();
    const mine = rows.filter((r) => /^в пути/i.test(r.st) && r.master && (nameScore(g.person, r.master) >= 1 || (crm && nameScore(crm, r.master) >= 1)));
    if (!id) {
      const last = g.lastReq && Date.now() - g.lastReq.t < 24 * 3600e3 ? g.lastReq.id : null;
      const lastRow = last && rows.find((r) => r.id === last);
      if (last && (!lastRow || /^в пути/i.test(lastRow.st))) id = last;
      else if (mine.length === 1) id = mine[0].id;
      else if (mine.length > 1) return say(`У тебя несколько заявок «В пути»: ${mine.map((r) => '№' + r.id).join(', ')}\nНапиши: В работе 1087208`);
      else return say('Не нашёл твою заявку в статусе «В пути». Напиши номер: В работе 1087208');
    }
    let r = await crmCall({ dhStatus: { id, st: 'В работе' } }).catch((e) => ({ err: e.message }));
    if (!r || r.err) { const real = await reqStatus(id); if (stKey(real) === 'в работе') r = { ok: true }; }
    if (!r || r.err) { tgOwner(`⚠️ ${g.person}: «В работе» по №${id} не поставлено — ${(r && r.err) || 'нет ответа CRM'}`); return say(`❌ Не получилось поставить «В работе» по №${id}. Директор в курсе.`); }
    if (r.same) { ctlWorking(String(id)).catch(() => {}); return say(`✅ №${id} уже «В работе»`); }
    ctlWorking(String(id)).catch(() => {});
    tgOwner(`🔧 №${id} → «В работе» (написал ${g.person})`);
    return say(`✅ №${id} — статус «В работе»`);
  } finally { delete tgWorkBusy[chatId]; }
}
// /стат в группе мастера — его статистика за месяц
// общий чат мастеров: /стат — статистика за день по всем мастерам (без заявок «Работа СД»)
async function tgDayStat(chat) {
  await tgTemp(chat.id, '⏳ Считаю статистику за день…');
  // оборот за сегодня (из «Отчёта по городу») — параллельно со списком заявок
  const turnP = crmCall({ dhDayTurn: true }, 90000).catch((e) => ({ err: e.message }));
  const rows = (await todayRows()).filter((r) => !/работа\s*сд/i.test(r.st) && r.master);
  const tr = await turnP;
  const rub = (v) => Math.round(v).toLocaleString('ru-RU') + ' ₽';
  const turnTxt = tr && !tr.err && (tr.total != null || (tr.masters || []).length)
    ? `\n\n💰 Оборот за день: ${tr.total != null ? rub(tr.total) : '—'}` + ((tr.masters || []).length ? '\n' + tr.masters.map((x, i) => `${['🥇', '🥈', '🥉'][i] || (i + 1) + '.'} ${x.name} — ${rub(x.turn)}`).join('\n') : '')
    : `\n\n💰 Оборот: нет данных${tr && tr.err ? ' (' + tr.err + ')' : ''}`;
  const d = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  if (!rows.length) return tgSend(chat.id, `📊 Статистика за ${d}\n\nЗаявок пока нет.` + turnTxt);
  const by = {};
  rows.forEach((r) => {
    const k = r.master.replace(/\s*\(.*$/, '').trim();
    const o = by[k] = by[k] || { all: 0, done: 0, work: 0, way: 0, wait: 0, ref: 0 };
    o.all++;
    if (/^готов/i.test(r.st)) o.done++; else if (/^в работе/i.test(r.st)) o.work++; else if (/^в пути/i.test(r.st)) o.way++; else if (/^ожидает/i.test(r.st)) o.wait++; else if (/^(отказ|отмен)/i.test(r.st)) o.ref++;
  });
  const names = Object.keys(by).sort((a, b) => by[b].done - by[a].done || by[b].all - by[a].all);
  const T = names.reduce((t, k) => { Object.keys(by[k]).forEach((x) => { t[x] = (t[x] || 0) + by[k][x]; }); return t; }, {});
  const medal = ['🥇', '🥈', '🥉'];
  const line = (k, i) => { const o = by[k]; const parts = [`✅ ${o.done}`]; if (o.work) parts.push(`🔧 ${o.work}`); if (o.way) parts.push(`🚕 ${o.way}`); if (o.wait) parts.push(`⏳ ${o.wait}`); if (o.ref) parts.push(`❌ ${o.ref}`); return `${medal[i] || (i + 1) + '.'} ${k} — ${o.all} заяв. · ${parts.join(' · ')}`; };
  return tgSend(chat.id, `📊 Статистика за ${d}\n\nВсего заявок: ${T.all} · проведено ✅ ${T.done} · в работе 🔧 ${T.work || 0} · в пути 🚕 ${T.way || 0}${T.ref ? ` · отказ ❌ ${T.ref}` : ''}\n\n` + names.map(line).join('\n') + '\n\n✅ проведено · 🔧 в работе · 🚕 в пути · ⏳ ожидает · ❌ отказ/отмена' + turnTxt);
}
async function tgGroupStat(chat) {
  TG.groups = TG.groups || {};
  if (!TG.groups[chat.id]) tgLearnChat(chat);
  await tgRelink();
  const g = TG.groups[chat.id];
  if (!g || !g.empId) return tgDayStat(chat); // не группа конкретного мастера — общий чат, статистика за день
  const ms = await tgMasters();
  const crm = (ms.find((m) => String(m.id) === String(g.empId)) || {}).name || '';
  await tgTemp(chat.id, '⏳ Считаю статистику за месяц…');
  const r = await crmCall({ dhMasterStat: { empId: g.empId, name: crm, person: g.person } }).catch((e) => ({ err: e.message }));
  return tgSend(chat.id, r && r.text ? r.text : '❌ ' + ((r && r.err) || 'нет данных'));
}
// «Проведенная сумма» и «Сумма к сдаче» из текста страницы (число ищем после подписи, через пробелы/переносы)
function tgSums(text) {
  const t = String(text || '').replace(/[\s\u00a0]+/g, ' ');
  const num = (re) => { const m = t.match(re); return m ? m[1].replace(/\s+/g, ' ').trim() : null; };
  const done = num(/Проведенная сумма по заявке:\s*(-?\d[\d ]*)/i);
  const give = num(/Сумма к сдаче:\s*(-?\d[\d ]*)/i);
  if (give == null) return null;
  return { done, give, text: (done != null ? `Проведенная сумма по заявке: ${done} р.\n` : '') + `Сумма к сдаче: ${give} р.` };
}
// проведённые заявки: по ним сдача больше не отправляется (номер заявки не меняется) — помним год
const SUM_KEEP = 365 * 864e5, SUM_MAX = 5000;
async function tgSumDone(id) { const s = (await browser.storage.local.get('tgSumSent')).tgSumSent || {}; return !!s[String(id)]; }
async function tgSumMark(ids) {
  const s = (await browser.storage.local.get('tgSumSent')).tgSumSent || {}, now = Date.now();
  [].concat(ids).forEach((id) => { if (!s[String(id)]) s[String(id)] = now; });
  Object.keys(s).forEach((k) => { if (now - s[k] > SUM_KEEP) delete s[k]; });
  const keys = Object.keys(s); if (keys.length > SUM_MAX) keys.sort((a, b) => s[a] - s[b]).slice(0, keys.length - SUM_MAX).forEach((k) => delete s[k]);
  await browser.storage.local.set({ tgSumSent: s });
}
// «Сумма к сдаче» → в группу мастера (один раз на заявку)
async function tgSumToMaster(id, out, master, empId) {
  await tgLoad();
  const sums = tgSums(out);
  if (!sums) return { sent: false, noSum: true };   // суммы ещё нет — не шлём пустое
  out = sums.text;
  if (await tgSumDone(id)) return { sent: true, dup: true };
  await tgSumMark(id);
  await tgRelink();
  let chat = master || empId ? tgMasterChat(master, empId) : null;
  if (!chat && (master || empId)) { await tgPullGroups(true); await tgRelink(); chat = tgMasterChat(master, empId); }
  const sumLine = `Сумма к сдаче: ${sums.give} р.`;
  let res = { ok: false, err: chat ? '' : `группа мастера «${master || empId || '?'}» не найдена` };
  if (TG.opts.sumToMaster && chat) res = await tgToGroup(chat.id, `💰 Заявка №${id} проведена\n${sumLine || out}`);
  tgOwner(`💰 №${id} проведена${chat ? ' · ' + chat.person : (master ? ' · ' + master : '')}\n${out}` + (TG.opts.sumToMaster ? (res.ok ? `\n📨 сумма к сдаче отправлена в «${chat.title}»` : `\n⚠️ мастеру не отправлено: ${res.err}`) : ''));
  return { sent: res.ok };
}
// заявка закрыта (в CRM руками или расширением) — прочитать сумму со страницы заявки
async function tgCheckClosed(id, masterHint) {
  try {
    const r = await fetch('https://mnc-lead-centre.ru/admin/domain/customer-request/update?id=' + id, { credentials: 'include', cache: 'no-store' });
    const d = new DOMParser().parseFromString(await r.text(), 'text/html');
    const sums = tgSums(d.body.textContent || '');
    if (!sums) return false;
    const es = d.querySelector('[name="CustomerRequest[employee_id]"]');
    const opt = es && es.querySelector('option[selected]');
    const master = opt ? opt.textContent.replace(/\s*\(.*$/, '').trim() : masterHint;
    const res = await tgSumToMaster(id, sums.text, master, es ? es.value : '');
    return !res.noSum;
  } catch (e) { return false; }
}
const stKey = (t) => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/ё/g, 'е').replace(/\s*\(.*\)\s*$/, '').trim();
// статус заявки, реально записанный в CRM
async function reqStatus(id) {
  // статус берём из списка заявок (в HTML самой заявки его заполняет скрипт)
  for (let p = 1; p <= 5; p++) {
    const rows = await listRows(p).catch(() => []);
    if (!rows.length) break;
    const r = rows.find((x) => x.id === String(id));
    if (r) return r.st;
  }
  return '';
}

// Учёт выдачи: отдельно подтверждённые назначения через DIR HELPER и оценка по списку CRM.
// Точной истории всех назначений в обычном списке CRM нет. Отчёт по городу здесь не загружаем.
const dhDayKey = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const dhCountName = (s) => String(s || '').replace(/\s*\([^)]*\)/g, '').replace(/^мнч\s+/i, '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/ё/g, 'е');
function dhDateIsToday(s) {
  s = String(s || '').trim(); const d = new Date(); let m;
  // Сначала ISO: иначе общее выражение DD-MM-YY ошибочно находит подстроку «26-11-15» в «2026-11-15».
  if ((m = s.match(/(?:^|[^\d])(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/)))
    return +m[1] === d.getFullYear() && +m[2] === d.getMonth() + 1 && +m[3] === d.getDate();
  if ((m = s.match(/(?:^|[^\d])(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})(?!\d)/))) {
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    return +m[1] === d.getDate() && +m[2] === d.getMonth() + 1 && y === d.getFullYear();
  }
  return false;
}
let dhTodayCountsCache = null, dhTodayCountsTask = null, dhRecordChain = Promise.resolve();
// Записываем выдачу ПОСЛЕ подтверждения сохранения CRM, а не по нажатию на кнопку.
function dhRecordAssignment(m) {
  dhRecordChain = dhRecordChain.catch(() => {}).then(async () => {
    const id = String(m.id || ''), empId = String(m.empId || ''), name = dhCountName(m.name);
    if (!/^\d+$/.test(id) || !empId || !name) return { ok: false, err: 'Некорректные данные назначения' };
    const day = dhDayKey();
    const r = await browser.storage.local.get('dhDailyAssignments');
    const log = r.dhDailyAssignments || {};
    log[day] = log[day] || {};
    log[day][id + ':' + empId] = { id, empId, name, at: Date.now() };
    for (const k of Object.keys(log)) if (k !== day && (Date.now() - new Date(k).getTime() > 7 * 864e5 || !/^\d{4}-\d{2}-\d{2}$/.test(k))) delete log[k];
    await browser.storage.local.set({ dhDailyAssignments: log });
    dhTodayCountsCache = null;
    return { ok: true };
  });
  return dhRecordChain;
}
// В списке CRM «П» — признак партнёрской заявки, а не служебный чекбокс DIR HELPER.
// Неизвестная разметка остаётся «не определено» вместо ложной классификации.
function dhPartnerFlag(cell) {
  if (!cell) return null;
  const checkbox = cell.querySelector('input[type="checkbox"], [role="checkbox"]');
  if (checkbox) {
    if (checkbox.matches('input[type="checkbox"]')) return !!(checkbox.checked || checkbox.hasAttribute('checked'));
    const aria = checkbox.getAttribute('aria-checked');
    return aria === 'true' ? true : aria === 'false' ? false : null;
  }
  const boolValue = cell.getAttribute('data-value') || cell.getAttribute('data-checked') || cell.getAttribute('aria-checked');
  if (/^(1|true|yes)$/i.test(String(boolValue || ''))) return true;
  if (/^(0|false|no)$/i.test(String(boolValue || ''))) return false;
  const text = String(cell.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (/^(✓|✔|☑|✅|п|партн[её]р(?:ская)?|да|yes|true|1)$/i.test(text)) return true;
  if (/^(—|–|-|нет|no|false|0|□|☐)$/.test(text)) return false;
  const iconClass = [...cell.querySelectorAll('i, span, svg, use')].map((el) =>
    typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal) || ''
  ).join(' ').toLowerCase() + ' ' + [...cell.querySelectorAll('use')].map((el) => el.getAttribute('href') || el.getAttribute('xlink:href') || '').join(' ');
  if (/(?:fa|glyphicon|bi|icon)[-_ ](?:check|ok|tick)|check[-_ ]?(?:square|circle|mark)|square[-_]?check/.test(iconClass)) return true;
  if (/(?:fa|glyphicon|bi|icon)[-_ ](?:times|remove|close|ban)|square[-_]?empty|unchecked/.test(iconClass)) return false;
  // Пустая ячейка «П» — заявки из нашей рекламы (правило CRM).
  // Но если ячейка не пуста внутри, например содержит неизвестное SVG, не гадаем.
  if (!text && !cell.querySelector('svg, img, i, input, button, a, [role], [title]')) return false;
  return null;
}
// Только метаданные столбцов и агрегаты попадают в диагностику, без адресов и телефонов клиентов.
function dhCountPageLink(doc, rootUrl) {
  // Yii/CRM pagination can use a named page parameter instead of 'page'.
  // Derive it from actual links on the first list page.
  for(const anchor of doc.querySelectorAll('.pagination a[href], a[data-page][href]')) {
    try {
      const u=new URL(anchor.getAttribute('href'),rootUrl);
      const base=new URL(rootUrl);
      if(u.origin!==base.origin||u.pathname!==base.pathname)continue;
      for(const [key,value] of u.searchParams){
        if(/(?:^|[-_])page$/i.test(key) && !/per[-_]?page/i.test(key) &&
           /^\d+$/.test(value) && Number(value)>=2){
          return {url:u.href,key};
        }
      }
    }catch(_){}
  }
  return null;
}
// Read the *actual* month filter fields exposed by the CRM instead of
// fetching its default (often restricted) /customer-request/index summary.
// We never assume that the default 'из 37' represents the full month.
function dhAdsMonthSearchOptions(doc,sourceUrl,ym) {
  const match=String(ym||'').match(/^(\d{4})-(\d{2})$/);
  if(!match)return [];
  const yr=+match[1],mon=+match[2];
  if(yr<2020||mon<1||mon>12)return [];
  const first=new Date(yr,mon-1,1),last=new Date(yr,mon,0);
  const two=x=>String(x).padStart(2,'0');
  function fmt(date,sample) {
    const d=two(date.getDate()),m=two(date.getMonth()+1),y=String(date.getFullYear());
    if(/^\d{4}-\d\d-\d\d/.test(sample))return y+'-'+m+'-'+d;
    if(/^\d{4}\.\d\d\.\d\d/.test(sample))return y+'.'+m+'.'+d;
    if(/^\d{2}[./-]\d{2}[./-]\d{2}/.test(sample)) {
      const delim=sample[2],year2=/^\d{2}[./-]\d{2}[./-]\d{2}(?!\d)/.test(sample);
      return d+delim+m+delim+(year2?y.slice(2):y);
    }
    return d+'.'+m+'.'+y;
  }
  const candidates=[],seen=new Set(),base=new URL(sourceUrl);
  // Yii GridView filter controls are sometimes rendered outside a <form>.
  // Treat those existing named controls as a read-only GET search candidate.
  const filterContainers=[...doc.querySelectorAll('tr.filters, .grid-view .filters, [data-pjax-container] .filter-row')];
  const extraForms=filterContainers.map(container=>{
    const form=doc.createElement('form');
    form.setAttribute('method','get');form.setAttribute('action',sourceUrl);
    for(const input of container.querySelectorAll('input[name],select[name]'))form.appendChild(input.cloneNode(true));
    return form;
  });
  const forms=[...doc.querySelectorAll('form'),...extraForms].filter(f=>{ 
    const action=f.getAttribute('action')||sourceUrl;
    try{const u=new URL(action,sourceUrl);
      return u.origin===base.origin&&u.pathname.startsWith('/admin/domain/customer-request/')&&
        /^(get)?$/i.test(f.getAttribute('method')||'get');
    }catch(_){return false;}
  });
  for(const form of forms) {
    const fields=[...form.querySelectorAll('input[name], select[name]')]
      .filter(el=>!el.disabled&&!/^(submit|button|file|password|checkbox|radio)$/i.test(el.type||''));
    const dated=fields.map(el=>{
      const name=String(el.name||''),label=String(el.getAttribute('placeholder')||'')+' '+String(el.id||'');
      const value=String(el.value||'').trim();
      const semantic=/date|time|period|range|created|calendar|время|дат|период/i.test(name+' '+label);
      const full=/^(?:\d{4}[-./]\d{2}[-./]\d{2}|\d{2}[-./]\d{2}[-./]\d{2,4})$/;
      const range=/(?:\d{4}[-./]\d{2}[-./]\d{2}|\d{2}[-./]\d{2}[-./]\d{2,4})\s*(?:-|–|—|по|to)\s*(?:\d{4}[-./]\d{2}[-./]\d{2}|\d{2}[-./]\d{2}[-./]\d{2,4})/i;
      return {el,name,value,semantic,full:full.test(value),range:range.test(value)};
    }).filter(x=>x.semantic||x.full||x.range);
    if(!dated.length)continue;
    const url=new URL(form.getAttribute('action')||sourceUrl,sourceUrl);
    // Keep existing filter choices (including selected city) and submit
    // values using the real input names chosen by CRM.
    for(const f of fields)if(f.name && !url.searchParams.has(f.name)){
      const val=String(f.value||'');
      if(val)url.searchParams.set(f.name,val);
    }
    let chosen=[];
    const firstRange=dated.find(x=>x.range);
    if(firstRange) {
      const dates=firstRange.value.match(/(?:\d{4}[-./]\d{2}[-./]\d{2}|\d{2}[-./]\d{2}[-./]\d{2,4})/g);
      if(dates?.length===2){
        url.searchParams.set(firstRange.name,fmt(first,dates[0])+' - '+fmt(last,dates[1]));
        chosen=[firstRange.name];
      }
    }
    if(!chosen.length){
      let from=dated.find(x=>/(?:^|[_\[\].-])(?:date_?)?(?:from|start|begin|ot)(?:$|[_\]\-])/i.test(x.name+' '+x.el.id)||
        /дата с|^с\s/i.test(x.el.getAttribute('placeholder')||''));
      let to=dated.find(x=>/(?:^|[_\[\].-])(?:date_?)?(?:to|end|finish|until|po)(?:$|[_\]\-])/i.test(x.name+' '+x.el.id)||
        /дата по|^по\s/i.test(x.el.getAttribute('placeholder')||''));
      if((!from||!to||from===to)&&dated.length===2){
        [from,to]=dated;
      }
      if(from&&to&&from!==to){
        url.searchParams.set(from.name,fmt(first,from.value));
        url.searchParams.set(to.name,fmt(last,to.value));
        chosen=[from.name,to.name];
      }
    }
    if(chosen.length){
      const fingerprint=url.href;
      if(!seen.has(fingerprint)){seen.add(fingerprint);candidates.push({url:fingerprint,fieldNames:chosen});}
    }
  }
  return candidates.slice(0,5);
}
async function dhFetchCountPage(page, sortQuery = '', paging = null, monthHint = '') {
  const urlObj=new URL(paging?.url||'https://mnc-lead-centre.ru/admin/domain/customer-request/index');
  if(page>1)urlObj.searchParams.set(paging?.key||'page',String(page));
  else if(paging?.key)urlObj.searchParams.set(paging.key,'1');
  // Preserve native date sort for all pages. Never overwrite other filters.
  if (/^-[a-zA-Z0-9_]+$/.test(sortQuery)) urlObj.searchParams.set('sort',sortQuery);
  const url=urlObj.href;
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
  let response;
  try { response = await fetch(url, { credentials: 'include', cache: 'no-store', signal: controller.signal }); }
  finally { clearTimeout(timer); }
  if (!response.ok) throw new Error('CRM HTTP ' + response.status);
  if (/\/login(?:[/?]|$)/i.test(response.url)) throw new Error('Нужно войти в CRM');
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const tables = [...doc.querySelectorAll('table')];
  const parsed = tables.map((table) => {
    const heads = [...table.querySelectorAll('thead tr')].map((tr) => [...tr.cells].map((c) => norm(c.textContent)))
      .sort((a, b) => b.filter(Boolean).length - a.filter(Boolean).length)[0] || [];
    return { table, heads };
  });
  const match = parsed.find((x) => x.heads.some((h) => /^статус/i.test(h)) && x.heads.some((h) => /^(мастер|исполнитель|сотрудник)/i.test(h)));
  if (!match) throw new Error('В списке CRM не найдена таблица заявок со столбцами «Статус» и «Мастер»');
  const h = match.heads, index = (re) => h.findIndex((x) => re.test(x));
  const iMaster = index(/^(мастер|исполнитель|сотрудник)/i), iId = index(/^(id|№|номер)/i);
  const iStatus = index(/^статус/i), iType = index(/^тип/i);
  const iAddress = index(/^адрес/i), iCity = index(/^город$/i);
  const iCreated = index(/^(время заявки|дата.*заявк|время поступлен|создан|поступил)/i);
  const iClosed = index(/^(закрыто|дата.*закрыт|время.*закрыт|дата.*проведен)/i);
  const iAssigned = index(/^(дата|время).*(назнач|выдач|передач|отдач)|^(назнач|выдан).*(дата|время)/i);
  const iCreatedLocal = index(/^создано\s*\(лок\)|^создано\s*\(локально\)/i);
  const iPartner = index(/^(п|p)$/i);
  // Read actual sort field from CRM markup; do not guess column names.
  const dateTh = [...match.table.querySelectorAll('thead th')].find((th) =>
    /^(создано\s*\(лок|создано|время заявки|дата.*заявк)/i.test(norm(th.textContent)));
  let dateSort = '';
  if (dateTh) {
    for (const a of dateTh.querySelectorAll('a[href]')) {
      try {
        const u = new URL(a.getAttribute('href'), url);
        const key = (u.searchParams.get('sort') || '').replace(/^-/, '');
        if (u.origin === new URL(url).origin &&
            u.pathname === new URL(url).pathname && /^[a-zA-Z0-9_]+$/.test(key)) {
          dateSort = '-' + key; break;
        }
      } catch (_) {}
    }
  }
  const rows = [...match.table.querySelectorAll('tbody tr')].map((tr) => {
    const c = (i) => (i >= 0 && tr.cells[i] ? norm(tr.cells[i].textContent) : '');
    const rawId = c(iId >= 0 ? iId : 0);
    const id = (rawId.match(/\d{5,}/) || [])[0];
    return { id, master: c(iMaster), status: c(iStatus), type: c(iType), address: c(iAddress), city: c(iCity),
      created: c(iCreated), createdLocal: c(iCreatedLocal), partner: iPartner >= 0 ? dhPartnerFlag(tr.cells[iPartner]) : null,
      closed: c(iClosed), assigned: c(iAssigned) };
  }).filter((r) => r.id);
  let total = 0;
  const summary = norm((doc.querySelector('.summary') || {}).textContent);
  const totalMatch = summary.match(/из\s*([\d\s\u00a0]+)/i);
  if (totalMatch) total = Number(totalMatch[1].replace(/\D/g, '')) || 0;
  return { rows, heads: h, dates: { created: iCreated >= 0, createdLocal: iCreatedLocal >= 0,
    partner: iPartner >= 0, closed: iClosed >= 0, assigned: iAssigned >= 0 }, total, dateSort,
    paging: dhCountPageLink(doc,url),
    monthSearch: monthHint ? dhAdsMonthSearchOptions(doc,url,monthHint) : [] };
}
async function dhTodayCounts(force = false) {
  const day = dhDayKey();
  if (!force && dhTodayCountsCache && dhTodayCountsCache.day === day && Date.now() - dhTodayCountsCache.at < 120000) return dhTodayCountsCache;
  if (dhTodayCountsTask) return dhTodayCountsTask;
  dhTodayCountsTask = (async () => {
    const diagnostic = { day, pages: 0, scanned: 0, createdToday: 0, closedToday: 0, assignedToday: 0,
      visibleToday: 0, withoutMaster: 0, journal: 0, partial: false, headers: [], errors: [] };
    const seen = new Set(), groups = new Map(), breakdown = new Map();
    const origin = { total: 0, our: 0, partner: 0, unknown: 0, dateField: null,
      partnerColumnFound: false, partial: false, complete: false, at: null, invalidDates: 0, datedRows: 0 };
    const add = (name, id) => {
      const key = dhCountName(name); if (!key || !id) return;
      if (!groups.has(key)) groups.set(key, new Set()); groups.get(key).add(String(id));
    };
    let hasDates = false, first = null, maxPage = 16, stopped = false;
    try { first = await dhFetchCountPage(1); }
    catch (e) { diagnostic.errors.push(String(e.message)); }
    if (first) {
      diagnostic.headers = first.heads;
      origin.dateField = first.dates.createdLocal ? 'Создано (лок)' : first.dates.created ? 'Время заявки' : null;
      origin.partnerColumnFound = first.dates.partner;
      if (!first.dates.assigned) diagnostic.assignedToday = null; // нет такого столбца, это не ноль назначений
      if (first.total && first.rows.length) maxPage = Math.min(16, Math.max(1, Math.ceil(first.total / first.rows.length)));
      const process = (pageData) => {
        diagnostic.pages++;
        hasDates = hasDates || Object.values(pageData.dates).some(Boolean);
        let fresh = 0;
        for (const row of pageData.rows) {
          if (seen.has(row.id)) continue;
          seen.add(row.id); fresh++; diagnostic.scanned++;
          // Созданные заявки учитываем независимо от назначения/закрытия и статуса «Работа СД».
          const createdRaw = first.dates.createdLocal ? row.createdLocal : row.created;
          if (createdRaw) {
            origin.datedRows++;
            if (!/(?:^|[^\d])(?:\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[.\-/]\d{1,2}[.\-/]\d{2,4})(?!\d)/.test(createdRaw)) origin.invalidDates++;
          }
          if (origin.dateField && dhDateIsToday(createdRaw)) {
            origin.total++;
            if (row.partner === true) origin.partner++;
            else if (row.partner === false) origin.our++;
            else origin.unknown++;
          }
          if (/работа\s*сд/i.test(row.status + ' ' + row.type)) continue;
          const a = dhDateIsToday(row.assigned), c = dhDateIsToday(row.created), x = dhDateIsToday(row.closed);
          if (a && diagnostic.assignedToday !== null) diagnostic.assignedToday++;
          if (c) diagnostic.createdToday++;
          if (x) diagnostic.closedToday++;
          if (!(a || c || x)) continue;
          diagnostic.visibleToday++;
          if (!row.master) { diagnostic.withoutMaster++; continue; }
          add(row.master, row.id);
          const key = dhCountName(row.master);
          if (!breakdown.has(key)) breakdown.set(key, { created: new Set(), closed: new Set(), assigned: new Set(), journal: new Set() });
          const br = breakdown.get(key);
          if (c) br.created.add(row.id);
          if (x) br.closed.add(row.id);
          if (a) br.assigned.add(row.id);
        }
        return fresh;
      };
      process(first);
      const deadline = Date.now() + 18000;
      for (let page = 2; page <= maxPage && !stopped; page += 3) {
        if (Date.now() > deadline) { diagnostic.partial = true; diagnostic.errors.push('Истёк лимит времени на проверку списка'); break; }
        const nums = [page, page + 1, page + 2].filter((x) => x <= maxPage);
        const batch = await Promise.allSettled(nums.map((n) => dhFetchCountPage(n)));
        for (let i = 0; i < batch.length; i++) {
          if (batch[i].status === 'rejected') {
            diagnostic.partial = true;
            diagnostic.errors.push('Страница ' + nums[i] + ': ' + String(batch[i].reason.message).slice(0, 100));
            continue;
          }
          const data = batch[i].value;
          if (!data.rows.length || !process(data)) { stopped = true; break; }
        }
      }
      if (maxPage === 16 && !stopped && (!first.total || Math.ceil(first.total / first.rows.length) > 16)) diagnostic.partial = true;
    }
    // Журнал независим от списка и хранит только успешные назначения через это расширение.
    try {
      const r = await browser.storage.local.get('dhDailyAssignments');
      for (const e of Object.values(((r.dhDailyAssignments || {})[day]) || {})) {
        diagnostic.journal++; add(e.name, e.id);
        const key = dhCountName(e.name);
        if (!breakdown.has(key)) breakdown.set(key, { created: new Set(), closed: new Set(), assigned: new Set(), journal: new Set() });
        breakdown.get(key).journal.add(e.id);
      }
    } catch (e) { diagnostic.errors.push('Журнал: ' + e.message); }
    const counts = Object.fromEntries([...groups].map(([k, ids]) => [k, ids.size]));
    // Агрегаты по ФИО мастеров для диагностики сопоставления с выпадающим списком.
    // Адреса, телефоны, клиенты и номера заявок в диагностике отсутствуют.
    diagnostic.byMaster = Object.entries(counts).map(([name, n]) => ({
        name, count: n,
        createdToday: breakdown.get(name)?.created.size || 0,
        closedToday: breakdown.get(name)?.closed.size || 0,
        assignmentDateToday: breakdown.get(name)?.assigned.size || 0,
        recordedByExtension: breakdown.get(name)?.journal.size || 0
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'));
    origin.partial = diagnostic.partial || origin.invalidDates > 0;
    if (origin.datedRows > 0 && origin.invalidDates === origin.datedRows) origin.dateField = null;
    origin.complete = !!first && !!origin.dateField && origin.partnerColumnFound && !origin.partial && origin.unknown === 0;
    origin.at = Date.now();
    diagnostic.originStats = origin;
    diagnostic.source = 'CRM: создано / закрыто сегодня + локальные назначения';
    diagnostic.masterNamesFound = diagnostic.byMaster.length;
    diagnostic.canSeeAssignmentDate = !!(first && first.dates.assigned);
    // Если CRM не предоставляет сегодняшние даты, отсутствие записи НЕ значит «0».
    const complete = !!first && hasDates && diagnostic.visibleToday > diagnostic.withoutMaster && !diagnostic.partial;
    const mode = complete ? 'estimate' : (Object.keys(counts).length ? 'partial' : 'unavailable');
    return { ok: !!first || diagnostic.journal > 0, counts, origin, day, at: Date.now(), mode, complete, diagnostic,
      err: !first ? (diagnostic.errors[0] || 'Не удалось прочитать список CRM') :
        (!hasDates ? 'В списке CRM нет столбцов с датой' : (!diagnostic.visibleToday ? 'Не найдены записи с сегодняшней датой' : '')) };
  })();
  try {
    const result = await dhTodayCountsTask;
    // Сохраняем результат ненадолго; не создаём видимости реальных цифр, если CRM не читалась.
    dhTodayCountsCache = result;
    return result;
  } finally { dhTodayCountsTask = null; }
}

// все заявки за сегодня (по страницам списка)
async function todayRows(maxPages = 12) {
  const all = [], seen = new Set();
  for (let p = 1; p <= maxPages; p++) {
    const rows = await listRows(p).catch(() => []);
    const fresh = rows.filter((r) => !seen.has(r.id));
    if (!fresh.length) break;
    fresh.forEach((r) => { seen.add(r.id); all.push(r); });
    // страница целиком из других дней и сегодняшние уже были — дальше не листаем
    if (p > 1 && !fresh.some((r) => isToday(r.time)) && all.some((r) => isToday(r.time))) break;
  }
  return all.filter((r) => isToday(r.time));
}
const sdNum = (x) => { const v = parseFloat(String(x || '').replace(/[\s\u00a0]/g, '').replace(',', '.')); return isNaN(v) ? 0 : v; };
const sdFmt = (v) => Math.round(v).toLocaleString('ru-RU') + ' р.';
// сдача за сегодня: { мастер: { sum, items:[{id, give}] } }
async function tgSdacha() {
  const rows = (await todayRows()).filter((r) => /^готов/i.test(r.st) || /провед/i.test(r.st));
  const res = {};
  await Promise.all(rows.map(async (r) => {
    try {
      const x = await fetch('https://mnc-lead-centre.ru/admin/domain/customer-request/update?id=' + r.id, { credentials: 'include', cache: 'no-store' });
      const d = new DOMParser().parseFromString(await x.text(), 'text/html');
      const sm = tgSums(d.body.textContent || '');
      if (!sm) return;
      let who = r.master;
      if (!who) { const es = d.querySelector('[name="CustomerRequest[employee_id]"]'); const o = es && es.querySelector('option[selected]'); who = o ? o.textContent.replace(/\s*\(.*$/, '').trim() : '—'; }
      (res[who] = res[who] || { sum: 0, items: [] });
      res[who].sum += sdNum(sm.give); res[who].items.push({ id: r.id, give: sm.give });
    } catch (e) {}
  }));
  return res;
}
const sdLines = (it) => it.items.sort((a, b) => a.id.localeCompare(b.id)).map((x) => `  №${x.id} — ${x.give} р.`).join('\n');
// /сдача в группе мастера — только его сумма
async function tgGroupSdacha(chat) {
  await tgRelink();
  const g = (TG.groups || {})[chat.id];
  if (!g) return tgSend(chat.id, '⚠️ Группа не привязана к мастеру. Напишите /start и попробуйте снова.');
  const ms = await tgMasters();
  const crm = (ms.find((x) => String(x.id) === String(g.empId)) || {}).name || '';
  tgTemp(chat.id, '⏳ Считаю сдачу за сегодня…');
  const all = await tgSdacha();
  const keys = Object.keys(all).filter((k) => nameScore(g.person, k) >= 1 || (crm && nameScore(crm, k) >= 1));
  if (!keys.length) return tgSend(chat.id, `💰 ${g.person}: за сегодня проведённых заявок нет — сдавать нечего.`);
  const sum = keys.reduce((a, k) => a + all[k].sum, 0);
  const items = { items: keys.flatMap((k) => all[k].items) };
  const paid = await ctlPaidToday(chat.id);
  return tgSend(chat.id, `💰 ${g.person} — к сдаче за сегодня: ${sdFmt(sum)}${paid ? `\nСдано: ${sdFmt(paid)} · осталось: ${sdFmt(Math.max(sum - paid, 0))}` : ''}\nЗаявок: ${items.items.length}\n${sdLines(items)}\n\nСдал деньги — напиши: Сдал 3000`);
}
// мастер из самой заявки (если в списке колонки нет или она пустая)
async function reqMaster(id) {
  try {
    const r = await fetch('https://mnc-lead-centre.ru/admin/domain/customer-request/update?id=' + id, { credentials: 'include', cache: 'no-store' });
    const d = new DOMParser().parseFromString(await r.text(), 'text/html');
    const es = d.querySelector('[name="CustomerRequest[employee_id]"]');
    const opt = es && (es.querySelector('option[selected]') || (es.value ? es.querySelector(`option[value="${es.value}"]`) : null));
    return opt && opt.value ? opt.textContent.replace(/\s*\(.*$/, '').replace(/\s+/g, ' ').trim() : '';
  } catch (e) { return ''; }
}
// ожидающие заявки (для /ждет и уведомлений)
async function waitingRows() { return (await listRows()).filter((r) => /^ожидает/i.test(r.st)); }
async function listRows(page) {
  const r = await fetch('https://mnc-lead-centre.ru/admin/domain/customer-request/index' + (page > 1 ? '?page=' + page : ''), { credentials: 'include', cache: 'no-store' });
  const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
  const table = [...doc.querySelectorAll('table')].find((t) => /статус/i.test((t.querySelector('thead') || {}).textContent || ''));
  if (!table) return [];
  const n = (x) => String(x || '').replace(/\s+/g, ' ').trim();
  const heads = [...table.querySelectorAll('thead tr')].map((tr) => [...tr.cells].map((c) => n(c.textContent))).sort((a, b) => b.filter(Boolean).length - a.filter(Boolean).length)[0] || [];
  const ix = (re) => heads.findIndex((h) => re.test(h));
  const iSt = ix(/^статус$/i), iT = ix(/^время заявки|^дата и время заявки|^время$/i), iA = ix(/^адрес/i), iTp = ix(/^тип$/i), iN = ix(/имя клиента/i), iM = ix(/мастер|исполнитель|сотрудник/i), iCity = ix(/^город$/i);
  return [...table.querySelectorAll('tbody tr')].map((tr) => {
    const c = (i) => (i >= 0 && tr.cells[i] ? n(tr.cells[i].textContent) : '');
    const rowTxt = n(tr.textContent);
    const time = c(iT) || ((rowTxt.match(/\d{1,2}\.\d{1,2}\.\d{2,4}(\s+\d{1,2}:\d{2})?/) || [''])[0]);
    return { id: (c(0).match(/\d{5,}/) || [])[0], st: c(iSt), time, addr: c(iA), type: c(iTp), client: c(iN), master: c(iM), city: c(iCity), txt: rowTxt };
  }).filter((r) => r.id);
}
// меню бота поменялось — короткое сообщение с новыми кнопками (без длинной справки), удалится само.
// Только с компьютера, где бот уже прочно работает (иначе каждый включившийся компьютер слал его всем).
let tgMenuChecked = false;
async function tgMenuNotice() {
  if (tgMenuChecked || !TG.token || !TG.owner || !tgActive()) return; tgMenuChecked = true;
  const sig = JSON.stringify(MENU), r = await browser.storage.local.get('tgMenuSig');
  if (r.tgMenuSig === sig) return;
  await browser.storage.local.set({ tgMenuSig: sig });
  await Promise.all(tgUsers().map((u) => tgTemp(u, `✅ DIR HELPER ${browser.runtime.getManifest().version} — меню обновлено. Справка: /help`, MENU)));
}
Promise.all([tgLoad(), tgEnableReady]).then(async () => { await tgPauseLoad().catch(() => {}); tgPoll(); });

// ================= 9:00 — пожелание доброго утра в группы мастеров =================
const MORNING_TEXT_DEF = 'Доброе утро, дорогой мастер, сегодня у тебя все получится';
async function tgMorning() {
  try {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const st = hm(cfg().atMorning); if (!cfg().onMorning || mins < st || mins > st + 120) return; // с заданного времени; если компьютер включили позже — ещё 2 часа
    const day = now.toDateString();
    const r = await browser.storage.local.get('tgMorningDay');
    if (r.tgMorningDay === day) return;
    await tgLoad();
    if (!TG.token || !tgActive()) return;
    await browser.storage.local.set({ tgMorningDay: day }); // сразу отмечаем, чтобы не было повторов
    const ids = Object.keys(TG.groups || {}).filter((id) => !(TG.common || {})[id]);
    for (const id of ids) { await tgToGroup(id, cfg().tMorning).catch(() => {}); await new Promise((res) => setTimeout(res, 400)); }
  } catch (e) {}
}
// ================= «Доступно обновление» — бот сообщает, когда на GitHub вышла новая версия =================
const verCmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
// последняя выпущенная версия из updates.json на GitHub: { version, link } (link — подписанный .xpi)
async function dhLatest() {
  const mf = browser.runtime.getManifest();
  let url = ((mf.browser_specific_settings || {}).gecko || {}).update_url || '';
  if (!url || /__OWNER__/.test(url)) url = 'https://raw.githubusercontent.com/tveruga/mnc24/main/updates.json';
  const j = await (await fetch(url + '?t=' + Date.now(), { cache: 'no-store' })).json();
  const list = (((j.addons || {})['mnc-otdat-mastery@local'] || {}).updates || []).filter((u) => u.version);
  list.sort((a, b) => verCmp(a.version, b.version));
  const top = list.pop();
  return top ? { version: top.version, link: top.update_link } : null;
}
async function tgUpdateNote() {
  try {
    await tgLoad();
    if (!TG.token || !tgActive()) return;
    const cur = browser.runtime.getManifest().version;
    const lt = await dhLatest(); const latest = lt && lt.version;
    if (!latest) return;
    const r = await browser.storage.local.get('dhUpdNoted');
    const noted = r.dhUpdNoted || cur;                         // первый запуск: о текущей версии не сообщаем
    if (!r.dhUpdNoted) await browser.storage.local.set({ dhUpdNoted: noted });
    if (verCmp(latest, noted) <= 0) return;
    await browser.storage.local.set({ dhUpdNoted: latest });   // сразу отмечаем — без повторов
    tgOwner(`🆕 Доступно обновление DIR HELPER ${latest}\nОбновить: в шапке DIR HELPER «?» → «⟳ Обновить» (или кнопка ⟳). Там же — что нового.`);
  } catch (e) {}
}
browser.alarms.create('dh-updnote', { delayInMinutes: 3, periodInMinutes: 10 });
browser.alarms.onAlarm.addListener((a) => { if (a.name === 'dh-updnote') tgUpdateNote(); });

browser.alarms.create('dh-morning', { delayInMinutes: 1, periodInMinutes: 1 });
browser.alarms.onAlarm.addListener((a) => { if (a.name === 'dh-morning') tgMorning(); });

// ================= Контроль: «Принял», «В работе», сдача денег, сводки, сбой CRM =================
const CTL_KEY = 'tgCtl';
async function ctlGet() { const r = await browser.storage.local.get(CTL_KEY); const c = r[CTL_KEY] || {}; c.acc = c.acc || {}; c.way = c.way || {}; c.paid = c.paid || {}; c.pend = c.pend || {}; return c; }
const ctlSet = (c) => browser.storage.local.set({ [CTL_KEY]: c });
// клик по уведомлению — открыть заявку в CRM
try {
  browser.notifications.onClicked.addListener(async (nid) => {
    const m = String(nid).match(/^dh-wait-(\d+)$/); if (!m) return;
    const url = 'https://mnc-lead-centre.ru/admin/domain/customer-request/update?id=' + m[1];
    const tabs = await browser.tabs.query({ url: '*://*.mnc-lead-centre.ru/*' });
    if (tabs[0]) { await browser.tabs.update(tabs[0].id, { url, active: true }); browser.windows.update(tabs[0].windowId, { focused: true }).catch(() => {}); }
    else browser.tabs.create({ url });
    browser.notifications.clear(nid);
  });
} catch (e) {}
const todayKey = () => new Date().toDateString();
// заявка ушла мастеру «В пути»: ждём «Принял» и «В работе»
async function ctlAssigned(id, chatId, person) {
  const c = await ctlGet();
  c.acc[id] = { chat: String(chatId), person, t: Date.now(), step: 0 };
  c.way[id] = { chat: String(chatId), person, t: Date.now(), warned: false };
  await ctlSet(c);
}
async function ctlAccepted(chatId) {
  const c = await ctlGet(); let n = 0;
  Object.keys(c.acc).forEach((id) => { if (c.acc[id].chat === String(chatId)) { delete c.acc[id]; n++; } });
  if (n) await ctlSet(c);
}
async function ctlWorking(id) { const c = await ctlGet(); delete c.acc[id]; delete c.way[id]; await ctlSet(c); }
// раз в минуту
async function ctlTick() {
  if (!TG.token || !tgActive()) return;
  const c = await ctlGet(); const now = Date.now(); let changed = false;
  // 1) «Принял»: 10 мин — напоминание мастеру, 20 мин — директору
  for (const [id, a] of Object.entries(c.acc)) {
    const m = (now - a.t) / 60e3;
    if (m > 180) { delete c.acc[id]; changed = true; continue; }
    if (!cfg().onAccept) { delete c.acc[id]; changed = true; continue; }
    if (a.step === 0 && m >= cfg().mAccRemind) { a.step = 1; changed = true; await tgAskAccept(a.chat, `№${id} — ${cfg().tAccept}`, id); }
    else if (a.step === 1 && m >= cfg().mAccOwner) { a.step = 2; changed = true; tgOwner(`⏰ ${a.person}: заявку №${id} не принял (${cfg().mAccOwner} мин без «Принял»)`); delete c.acc[id]; }
  }
  // 2) «В работе»: больше часа «В пути» — сообщить директору (сверяем статус в CRM)
  const late = cfg().onWay ? Object.entries(c.way).filter(([, w]) => !w.warned && now - w.t >= cfg().mWay * 60e3) : [];
  const old = Object.entries(c.way).filter(([, w]) => now - w.t > 8 * 3600e3);
  old.forEach(([id]) => { delete c.way[id]; changed = true; });
  if (late.length) {
    const rows = await listRows(1).catch(() => []);
    for (const [id, w] of late) {
      const r = rows.find((x) => x.id === id); const st = r ? r.st : await reqStatus(id);
      if (st && !/^в пути/i.test(st)) { delete c.way[id]; changed = true; continue; }
      w.warned = true; changed = true;
      tgOwner(`⚠️ ${w.person}: №${id} уже больше ${cfg().mWay} мин «В пути», «В работе» не было.\nВозможно, опаздывает или клиент отменил.`);
    }
  }
  if (changed) await ctlSet(c);
}
// 6) «Сдал 3000» в группе мастера → директор подтверждает → учёт за день
async function ctlPaidMsg(msg, amount) {
  const g = TG.groups[msg.chat.id]; if (!g) return;
  const c = await ctlGet();
  const key = String(msg.chat.id) + ':' + msg.message_id;
  c.pend[key] = { chat: String(msg.chat.id), person: g.person, amount, day: todayKey(), t: Date.now() };
  await ctlSet(c);
  tgSend(msg.chat.id, `🕓 Сдача ${sdFmt(amount)} — ждёт подтверждения директора`);
  tgOwner(`💵 ${g.person} пишет: сдал ${sdFmt(amount)}`, { inline_keyboard: [[{ text: '✅ Подтвердить', callback_data: 'pd:' + key }, { text: '✕ Не сдал', callback_data: 'pn:' + key }]] });
}
async function ctlPaidCb(q, edit) {
  const m = q.data.match(/^(pd|pn):(.+)$/); if (!m) return;
  const c = await ctlGet(); const p = c.pend[m[2]];
  if (!p) return edit(q.message.text + '\n\n(уже обработано)');
  delete c.pend[m[2]];
  if (m[1] === 'pd') {
    const day = c.paid[p.day] = c.paid[p.day] || {};
    (day[p.chat] = day[p.chat] || []).push({ amount: p.amount, t: Date.now() });
    Object.keys(c.paid).forEach((d) => { if (Date.now() - new Date(d).getTime() > 40 * 864e5) delete c.paid[d]; });
    await ctlSet(c);
    tgSend(p.chat, `✅ Сдача ${sdFmt(p.amount)} подтверждена`);
    return edit(q.message.text + '\n\n✅ Подтверждено');
  }
  await ctlSet(c);
  tgSend(p.chat, `❌ Сдача ${sdFmt(p.amount)} не подтверждена директором`);
  return edit(q.message.text + '\n\n✕ Не подтверждено');
}
async function ctlPaidToday(chatId) { const c = await ctlGet(); return ((c.paid[todayKey()] || {})[String(chatId)] || []).reduce((a, x) => a + x.amount, 0); }
// к сдаче по мастеру из результата tgSdacha
function sdFor(all, g, crm) {
  const keys = Object.keys(all).filter((k) => nameScore(g.person, k) >= 1 || (crm && nameScore(crm, k) >= 1));
  return { sum: keys.reduce((a, k) => a + all[k].sum, 0), items: keys.flatMap((k) => all[k].items), keys };
}
// сводка по сдаче: к сдаче / сдал / осталось по каждому мастеру
async function ctlCashReport() {
  await tgRelink();
  const all = await tgSdacha(); const ms = await tgMasters(); const used = new Set();
  const lines = []; let tDue = 0, tPaid = 0;
  for (const [chat, g] of Object.entries(TG.groups || {})) {
    if ((TG.common || {})[chat]) continue;
    const crm = (ms.find((x) => String(x.id) === String(g.empId)) || {}).name || '';
    const d = sdFor(all, g, crm); d.keys.forEach((k) => used.add(k));
    const paid = await ctlPaidToday(chat);
    if (!d.sum && !paid) continue;
    tDue += d.sum; tPaid += paid;
    const left = d.sum - paid;
    lines.push(`${left > 0 ? '🔴' : '🟢'} ${g.person}: к сдаче ${sdFmt(d.sum)} · сдал ${sdFmt(paid)}${left > 0 ? ` · осталось ${sdFmt(left)}` : ''}`);
  }
  Object.keys(all).filter((k) => !used.has(k)).forEach((k) => { tDue += all[k].sum; lines.push(`⚪ ${k}: к сдаче ${sdFmt(all[k].sum)} (нет группы)`); });
  if (!lines.length) return '💵 За сегодня сдавать нечего.';
  return `💵 Сдача за сегодня\nК сдаче: ${sdFmt(tDue)} · сдано: ${sdFmt(tPaid)} · осталось: ${sdFmt(Math.max(tDue - tPaid, 0))}\n\n` + lines.join('\n');
}
// 8) утренняя сводка директору
async function ctlMorningReport() {
  await tgRelink();
  const rows = await todayRows().catch(() => []);
  const act = rows.filter((r) => !/^(отказ|отмен|работа\s*сд)/i.test(r.st));
  const wait = act.filter((r) => /^ожидает/i.test(r.st));
  const busyNames = act.filter((r) => /^(в пути|в работе)/i.test(r.st) && r.master).map((r) => r.master);
  const groups = Object.entries(TG.groups || {}).filter(([id]) => !(TG.common || {})[id]).map(([, g]) => g.person);
  const free = groups.filter((p) => !busyNames.some((b) => nameScore(p, b) >= 1));
  let txt = `☀️ Доброе утро! Сводка на ${new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}\n\n📋 Заявок на сегодня: ${act.length}\n⏳ Ждут раздачи: ${wait.length}` + (free.length ? `\n👷 Свободны (${free.length}): ${free.join(', ')}` : '');
  const mon = await crmCall({ dhSummary: 'month' }, 90000).catch(() => null);
  if (mon && mon.text) txt += '\n\n' + mon.text;
  return txt;
}
async function ctlSchedule() {
  if (!TG.token || !tgActive()) return;
  const now = new Date(), mins = now.getHours() * 60 + now.getMinutes(), day = todayKey();
  const r = await browser.storage.local.get(['ctlMorningDay', 'ctlEveningDay']);
  if (cfg().onReport && mins >= hm(cfg().atReport) && mins <= hm(cfg().atReport) + 120 && r.ctlMorningDay !== day) { await browser.storage.local.set({ ctlMorningDay: day }); tgOwner(await ctlMorningReport().catch((e) => '❌ Утренняя сводка: ' + e.message), MENU); }
  if (cfg().onCash && mins >= hm(cfg().atCash) && mins <= hm(cfg().atCash) + 90 && r.ctlEveningDay !== day) { await browser.storage.local.set({ ctlEveningDay: day }); tgOwner(await ctlCashReport().catch((e) => '❌ Сдача: ' + e.message)); }
}
// 15) CRM недоступна — сообщить один раз, и когда снова заработает
let crmDownSince = 0, crmDownSent = false;
async function ctlCrmState(ok, why) {
  if (ok) { if (crmDownSent) tgOwner('✅ CRM снова доступна, бот работает.'); crmDownSince = 0; crmDownSent = false; return; }
  if (!crmDownSince) crmDownSince = Date.now();
  if (!crmDownSent && Date.now() - crmDownSince > 5 * 60e3 && TG.token && tgActive()) { crmDownSent = true; tgOwner(`⚠️ CRM недоступна: ${why}.\nБот не сможет раздавать и проводить заявки, пока это не исправить.`); }
}
browser.alarms.create('dh-ctl', { delayInMinutes: 1, periodInMinutes: 1 });
browser.alarms.onAlarm.addListener(async (a) => { if (a.name !== 'dh-ctl') return; try { await tgLoad(); await tgPauseLoad(); await ctlTick(); await ctlSchedule(); } catch (e) {} });
// код компьютера (показывается в /версия и в настройках)
browser.storage.local.get('dhInstance').then((r) => { if (!r.dhInstance) browser.storage.local.set({ dhInstance: Math.random().toString(36).slice(2, 7).toUpperCase() }); }).catch(() => {});

// 13.3: бот включается на всех компьютерах (работает один, остальные ждут — см. tgActive).
// Старый список слежения очищаем: на ждущих компьютерах в нём копились давно проведённые заявки, и при включении бота по ним снова уходила сдача.
browser.storage.local.get('dhMig133').then((r) => { if (!r.dhMig133) browser.storage.local.set({ dhMig133: true, tgTrack: {} }); }).catch(() => {});


// ================= /настройки — тексты, время, напоминания без новой версии =================
const CFG_DEF = {
  tMorning: MORNING_TEXT_DEF, tAccept: 'Пиши принял', tWork: 'Как зайдешь в квартиру пиши "В работе"',
  atMorning: '9:00', atReport: '9:00', atCash: '22:00',
  mAccRemind: 10, mAccOwner: 20, mWay: 60, mWait: 30,
  onMorning: true, onReport: true, onCash: true, onAccept: true, onWay: true, onWait: true, onLoad: true,
};
const cfg = () => Object.assign({}, CFG_DEF, TG.cfg || {});
const hm = (t) => { const m = String(t || '').match(/(\d{1,2})[:.](\d{2})/); return m ? +m[1] * 60 + +m[2] : 0; };
const CFG_TOG = [['onMorning', '☀️ Утро мастерам'], ['onReport', '📋 Утренняя сводка мне'], ['onCash', '💵 Сводка сдачи'], ['onAccept', '✅ Контроль «Принял»'], ['onWay', '🚕 Контроль «В пути»'], ['onWait', '⏳ Неразданные (на др. ПК)'], ['onLoad', '👷 Загрузка мастеров']];
function cfgText() {
  const c = cfg();
  return `⚙️ Настройки бота\n\n` +
    `Тексты:\n• утро: «${c.tMorning}»\n• принял: «${c.tAccept}»\n• работа: «${c.tWork}»\n\n` +
    `Время:\n• утро мастерам: ${c.atMorning}\n• сводка мне: ${c.atReport}\n• сдача: ${c.atCash}\n\n` +
    `Минуты:\n• напомнить «Принял»: ${c.mAccRemind}\n• сообщить мне «не принял»: ${c.mAccOwner}\n• долго «В пути»: ${c.mWay}\n• не роздана заявка — уведомить за (мин до заказа, на др. ПК): ${c.mWait}\n\n` +
    `Изменить:\n/текст утро Новый текст\n/текст принял Новый текст\n/текст работа Новый текст\n/время утро 9:30 · /время сводка 9:00 · /время сдача 22:00\n/минуты принял 10 · /минуты директор 20 · /минуты впути 60 · /минуты ожидает 15\n/сброс — вернуть всё как было\n\nВкл/выкл — кнопками:`;
}
const cfgKb = () => { const c = cfg(); const b = CFG_TOG.map(([k, n]) => ({ text: (c[k] ? '🟢 ' : '⚪ ') + n, callback_data: 'cf:' + k })); const rows = [[{ text: TG_PAUSED ? '▶️ Включить бота' : '⏸ Выключить бота', callback_data: 'bot:t' }]]; for (let i = 0; i < b.length; i += 2) rows.push(b.slice(i, i + 2)); return { inline_keyboard: rows }; };
async function cfgSet(patch) { TG.cfg = Object.assign({}, TG.cfg || {}, patch); await tgSave(); }
async function cfgCommand(t) {
  let m;
  if (/^\/(настройки|settings)(@\w+)?\s*$|^⚙/i.test(t)) return tgReply(cfgText(), cfgKb());
  if (/^\/(сброс|текст|время|минуты)/i.test(t) && !tgBoss(REPLY_FROM)) return tgReply('⛔ Менять настройки может только @tveruga');
  if (/^\/сброс\s*$/i.test(t)) { TG.cfg = {}; await tgSave(); return tgReply('✅ Настройки сброшены', cfgKb()); }
  if ((m = t.match(/^\/текст\s+(утро|принял|работа)\s+([\s\S]+)$/i))) { const k = { утро: 'tMorning', принял: 'tAccept', работа: 'tWork' }[m[1].toLowerCase()]; await cfgSet({ [k]: m[2].trim().slice(0, 500) }); return tgReply(`✅ Текст «${m[1]}» сохранён:\n${m[2].trim()}`); }
  if ((m = t.match(/^\/время\s+(утро|сводка|сдача)\s+(\d{1,2})[:.](\d{2})\s*$/i))) { if (+m[2] > 23 || +m[3] > 59) return tgReply('Время в формате 9:30'); const k = { утро: 'atMorning', сводка: 'atReport', сдача: 'atCash' }[m[1].toLowerCase()]; await cfgSet({ [k]: `${+m[2]}:${m[3]}` }); return tgReply(`✅ Время «${m[1]}»: ${+m[2]}:${m[3]}`); }
  if ((m = t.match(/^\/минуты\s+(принял|директор|впути|в пути|ожидает)\s+(\d{1,3})\s*$/i))) { const k = { принял: 'mAccRemind', директор: 'mAccOwner', впути: 'mWay', 'в пути': 'mWay', ожидает: 'mWait' }[m[1].toLowerCase()]; await cfgSet({ [k]: Math.max(1, +m[2]) }); return tgReply(`✅ «${m[1]}»: ${+m[2]} мин`); }
  if (/^\/(текст|время|минуты)/i.test(t)) return tgReply('Не понял. Примеры есть в /настройки');
  return null;
}
async function cfgCallback(q) {
  const k = q.data.slice(3);
  if (!tgBoss(q.from)) return tgApi('answerCallbackQuery', { callback_query_id: q.id, text: '⛔ Менять настройки может только @tveruga' }).catch(() => {});
  tgApi('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
  if (!(k in CFG_DEF)) return;
  await cfgSet({ [k]: !cfg()[k] });
  return tgApi('editMessageText', { chat_id: q.message.chat.id, message_id: q.message.message_id, text: cfgText(), reply_markup: cfgKb() }).catch(() => {});
}

// ================= 2. Неразданные заявки: «Ожидает» дольше N минут =================
// уведомление показывается в самом дополнении на НЕ главных компьютерах (в Telegram не отправляется)
// время заявки из списка CRM: «27.10.26 16:30» → Date
function reqTime(t) {
  const m = String(t || '').match(/(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})\s+(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
  return new Date(y, +m[2] - 1, +m[1], +m[4], +m[5]);
}
// уведомление о неразданной заявке — за N минут (по умолчанию 30) до времени заказа, если она всё ещё «Ожидает»
async function ctlWaiting() {
  if (TG_HERE || !cfg().onWait) return;
  const rows = await waitingRows().catch(() => null); if (!rows) return;
  const today = rows.filter((r) => isToday(r.time));
  const c = await ctlGet(); c.wait = c.wait || {}; const now = Date.now(); let ch = false;
  Object.keys(c.wait).forEach((id) => { if (!today.find((r) => r.id === id)) { delete c.wait[id]; ch = true; } });
  const before = cfg().mWait * 60e3;
  for (const r of today) {
    const w = c.wait[r.id] || (c.wait[r.id] = { t: now, sent: false }, ch = true, c.wait[r.id]);
    const at = reqTime(r.time);
    if (w.sent || !at || at - now > before) continue; // до заказа больше N минут — рано
    w.sent = true; ch = true;
    const left = Math.round((at - now) / 60e3);
    const title = left > 0 ? `⏳ Через ${left} мин заказ №${r.id}, а он не роздан` : `⚠️ Заказ №${r.id} не роздан — время уже наступило`;
    try {
      browser.notifications.create('dh-wait-' + r.id, { type: 'basic', title, message: [r.time, r.addr, r.client].filter(Boolean).join(' · ') || 'Нажмите, чтобы открыть заявку', iconUrl: browser.runtime.getURL('icon.svg') });
    } catch (e) {}
    try { sound.currentTime = 0; sound.play().catch(() => {}); } catch (e) {}
  }
  if (ch) await ctlSet(c);
}
browser.alarms.onAlarm.addListener((a) => { if (a.name === 'dh-ctl') ctlWaiting().catch(() => {}); });

// ================= 3. Загрузка мастеров для «Отдать мастеру» =================
async function masterLoad() {
  const rows = await todayRows(4).catch(() => []);
  const load = {};
  rows.forEach((r) => { if (!r.master) return; const k = r.master.replace(/\s*\(.*$/, '').trim(); const o = load[k] = load[k] || { way: 0, work: 0, done: 0 }; if (/^в пути/i.test(r.st)) o.way++; else if (/^в работе/i.test(r.st)) o.work++; else if (/^готов/i.test(r.st)) o.done++; });
  return (name) => { let best = null, sc = 0; Object.keys(load).forEach((k) => { const v = nameScore(name, k); if (v > sc) { sc = v; best = k; } }); return sc >= 1 ? load[best] : { way: 0, work: 0, done: 0 }; };
}

// ================= 4. Поиск заявки по адресу / телефону / фамилии / номеру =================
async function tgSearch(q) {
  const norm = (x) => String(x || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
  const digits = q.replace(/\D/g, '');
  const words = norm(q).split(' ').filter((w) => w.length >= 2);
  if (!words.length && digits.length < 4) return tgReply('Напишите адрес, телефон, фамилию клиента или номер заявки (хотя бы 3 буквы).', MENU);
  tgTemp(REPLY_TO || TG.owner, '🔎 Ищу…');
  const found = []; const seen = new Set();
  for (let p = 1; p <= 8 && found.length < 6; p++) {
    const rows = await listRows(p).catch(() => []); if (!rows.length) break;
    rows.forEach((r) => {
      if (seen.has(r.id)) return; seen.add(r.id);
      const txt = norm(r.txt); const d = String(r.txt || '').replace(/\D/g, '');
      const ok = (digits.length >= 4 && (r.id.includes(digits) || d.includes(digits.slice(-7)))) || (words.length && words.every((w) => txt.includes(w)));
      if (ok && found.length < 6) found.push(r);
    });
  }
  if (!found.length) return tgReply('Ничего не нашёл в последних заявках. Уточните запрос.', MENU);
  for (const r of found) {
    const kb = /^ожидает/i.test(r.st) ? assignBtn(r.id) : (!LOCKED.test(r.st) ? stBtn(r.id, r.st) : { inline_keyboard: [[{ text: 'ℹ️ Инфо', callback_data: 'i:' + r.id }]] });
    await tgReply(`№${r.id} · ${r.st || '—'}${r.master ? '\n👷 ' + r.master : ''}${r.time ? '\n🕒 ' + r.time : ''}${r.addr ? '\n📍 ' + r.addr : ''}${r.client ? '\n👤 ' + r.client : ''}`, kb);
  }
}

// ================= 11. Активация: дополнение работает только с токеном вашего бота =================
const DH_BOT_ID = 8824067385;
async function dhCheckAct() {
  try {
    const r = await browser.storage.local.get(['tg', 'dhAct']); const tok = r.tg && r.tg.token;
    if (!tok) { await browser.storage.local.set({ dhAct: { ok: false, at: Date.now() } }); return false; }
    if (String(tok).split(':')[0] !== String(DH_BOT_ID)) { await browser.storage.local.set({ dhAct: { ok: false, at: Date.now() } }); return false; }
    const res = await fetch(`https://api.telegram.org/bot${tok}/getMe`).then((x) => x.json()).catch(() => null);
    if (!res) return r.dhAct ? !!r.dhAct.ok : true; // нет сети — оставляем как было (новый токен своего бота — пускаем)
    const ok = !!(res.ok && res.result && res.result.id === DH_BOT_ID);
    await browser.storage.local.set({ dhAct: { ok, at: Date.now() } });
    return ok;
  } catch (e) { return false; }
}
dhCheckAct();
browser.storage.onChanged.addListener((ch) => { if (ch.tg && (!ch.tg.oldValue || !ch.tg.newValue || ch.tg.oldValue.token !== ch.tg.newValue.token)) dhCheckAct(); });
browser.runtime.onMessage.addListener((m) => { if (m && m.dhCheckAct) return dhCheckAct(); });
browser.alarms.create('dh-act', { delayInMinutes: 30, periodInMinutes: 360 });
browser.alarms.onAlarm.addListener((a) => { if (a.name === 'dh-act') dhCheckAct(); });


// ================= Служебные сообщения бота — удаляются сами =================
// справка, «⏳ Считаю…», «🔎 Ищу…», /версия, «меню обновлено»: через 30 мин, проверка раз в час
async function tgTemp(chat, text, markup) {
  const m = await tgSend(chat, text, markup);
  if (m && m.message_id) {
    try { const r = await browser.storage.local.get('tgTempMsgs'); const L = r.tgTempMsgs || []; L.push({ c: chat, id: m.message_id, t: Date.now() }); await browser.storage.local.set({ tgTempMsgs: L.slice(-2000) }); } catch (e) {}
  }
  return m;
}
async function tgCleanTemp(force) {
  if (!TG.token || !tgActive()) return;
  const r = await browser.storage.local.get('tgTempMsgs'); const L = r.tgTempMsgs || []; if (!L.length) return;
  const now = Date.now(), keep = [], by = {};
  L.forEach((x) => {
    if (now - x.t > 47 * 3600e3) return;                 // Telegram даёт боту удалять только за последние 48 ч
    if (force || now - x.t > 30 * 60e3) (by[x.c] = by[x.c] || []).push(x.id); else keep.push(x);
  });
  for (const [c, ids] of Object.entries(by)) {
    for (let i = 0; i < ids.length; i += 100) {
      const part = ids.slice(i, i + 100);
      await tgApi('deleteMessages', { chat_id: c, message_ids: part }).catch(async () => { for (const id of part) await tgApi('deleteMessage', { chat_id: c, message_id: id }).catch(() => {}); });
    }
  }
  await browser.storage.local.set({ tgTempMsgs: keep });
}
browser.alarms.create('dh-clean', { delayInMinutes: 5, periodInMinutes: 60 });
browser.alarms.onAlarm.addListener((a) => { if (a.name === 'dh-clean') tgLoad().then(() => tgCleanTemp()).catch(() => {}); });


// ================= Компьютеры DIR HELPER: отдельный закрытый канал =================
// Синхронизация добровольная; не читаем историю браузера, IP, заявки или токен в реестр.
const DH_PC_MARK = 'DIR HELPER · компьютеры · v1\n';
const DH_PC_TTL = 30 * 864e5, DH_PC_ONLINE = 4 * 60e3;
let dhPcBusy = false, dhPcTimer = null, dhPcPromise = null;
const dhPcName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,32);
function dhPcChatId(s) {
  s = String(s || '').trim();
  if (/^-100\d{5,16}$/.test(s)) return s;
  const m = s.match(/^https:\/\/t\.me\/c\/(\d{5,16})\/\d+(?:[/?#].*)?$/i);
  return m ? '-100' + m[1] : '';
}
function dhPcParse(msg) {
  if (!msg || typeof msg.text !== 'string' || !msg.text.startsWith(DH_PC_MARK)) throw new Error('В закрепе нет служебного реестра DIR HELPER');
  let data; try { data = JSON.parse(msg.text.slice(DH_PC_MARK.length)); } catch(e) { throw new Error('Реестр повреждён'); }
  if (!data || data.v !== 1 || !Array.isArray(data.pcs) || data.pcs.length > 40) throw new Error('Неизвестный формат реестра');
  return data.pcs.filter(x => x && /^[A-Z0-9-]{4,40}$/i.test(x.id) && Number.isFinite(x.last) && x.last > 0).map(x => ({
    id: x.id, name: dhPcName(x.name), ver: String(x.ver || '').slice(0,16), last: x.last,
    bot: ['off','on','standby','active','paused'].includes(x.bot) ? x.bot : 'off'
  }));
}
function dhPcMerge(...lists) {
  const now = Date.now(), map = new Map();
  for (const xs of lists) for (const x of xs || []) {
    if (!x || x.last < now - DH_PC_TTL || x.last > now + 5 * 60e3) continue;
    if (!map.has(x.id) || map.get(x.id).last <= x.last) map.set(x.id,x);
  }
  return [...map.values()].sort((a,b)=>b.last-a.last);
}
const dhPcText = (pcs) => DH_PC_MARK + JSON.stringify({v:1,pcs});
async function dhPcCall(token,method,params) {
  if (!token) throw new Error('Настройте общий токен Telegram-бота');
  const ac = new AbortController(), timeout = setTimeout(()=>ac.abort(),12000);
  try {
    const r = await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(params),signal:ac.signal});
    const j = await r.json();
    if (!j.ok) {
      const err = new Error(j.error_code === 429 ? 'Telegram ограничил частоту запросов' : j.error_code === 403 ? 'У бота нет доступа к каналу' : j.error_code === 400 ? 'Проверьте ID канала и права бота' : 'Ошибка Telegram ('+j.error_code+')');
      err.code=j.error_code; err.notModified=/message is not modified/i.test(j.description || ''); throw err;
    }
    return j.result;
  } catch(e) { if(e.name==='AbortError') throw new Error('Telegram не ответил за 12 секунд'); if(e.code) throw e; throw new Error('Нет связи с Telegram'); }
  finally { clearTimeout(timeout); }
}
async function dhPcLocal() {
  const s = await browser.storage.local.get(['dhInstance','dhPcName','dhPcChannel','tg','tgDiag','tgHere','dhPcCache']);
  // Сохраняем существующий код /версия, не снимаем системный hostname.
  let id = s.dhInstance;
  if (!id) { id = crypto.randomUUID().replace(/-/g,'').slice(0,12).toUpperCase(); await browser.storage.local.set({dhInstance:id}); }
  const recent = s.tgDiag && s.tgDiag.ok && Date.now()-s.tgDiag.ok < 90e3;
  const bot = s.tgHere !== true ? 'off' : TG_PAUSED ? 'paused' : recent ? 'active' : s.tgDiag && s.tgDiag.standby ? 'standby' : 'on';
  return {s,token:(s.tg || {}).token || '',channel:s.dhPcChannel || '',self:{id,name:dhPcName(s.dhPcName)||('ПК '+id),ver:browser.runtime.getManifest().version,last:Date.now(),bot}};
}
async function dhPcRead(token,channel) {
  const chat = await dhPcCall(token,'getChat',{chat_id:channel});
  if (chat.type!=='channel' || chat.username || (chat.active_usernames || []).length) throw new Error('Нужен закрытый канал Telegram без публичного адреса');
  return chat;
}
async function dhPcSync() {
  if(dhPcPromise) return dhPcPromise;
  dhPcPromise=(async()=>{
    const local=await dhPcLocal(), {s,self,token,channel}=local;
    if (!channel) return {ok:true,configured:false,self,pcs:[self]};
    const key=channel;
    try {
      const chat=await dhPcRead(token,key), msg=chat.pinned_message;
      let pcs=dhPcParse(msg);
      const cache=s.dhPcCache && s.dhPcCache.channel===key && s.dhPcCache.mid===msg.message_id ? s.dhPcCache.pcs : [];
      pcs=dhPcMerge(pcs,cache,[self]);
      const body=dhPcText(pcs);
      if (pcs.length>30 || body.length>3900) throw new Error('Реестр заполнен (не более 30 ПК)');
      try { await dhPcCall(token,'editMessageText',{chat_id:key,message_id:msg.message_id,text:body}); }
      catch(e){ if(!e.notModified) throw e; }
      // Одновременные записи возможны: читаем результат и сохранить последнее увиденное.
      const actual=await dhPcRead(token,key);
      if(!actual.pinned_message || actual.pinned_message.message_id!==msg.message_id) throw new Error('Закреп реестра изменился');
      const read=dhPcParse(actual.pinned_message), merged=dhPcMerge(pcs,read);
      const visible=read.find(x=>x.id===self.id && x.last>=self.last);
      await browser.storage.local.set({dhPcCache:{channel:key,mid:msg.message_id,pcs:merged,at:Date.now()}});
      return {ok:true,configured:true,channel:key,self,pcs:merged,at:Date.now(),pending:!visible};
    } catch(e) {
      const cache=s.dhPcCache && s.dhPcCache.channel===key ? s.dhPcCache : null;
      return {ok:false,configured:true,channel:key,self,pcs:dhPcMerge(cache && cache.pcs,[self]),at:cache && cache.at,err:e.message};
    }
  })().finally(()=>{dhPcPromise=null;});
  return dhPcPromise;
}
async function dhPcSetup(m) {
  if(dhPcBusy) throw new Error('Настройка уже выполняется');
  dhPcBusy=true;
  try {
    if(dhPcPromise) await dhPcPromise;
    const local=await dhPcLocal(), key=dhPcChatId(m.channel), name=dhPcName(m.name);
    if(!key) throw new Error('Вставьте ID -100… или ссылку на сообщение t.me/c/…');
    const chat=await dhPcRead(local.token,key);
    if(!chat.pinned_message) {
      if(m.create!==true) throw new Error('Реестр ещё не создан. Создайте его один раз на первом ПК.');
      const text=dhPcText([]);
      const msg=await dhPcCall(local.token,'sendMessage',{chat_id:key,text,disable_notification:true});
      try { await dhPcCall(local.token,'pinChatMessage',{chat_id:key,message_id:msg.message_id,disable_notification:true}); }
      catch(e){ throw new Error('Не удалось закрепить реестр. Дайте боту право редактировать сообщения.'); }
      const verify=await dhPcRead(local.token,key);
      if(!verify.pinned_message || verify.pinned_message.message_id!==msg.message_id) throw new Error('Закреп не подтверждён');
      dhPcParse(verify.pinned_message);
    } else { dhPcParse(chat.pinned_message); }
    await browser.storage.local.set({dhPcChannel:key,dhPcName:name});
    await browser.storage.local.remove('dhPcCache');
  } finally {dhPcBusy=false;}
  return dhPcSync();
}
function dhPcSchedule() {
  clearTimeout(dhPcTimer);
  dhPcTimer=setTimeout(async()=>{try{if(!dhPcBusy && (await browser.storage.local.get('dhPcChannel')).dhPcChannel) await dhPcSync();}catch(e){}finally{dhPcSchedule();}},60000+Math.random()*20000);
}
dhPcSchedule();
browser.runtime.onMessage.addListener(m=>{
  if(!m || !m.dhPc) return;
  const run=async()=>{
    if(m.dhPc==='setup') return dhPcSetup(m);
    if(m.dhPc==='name') {await browser.storage.local.set({dhPcName:dhPcName(m.name)}); if(dhPcPromise) await dhPcPromise; return dhPcSync();}
    if(m.dhPc==='disconnect') {if(dhPcPromise) await dhPcPromise; await browser.storage.local.remove(['dhPcChannel','dhPcCache']); return dhPcSync();}
    if(m.dhPc==='list') return dhPcSync();
    throw new Error('Неизвестная команда');
  };
  return run().catch(e=>({ok:false,err:e.message}));
});


// Город филиала — из CRM, а не поле ручной настройки карты.
// Сначала используем колонку «Город» заявки; при её отсутствии — город в
// таблице «Зарплата директора», как в действующей аналитике DIR HELPER.
// Не выбираем случайный город при неоднозначных данных.
let dhMapBranchCache=null;
async function dhMapBranchCity() {
  const now=Date.now();
  if(dhMapBranchCache && now-dhMapBranchCache.at<15*60e3)return dhMapBranchCache.value;
  const empty={city:'',source:''};
  try {
    const base='https://mnc-lead-centre.ru';
    const list=await fetch(base+'/admin/domain/customer-request/index',{credentials:'include',cache:'no-store'});
    if(!list.ok || /\/login\b/i.test(list.url))return empty;
    const doc=new DOMParser().parseFromString(await list.text(),'text/html');
    // Текущий выбранный город в фильтре CRM, если такой есть.
    const options=[...doc.querySelectorAll('select')].filter(sel=>/город|city/i.test(
      [sel.name,sel.id,sel.closest('label')?.textContent||''].join(' ')
    )).map(sel=>sel.options[sel.selectedIndex]).filter(Boolean)
      .map(o=>String(o.textContent||'').replace(/\s+/g,' ').trim())
      .filter(x=>x && !/^(все|выбрать|любой|город|не выбрано)/i.test(x));
    if(new Set(options).size===1){
      const value={city:options[0],source:'Выбранный город в CRM'};
      dhMapBranchCache={at:now,value};return value;
    }
    const a=[...doc.querySelectorAll('a[href]')].find(a=>/^зарплата\s+директора$/i.test((a.textContent||'').trim()));
    if(!a)return empty;
    const url=new URL(a.getAttribute('href'),base);
    if(url.origin!==base)return empty;
    const res=await fetch(url.href,{credentials:'include',cache:'no-store'});
    if(!res.ok||/\/login\b/i.test(res.url))return empty;
    const salary=new DOMParser().parseFromString(await res.text(),'text/html');
    for(const table of salary.querySelectorAll('table')){
      const head=[...table.querySelectorAll('thead tr')].map(tr=>[...tr.cells].map(c=>(c.textContent||'').trim().toLowerCase())).sort((a,b)=>b.length-a.length)[0]||[];
      const iCity=head.findIndex(x=>/^город$/.test(x)), iGross=head.findIndex(x=>/общий\s+инкас/.test(x));
      if(iCity<0||iGross<0)continue;
      const cityRows=[...table.querySelectorAll('tbody tr')].filter(tr=>/^\d+$/.test((tr.cells[0]?.textContent||'').trim()))
        .map(tr=>(tr.cells[iCity]?.textContent||'').trim()).filter(c=>c&&!/итого|регионал/i.test(c));
      if(new Set(cityRows).size===1){
        const value={city:cityRows[0],source:'CRM · Зарплата директора'};
        dhMapBranchCache={at:now,value};return value;
      }
    }
  }catch(e){ /* не подставляем выдуманный город */ }
  dhMapBranchCache={at:now,value:empty};
  return empty;
}
// Карта диспетчера: только заявки, адрес, статус и назначенный мастер.
// Запрашивается по клику в карте; данные клиентов и телефоны не передаются.
async function dhMapOrders() {
  const all=[], seen=new Set(), maxPages=12;
  let pages=0, partial=false;
  for(let page=1; page<=maxPages; page++) {
    let rows;
    try { rows=await listRows(page); }
    catch(e){ if(!pages) throw e; partial=true; break; }
    if(!rows.length) { if(!pages) throw new Error('В CRM не обнаружен список заявок. Проверьте авторизацию.'); break; }
    const fresh=rows.filter(r=>r.id && !seen.has(r.id));
    if(!fresh.length) break;
    pages++;
    fresh.forEach(r=>{seen.add(r.id);all.push(r);});
    if(page===maxPages && rows.length>=20) partial=true;
  }
  const status=s=>String(s||'').trim().toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ');
  const waiting=s=>/^(ожидает|новая|не назначена|создана)(\s|$)/i.test(s);
  // «В работе СД» — отдельный поток, на карте диспетчера не показываем.
  const busy=s=>/^в (работе|пути)(\s|$)/i.test(s) && !/^в работе\s+сд(?:\s|$|[(:.,/-])/i.test(s);
  const orders=all.filter(r=>{
    const st=status(r.st);
    // В ожидании — только заявки на сегодняшний день по колонке «Время заявки», не дате создания.
    return (waiting(st) && isToday(r.time)) || (busy(st) && !!r.master);
  }).map(r=>({
    id:String(r.id),status:String(r.st||'').slice(0,80),
    address:String(r.addr||'').slice(0,240),
    master:String(r.master||'').slice(0,100),
    type:String(r.type||'').slice(0,90),
    time:String(r.time||'').slice(0,48),
    city:String(r.city||'').slice(0,80),
    kind:busy(status(r.st))?'master':'new'
  }));
  const unique=[...new Set(orders.map(r=>r.city.trim()).filter(Boolean))];
  const branch=unique.length===1 ? {city:unique[0],source:'CRM · колонка Город'} : await dhMapBranchCity();
  // Передаём каждой заявке город, установленный CRM, сохраняя собственный город строки.
  orders.forEach(r=>{if(!r.city)r.city=branch.city||'';});
  return {ok:true,orders,city:branch.city,citySource:branch.source,scanned:all.length,pages,partial,checkedAt:Date.now()};
}
browser.runtime.onMessage.addListener(m => {
  if(!m || m.dhDispatchMap!=='orders') return;
  return dhMapOrders().catch(e=>({ok:false,err:String(e&&e.message||e)}));
});




// Автокарта: Photon без CORS напрямую из фоновой части Firefox. Адреса
// передаются геокодеру только после явного разрешения в настройках карты.
browser.runtime.onMessage.addListener(m => {
  if(!m || !m.dhMapGeocode) return;
  return (async()=>{
    const permission=await browser.storage.local.get('dhAutoMapConsent');
    if(permission.dhAutoMapConsent!==true) return {ok:false,error:'Не дано разрешение на поиск адресов'};
    const req=m.dhMapGeocode,endpoint=String(req.endpoint||'');
    if(!['api','structured'].includes(endpoint))return {ok:false,error:'Недопустимый тип поиска'};
    const opts=req.params&&typeof req.params==='object'?req.params:{};
    const allowed=['q','city','street','housenumber','countrycode','limit','lat','lon','zoom'];
    const query=new URLSearchParams();
    for(const k of allowed){
      if(opts[k]!=null){
        const value=String(opts[k]).slice(0,280);
        if(k==='limit'&&(+value>10||+value<1))return {ok:false,error:'Недопустимое число результатов'};
        query.set(k,value);
      }
    }
    if(query.toString().length>650)return {ok:false,error:'Слишком длинный запрос'};
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12500);
    try{
      const response=await fetch('https://photon.komoot.io/'+endpoint+'?'+query.toString(),
        {method:'GET',credentials:'omit',cache:'no-store',signal:controller.signal});
      if(!response.ok)return {ok:false,error:'Photon HTTP '+response.status};
      const data=await response.json();
      return {ok:true,features:(Array.isArray(data.features)?data.features:[]).slice(0,10)};
    }catch(e){return {ok:false,error:e?.name==='AbortError'?'Photon не ответил за 12 секунд':String(e?.message||e)};}
    finally{clearTimeout(timer);}
  })();
});


// ===== Геоаналитика «Реклама»: заявки именно из нашей рекламы =====
// Правило классификации точно такое же, как в dhTodayCounts: колонка «П»
// должна явно обозначать отсутствие партнёра. Неопределённые не считаются
// собственными; иначе карта искусственно завысила бы эффективность рекламы.
// Считаем по «Создано (лок)», если столбец доступен, иначе «Время заявки».
function dhAdsDateParts(v) {
  const s=String(v||''),iso=s.match(/(?:^|[^\d])(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/),
    dmy=s.match(/(?:^|[^\d])(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  const a=iso?[+iso[1],+iso[2],+iso[3],+(iso[4]||0),+(iso[5]||0)]:
    dmy?[(+dmy[3]<100?2000 + +dmy[3]:+dmy[3]),+dmy[2],+dmy[1],+(dmy[4]||0),+(dmy[5]||0)]:null;
  if(!a)return null;
  const [y,m,d,h,mi]=a,checked=new Date(y,m-1,d,h,mi);
  if(checked.getFullYear()!==y||checked.getMonth()!==m-1||checked.getDate()!==d ||
     h>23||mi>59||y<2020)return null;
  return {ym:y+'-'+String(m).padStart(2,'0'),epoch:checked.getTime()};
}
let dhAdsMapCache=new Map(),dhAdsMapTask=new Map();
async function dhAdsMapOrders(offset) {
  offset=Number(offset);
  if(![0,-1].includes(offset))throw Error('Разрешены только текущий и прошлый месяц');
  const now=new Date(),date=new Date(now.getFullYear(),now.getMonth()+offset,1),
    ym=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
  const ck='scan-v5:'+ym,cached=dhAdsMapCache.get(ck);
  if(cached&&cached.result.complete&&Date.now()-cached.at<4*60e3)return cached.result;
  if(dhAdsMapTask.has(ck))return dhAdsMapTask.get(ck);
  const task=(async()=>{
    // Previous algorithm stopped at 100 pages and assumed pages were sorted by
    // "Создано (лок)". Real CRM can sort by another column: that silently loses
    // most of last month's own applications. Never mark a capped scan as complete.
    const seen=new Set(),orders=[],maxPages=600,groupSize=4,deadline=Date.now()+140000;
    let pages=0,partial=false,unknown=0,partners=0,undated=0,matched=0,
      scanned=0,sortingDesc=false,lastEpoch=Infinity,olderStreak=0,
      finished=false,finishReason='',dateField='',metaTotal=0,querySort='',
      resultPage=null,sortingConsistent=true,sortObserved=0,duplicates=0,
      dateFallback=0,fromLocal=0,missingLocal=0,missingLocalForPeriod=0,noAddress=0,scannedWithDate=0,sourceMismatch=0,
      filterApplied=false,filterFields=[],filterCandidates=0,filterAttempted=0,defaultTotal=0,defaultMonthly=0,filteredTotal=0;
    let first=await dhFetchCountPage(1,'',null,ym),filterUrl='';
    if(!first.rows.length)throw Error('CRM не вернула список заявок');
    if(!first.dates.partner)throw Error('CRM не показывает колонку «П»: нельзя подтвердить СВОИ заявки');
    if(!(first.dates.createdLocal||first.dates.created))throw Error('CRM не показывает дату заявки');
    if(!first.heads.some(h=>/^адрес/i.test(h)))throw Error('CRM не показывает адрес заявки');
    defaultTotal=first.total||first.rows.length;
    defaultMonthly=first.rows.filter(r=>{
      const d=dhAdsDateParts(r.created)||dhAdsDateParts(r.createdLocal);
      return d?.ym===ym;
    }).length;
    const candidates=first.monthSearch||[];
    filterCandidates=candidates.length;
    // The unfiltered list is often '37 total' because CRM applies a recent
    // period or status scope by default. Try the real GET form date fields.
    for(const cand of candidates){
      try {
        filterAttempted++;
        const preview=await dhFetchCountPage(1,'',{url:cand.url});
        if(!preview.dates.partner||!preview.dates.created||!preview.rows.length)continue;
        const hits=preview.rows.filter(r=>{
          const d=dhAdsDateParts(r.created)||dhAdsDateParts(r.createdLocal);
          return d?.ym===ym;
        }).length;
        const pageTotal=preview.total||preview.rows.length;
        // The CRM must actually respond with a different set, and the
        // month filter must improve coverage of the requested month.
        if((pageTotal>defaultTotal||hits>defaultMonthly) &&
            (hits>0||pageTotal>defaultTotal)){
          first=preview;filterApplied=true;filterFields=cand.fieldNames||[];
          filterUrl=cand.url;filteredTotal=pageTotal;
          break;
        }
      }catch(_){ /* Try other date-range controls without guessing URL keys. */ }
    }
    dateField=first.dates.created?'Время заявки (резерв: Создано лок)':'Создано (лок)';
    // Native sort may preserve/change server filters; always pass the
    // selected list URL. Reject a sorted result that drops month coverage.
    if(first.dateSort){
      try{
        const sorted=await dhFetchCountPage(1,first.dateSort,filterUrl?{url:filterUrl}:null);
        const oldHits=first.rows.filter(r=>(dhAdsDateParts(r.created)||dhAdsDateParts(r.createdLocal))?.ym===ym).length;
        const newHits=sorted.rows.filter(r=>(dhAdsDateParts(r.created)||dhAdsDateParts(r.createdLocal))?.ym===ym).length;
        if(sorted.rows.length && sorted.dates.partner && newHits>=oldHits){
          first=sorted;querySort=sorted.dateSort||first.dateSort;sortingDesc=true;
        }
      }catch(_){querySort='';sortingDesc=false;}
    }
    metaTotal=first.total||0;
    const paging=first.paging|| (filterUrl?{url:filterUrl,key:'page'}:null);
    let lastPageSize=first.rows.length;
    const publish=()=>{
      if(typeof browser==='undefined'||!browser.runtime?.sendMessage)return;
      browser.runtime.sendMessage({dhAdsMapProgress:{
        period:ym,pages,scanned,own:orders.length,matched,unknown,undated,
        fallback:dateFallback,fromLocal,missingLocal,missingLocalForPeriod,sourceMismatch,partners,noAddress,
        filterApplied,filterCandidates,defaultTotal,filteredTotal,
        total:metaTotal,sort:!!querySort
      }}).catch(()=>{});
    };
    const process=(page,pageNo)=>{
      pages++;
      if(pageNo>1&&!page.rows.length){finished=true;finishReason='empty';return;}
      if(pageNo===1)lastPageSize=page.rows.length;
      let dated=0,older=0,newer=0,added=0;
      for(const row of page.rows){
        if(!row.id||seen.has(row.id))continue;
        seen.add(row.id);added++;scanned++;
        // Per-row fallback is essential: CRM exposes «Создано (лок)» as a
        // column but its value can be empty in older/closed orders.
        // Previously all such rows disappeared from the chosen month.
        const local=dhAdsDateParts(row.createdLocal);
        const crm=dhAdsDateParts(row.created);
        // «Время заявки» is the customer-contact date; it is the right
        // attribution date for advertising. Fall back to the local create date.
        const d=crm||local;
        const raw=crm?row.created:row.createdLocal;
        if(!d){undated++;continue;}
        if(crm){if(!local)missingLocal++;if(local&&crm.ym!==local.ym)sourceMismatch++;}
        else {dateFallback++;}
        if(local)fromLocal++;
        scannedWithDate++;
        dated++;
        if(d.epoch>lastEpoch+60000)sortingConsistent=false;
        lastEpoch=d.epoch;
        sortObserved++;
        if(d.ym<ym){older++;continue;}
        if(d.ym>ym){newer++;continue;}
        matched++;
        if(crm&&!local)missingLocalForPeriod++;
        if(row.partner===true){partners++;continue;}
        if(row.partner===null){unknown++;continue;}
        if(row.partner===false){
          if(!String(row.address||'').trim())noAddress++;
          orders.push({
          id:String(row.id),address:String(row.address||'').slice(0,240),
          city:String(row.city||'').slice(0,80),
          date:String(raw||'').slice(0,48),
          status:String(row.status||'').slice(0,80)
          });
        }
      }
      if(!added){duplicates++;}else duplicates=0;
      if(dated && older===dated && newer===0 && querySort && sortingConsistent)
        olderStreak++;
      else olderStreak=0;
      // Only safe when server explicitly sorted by *the same* date column
      // and the chronological order was verified across observed records.
      // Do not stop merely because several consecutive pages contain older
      // dates: a CRM sort may use a different underlying timestamp. Only the
      // actual end of pagination or the declared total can prove completion.
      // A repeated page is NOT success; warn instead of inventing 0 results.
      if(duplicates>=3 && !finished){
        partial=true;finished=true;finishReason='repeated-pages';
      }
      if(metaTotal && seen.size>=metaTotal){
        finished=true;finishReason='total';
      }
      // A short page alone does not establish that the CRM ran out of records.
    };
    process(first,1);publish();
    for(let start=2;start<=maxPages&&!finished;start+=groupSize){
      if(Date.now()>deadline){partial=true;finishReason='time-limit';break;}
      const ids=Array.from({length:Math.min(groupSize,maxPages-start+1)},(_,i)=>start+i);
      const results=await Promise.all(ids.map(async id=>{
        try{return await dhFetchCountPage(id,querySort,paging);}
        catch(e){return {err:String(e&&e.message||e)};}
      }));
      for(let j=0;j<results.length;j++){
        const page=results[j],pageNo=ids[j];
        if(page.err){partial=true;finished=true;finishReason='crm-error';break;}
        if(!page.rows.length){
          finished=true;finishReason='empty';
          // If the server advertised more rows, empty intermediate page
          // suggests filtering/pagination is inconsistent.
          if(metaTotal&&seen.size<metaTotal)partial=true;
          break;
        }
        process(page,pageNo);
        if(pageNo===maxPages&&!finished){partial=true;finished=true;finishReason='page-limit';}
        if(finished)break;
      }
      publish();
    }
    if(!finished && !partial){partial=true;finishReason='page-limit';}
    const branch=await dhMapBranchCity();
    for(const order of orders)if(!order.city)order.city=branch.city||'';
    // Never call a tiny default CRM list an authoritative month total.
    // The explicit month filter is needed to validate a limited source.
    if(!filterApplied && defaultTotal<100 && offset===-1){
      partial=true;
      finishReason='default-list-limited';
    }
    const complete=!partial&&(finishReason==='empty'||finishReason==='total');
    const result={ok:true,period:ym,orders,city:branch.city,source:dateField,
      own:orders.length,partners,unknown,undated,matched,scanned,pages,partial:!complete,
      dateFallback,fromLocal,missingLocal,missingLocalForPeriod,noAddress,sourceMismatch,scannedWithDate,
      complete,finishReason,total:metaTotal,sorted:!!querySort,scanVersion:5,
      pagingKey:paging?.key||'page',pagingDetected:!!paging,
      filterApplied,filterFields,filterCandidates,filterAttempted,defaultTotal,defaultMonthly,filteredTotal,
      checkedAt:Date.now()};
    // Never use a partial result as an authoritative count. Explicit force
    // refresh can also bypass this memoized snapshot.
    if(complete)dhAdsMapCache.set(ck,{at:Date.now(),result});
    return result;
  })().finally(()=>dhAdsMapTask.delete(ck));
  dhAdsMapTask.set(ck,task);
  return task;
}
browser.runtime.onMessage.addListener(m=>{
  if(!m||m.dhAdsMap!=='orders')return;
  return (async()=>{
    if(![0,-1].includes(Number(m.offset)))throw Error('Недопустимый месяц');
    const now=new Date(),date=new Date(now.getFullYear(),now.getMonth()+Number(m.offset),1);
    const period=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0');
    const result=await DHAdsHistory.collect(period,DHAdsHistory.read);
    const branch=await dhMapBranchCity().catch(()=>({city:''}));
    result.city=branch.city||'';
    for(const order of result.orders)if(!order.city)order.city=result.city;
    return result;
  })().catch(e=>({ok:false,err:String(e&&e.message||e)}));
});


// Authenticated tab relay for advertising history: the map runs as a
// moz-extension page, whereas the monthly CRM report reader is a content script.
// Route only to the same tab's top-level CRM frame; never expose report rows
// to arbitrary web sites or unrelated browser tabs.
browser.runtime.onMessage.addListener((message,sender)=>{
  if(!message||message.dhAdsHistoryBridge!=='inspect')return;
  const url=String(sender?.url||'');
  if(!url.startsWith(browser.runtime.getURL('ads-map.html').split('?')[0]))
    return Promise.resolve({ok:false,error:'Запрос не из карты DIR HELPER'});
  if(![0,-1].includes(Number(message.offset)))
    return Promise.resolve({ok:false,error:'Недопустимый месяц'});
  return (async()=>{
    let tabId=sender?.tab?.id;
    if(!tabId){
      const tabs=await browser.tabs.query({url:'*://*.mnc-lead-centre.ru/*'});
      const tab=tabs.find(t=>t.active)|| (tabs.length===1?tabs[0]:null);
      tabId=tab?.id;
    }
    if(!tabId)return {ok:false,error:'Не найдена активная вкладка CRM для исторического отчёта'};
    // A report may take time, but the client must never wait forever.
    // Distinguish a timed-out report from a genuinely empty month.
    let timer;
    try {
      return await Promise.race([
        browser.tabs.sendMessage(tabId,
          {dhAdsHistoryBridge:'inspect',offset:Number(message.offset)},
          {frameId:0}),
        new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,error:'Исторический отчёт не ответил за 110 секунд. Источник CRM недоступен или слишком медленный.'}),110000);})
      ]);
    } finally {clearTimeout(timer); }
  })().catch(e=>({ok:false,error:'Не удалось открыть исторический отчёт CRM: '+String(e?.message||e).slice(0,130)}));
});
