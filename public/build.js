// Bot-o-Lantern lab UI: pickers, lever, status, claim screen, share view. Scene logic lives in workshop.js.
import { t, applyLang, getLang } from './i18n.js?v=9';
import { createWorkshop } from './workshop.js?v=6';
import { KINDS, MAIN_COLORS, EYE_COLORS, sanitize, pad4, resolveBot, localName, tierOf } from './bots.js?v=2';
import { savePng, copyText, drawCover, fetchCheck, shareUrl, embedSnippet, verifyUrl } from './claim.js?v=1';

const $ = (s) => document.querySelector(s);
const live = $('#live'), loader = $('#loader'), leverBtn = $('#lever'), dock = $('#dock'), claimEl = $('#claim');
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

// Share view: build.html#s=<serial> or #c=<build code>[&n=<serial>]. Malformed input falls back to the lab.
const hp = new URLSearchParams(location.hash.slice(1));
const initial = resolveBot({ s: hp.get('s'), c: hp.get('c'), n: hp.get('n') });
const SHARE = initial.kind !== 'default';
const DESC0 = $('#metaDesc')?.content || '';

let recipe = { ...initial.recipe };
let ws = null, serial = null, powering = false, activeTab = 'head', claimed = null;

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

// Space the 3D view must leave free: the dock, or on the claim screen a side card (wide) or a bottom sheet (narrow).
function applyInsets() {
  if (!ws) return;
  if (claimEl.hidden) { ws.setRightInset(0); ws.setBottomInset(dock.hidden ? 0 : dock.offsetHeight); return; }
  if (matchMedia('(max-width:900px)').matches) { ws.setRightInset(0); ws.setBottomInset(claimEl.offsetHeight); }
  else { ws.setBottomInset(0); ws.setRightInset(claimEl.offsetWidth + 40); }
}
function measureDock() {
  document.documentElement.style.setProperty('--dockH', (dock.hidden ? 0 : dock.offsetHeight) + 'px');
  applyInsets();
}

function pull() {
  if (ws && !powering) { setDissect(false, true); ws.powerOn(); }
}

// ---------- dissect: parts float apart with labels; click the bot, the control or press Esc to reassemble ----------
const dxCtl = $('#dxCtl'), dxBtn = $('#dissect'), dxRay = $('#dxray');
let dissected = false, ghost = false;
function setGhost(on) {
  ghost = on;
  ws?.setXray(on ? 1 : 0);
  dxRay.setAttribute('aria-pressed', on);
}
function setDissect(on, quiet) {
  if (!ws || on === dissected) return;
  dissected = on;
  ws.exploded(on ? 1 : 0);
  dxBtn.setAttribute('aria-pressed', on);
  const label = dxBtn.querySelector('span');
  label.dataset.i18n = on ? 'dx.back' : 'dx.btn';
  label.textContent = t(label.dataset.i18n);
  dxRay.hidden = !on;
  if (!on) setGhost(false);
  if (!quiet) announce(t(on ? 'dx.live.on' : 'dx.live.off'));
}

// ---------- claim screen ----------
const splitList = (k) => t(k).split('|');
function botInfo(rec) {
  const r = sanitize(rec);
  const kind = KINDS[r.head];
  const { name, tagline } = localName(r, { pre: splitList('name.pre.' + kind), suf: splitList('name.suf.' + kind), tag: splitList('name.tag'), sep: getLang() === 'en' ? ' ' : '' });
  const tier = tierOf(r);
  const traits = [
    [t('build.tab.head'), t('build.kind.' + KINDS[r.head])],
    [t('build.tab.body'), t('build.kind.' + KINDS[r.body])],
    [t('build.tab.item'), t('build.item.' + r.item)],
    [t('build.tab.color'), t('build.col.' + r.color)],
    [t('build.tab.eye'), t('build.eye.' + r.eye)],
    [t('build.tab.face'), t('build.face.' + r.expr)],
    [t('claim.hat'), t('claim.hat.' + r.hat)],
  ];
  return { name, tagline, tier, tierLabel: t('claim.tier.' + tier), traits };
}
const serialText = (n) => (n === null || n === undefined ? 'Bot-o-Lantern' : 'Bot-o-Lantern #' + pad4(n));

function updateMeta() {
  const desc = $('#metaDesc');
  if (claimed) {
    const i = botInfo(claimed.recipe);
    document.title = i.name + ' · Bot-o-Lantern';
    if (desc) desc.content = i.name + '. ' + i.tagline;
  } else if (desc) desc.content = DESC0;
}

function renderCheck() {
  const el = $('#claimCheck');
  el.replaceChildren();
  const c = claimed;
  if (!c || c.serial === null) return;
  if (c.check === undefined) { el.textContent = t('claim.check.wait'); return; }
  if (c.check === null) { el.textContent = t('claim.check.off'); return; }
  const code = document.createElement('code');
  code.textContent = c.check;
  const a = document.createElement('a');
  a.href = verifyUrl(c.recipe, c.serial, c.check);
  a.textContent = t('claim.verify');
  el.append(t('claim.check') + ' ', code, ' · ', a);
}

