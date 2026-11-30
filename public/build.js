// Bot-o-Lantern lab UI: pickers, lever, status. Scene logic lives in workshop.js.
import { t, applyLang } from './i18n.js?v=6';
import { createWorkshop } from './workshop.js?v=2';
import { DEFAULT, KINDS, MAIN_COLORS, EYE_COLORS, decode, sanitize, pad4 } from './bots.js?v=1';

const $ = (s) => document.querySelector(s);
const live = $('#live'), loader = $('#loader'), leverBtn = $('#lever'), dock = $('#dock');
const announce = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); };

// Tabs: [id, recipe field, option count, label key builder, swatch colours]
const TABS = [
  ['head', 'head', 3, (i) => 'build.kind.' + KINDS[i], null],
  ['body', 'body', 3, (i) => 'build.kind.' + KINDS[i], null],
  ['item', 'item', 4, (i) => 'build.item.' + i, null],
  ['color', 'color', 8, (i) => 'build.col.' + i, MAIN_COLORS],
  ['eye', 'eye', 8, (i) => 'build.eye.' + i, EYE_COLORS],
  ['face', 'expr', 4, (i) => 'build.face.' + i, null],
];

let recipe = (() => {
  const m = /[#&]c=([^&]*)/.exec(location.hash);
  return (m && decode(m[1])) || { ...DEFAULT };
})();
let ws = null, serial = null, powering = false, activeTab = 'head';

function buildDock() {
  const tabs = $('#tabs'), panels = $('#panels');
  TABS.forEach(([id, field, n, label, sw]) => {
    const tab = document.createElement('button');
    tab.type = 'button'; tab.setAttribute('role', 'tab'); tab.id = 'tab-' + id; tab.dataset.tab = id;
    tab.setAttribute('aria-controls', 'panel-' + id);
    const ts = document.createElement('span'); ts.dataset.i18n = 'build.tab.' + id; tab.append(ts);
    tabs.append(tab);
    const panel = document.createElement('div');
    panel.className = 'lab-panel'; panel.id = 'panel-' + id; panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'tab-' + id);
    for (let i = 0; i < n; i++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.field = field; b.dataset.v = String(i);
      const dot = document.createElement('i');
      if (sw) dot.style.setProperty('--c', sw[i]);
      if (sw === MAIN_COLORS && i === 0) dot.className = 'orig';
      if (!sw) dot.hidden = true;
      const sp = document.createElement('span'); sp.dataset.label = label(i);
      b.append(dot, sp);
      panel.append(b);
    }
    panels.append(panel);
  });
  tabs.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab, true); });
  tabs.addEventListener('keydown', (e) => {
    const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!k) return;
    const i = TABS.findIndex((x) => x[0] === activeTab);
    showTab(TABS[(i + k + TABS.length) % TABS.length][0], true);
    e.preventDefault();
  });
  panels.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    recipe = { ...recipe, [b.dataset.field]: Number(b.dataset.v) };
    ws?.setRecipe(recipe);
    refreshChips();
    announce(t('lab.changed').replace('{what}', b.querySelector('span').textContent));
  });
}

function showTab(id, focus) {
  activeTab = id;
  document.querySelectorAll('[data-tab]').forEach((b) => {
    const on = b.dataset.tab === id;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    if (on && focus) b.focus();
  });
  document.querySelectorAll('.lab-panel').forEach((p) => { p.hidden = p.id !== 'panel-' + id; });
  measureDock();
}

function refreshLabels() {
  document.querySelectorAll('[data-label]').forEach((s) => { s.textContent = t(s.dataset.label); });
  renderState();
}
function refreshChips() {
  document.querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-pressed', recipe[b.dataset.field] === Number(b.dataset.v)));
}
function renderState() {
  $('#labState').textContent = powering ? t('lab.powering') : serial === null ? t('lab.asleep') : 'Bot-o-Lantern #' + pad4(serial);
  $('#labHint').hidden = serial !== null || powering;
}

// Build mode: the next free serial for this browser, kept in localStorage.
function claimSerial() {
  let n = 1;
  try { n = Math.max(1, parseInt(localStorage.getItem('bol-next-serial'), 10) || 1); localStorage.setItem('bol-next-serial', String(n + 1)); } catch { /* private mode */ }
  return Math.min(n, 9999);
}

function measureDock() {
  const h = dock.offsetHeight;
  document.documentElement.style.setProperty('--dockH', h + 'px');
  ws?.setBottomInset(h);
}

function pull() {
  if (ws && !powering) ws.powerOn();
}

async function boot() {
  buildDock();
  showTab('head');
  applyLang();
  refreshLabels(); refreshChips();
  document.addEventListener('langchange', () => { refreshLabels(); });
  new ResizeObserver(measureDock).observe(dock);
  leverBtn.addEventListener('click', pull);
  try {
    ws = await createWorkshop($('#stage'), { onProgress: (p) => loader.style.setProperty('--p', p) });
  } catch (err) {
    console.error(err);
    loader.querySelector('.label').textContent = t('lab.err');
    announce(t('lab.err'));
    return;
  }
  ws.events.addEventListener('phase', () => {
    powering = true; leverBtn.disabled = true; renderState();
    announce(t('lab.powering'));
  });
  ws.events.addEventListener('wake', () => {
    powering = false; serial = claimSerial(); leverBtn.disabled = false; renderState();
    announce(t('lab.awake').replace('{n}', pad4(serial)));
  });
  ws.setRecipe(sanitize(recipe));
  measureDock();
  leverBtn.disabled = false;
  loader.classList.add('done');
}
boot();
