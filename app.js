'use strict';
const $ = (id) => document.getElementById(id);
const t = LeapI18n.t;
LeapI18n.init(); // English or the language chosen before
const list = $('list'), trips = $('trips'), drop = $('drop'), summary = $('summary'), allBtn = $('all');
const TRIP_GAP_US = 10e6; // clips less than 10 s apart belong to the same trip
const mp4Type = () => ({ description: t('mp4.type'), accept: { 'video/mp4': ['.mp4'] } });
const items = [];

// Message at the bottom of the window; it goes away by itself or with its button.
let toastTimer;
function notify(msg) {
  const box = $('toast');
  if (!box.showPopover) { alert(msg); return; }
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover();
  box.firstElementChild.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.hidePopover(), 10000);
}
$('toast').lastElementChild.onclick = () => $('toast').hidePopover();
let queue = Promise.resolve();

// Inline icons (static markup only; never mixed with file data).
const svg = (d, size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  play: svg('<path d="M7 5v14l11-7z"/>'),
  download: svg('<path d="M12 4v11m0 0-4-4m4 4 4-4"/><path d="M5 19h14"/>'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  trash: svg('<path d="M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  error: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3v.01"/>', 20),
  wait: svg('<circle cx="12" cy="12" r="9" stroke-dasharray="3 4"/>', 20),
  share: svg('<path d="M12 15V4m0 0L8 8m4-4 4 4"/><path d="M6 11H5v9h14v-9h-1"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>'),
  prev: svg('<path d="M17 6v12l-9-6zM6 6v12"/>'),
  next: svg('<path d="M7 6v12l9-6zM18 6v12"/>'),
  spin: '<svg class="spin" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
  spinSmall: '<svg class="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>',
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 18),
  moon: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', 18),
};

$('optClose').innerHTML = $('toast').lastElementChild.innerHTML = ICON.close;

// --- Light / dark toggle (choice remembered; default follows the device) ---
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => document.documentElement.dataset.theme === 'dark'; // set by theme.js
function paintThemeBtn() {
  const label = t(isDark() ? 'theme.toLight' : 'theme.toDark');
  $('themeBtn').innerHTML = isDark() ? ICON.sun : ICON.moon;
  $('themeBtn').setAttribute('aria-label', label);
  $('themeBtn').title = label;
}
$('themeBtn').onclick = () => {
  const next = isDark() ? 'light' : 'dark', root = document.documentElement;
  root.classList.add('switching'); // switch colours in one go, without hover transitions fading through grey
  root.dataset.theme = next;
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('switching')));
  try { localStorage.setItem('theme', next); } catch (e) { /* private mode */ }
  paintThemeBtn();
};
darkQuery.addEventListener('change', () => {
  try { if (localStorage.getItem('theme')) return; } catch (e) { /* private mode */ }
  document.documentElement.dataset.theme = darkQuery.matches ? 'dark' : 'light';
  paintThemeBtn();
});
paintThemeBtn();

// --- Settings (file names, time format) ---
const canSaveAs = 'showSaveFilePicker' in window; // Chrome/Edge on desktop
$('saveAll').hidden = !canSaveAs;
// Share sheet (WhatsApp, Photos, …) on phones and tablets.
const canShare = matchMedia('(hover: none)').matches && !!navigator.canShare
  && navigator.canShare({ files: [new File([''], 'a.mp4', { type: 'video/mp4' })] });
$('shareNote').hidden = !canShare;
const settings = { names: 'original', clock: 'auto' };
try {
  const stored = JSON.parse(localStorage.getItem('settings') || '{}');
  for (const key of Object.keys(settings)) if (typeof stored[key] === 'string') settings[key] = stored[key];
} catch (e) { /* private mode or bad data */ }
for (const key of Object.keys(settings)) {
  const el = $('set-' + key);
  el.value = settings[key];
  if (!el.value) el.selectedIndex = 0; // unknown stored value
  settings[key] = el.value;
  el.addEventListener('change', () => {
    settings[key] = el.value;
    try { localStorage.setItem('settings', JSON.stringify(settings)); } catch (e) { /* private mode */ }
    applyClock();
    paintExample();
    rerender();
  });
}

// Dates are shown in the format of the device's region (e.g. US: Jan 1, 2026); file names always
// use year-month-day so they sort correctly.
let dateFmt, tripFmt, timeFmt, hour12;
function applyClock() {
  const opt = settings.clock === 'auto' ? {} : { hour12: settings.clock === '12' };
  const loc = LeapI18n.locale();
  dateFmt = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeStyle: 'medium', ...opt });
  tripFmt = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeStyle: 'short', ...opt });
  timeFmt = new Intl.DateTimeFormat(loc, { timeStyle: 'short', ...opt });
  hour12 = new Intl.DateTimeFormat(loc, { hour: 'numeric', ...opt }).resolvedOptions().hour12;
}
applyClock();