function renderClaim() {
  if (!claimed) return;
  const i = botInfo(claimed.recipe);
  $('#claimSerial').textContent = serialText(claimed.serial);
  $('#claimName').textContent = i.name;
  $('#claimTag').textContent = i.tagline;
  const tier = $('#claimTier');
  tier.textContent = i.tierLabel; tier.dataset.tier = i.tier;
  const dl = $('#claimTraits');
  dl.replaceChildren();
  i.traits.forEach(([k, v]) => {
    const wrap = document.createElement('div');
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k; dd.textContent = v;
    wrap.append(dt, dd); dl.append(wrap);
  });
  $('#embedField').value = embedSnippet(claimed.recipe);
  renderCheck();
}

function say(msg) { $('#claimNote').textContent = msg; announce(msg); }

function enterClaim(n, rec) {
  const c = { serial: n, recipe: sanitize(rec), check: undefined, checkP: null };
  claimed = c;
  if (c.serial !== null) {
    c.checkP = fetchCheck(c.serial, c.recipe).then((v) => { c.check = v; if (claimed === c) renderCheck(); return v; });
  } else c.checkP = Promise.resolve(null);
  claimEl.hidden = false; dock.hidden = true; leverBtn.hidden = true; dxCtl.hidden = true; $('.lab-status').hidden = true;
  $('#claimNote').textContent = '';
  renderClaim(); updateMeta();
  ws.claim(true);
  measureDock();
  const name = $('#claimName');
  name.tabIndex = -1; name.focus({ preventScroll: true });
  announce(t('claim.ready').replace('{name}', botInfo(c.recipe).name));
}

function exitClaim() {
  claimed = null; serial = null;
  claimEl.hidden = true; dock.hidden = false; leverBtn.hidden = false; dxCtl.hidden = false; $('.lab-status').hidden = false;
  ws.claim(false);
  renderState(); updateMeta(); measureDock();
  leverBtn.focus({ preventScroll: true });
}

async function act(a) {
  const c = claimed;
  if (!c || !ws) return;
  const tag = c.serial === null ? 'bot' : pad4(c.serial);
  try {
    if (a === 'av512' || a === 'av1024') {
      const size = a === 'av512' ? 512 : 1024;
      report(await savePng(ws.snapshot(size), `bot-o-lantern-${tag}-${size}.png`), t(`claim.${a}`));
    } else if (a === 'cover') {
      const info = botInfo(c.recipe);
      const avatar = ws.snapshot(1024);
      const check = await c.checkP;
      const cv = await drawCover({ avatar, serialText: serialText(c.serial), name: info.name, tagline: info.tagline, tier: info.tier, tierLabel: info.tierLabel, traits: info.traits.slice(2, 7), check, checkLabel: t('claim.check') });
      report(await savePng(cv, `bot-o-lantern-${tag}-card.png`), t('claim.cover'));
    } else if (a === 'link' || a === 'embed') {
      const text = a === 'link' ? shareUrl(c.recipe, c.serial) : embedSnippet(c.recipe);
      if (a === 'embed') $('#embedField').select();
      say(t((await copyText(text)) ? 'claim.copied' : 'claim.copyfail'));
    }
  } catch (e) {
    console.error(e);
    say(t('claim.failed'));
  }
}
function report(res, what) {
  say(res === 'saved' ? t('claim.saved').replace('{what}', what) : res === 'tab' ? t('claim.tab') : t('claim.failed'));
}

async function boot() {
  buildDock();
  showTab('head');
  applyLang();
  refreshLabels(); refreshChips();
  document.addEventListener('langchange', () => { refreshLabels(); renderClaim(); updateMeta(); });
  new ResizeObserver(measureDock).observe(dock);
  new ResizeObserver(applyInsets).observe(claimEl);
  matchMedia('(max-width:900px)').addEventListener('change', applyInsets);
  leverBtn.addEventListener('click', pull);
  $('.claim-actions').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act); });
  $('#editBtn').addEventListener('click', exitClaim);
  if (SHARE) {
    dock.hidden = true; leverBtn.hidden = true; dxCtl.hidden = true; $('.lab-status').hidden = true;
    $('#editBtn').hidden = true; $('#makeBtn').hidden = false;
  }
  try {
    ws = await createWorkshop($('#stage'), { onProgress: (p) => loader.style.setProperty('--p', p) });
  } catch (err) {
    console.error(err);
    loader.querySelector('.label').textContent = t('lab.err');
    announce(t('lab.err'));
    return;
  }
  ws.events.addEventListener('phase', () => {
    powering = true; leverBtn.disabled = true; dxBtn.disabled = true; renderState();
    setDissect(false, true);
    announce(t('lab.powering'));
  });
  ws.events.addEventListener('wake', () => {
    powering = false; serial = SHARE ? initial.serial : claimSerial(); leverBtn.disabled = false; dxBtn.disabled = false; renderState();
    enterClaim(serial, recipe);
  });
  ws.setLabels($('#dxLayer'));
  dxBtn.addEventListener('click', () => setDissect(!dissected));
  dxRay.addEventListener('click', () => setGhost(!ghost));
  $('#stage').addEventListener('pointerdown', (e) => { if (dissected && e.target.tagName === 'CANVAS') setDissect(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dissected) setDissect(false); });
  ws.setRecipe(sanitize(recipe));
  measureDock();
  leverBtn.disabled = false; dxBtn.disabled = false;
  loader.classList.add('done');
  if (SHARE) setTimeout(() => ws.powerOn(), 700);
}
boot();
