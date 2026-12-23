'use strict';

const APP_VERSION = '1.0.0';
const STORE_KEY = 'calorie-log-v1';
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const DAY_MS = 86400000;

/* ---------- storage ---------- */

function emptyData() {
  return { version: 1, settings: { target: null, unit: 'lb' }, meals: [], weights: [] };
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return emptyData();
    return normalize(JSON.parse(raw));
  } catch (e) {
    console.error(e);
    return emptyData();
  }
}

function normalize(d) {
  const out = emptyData();
  if (!d || typeof d !== 'object') return out;
  const s = d.settings || {};
  out.settings.target = Number.isFinite(+s.target) && +s.target > 0 ? Math.round(+s.target) : null;
  out.settings.unit = s.unit === 'kg' ? 'kg' : 'lb';
  out.meals = (Array.isArray(d.meals) ? d.meals : [])
    .filter(m => m && isDateKey(m.date) && Number.isFinite(+m.cal) && +m.cal > 0)
    .map(m => ({
      id: String(m.id || uid()),
      date: m.date,
      cal: Math.round(+m.cal),
      label: MEALS.includes(m.label) ? m.label : '',
      time: Number.isFinite(+m.time) ? +m.time : Date.now()
    }));
  out.weights = (Array.isArray(d.weights) ? d.weights : [])
    .filter(w => w && isDateKey(w.date) && Number.isFinite(+w.value) && +w.value > 0)
    .map(w => ({ id: String(w.id || uid()), date: w.date, value: Math.round(+w.value * 10) / 10 }));
  return out;
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(data));
  } catch (e) {
    toast('Could not save. Storage may be full.');
  }
}

let data = load();

