const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  try {
    tg.setHeaderColor('secondary_bg_color');
    tg.setBackgroundColor('secondary_bg_color');
  } catch (e) {}
}
const haptic = (type) => { try { tg && tg.HapticFeedback.impactOccurred(type || 'light'); } catch (e) {} };
const notif = (type) => { try { tg && tg.HapticFeedback.notificationOccurred(type); } catch (e) {} };

const key = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const todayKey = () => key(new Date());

const SUPABASE_URL = 'https://' + 'ievrnbotjvaosrulmgsu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_G2bA_p5pGBA3SEhiiNvhIg_DaQ9d6CS';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const tgUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
const userId = String(tgUser && tgUser.id != null ? tgUser.id : 12345);

let habits = [];
let reminderTime = '';
let ready = false;

function asTime(value) {
  if (!value) return '';
  const m = String(value).match(/^(\d{2}):(\d{2})/);
  return m ? m[1] + ':' + m[2] : '';
}

async function load() {
  const reminder = document.getElementById('reminder');
  try {
    const { data, error } = await db
      .from('user_habits')
      .select('habits, reminder_time')
      .eq('user_id', userId)
      .maybeSingle();
    const rows = !error && data && Array.isArray(data.habits) ? data.habits : [];
    habits = rows.map(h => ({
      id: String(h.id),
      name: h.name,
      done: Array.isArray(h.done) ? h.done : []
    }));
    reminderTime = !error && data ? asTime(data.reminder_time) : '';
  } catch (e) {
    habits = [];
    reminderTime = '';
  }
  reminder.value = reminderTime;
  reminder.disabled = false;
  ready = true;
  render();
}

async function save() {
  if (!ready) return;
  await db.from('user_habits').upsert({
    user_id: userId,
    habits,
    reminder_time: reminderTime || null
  }, { onConflict: 'user_id' });
}

function streak(h) {
  let n = 0, i = h.done.includes(todayKey()) ? 0 : 1;
  while (h.done.includes(key(daysAgo(i)))) { n++; i++; }
  return n;
}
function plural(n, a, b, c) {
  const m = n % 100, k = n % 10;
  if (m > 10 && m < 20) return c;
  return k === 1 ? a : (k > 1 && k < 5 ? b : c);
}

function toggle(id) {
  const h = habits.find(x => x.id === id);
  if (!h) return;
  const t = todayKey();
  const i = h.done.indexOf(t);
  if (i >= 0) { h.done.splice(i, 1); haptic('light'); }
  else { h.done.push(t); notif('success'); }
  save(); render();
}
function remove(id) {
  const go = () => { habits = habits.filter(x => x.id !== id); save(); render(); };
  if (tg && tg.showConfirm) tg.showConfirm('Удалить привычку вместе с историей?', ok => { if (ok) go(); });
  else if (confirm('Удалить привычку?')) go();
}

const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

function render() {
  const list = document.getElementById('list');
  list.textContent = '';
  const t = todayKey();

  if (!habits.length) {
    const e = document.createElement('div');
    e.className = 'empty';
    e.textContent = 'Пока пусто. Добавьте первую привычку ниже.';
    list.replaceWith(e); e.id = 'list';
  } else if (list.tagName !== 'UL') {
    const ul = document.createElement('ul'); ul.id = 'list'; list.replaceWith(ul);
    return render();
  }

  const ul = document.getElementById('list');
  if (ul.tagName === 'UL') {
    habits.forEach(h => {
      const done = h.done.includes(t);
      const li = document.createElement('li');
      if (done) li.className = 'done';

      const btn = document.createElement('button');
      btn.className = 'check';
      btn.setAttribute('aria-label', done ? 'Снять отметку' : 'Отметить выполненной');
      btn.innerHTML = CHECK;
      btn.onclick = () => toggle(h.id);

      const info = document.createElement('div');
      info.className = 'info';
      const name = document.createElement('div');
      name.className = 'name';
      name.textContent = h.name;
      const s = streak(h);
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = s ? 'Серия: ' + s + ' ' + plural(s, 'день', 'дня', 'дней') : 'Серия начнётся сегодня';
      const week = document.createElement('div');
      week.className = 'week';
      for (let i = 6; i >= 0; i--) {
        const d = document.createElement('span');
        if (h.done.includes(key(daysAgo(i)))) d.className = 'on';
        if (i === 0) d.className += ' today';
        week.appendChild(d);
      }
      info.append(name, meta, week);

      const del = document.createElement('button');
      del.className = 'del';
      del.setAttribute('aria-label', 'Удалить');
      del.textContent = '×';
      del.onclick = () => remove(h.id);

      li.append(btn, info, del);
      ul.appendChild(li);
    });
  }

  const total = habits.length;
  const n = habits.filter(h => h.done.includes(t)).length;
  document.getElementById('bar').style.width = (total ? n / total * 100 : 0) + '%';
  document.getElementById('summary').textContent = total ? 'Сегодня выполнено ' + n + ' из ' + total : '';
}

document.getElementById('date').textContent =
  new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });

document.getElementById('reminder').addEventListener('change', () => {
  reminderTime = asTime(document.getElementById('reminder').value);
  haptic('light');
  save();
});

document.getElementById('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('input');
  const name = input.value.trim();
  if (!name) return;
  habits.push({ id: Date.now().toString(36), name, done: [] });
  input.value = '';
  haptic('medium');
  save(); render();
});

load();