// --- Output mode (Lossless / Edit) and its options, remembered like the settings ---
const CAMS = ['front', 'rear', 'left', 'right'];
const opts = { mode: 'lossless', cam: 'all', cams: [...CAMS], separate: false, hide: { speed: false, date: false, vin: false } };
try {
  const s = JSON.parse(localStorage.getItem('edit') || '{}');
  if (['lossless', 'edit'].includes(s.mode)) opts.mode = s.mode;
  if (Array.isArray(s.cams) && s.cams.some((x) => CAMS.includes(x))) opts.cams = CAMS.filter((x) => s.cams.includes(x));
  opts.separate = s.separate === true;
  if (s.hide) for (const k of Object.keys(opts.hide)) opts.hide[k] = s.hide[k] === true;
} catch (e) { /* private mode or bad data */ }
const modeRadios = [...document.querySelectorAll('input[name="mode"]')];
const camBoxes = [...$('opt-cams').querySelectorAll('input')];
const camRadios = [...$('opt-cam').querySelectorAll('input')];
const hideKeys = Object.keys(opts.hide);
let canEncode = false;
function paintOpts() {
  for (const r of modeRadios) r.checked = r.value === opts.mode;
  for (const el of document.querySelectorAll('.lossless-only')) el.hidden = opts.mode !== 'lossless';
  for (const el of document.querySelectorAll('.edit-only')) el.hidden = opts.mode !== 'edit';
  for (const r of camRadios) r.checked = r.value === opts.cam;
  $('camNote').hidden = opts.cam === 'all';
  for (const b of camBoxes) b.checked = opts.cams.includes(b.value);
  $('opt-separate').checked = opts.separate;
  for (const k of Object.keys(opts.hide)) $('opt-' + k).checked = opts.hide[k];
  paintOptBar();
  paintExample();
}
// One line at the bottom of small windows: how videos are saved right now.
function paintOptBar() {
  const names = (prefix, keys) => keys.map((k) => t(prefix + k)).join(t('list.sep'));
  const parts = [];
  if (opts.mode === 'lossless') parts.push(t('cam.' + opts.cam));
  else {
    parts.push(opts.cams.length === CAMS.length ? t('cam.all') : names('cam.', opts.cams));
    const hidden = hideKeys.filter((k) => opts.hide[k]);
    if (hidden.length) parts.push(`${t('hide.label')}: ${names('hide.', hidden)}`);
    if (opts.separate) parts.push(t('files.separate'));
  }
  const mode = document.createElement('b');
  mode.textContent = t('mode.' + opts.mode);
  $('optNow').replaceChildren(mode, ' ' + parts.join(t('list.sep')));
}
// What a saved file will be called with the settings as they are now.
function paintExample() {
  const name = settings.names === 'date' ? stamp(new Date(2026, 0, 1, 12).getTime() * 1000) : '2026-01-01_120000Z+0100_0172';
  $('nameExample').textContent = (anon() ? 'video 1' : name) + '.mp4';
}
// The options sit beside the list, or open as a sheet where there is no room for that.
const optsBox = $('modeBox'), wide = matchMedia('(min-width: 1200px)');
function placeOpts() {
  if (optsBox.open) optsBox.close();
  optsBox.toggleAttribute('open', wide.matches);
}
wide.addEventListener('change', placeOpts);
placeOpts();
$('optBtn').onclick = () => optsBox.showModal();
$('optClose').onclick = () => optsBox.close();
optsBox.addEventListener('click', (e) => { if (e.target === optsBox && !wide.matches) optsBox.close(); }); // beside the sheet
function saveOpts() {
  try { localStorage.setItem('edit', JSON.stringify(opts)); } catch (e) { /* private mode */ }
  paintOpts();
  paintMasks();
  paintPhotoCams();
  resetShare(); // a prepared video was made with the old options
}
// A changed mode or camera changes the previewed video itself, so the preview closes.
for (const r of modeRadios) r.addEventListener('change', () => { opts.mode = r.value; closePreview(); saveOpts(); });
for (const r of camRadios) r.addEventListener('change', () => { opts.cam = r.value; closePreview(); saveOpts(); });
for (const b of camBoxes) {
  b.addEventListener('change', () => {
    if (!camBoxes.some((y) => y.checked)) b.checked = true; // at least one camera
    opts.cams = CAMS.filter((x) => camBoxes.find((y) => y.value === x).checked);
    saveOpts();
  });
}
$('opt-separate').addEventListener('change', (e) => { opts.separate = e.target.checked; saveOpts(); });
for (const k of hideKeys) $('opt-' + k).addEventListener('change', (e) => { opts.hide[k] = e.target.checked; saveOpts(); });
paintOpts();
LeapEncoder.supported().then((ok) => {
  canEncode = ok;
  if (ok) return;
  $('modeEdit').disabled = true;
  $('editUnsupported').hidden = false;
  if (opts.mode === 'edit') { opts.mode = 'lossless'; paintOpts(); } // not saved: the choice stays for a browser that can
});