/* ---------- helpers ---------- */

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isDateKey(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function dateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(k, n) {
  const d = parseKey(k);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

function todayKey() { return dateKey(new Date()); }

function prettyDay(k) {
  const t = todayKey();
  if (k === t) return 'Today';
  if (k === addDays(t, -1)) return 'Yesterday';
  if (k === addDays(t, 1)) return 'Tomorrow';
  return parseKey(k).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function shortDate(k) {
  return parseKey(k).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function fmt(n) { return Math.round(n).toLocaleString(); }
function fmtW(n) { return (Math.round(n * 10) / 10).toFixed(1); }

const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

let toastTimer;
function toast(msg, actionLabel, action) {
  const el = $('#toast');
  el.textContent = msg;
  if (actionLabel) {
    const b = document.createElement('button');
    b.textContent = actionLabel;
    b.onclick = () => { action(); el.classList.remove('show'); };
    el.appendChild(b);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), actionLabel ? 5000 : 2200);
}

/* ---------- tabs ---------- */

function showView(name) {
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === name));
  if (name === 'weight') renderWeight();
  if (name === 'settings') renderSettings();
  window.scrollTo(0, 0);
}

$$('.tab').forEach(t => t.addEventListener('click', () => showView(t.dataset.view)));

/* ---------- food / today ---------- */

let currentDay = todayKey();
let selectedMeal = defaultMeal();

function defaultMeal() {
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  if (h < 10.5) return 'Breakfast';
  if (h < 15) return 'Lunch';
  if (h < 20.5) return 'Dinner';
  return 'Snack';
}

function dayTotal(k) {
  return data.meals.reduce((s, m) => (m.date === k ? s + m.cal : s), 0);
}

function renderChips() {
  $$('#meal-chips .chip').forEach(c => c.classList.toggle('on', c.dataset.meal === selectedMeal));
}

$$('#meal-chips .chip').forEach(c => c.addEventListener('click', () => {
  selectedMeal = selectedMeal === c.dataset.meal ? '' : c.dataset.meal;
  renderChips();
}));

function renderToday() {
  $('#day-label').textContent = prettyDay(currentDay);
  $('#next-day').style.visibility = currentDay >= todayKey() ? 'hidden' : 'visible';

  const total = dayTotal(currentDay);
  const target = data.settings.target;
  $('#total').textContent = fmt(total);

  const line = $('#target-line');
  const fill = $('#bar-fill');
  line.classList.remove('over');
  fill.classList.remove('near', 'over');
  if (target) {
    const left = target - total;
    if (left >= 0) {
      line.innerHTML = `of ${fmt(target)} &middot; <b>${fmt(left)}</b> left`;
    } else {
      line.innerHTML = `of ${fmt(target)} &middot; <b>${fmt(-left)}</b> over`;
      line.classList.add('over');
    }
    const pct = Math.min(100, (total / target) * 100);
    fill.style.width = pct + '%';
    if (total > target) fill.classList.add('over');
    else if (total > target * 0.9) fill.classList.add('near');
  } else {
    line.textContent = 'calories · set a daily target in Settings';
    fill.style.width = total ? '100%' : '0';
  }

  // 7-day average of logged days, ending on the shown day
  let sum = 0, days = 0;
  for (let i = 0; i < 7; i++) {
    const t = dayTotal(addDays(currentDay, -i));
    if (t > 0) { sum += t; days++; }
  }
  $('#avg-line').textContent = days >= 2
    ? `7-day average: ${fmt(sum / days)} (${days} days logged)`
    : '';

  const list = $('#meal-list');
  list.innerHTML = '';
  const meals = data.meals
    .filter(m => m.date === currentDay)
    .sort((a, b) => a.time - b.time);
  for (const m of meals) {
    const li = document.createElement('li');
    const when = new Date(m.time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    li.innerHTML = `<div><div>${m.label || 'Meal'}</div><div class="meta">${when}</div></div><div class="val">${fmt(m.cal)}</div>`;
    li.addEventListener('click', () => editMeal(m.id));
    list.appendChild(li);
  }
  $('#meal-empty').style.display = meals.length ? 'none' : 'block';
}

$('#prev-day').addEventListener('click', () => { currentDay = addDays(currentDay, -1); renderToday(); });
$('#next-day').addEventListener('click', () => {
  if (currentDay < todayKey()) { currentDay = addDays(currentDay, 1); renderToday(); }
});
$('#day-label').addEventListener('click', () => { currentDay = todayKey(); renderToday(); });

$('#add-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('#cal-input');
  const cal = Math.round(+input.value);
  if (!cal || cal <= 0) return;
  // Time: now if logging today, otherwise noon-ish on the shown day so ordering still works
  let time = Date.now();
  if (currentDay !== todayKey()) {
    const d = parseKey(currentDay);
    d.setHours(12, 0, 0, 0);
    time = d.getTime() + data.meals.filter(m => m.date === currentDay).length * 60000;
  }
  data.meals.push({ id: uid(), date: currentDay, cal, label: selectedMeal, time });
  save();
  input.value = '';
  input.blur();
  renderToday();
  toast(`Added ${fmt(cal)}${selectedMeal ? ' · ' + selectedMeal : ''}`);
});

/* ---------- edit dialog ---------- */

const dlg = $('#edit-dialog');
let editing = null;

function editMeal(id) {
  const m = data.meals.find(x => x.id === id);
  if (!m) return;
  editing = { kind: 'meal', id, label: m.label };
  $('#edit-title').textContent = 'Edit entry';
  const chips = $('#edit-chips');
  chips.innerHTML = '';
  chips.style.display = 'flex';
  for (const name of MEALS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (m.label === name ? ' on' : '');
    b.textContent = name;
    b.onclick = () => {
      editing.label = editing.label === name ? '' : name;
      $$('#edit-chips .chip').forEach(c => c.classList.toggle('on', c.textContent === editing.label));
    };
    chips.appendChild(b);
  }
  const v = $('#edit-value');
  v.value = m.cal;
  v.step = '1';
  v.inputMode = 'numeric';
  dlg.showModal();
}

function editWeight(id) {
  const w = data.weights.find(x => x.id === id);
  if (!w) return;
  editing = { kind: 'weight', id };
  $('#edit-title').textContent = 'Weigh-in, ' + shortDate(w.date);
  $('#edit-chips').style.display = 'none';
  const v = $('#edit-value');
  v.value = w.value;
  v.step = '0.1';
  v.inputMode = 'decimal';
  dlg.showModal();
}

dlg.addEventListener('close', () => {
  if (!editing) return;
  const action = dlg.returnValue;
  const val = +$('#edit-value').value;
  if (editing.kind === 'meal') {
    const idx = data.meals.findIndex(x => x.id === editing.id);
    if (idx >= 0) {
      if (action === 'delete') {
        const [removed] = data.meals.splice(idx, 1);
        save();
        toast('Entry deleted', 'Undo', () => { data.meals.push(removed); save(); renderToday(); });
      } else if (action === 'save' && val > 0) {
        data.meals[idx].cal = Math.round(val);
        data.meals[idx].label = editing.label;
        save();
      }
    }
    renderToday();
  } else {
    const idx = data.weights.findIndex(x => x.id === editing.id);
    if (idx >= 0) {
      if (action === 'delete') {
        const [removed] = data.weights.splice(idx, 1);
        save();
        toast('Weigh-in deleted', 'Undo', () => { data.weights.push(removed); save(); renderWeight(); });
      } else if (action === 'save' && val > 0) {
        data.weights[idx].value = Math.round(val * 10) / 10;
        save();
      }
    }
    renderWeight();
  }
  editing = null;
});

/* ---------- weight ---------- */

let range = +(localStorage.getItem('calorie-log-range') || 90);

function sortedWeights() {
  return data.weights.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function withAverage(ws) {
  // 7-day trailing average of weigh-ins (inclusive of the day itself)
  return ws.map((w, i) => {
    const start = addDays(w.date, -6);
    let s = 0, n = 0;
    for (let j = i; j >= 0 && ws[j].date >= start; j--) { s += ws[j].value; n++; }
    return { ...w, avg: s / n };
  });
}

$('#weight-form').addEventListener('submit', e => {
  e.preventDefault();
  const val = +$('#weight-input').value;
  const date = $('#weight-date').value;
  if (!(val > 0) || !isDateKey(date)) return;
  const v = Math.round(val * 10) / 10;
  const existing = data.weights.find(w => w.date === date);
  if (existing) {
    existing.value = v;
    toast(`Updated ${shortDate(date)} to ${fmtW(v)} ${data.settings.unit}`);
  } else {
    data.weights.push({ id: uid(), date, value: v });
    toast(`Logged ${fmtW(v)} ${data.settings.unit}`);
  }
  save();
  $('#weight-input').value = '';
  $('#weight-input').blur();
  renderWeight();
});

$$('#range-seg button').forEach(b => b.addEventListener('click', () => {
  range = +b.dataset.range;
  localStorage.setItem('calorie-log-range', String(range));
  renderWeight();
}));

function renderWeight() {
  const unit = data.settings.unit;
  $('#weight-input').placeholder = `Weight (${unit})`;
  if (!$('#weight-date').value) $('#weight-date').value = todayKey();
  $('#weight-date').max = todayKey();
  $$('#range-seg button').forEach(b => b.classList.toggle('on', +b.dataset.range === range));

  const all = withAverage(sortedWeights());
  const from = range ? addDays(todayKey(), -range) : '0000-00-00';
  const shown = all.filter(w => w.date >= from);

  // stats
  const stats = $('#weight-stats');
  if (all.length) {
    const last = all[all.length - 1];
    let html = `Latest <b>${fmtW(last.value)} ${unit}</b>`;
    if (shown.length >= 2) {
      const delta = shown[shown.length - 1].avg - shown[0].avg;
      const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
      html += ` &middot; trend <b>${sign}${fmtW(Math.abs(delta))}</b> ${range ? 'in ' + labelRange(range) : 'overall'}`;
    }
    stats.innerHTML = html;
  } else {
    stats.textContent = '';
  }

  drawChart(shown, unit);

  // list (newest first)
  const list = $('#weight-list');
  list.innerHTML = '';
  const desc = all.slice().reverse();
  desc.forEach((w, i) => {
    const prev = desc[i + 1];
    const li = document.createElement('li');
    let chg = '';
    if (prev) {
      const d = w.value - prev.value;
      chg = `<span class="chg">${d > 0 ? '+' : d < 0 ? '−' : '±'}${fmtW(Math.abs(d))}</span>`;
    }
    li.innerHTML = `<div class="meta">${prettyDay(w.date) === 'Today' ? 'Today' : shortDate(w.date)}</div><div><span class="val">${fmtW(w.value)}</span>${chg}</div>`;
    li.addEventListener('click', () => editWeight(w.id));
    list.appendChild(li);
  });
  $('#weight-empty').style.display = all.length ? 'none' : 'block';
}

function labelRange(r) {
  return r === 30 ? '30 days' : r === 90 ? '90 days' : r === 365 ? 'a year' : r + ' days';
}

function drawChart(ws, unit) {
  const box = $('#chart');
  if (ws.length < 2) {
    box.innerHTML = `<div class="msg">${ws.length ? 'Log one more weigh-in to see a chart.' : 'Your weight chart shows up after two weigh-ins.'}</div>`;
    return;
  }
  const W = 640, H = 400, padL = 46, padR = 14, padT = 16, padB = 34;
  const t0 = parseKey(ws[0].date).getTime();
  const t1 = parseKey(ws[ws.length - 1].date).getTime();
  const span = Math.max(t1 - t0, DAY_MS);
  let lo = Math.min(...ws.map(w => Math.min(w.value, w.avg)));
  let hi = Math.max(...ws.map(w => Math.max(w.value, w.avg)));
  const minSpan = unit === 'kg' ? 1 : 2;
  if (hi - lo < minSpan) { const mid = (hi + lo) / 2; lo = mid - minSpan / 2; hi = mid + minSpan / 2; }
  const padV = (hi - lo) * 0.08;
  lo -= padV; hi += padV;

  const x = t => padL + ((t - t0) / span) * (W - padL - padR);
  const y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);

  // gridlines: 4 steps
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const v = lo + ((hi - lo) * i) / 4;
    const yy = y(v);
    grid += `<line x1="${padL}" x2="${W - padR}" y1="${yy}" y2="${yy}" stroke="#2c343d" stroke-width="1"/>`;
    grid += `<text x="${padL - 8}" y="${yy + 4}" fill="#98a2ad" font-size="13" text-anchor="end">${fmtW(v)}</text>`;
  }
  const xl = `<text x="${padL}" y="${H - 10}" fill="#98a2ad" font-size="13">${shortDate(ws[0].date)}</text>` +
             `<text x="${W - padR}" y="${H - 10}" fill="#98a2ad" font-size="13" text-anchor="end">${shortDate(ws[ws.length - 1].date)}</text>`;

  const pts = ws.map(w => `<circle cx="${x(parseKey(w.date).getTime()).toFixed(1)}" cy="${y(w.value).toFixed(1)}" r="${ws.length > 60 ? 2.5 : 4}" fill="#7d8894"/>`).join('');
  const avgPath = ws.map((w, i) => `${i ? 'L' : 'M'}${x(parseKey(w.date).getTime()).toFixed(1)},${y(w.avg).toFixed(1)}`).join(' ');

  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Weight chart">
    ${grid}${xl}${pts}
    <path d="${avgPath}" fill="none" stroke="#8bd450" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
  </svg>`;
}

/* ---------- settings ---------- */

function renderSettings() {
  $('#target-input').value = data.settings.target || '';
  $('#unit-select').value = data.settings.unit;
  $('#app-version').textContent = APP_VERSION;
}

$('#settings-form').addEventListener('submit', e => {
  e.preventDefault();
  const t = Math.round(+$('#target-input').value);
  data.settings.target = t > 0 ? t : null;
  data.settings.unit = $('#unit-select').value === 'kg' ? 'kg' : 'lb';
  save();
  renderToday();
  toast('Saved');
});

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

$('#export-json').addEventListener('click', () => {
  download(`calorie-log-backup-${todayKey()}.json`, JSON.stringify(data, null, 2), 'application/json');
});

$('#export-csv').addEventListener('click', () => {
  const rows = [['type', 'date', 'time', 'meal', 'calories', 'weight', 'unit']];
  for (const m of data.meals.slice().sort((a, b) => a.time - b.time)) {
    const t = new Date(m.time);
    rows.push(['meal', m.date, t.toTimeString().slice(0, 5), m.label, m.cal, '', '']);
  }
  for (const w of sortedWeights()) {
    rows.push(['weight', w.date, '', '', '', w.value, data.settings.unit]);
  }
  const csv = rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n');
  download(`calorie-log-${todayKey()}.csv`, csv, 'text/csv');
});

$('#import-btn').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const incoming = normalize(JSON.parse(await file.text()));
    const n = incoming.meals.length + incoming.weights.length;
    if (!n && !incoming.settings.target) { toast('That file has no Calorie Log data.'); return; }
    if (!confirm(`Merge ${incoming.meals.length} meals and ${incoming.weights.length} weigh-ins into this phone's log? Entries already here are kept.`)) return;
    const mealIds = new Set(data.meals.map(m => m.id));
    for (const m of incoming.meals) if (!mealIds.has(m.id)) data.meals.push(m);
    const byDate = new Map(data.weights.map(w => [w.date, w]));
    for (const w of incoming.weights) if (!byDate.has(w.date)) data.weights.push(w);
    if (!data.settings.target && incoming.settings.target) data.settings.target = incoming.settings.target;
    save();
    renderToday();
    renderSettings();
    toast('Backup imported');
  } catch (err) {
    toast('Could not read that file.');
  }
});

$('#clear-btn').addEventListener('click', () => {
  if (!confirm('Delete every meal and weigh-in on this phone? Export a backup first if you might want them.')) return;
  if (!confirm('Last check: this cannot be undone. Delete everything?')) return;
  data = emptyData();
  save();
  renderToday();
  renderSettings();
  toast('All data deleted');
});

async function storageNote() {
  const el = $('#storage-note');
  if (!navigator.storage || !navigator.storage.persist) return;
  let persisted = await navigator.storage.persisted();
  if (!persisted) persisted = await navigator.storage.persist();
  el.textContent = persisted
    ? 'Chrome has marked this app\u2019s storage as protected, so it won\u2019t be cleared to free space.'
    : 'Tip: installing the app to your home screen helps Chrome keep this data safe.';
}

/* ---------- day rollover ---------- */

let lastToday = todayKey();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = todayKey();
  if (t !== lastToday) {
    if (currentDay === lastToday) currentDay = t;
    lastToday = t;
    selectedMeal = defaultMeal();
    renderChips();
    $('#weight-date').value = t;
  }
  renderToday();
});

/* ---------- start ---------- */

renderChips();
renderToday();
renderSettings();
storageNote();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));
}