function fmtDur(sec) {
  const total = Math.round(sec), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// --- File names ---
const baseName = (file) => file.name.replace(/\.[^.]+$/, '');
const endUs = (info) => info.startUs + info.durationSec * 1e6;
function stamp(us) { // "2026-01-01 12-00-00" or "2026-01-01 12-00-00 PM" (no ':' — not allowed on Windows)
  const d = new Date(us / 1000), p = (n) => String(n).padStart(2, '0');
  let h = d.getHours(), suffix = '';
  if (hour12) { suffix = h < 12 ? ' AM' : ' PM'; h = h % 12 || 12; }
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(h)}-${p(d.getMinutes())}-${p(d.getSeconds())}${suffix}`;
}
// Edit with Hide date: no date anywhere, so names are just numbered.
function anon() { return opts.mode === 'edit' && opts.hide.date; }
const withSuffix = (name, suffix) => name.replace(/\.mp4$/, suffix + '.mp4');
function clipName(item) {
  if (anon()) return `video ${items.filter((i) => i.state === 'ok').indexOf(item) + 1}.mp4`;
  return (settings.names === 'date' && item.info.startUs ? stamp(item.info.startUs) : baseName(item.file)) + '.mp4';
}
function tripName(group, n) {
  if (anon()) return `trip ${n}.mp4`;
  if (settings.names !== 'date') return baseName(group[0].file).replace(/_\d+$/, '') + '_trip.mp4';
  return spanName(group[0].info.startUs, endUs(group[group.length - 1].info));
}
function spanName(fromUs, toUs) { // "2026-01-01 12-00-00 to 12-15-00.mp4"
  const to = stamp(toUs);
  return `${stamp(fromUs)} to ${to.slice(to.indexOf(' ') + 1)}.mp4`;
}

// --- Rows. Clip: picture with length (or its state) | title + subline | actions | remove. Trip: title | actions, film strip below. ---
// The picture and the strip open the preview too, but only for a mouse or finger: the Preview button is there for the keyboard.
const INFO = '<div class="info"><span class="title"></span><span class="sub"></span></div><div class="actions"></div>';
function row(html) {
  const li = document.createElement('li');
  li.className = 'row';
  li.innerHTML = html;
  li.querySelector('.shot').onclick = () => { const b = li.querySelector('[data-act="preview"]'); if (b) b.click(); };
  return li;
}
const clipRow = () => row('<button type="button" class="state shot" tabindex="-1" aria-hidden="true"></button>' + INFO + '<div class="rm"></div>');
function setRow(li, { state, title, sub }) {
  li.className = 'row ' + state;
  li.querySelector('.title').textContent = title;
  li.querySelector('.sub').textContent = sub;
  const pic = li.querySelector('.state');
  if (pic) pic.innerHTML = { ok: ICON.play + '<span class="len"></span>', err: ICON.error, wait: ICON.wait, busy: ICON.spin }[state];
}
// Film strip: one piece per clip, as wide as the clip is long, filled with the clip's picture.
function fillFilm(film, clips) {
  film.replaceChildren(...clips.map((it) => {
    const seg = document.createElement('span');
    seg.style.flexGrow = it.info.durationSec;
    if (it.thumb) seg.style.backgroundImage = `url(${it.thumb})`;
    return seg;
  }));
}

// A button that can always go back to its normal look and action with idle(). iconOnly: the text becomes the tooltip.
function makeBtn(act, key, icon, fn, iconOnly = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.dataset.act = act;
  btn.key = key;
  btn.idle = () => {
    btn.innerHTML = icon + (iconOnly ? '' : '<span></span>');
    btn.onclick = fn;
    btn.classList.remove('btn-primary');
    btn.classList.toggle('btn-icon', iconOnly);
    if (iconOnly) { btn.title = t(key); btn.setAttribute('aria-label', t(key)); } else setLabel(btn, key);
  };
  if (iconOnly) btn.dataset.i18nAttr = `aria-label:${key};title:${key}`;
  btn.idle();
  return btn;
}
function setLabel(btn, key) {
  if (btn.lastChild.nodeName !== 'SPAN') btn.append(document.createElement('span')); // an icon-only button that now needs text
  btn.classList.remove('btn-icon');
  btn.lastChild.dataset.i18n = key;
  btn.lastChild.textContent = t(key);
}

// getName is called at click time, so a changed setting applies right away.
function addButtons(li, files, getName) {
  const actions = [['preview', 'btn.preview', ICON.play, preview], ['download', 'btn.download', ICON.download, download]];
  if (canSaveAs) actions.push(['saveas', 'btn.saveAs', ICON.folder, saveAs, true]);
  if (canShare) actions.push(['share', 'btn.share', ICON.share, share]);
  li.querySelector('.actions').replaceChildren(...actions.map(([act, key, icon, fn, iconOnly]) => makeBtn(act, key, icon, () => fn(files, getName(), li, act, getName), iconOnly)));
  labelButtons(li);
}
function labelButtons(li) {
  const title = li.querySelector('.title').textContent;
  for (const b of li.querySelectorAll('.actions .btn')) b.setAttribute('aria-label', `${t(b.key)} ${title}`);
}

function showClip(item) {
  const { info, file } = item;
  setRow(item.li, {
    state: 'ok',
    title: info.startUs ? dateFmt.format(info.startUs / 1000) : file.name,
    sub: file.name,
  });
  const pic = item.li.querySelector('.state');
  pic.lastChild.textContent = fmtDur(info.durationSec);
  if (item.thumb) pic.style.backgroundImage = `url(${item.thumb})`;
  labelButtons(item.li);
}

function paintSummary() {
  const done = items.filter((i) => i.state === 'ok').length;
  const failed = items.filter((i) => i.state === 'err').length;
  const busy = items.length - done - failed;
  const parts = [t('clips.ready', { n: done })];
  if (failed) parts.push(t('clips.failed', { n: failed }));
  if (busy) parts.push(t('clips.checking', { n: busy }));
  summary.textContent = t('clips.summary', { count: t('clips.count', { n: items.length }), parts: parts.join(t('list.sep')) });
}

let saving = false; // Download all / Save all is running
function refresh() {
  const done = items.filter((i) => i.state === 'ok').length;
  const failed = items.filter((i) => i.state === 'err').length;
  const busy = items.length - done - failed;
  paintSummary();
  $('filesBox').hidden = !items.length;
  document.body.classList.toggle('has-clips', items.length > 0); // smaller drop zone, so the list is in view
  allBtn.disabled = $('saveAll').disabled = saving || busy > 0 || done === 0;
  if (!busy) renderTrips();
}

function rerender() {
  for (const item of items) if (item.state === 'ok') showClip(item);
  paintTrips();
}

const tripText = (tr) => ({ title: `${tripFmt.format(tr.first / 1000)} – ${timeFmt.format(tr.last / 1000)}`, sub: `${t('clips.count', { n: tr.count })}${t('list.sep')}${fmtDur((tr.last - tr.first) / 1e6)}` });

const tripRows = () => [...trips.children].filter((c) => c !== previewBox);
function paintTrips() {
  for (const li of tripRows()) {
    setRow(li, { state: 'ok', ...tripText(li.trip) });
    labelButtons(li);
  }
}

let tripsStale = false;
function renderTrips() {
  // A trip being saved keeps its row (and its Cancel button); withBusy calls this again afterwards.
  tripsStale = !!trips.querySelector('[aria-busy]');
  if (tripsStale) return;
  const timed = items.filter((i) => i.state === 'ok' && i.info.startUs).sort((a, b) => a.info.startUs - b.info.startUs);
  const groups = [];
  let prevEnd = -Infinity;
  for (const it of timed) {
    if (it.info.startUs - prevEnd > TRIP_GAP_US) groups.push([]);
    groups[groups.length - 1].push(it);
    prevEnd = endUs(it.info);
  }
  const old = tripRows();
  const rows = groups.filter((g) => g.length > 1).map((g, n) => {
    const li = old.find((x) => x.clips.length === g.length && x.clips.every((c, i) => c === g[i])) || tripRow(g);
    li.n = n + 1;
    return li;
  });
  const owner = previewBox.parentNode === trips ? previewBox.previousElementSibling : null;
  if (owner && !rows.includes(owner)) closePreview();
  if (rows.length !== old.length || rows.some((li, i) => li !== old[i])) { // moving rows would pause a playing preview
    trips.replaceChildren(...rows);
    if (rows.includes(owner)) owner.after(previewBox);
  }
  $('tripsBox').hidden = !rows.length;
}
function tripRow(g) {
  const li = row(INFO + `<button type="button" class="strip shot" tabindex="-1" aria-hidden="true"><span class="film"></span>${ICON.play}</button>`);
  li.clips = g;
  li.trip = { first: g[0].info.startUs, last: endUs(g[g.length - 1].info), count: g.length };
  li.dataset.kind = 'trip';
  setRow(li, { state: 'ok', ...tripText(li.trip) });
  fillFilm(li.querySelector('.film'), g);
  addButtons(li, g.map((i) => i.file), () => tripName(g, li.n));
  return li;
}

function paintRemove(item) {
  item.rm.title = t('btn.remove');
  item.rm.setAttribute('aria-label', t('btn.removeFile', { name: item.file.name }));
}

const isVideo = (name) => /\.(h264|264)$/i.test(name);
function add(files) {
  const videos = [...files].filter((f) => isVideo(f.name));
  if (!videos.length) {
    notify(t('alert.noFiles'));
    return;
  }
  videos.sort((a, b) => a.name.localeCompare(b.name)).forEach((file) => {
    if (items.some((i) => i.file.name === file.name && i.file.size === file.size)) return;
    const item = { file, li: clipRow(), state: 'wait' };
    setRow(item.li, { state: 'wait', title: file.name, sub: t('row.waiting') });
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'btn btn-icon btn-quiet';
    rm.innerHTML = ICON.trash;
    item.rm = rm;
    paintRemove(item);
    rm.onclick = () => remove([item]);
    item.li.querySelector('.rm').appendChild(rm);
    items.push(item);
    queue = queue.then(() => check(item));
  });
  sortList();
  refresh();
}

// Recording time in µs: from the video once checked, before that from the car's file name
// ("2026-01-01_120000Z+0100_..." is local time plus its UTC offset). Unknown: last.
function timeKey(item) {
  if (item.info && item.info.startUs) return item.info.startUs;
  const m = item.file.name.match(/^(\d{4})-(\d\d)-(\d\d)_(\d\d)(\d\d)(\d\d)Z([+-])(\d\d)(\d\d)/);
  if (!m) return Infinity;
  const [, y, mo, d, h, mi, s, sign, oh, om] = m.map(Number);
  const offsetMs = (m[7] === '-' ? -1 : 1) * (oh * 60 + om) * 60000;
  return (Date.UTC(y, mo - 1, d, h, mi, s) - offsetMs) * 1000;
}
function sortList() {
  items.sort((a, b) => timeKey(a) - timeKey(b) || a.file.name.localeCompare(b.file.name));
  const shown = [...list.children].filter((c) => c !== previewBox);
  if (items.every((it, i) => shown[i] === it.li)) return; // moving rows would pause a playing preview
  const owner = previewBox.parentNode === list ? previewBox.previousElementSibling : null;
  list.append(...items.map((i) => i.li));
  if (owner) owner.after(previewBox);
}

function remove(gone) {
  for (const item of gone) {
    if (previewBox.previousElementSibling === item.li) closePreview();
    if (item.li.cancel) item.li.cancel(); // its Cancel button disappears with the row
    item.li.remove();
    items.splice(items.indexOf(item), 1);
  }
  refresh();
}
$('removeAll').onclick = () => remove([...items]);

let thumbs = Promise.resolve(); // one at a time, next to the checks
async function addThumb(item, head) {
  if (!items.includes(item)) return;
  item.thumb = await LeapEncoder.thumbnail(head);
  if (!item.thumb) return;
  item.li.querySelector('.state').style.backgroundImage = `url(${item.thumb})`;
  for (const li of tripRows()) if (li.clips.includes(item)) fillFilm(li.querySelector('.film'), li.clips);
}

async function check(item) {
  if (!items.includes(item)) return; // removed while waiting
  item.checking = true;
  setRow(item.li, { state: 'busy', title: item.file.name, sub: t('row.checking') });
  try {
    const bytes = new Uint8Array(await item.file.arrayBuffer());
    const head = bytes.slice(0, 2e6); // holds the first frame; a copy, because convert changes the bytes
    const info = LeapDashcam.convert(bytes).info;
    if (!items.includes(item)) return; // removed while checking
    item.info = info;
    item.state = 'ok';
    sortList();
    addButtons(item.li, [item.file], () => clipName(item));
    showClip(item);
    thumbs = thumbs.then(() => addThumb(item, head));
  } catch (e) {
    item.state = 'err';
    item.err = e.message;
    setRow(item.li, { state: 'err', title: item.file.name, sub: t('row.cantConvert', { msg: tErr(item.err) }) });
  }
  refresh();
}

// Messages the converter and encoder throw, in the chosen language (unknown ones stay as they are).
const ERR_KEYS = {
  'Bad SPS': 'err.header', 'Unsupported or damaged video header': 'err.header', 'Crop area does not fit this video': 'err.header',
  'No H.264 video found in this file': 'err.noVideo',
  'These clips have different video settings and cannot be merged': 'err.settings',
  'Video too long (over 13 hours)': 'err.tooLong',
  'This browser can’t encode H.264 video': 'err.noEncode',
  'No frames to encode': 'err.noFrames',
};
const tErr = (msg) => (ERR_KEYS[msg] ? t(ERR_KEYS[msg]) : msg);

// --- Building and saving ---
// Parsed clips keep only frame positions; the video data sits in Blobs or the original files.
async function readClips(files) {
  const clips = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const clip = LeapDashcam.parse(bytes);
    if (LeapDashcam.pack(bytes, clip)) {
      clip.region = new Blob([bytes]); // one piece per file: fast
    } else {
      // Unusual stream layout: reference the file piece by piece instead (slower, but works).
      for (const au of clip.aus) au.nals = au.nals.map((n) => file.slice(n.byteOffset, n.byteOffset + n.length));
    }
    clips.push(clip);
  }
  return clips;
}
// Lossless with one camera: frames stay in the file (sliced on demand); only the cropped SPS is new.
async function readCropped(files, cam) {
  const clips = [];
  for (const file of files) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const clip = LeapDashcam.crop(LeapDashcam.parse(bytes), cam);
    for (const au of clip.aus) au.nals = au.nals.map((n) => (n.buffer === bytes.buffer ? file.slice(n.byteOffset, n.byteOffset + n.length) : n));
    clips.push(clip);
  }
  return clips;
}

let encodeQueue = Promise.resolve(); // one re-encode at a time: each already uses the whole video chip

// The videos one click makes, with the options as they are now: [{ blob, suffix, info }].
// More than one only for "Save each camera as a separate file".
async function build(files, range, onProgress, signal, o = structuredClone(opts)) {
  const cut = (clips) => (range ? LeapDashcam.trim(clips, range.from, range.to) : clips);
  if (o.mode !== 'edit') {
    const clips = o.cam === 'all' ? await readClips(files) : await readCropped(files, o.cam);
    const out = LeapDashcam.mux(cut(clips));
    return [{ blob: new Blob(out.blobParts, { type: 'video/mp4' }), suffix: o.cam === 'all' ? '' : ' ' + o.cam, info: out.info }];
  }
  const job = { cams: o.cams, separate: o.separate, hide: o.hide, maxBps: o.maxBps };
  // Wait for the running encode, but let Cancel end the wait at once. The next job still waits
  // for the running one: release only fires after prev.
  const prev = encodeQueue;
  let release;
  encodeQueue = new Promise((r) => { release = r; });
  const cancelled = new Promise((_, rej) => signal.addEventListener('abort', () => rej(new DOMException('Cancelled', 'AbortError')), { once: true }));
  cancelled.catch(() => {});
  try {
    await Promise.race([prev, cancelled]);
    // shortcut: whole files sit in memory while encoding (~0.5 GB for a 15-minute trip); read frames from the files instead if long trips run out of memory.
    const clips = [];
    for (const file of files) clips.push(LeapDashcam.parse(new Uint8Array(await file.arrayBuffer())));
    const outs = await LeapEncoder.encode(cut(clips), job, onProgress, signal);
    return outs.map((x) => ({ blob: new Blob(x.blobParts, { type: 'video/mp4' }), suffix: x.suffix, info: x.info }));
  } finally {
    prev.then(release);
  }
}
const manyFiles = (o) => o.mode === 'edit' && o.separate && o.cams.length > 1;
// Suffix of the single file a click makes (needed for the save dialog, before building).
const suffixNow = (o) => (o.mode === 'edit' ? (o.separate ? ' ' + o.cams[0] : '') : (o.cam === 'all' ? '' : ' ' + o.cam));

// Disables the row's buttons and shows "Preparing…" on the one that was used. A cancellable job
// (re-encoding) keeps that button enabled as "Cancel 42%". Returns true if the user cancelled.
async function withBusy(li, act, fn, cancellable = false) {
  const btns = li.querySelectorAll('.btn[data-act]');
  const btn = li.querySelector(`.btn[data-act="${act}"]`);
  const ctrl = new AbortController();
  resetShare();
  btns.forEach((b) => { b.disabled = true; });
  btn.innerHTML = ICON.spinSmall + '<span></span>';
  btn.classList.remove('btn-icon');
  btn.lastChild.textContent = t('busy.preparing');
  btn.setAttribute('aria-busy', 'true');
  if (cancellable) {
    btn.disabled = false;
    btn.lastChild.textContent = t('busy.cancel');
    btn.onclick = li.cancel = () => ctrl.abort();
  }
  const progress = (f) => { btn.lastChild.textContent = t('busy.cancelPct', { pct: Math.floor(f * 100) }); };
  try {
    await fn(progress, ctrl.signal);
  } catch (e) {
    if (e.name !== 'AbortError') notify(t('alert.error', { msg: tErr(e.message) })); // AbortError: cancelled, or the save dialog was closed
  } finally {
    btns.forEach((b) => { b.disabled = false; });
    btn.idle();
    btn.removeAttribute('aria-busy');
    li.cancel = null;
    if (tripsStale) renderTrips();
  }
  return ctrl.signal.aborted;
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const pause = () => new Promise((res) => setTimeout(res, 500)); // browsers drop downloads fired too quickly in a row
async function deliver(results, name) {
  for (const [i, r] of results.entries()) {
    if (i) await pause();
    downloadBlob(r.blob, withSuffix(name, r.suffix));
  }
}

const writeTo = async (handle, blob) => blob.stream().pipeTo(await handle.createWritable());
async function writeAll(dir, results, name) {
  for (const r of results) await writeTo(await dir.getFileHandle(await freeName(dir, withSuffix(name, r.suffix)), { create: true }), r.blob);
}
// The dialog must open first, while the click still counts as user input; several files go to a folder.
// The name was made with the options at click time; the video is built with the same ones.
async function pickAndSave(files, range, name, onProgress, signal) {
  const o = structuredClone(opts);
  if (manyFiles(o)) {
    const dir = await showDirectoryPicker({ mode: 'readwrite' });
    await writeAll(dir, await build(files, range, onProgress, signal, o), name);
    return;
  }
  const target = await showSaveFilePicker({ suggestedName: withSuffix(name, suffixNow(o)), types: [mp4Type()] });
  await writeTo(target, (await build(files, range, onProgress, signal, o))[0].blob);
}

const editing = () => opts.mode === 'edit';
function download(files, name, li, act) {
  return withBusy(li, act, async (p, s) => deliver(await build(files, null, p, s), name), editing());
}
function saveAs(files, name, li, act) {
  return withBusy(li, act, (p, s) => pickAndSave(files, null, name, p, s), editing());
}

async function freeName(dir, name) { // never overwrite in "Save all": x.mp4 -> x (2).mp4
  for (let i = 1; ; i++) {
    const n = i === 1 ? name : name.replace(/\.mp4$/, ` (${i}).mp4`);
    try { await dir.getFileHandle(n); } catch (e) { if (e.name === 'NotFoundError') return n; throw e; }
  }
}

allBtn.onclick = () => saveAll(null);
$('saveAll').onclick = async () => {
  try { await saveAll(await showDirectoryPicker({ mode: 'readwrite' })); } catch (e) {
    if (e.name !== 'AbortError') notify(t('alert.error', { msg: tErr(e.message) }));
  }
};

// dir = null: regular downloads; otherwise write every clip into that folder. Cancelling one stops the rest.
async function saveAll(dir) {
  saving = true;
  refresh();
  const o = structuredClone(opts); // changes made meanwhile apply to the next save, not halfway this one
  const cancellable = editing();
  const jobs = items.filter((i) => i.state === 'ok').map((item) => ({ item, name: clipName(item) }));
  try {
    for (const { item, name } of jobs) {
      if (!items.includes(item)) continue; // removed meanwhile
      const cancelled = await withBusy(item.li, 'download', async (p, s) => {
        const results = await build([item.file], null, p, s, o);
        if (dir) await writeAll(dir, results, name);
        else { await deliver(results, name); await pause(); }
      }, cancellable);
      if (cancelled && items.includes(item)) break;
    }
  } finally {
    saving = false;
    refresh();
  }
}

// --- Share (phones): a smaller, re-encoded copy where the browser can make one ---
const SHARE_BPS = 1.5e6; // about 40 MB for a 3-minute clip instead of 95
function shareOpts() {
  const o = structuredClone(opts);
  if (!canEncode) return o; // the original quality then
  if (o.mode === 'lossless') Object.assign(o, { mode: 'edit', cams: o.cam === 'all' ? [...CAMS] : [o.cam], separate: false, hide: {} });
  return { ...o, maxBps: SHARE_BPS };
}
// A share sheet only opens right after a tap. If preparing took too long, the button asks for a second one.
let shareReady = null; // the button that is waiting for it
function resetShare() { if (shareReady) { shareReady.idle(); shareReady = null; } }
async function share(files, name, li, act, getName, range = null) {
  const o = shareOpts();
  let out = null;
  const cancelled = await withBusy(li, act, async (p, s) => {
    out = (await build(files, range, p, s, o)).map((r) => new File([r.blob], withSuffix(name, r.suffix), { type: 'video/mp4' }));
  }, o.mode === 'edit');
  if (!out || cancelled || !li.isConnected) return;
  const open = () => navigator.share({ files: out });
  const failed = (e) => { if (e.name !== 'AbortError') notify(t('alert.error', { msg: e.message })); }; // AbortError: closed by the user
  try { await open(); } catch (e) {
    if (e.name !== 'NotAllowedError') { failed(e); return; }
    resetShare();
    shareReady = li.querySelector(`.btn[data-act="${act}"]`);
    setLabel(shareReady, 'btn.shareNow');
    shareReady.classList.add('btn-primary');
    shareReady.onclick = () => { resetShare(); open().catch(failed); };
  }
}

// --- Preview: one shared player with a close button, shown under the clicked row ---
const previewBox = document.createElement('li');
previewBox.className = 'preview';
previewBox.innerHTML = `<div class="pbar"><span class="ptitle"></span><button type="button" class="btn">${ICON.close}<span data-i18n="preview.close">Close preview</span></button></div>`;
const player = document.createElement('video');
player.controls = true;
player.playsInline = true;
const pwrap = document.createElement('div'), maskLayer = document.createElement('div');
pwrap.className = 'pwrap';
pwrap.append(player, maskLayer);
previewBox.appendChild(pwrap);
// Edit preview plays the original 4-camera video with black boxes where the saved video will have black.
function paintMasks() {
  maskLayer.replaceChildren();
  if (opts.mode !== 'edit') return;
  const rects = CAMS.filter((x) => !opts.cams.includes(x)).map((x) => { const [qx, qy] = LeapDashcam.QUADRANTS[x]; return { x: qx, y: qy, w: 640, h: 480 }; });
  for (const [k, o] of Object.entries(LeapEncoder.OVERLAYS)) if (opts.hide[k] && opts.cams.includes(o.cam)) rects.push(o);
  for (const r of rects) {
    const d = document.createElement('div');
    d.className = 'mask';
    Object.assign(d.style, { left: r.x / 12.8 + '%', top: r.y / 9.6 + '%', width: r.w / 12.8 + '%', height: r.h / 9.6 + '%' });
    maskLayer.appendChild(d);
  }
}
previewBox.querySelector('.btn').onclick = closePreview;
let previewSeq = 0;

// --- Trim: cut the previewed clip or trip, without re-encoding ---
const trimBar = document.createElement('div');
trimBar.className = 'trim';
trimBar.innerHTML = '<div class="tslider"><div class="ttrack"><div class="film"></div><span class="tsel"></span><span class="tplay"></span></div>'
  + '<input type="range" class="tfrom" min="0" step="0.1" data-i18n-attr="aria-label:trim.setStart"><input type="range" class="tto" min="0" step="0.1" data-i18n-attr="aria-label:trim.setEnd"></div>'
  + '<span class="trange"></span><div class="tbtns tmarks"></div><div class="tbtns tphoto"><select data-i18n-attr="aria-label:cam.label"></select></div><div class="tbtns tsave"></div><p class="thint"></p>';
previewBox.appendChild(trimBar);
// { files, clips, times, dur, getName, from, to } of the video in the player; the name is asked at click time
let cur = null;
const MIN_TRIM = 0.1;
const rangeEl = trimBar.querySelector('.trange'), fromEl = trimBar.querySelector('.tfrom'), toEl = trimBar.querySelector('.tto');
const fmtTenth = (sec) => { const x = Math.round(sec * 10); return `${fmtDur(Math.floor(x / 10))}.${x % 10}`; };
function paintTrim() {
  const from = fmtTenth(cur.from), to = fmtTenth(cur.to), pct = (s) => (s / cur.dur) * 100 + '%';
  LeapI18n.rich(rangeEl, t('trim.range', { from, to }));
  for (const [el, sec, text] of [[fromEl, cur.from, from], [toEl, cur.to, to]]) {
    el.max = cur.dur;
    el.value = sec;
    el.setAttribute('aria-valuetext', text);
  }
  fromEl.style.zIndex = cur.from > cur.dur / 2 ? 2 : ''; // both handles at the end: keep this one reachable
  Object.assign(trimBar.querySelector('.tsel').style, { left: pct(cur.from), width: pct(cur.to - cur.from) });
  resetShare();
}
function paintPlayhead() { if (cur) trimBar.querySelector('.tplay').style.left = Math.min(player.currentTime / cur.dur, 1) * 100 + '%'; }
for (const ev of ['timeupdate', 'seeking']) player.addEventListener(ev, paintPlayhead);
function dragTrim(which, sec) {
  cur[which] = which === 'from' ? Math.max(Math.min(sec, cur.to - MIN_TRIM), 0) : Math.min(Math.max(sec, cur.from + MIN_TRIM), cur.dur);
  player.pause();
  player.currentTime = cur[which];
  paintTrim();
}
fromEl.addEventListener('input', () => dragTrim('from', +fromEl.value));
toEl.addEventListener('input', () => dragTrim('to', +toEl.value));
// The hint names the two buttons, so it is filled from their labels (also after a language change).
function paintTrimHint() { LeapI18n.rich(trimBar.querySelector('.thint'), t('trim.hint', { start: t('trim.setStart'), end: t('trim.setEnd') })); }
function setTrim(which) {
  const now = player.currentTime; // not "t": that is the translation function
  if (which === 'from' ? now >= cur.to : now <= cur.from) { notify(t('alert.endAfterStart')); return; }
  cur[which] = now;
  paintTrim();
}
function step(dir) {
  player.pause();
  player.currentTime = LeapDashcam.stepTime(cur.times, player.currentTime, dir);
}
function trimName() {
  const name = cur.getName();
  if (anon()) return name.replace(/\.mp4$/, '_trim.mp4');
  const info = LeapDashcam.mux(LeapDashcam.trim(cur.clips, cur.from, cur.to)).info;
  return settings.names === 'date' && info.startUs ? spanName(info.startUs, endUs(info)) : name.replace(/\.mp4$/, '_trim.mp4');
}

// --- Photo of the frame in the player, with the same cameras and black boxes as a saved video ---
const photoSel = trimBar.querySelector('select');
const oneCam = () => opts.mode === 'lossless' && opts.cam !== 'all'; // the player already shows just that camera
function paintPhotoCams() {
  const cams = editing() ? opts.cams : CAMS, was = photoSel.value;
  photoSel.replaceChildren(...[['all', t('photo.all')], ...cams.map((c) => [c, t('cam.' + c)])].map(([v, label]) => new Option(label, v)));
  photoSel.value = cams.includes(was) ? was : 'all';
  photoSel.hidden = oneCam() || cams.length === 1;
}
async function savePhoto() {
  if (player.readyState < 2) return; // no picture yet
  player.pause();
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const cam = oneCam() ? opts.cam : photoSel.value, now = player.currentTime;
  if (oneCam()) {
    canvas.width = player.videoWidth; canvas.height = player.videoHeight;
    ctx.drawImage(player, 0, 0);
  } else {
    const lay = LeapEncoder.layout(cam === 'all' ? (editing() ? opts.cams : CAMS) : [cam]);
    canvas.width = lay.width; canvas.height = lay.height;
    LeapEncoder.drawFrame(ctx, lay, editing() ? LeapEncoder.masks(lay, opts.hide) : [], player);
  }
  const ts = cur.clips.flatMap((c) => c.aus)[LeapDashcam.frameAt(cur.times, now)].ts;
  const name = !anon() && settings.names === 'date' && ts ? stamp(ts) : `${cur.getName().replace(/\.mp4$/, '')}_${fmtTenth(now).replace(/:/g, '-')}`;
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  downloadBlob(blob, `${name}${cam === 'all' ? '' : ' ' + cam}.png`);
}

trimBar.querySelector('.tmarks').append(
  makeBtn('tprev', 'trim.prev', ICON.prev, () => step(-1), true),
  makeBtn('tnext', 'trim.next', ICON.next, () => step(1), true),
  makeBtn('tstart', 'trim.setStart', '', () => setTrim('from')),
  makeBtn('tend', 'trim.setEnd', '', () => setTrim('to')),
);
trimBar.querySelector('.tphoto').append(makeBtn('tphoto', 'photo.btn', ICON.camera, savePhoto));
const trimRange = () => ({ from: cur.from, to: cur.to });
trimBar.querySelector('.tsave').append(makeBtn('tdl', 'trim.download', ICON.download, () => {
  const name = trimName(), range = trimRange(), files = cur.files;
  return withBusy(previewBox, 'tdl', async (p, s) => deliver(await build(files, range, p, s), name), editing());
}));
if (canSaveAs) {
  trimBar.querySelector('.tsave').append(makeBtn('tsave', 'trim.saveAs', ICON.folder, () => {
    const name = trimName(), range = trimRange(), files = cur.files;
    return withBusy(previewBox, 'tsave', (p, s) => pickAndSave(files, range, name, p, s), editing());
  }));
}
if (canShare) trimBar.querySelector('.tsave').append(makeBtn('tshare', 'trim.share', ICON.share, () => share(cur.files, trimName(), previewBox, 'tshare', null, trimRange())));

LeapI18n.apply(previewBox);
paintTrimHint();

function paintPreviewTitle() { previewBox.querySelector('.ptitle').textContent = previewBox.previousElementSibling.querySelector('.title').textContent; }
function closePreview() {
  previewSeq++; // also cancels a preview that is still being prepared
  if (previewBox.cancel) previewBox.cancel(); // a trimmed export: its Cancel button disappears with the preview
  player.pause();
  if (player.src) URL.revokeObjectURL(player.src);
  player.removeAttribute('src');
  player.load(); // releases the video
  previewBox.remove();
  cur = null;
}
function preview(files, name, li, act, getName) {
  const seq = ++previewSeq;
  return withBusy(li, act, async () => {
    const clips = await readClips(files);
    const out = LeapDashcam.mux(clips);
    // Lossless with one camera plays the cropped video; Edit plays all four with black boxes on top.
    const blob = opts.mode === 'lossless' && opts.cam !== 'all' ? (await build(files, null))[0].blob : new Blob(out.blobParts, { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    // A later click won the race: drop this result so the last-clicked video is the one shown.
    if (seq !== previewSeq) { URL.revokeObjectURL(url); return; }
    if (player.src) URL.revokeObjectURL(player.src);
    player.src = url;
    const dur = out.info.durationSec;
    cur = { files, clips, times: LeapDashcam.frameTimes(clips), dur, getName, from: 0, to: dur };
    paintMasks();
    paintPhotoCams();
    paintTrim();
    fillFilm(trimBar.querySelector('.film'), items.filter((i) => files.includes(i.file)));
    li.after(previewBox);
    paintPreviewTitle();
    previewBox.scrollIntoView({ block: 'nearest' });
    player.play().catch(() => {}); // autoplay may be blocked; the controls still work
  });
}

$('pick').addEventListener('change', (e) => { add(e.target.files); e.target.value = ''; });
drop.addEventListener('click', (e) => { if (!e.target.closest('label, button, input')) $('pick').click(); });

// Choose a folder: Chrome and Edge read it directly; elsewhere the browser's own folder input. Phones
// keep the file button only.
async function readFolder(dir, out = []) {
  try {
    for await (const h of dir.values()) {
      if (h.kind === 'directory') await readFolder(h, out);
      else if (isVideo(h.name)) out.push(await h.getFile());
    }
  } catch (e) { /* a system folder that can't be read: skip it */ }
  return out;
}
const dirInput = document.createElement('input');
dirInput.type = 'file';
dirInput.webkitdirectory = true;
dirInput.addEventListener('change', () => { add(dirInput.files); dirInput.value = ''; });
$('pickDir').hidden = matchMedia('(hover: none)').matches || !('webkitdirectory' in HTMLInputElement.prototype);
$('pickDir').onclick = async () => {
  if (!('showDirectoryPicker' in window)) { dirInput.click(); return; }
  let dir;
  try { dir = await showDirectoryPicker({ id: 'dashcam' }); } catch (e) { return; } // closed
  $('pickDir').disabled = true;
  try { add(await readFolder(dir)); } finally { $('pickDir').disabled = false; }
};

// Files and folders can be dropped anywhere: a miss would make the browser open the file and lose the list.
async function readEntry(entry, out) {
  if (entry.isFile) {
    if (isVideo(entry.name)) out.push(await new Promise((res, rej) => entry.file(res, rej)));
    return;
  }
  const reader = entry.createReader();
  for (;;) { // gives at most 100 entries at a time
    const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
    if (!batch.length) return;
    for (const e of batch) try { await readEntry(e, out); } catch (err) { /* unreadable: skip it */ }
  }
}
async function dropped(dt) {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  const files = [...dt.files], dirs = entries.filter((e) => e.isDirectory);
  const out = files.filter((f) => isVideo(f.name));
  for (const d of dirs) try { await readEntry(d, out); } catch (e) { /* unreadable: skip it */ }
  add(out);
}
const hasFiles = (e) => [...e.dataTransfer.types].includes('Files');
addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); drop.classList.add('over'); } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', (e) => { if (hasFiles(e)) { e.preventDefault(); drop.classList.remove('over'); dropped(e.dataTransfer); } });

// --- Language: dropdown in the header ---
const langSel = $('langSel');
function fillLangSel() {
  langSel.replaceChildren();
  for (const [value, label] of LeapI18n.list()) langSel.add(new Option(label, value));
  langSel.value = LeapI18n.code();
}
fillLangSel();
langSel.addEventListener('change', () => LeapI18n.set(langSel.value));
LeapI18n.onChange(() => {
  LeapI18n.apply(previewBox); // the preview box is not in the page while closed
  fillLangSel();
  paintThemeBtn();
  applyClock();
  paintOptBar();
  paintExample();
  paintPhotoCams();
  paintSummary();
  paintTrimHint();
  if (cur) paintTrim();
  paintTrips();
  for (const item of items) {
    paintRemove(item);
    if (item.state === 'ok') showClip(item);
    else if (item.state === 'err') setRow(item.li, { state: 'err', title: item.file.name, sub: t('row.cantConvert', { msg: tErr(item.err) }) });
    else setRow(item.li, { state: item.checking ? 'busy' : 'wait', title: item.file.name, sub: t(item.checking ? 'row.checking' : 'row.waiting') });
  }
  if (cur) paintPreviewTitle();
});
