// Bot-o-Lantern lab UI. Step 1: pick a character. Step 2: DIY inside it. Step 3: lever, wake, claim.
// Scene logic lives in workshop.js. Option changes here only write uniforms and swap material references there.
import { t, applyLang, getLang } from './i18n.js?v=13';
import { createWorkshop } from './workshop.js?v=13';
import { MOOD_EMOTION } from './emotion.js?v=2';
import { contextFor, pickIndex, speechKey } from './speech.js?v=1';
import { companionUrl, COMPANION_W, COMPANION_H, POPUP_FEATURES } from './companion-core.js?v=1';
import { KINDS, STAGE, ACCESSORIES, PALETTES, EYE_COLORS, DEFAULT, sanitize, encode, pad4, resolveBot, localName, tierOf, traits, surprise, cycleField, eyeColorOf, eyeLevelOf, makeEye } from './bots.js?v=4';
import { savePng, copyText, drawCover, fetchCheck, shareUrl, embedSnippet, verifyUrl } from './claim.js?v=2';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const live = $('#live'), loader = $('#loader'), leverBtn = $('#lever'), leverWrap = $('#leverWrap'), dock = $('#dock'), claimEl = $('#claim');
const pickEl = $('#pick'), statusEl = $('#labStatus'), specEl = $('#spec'), hintEl = $('#labHint'), zapEl = $('#zap');
const rmq = matchMedia('(prefers-reduced-motion: reduce)');
const announce = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); };

// DIY categories. Each has its own colour (active underline, selected border, dot). Keys 1-6 select them.
const CATS = [
  { id: 'palette', color: '#FF7EB6', label: 'cat.palette' },
  { id: 'eyes', color: '#F2C230', label: 'cat.eyes' },
  { id: 'finish', color: '#7B4FE0', label: 'cat.finish' },
  { id: 'acc', color: '#3FBF6E', label: 'cat.acc' },
  { id: 'mood', color: '#FF7A1A', label: 'cat.mood' },
  { id: 'dissect', color: '#1E1630', label: 'cat.dissect' },
];

// Share view: build.html#s=<serial> or #c=<build code>[&n=<serial>]. Malformed input falls back to the lab.
const hp = new URLSearchParams(location.hash.slice(1));
const initial = resolveBot({ s: hp.get('s'), c: hp.get('c'), n: hp.get('n') });
const SHARE = initial.kind !== 'default';
const DESC0 = $('#metaDesc')?.content || '';
document.body.classList.toggle('share', SHARE);

let recipe = { ...initial.recipe };
let ws = null, step = SHARE ? 3 : 1, serial = SHARE ? initial.serial : null, fixedSerial = SHARE ? initial.serial : null;
const accOk = (k, i) => !ws || ws.hasAccessory(k, i); // accessory GLB present? (options without a model are hidden)
let powering = false, claimed = null, activeCat = 'palette', dissected = false, ghost = false, soundOn = false;
const history = []; // recipes before each change, newest last (Undo)

// ---------- sound: off by default, three tiny WebAudio blips ----------
const sfx = (() => {
  let ctx = null;
  const ensure = () => {
    if (ctx === null) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = false; } }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  const tone = (f0, f1, dur, type, gain) => {
    if (!soundOn) return;
    const c = ensure();
    if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), now = c.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(gain, now); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(c.destination);
    o.start(now); o.stop(now + dur + 0.02);
  };
  return {
    click: () => tone(520, 380, 0.06, 'triangle', 0.08),
    stitch: () => tone(300, 720, 0.12, 'square', 0.035),
    zap: () => tone(900, 60, 0.45, 'sawtooth', 0.06),
    arm: () => { if (soundOn) ensure(); },
  };
})();

// ---------- backdrop and steps ----------
function setBackdrop(k) {
  $$('.bd').forEach((b) => b.classList.toggle('on', Number(b.dataset.k) === k));
  document.body.dataset.kind = k >= 0 ? KINDS[k] : '';
}
function go(n) {
  step = n;
  if (n === 1) hideBubble();
  document.body.dataset.step = String(n);
  ws?.setPaused(n === 1 || !!pip);
  syncUI();
}
function syncUI() {
  pickEl.hidden = step !== 1 || SHARE;
  dock.hidden = step !== 2 || SHARE;
  leverWrap.hidden = step !== 2 || SHARE;
  statusEl.hidden = step === 1 || !!claimed || SHARE;
  claimEl.hidden = !claimed;
  $$('#steps [data-step]').forEach((b) => {
    const n = Number(b.dataset.step);
    b.setAttribute('aria-current', n === step ? 'step' : 'false');
    b.setAttribute('aria-disabled', String(!(n === 1 && step === 2)));
  });
  measureDock();
}

// ---------- the DIY dock ----------
function chip(o) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip';
  if (o.field !== undefined) { b.dataset.field = o.field; b.dataset.v = String(o.v); }
  if (o.emo) b.dataset.emo = o.emo; // reaction preview: plays an emotion, never changes the recipe
  if (o.sw) { const d = document.createElement('i'); d.className = 'sw' + (o.orig ? ' orig' : ''); d.style.setProperty('--sw', o.sw); d.setAttribute('aria-hidden', 'true'); b.append(d); }
  const s = document.createElement('span'); s.textContent = t(o.label); b.append(s);
  if (o.locked) { b.disabled = true; const n = document.createElement('small'); n.textContent = t('fin.locked'); b.append(n); }
  return b;
}
function group(titleKey, chips) {
  const g = document.createElement('div'); g.className = 'grp';
  if (titleKey) { const l = document.createElement('span'); l.className = 'grp-l'; l.textContent = t(titleKey); g.append(l); }
  const row = document.createElement('div'); row.className = 'opts'; row.append(...chips);
  g.append(row);
  return g;
}
function fillPanel(cat, panel) {
  const kind = KINDS[recipe.kind];
  if (cat === 'palette') panel.append(group(null, PALETTES[kind].map((p, i) => chip({ field: 'palette', v: i, label: `pal.${kind}.${i}`, sw: p.hex, orig: p.orig }))));
  else if (cat === 'eyes') {
    panel.append(group('eye.group.color', EYE_COLORS.map((c, i) => chip({ field: 'eyeC', v: i, label: 'eye.c.' + i, sw: c }))));
    panel.append(group('eye.group.level', [0, 1, 2].map((i) => chip({ field: 'eyeL', v: i, label: 'eye.l.' + i }))));
  } else if (cat === 'finish') {
    const items = [0, 1, 2].map((i) => chip({ field: 'finish', v: i, label: 'fin.' + i }));
    [3, 4].forEach((i) => items.push(chip({ field: 'finish', v: i, label: 'fin.' + i, locked: true })));
    panel.append(group(null, items));
  } else if (cat === 'acc') {
    panel.append(group(null, ACCESSORIES[kind].map((a, i) => (accOk(recipe.kind, i) ? chip({ field: 'accessory', v: i, label: i ? `acc.${kind}.${i}` : 'acc.none' }) : null)).filter(Boolean)));
  } else if (cat === 'mood') {
    panel.append(group(null, [0, 1, 2, 3, 4].map((i) => chip({ field: 'mood', v: i, label: 'mood.' + i }))));
    panel.append(group('emo.try', ['sad', 'celebrate'].map((n) => chip({ emo: n, label: 'emo.' + n }))));
  } else {
    const ray = document.createElement('button'); ray.type = 'button'; ray.className = 'chip'; ray.id = 'dxRay'; ray.setAttribute('aria-pressed', String(ghost));
    const rs = document.createElement('span'); rs.textContent = t('dx.xray'); ray.append(rs);
    const back = document.createElement('button'); back.type = 'button'; back.className = 'chip'; back.id = 'dxBack';
    const bs = document.createElement('span'); bs.textContent = t('dx.back'); back.append(bs);
    panel.append(group(null, [ray, back]));
  }
}
function renderDock() {
  const tabs = $('#tabs'), panels = $('#panels');
  tabs.replaceChildren(); panels.replaceChildren();
  CATS.forEach((c, i) => {
    const tab = document.createElement('button');
    tab.type = 'button'; tab.setAttribute('role', 'tab'); tab.id = 'tab-' + c.id; tab.dataset.cat = c.id;
    tab.setAttribute('aria-controls', 'panel-' + c.id); tab.style.setProperty('--c', c.color);
    const dot = document.createElement('i'); dot.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span'); label.textContent = t(c.label);
    const key = document.createElement('kbd'); key.textContent = String(i + 1); key.setAttribute('aria-hidden', 'true');
    tab.append(dot, label, key);
    tabs.append(tab);
    const panel = document.createElement('div');
    panel.className = 'lab-panel'; panel.id = 'panel-' + c.id; panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'tab-' + c.id); panel.style.setProperty('--c', c.color);
    fillPanel(c.id, panel);
    panels.append(panel);
  });
  showTab(activeCat, false);
  refreshSel();
}
function showTab(id, focus) {
  activeCat = id;
  $$('#tabs [data-cat]').forEach((b) => {
    const on = b.dataset.cat === id;
    b.setAttribute('aria-selected', String(on));
    if (on && focus) b.focus();
  });
  $$('.lab-panel').forEach((p) => { p.hidden = p.id !== 'panel-' + id; });
  if (ws && step === 2) setDissect(id === 'dissect', true);
  measureDock();
}
function refreshSel() {
  const cur = { palette: recipe.palette, eyeC: eyeColorOf(recipe.eye), eyeL: eyeLevelOf(recipe.eye), finish: recipe.finish, accessory: recipe.accessory, mood: recipe.mood };
  $$('#panels .chip[data-field]').forEach((b) => b.setAttribute('aria-pressed', String(cur[b.dataset.field] === Number(b.dataset.v))));
  $('#undo').disabled = history.length === 0;
}

// A change: remember the old recipe for Undo, push the new one to the scene (uniform write or material swap only).
function commit(next) {
  const r = sanitize(next);
  if (encode(r) === encode(recipe)) return false;
  history.push(recipe);
  if (history.length > 50) history.shift();
  recipe = r;
  ws?.setRecipe(recipe);
  refreshSel(); updateSpec();
  return true;
}
function applyChange(field, v) {
  const r = { ...recipe };
  if (field === 'eyeC') r.eye = makeEye(v, eyeLevelOf(recipe.eye));
  else if (field === 'eyeL') r.eye = makeEye(eyeColorOf(recipe.eye), v);
  else r[field] = v;
  return commit(r);
}
function undo() {
  if (!history.length) { announce(t('lab.nothing')); return; }
  recipe = history.pop();
  ws?.setRecipe(recipe);
  refreshSel(); updateSpec();
  announce(t('lab.undone'));
}
function surpriseMe() {
  if (!ws || step !== 2) return;
  if (commit(surprise(recipe, Math.random, accOk))) { ws.pulse(); announce(t('lab.shuffled')); }
}
function arrow(dir) {
  if (activeCat === 'dissect') { setGhost(dir > 0); return; }
  const field = { palette: 'palette', eyes: 'eye', finish: 'finish', acc: 'accessory', mood: 'mood' }[activeCat];
  sfx.click();
  commit(cycleField(recipe, field, dir, accOk));
  if (field === 'mood') ws?.emote(MOOD_EMOTION[recipe.mood]);
}

// ---------- status ----------
function updateSpec() {
  const tier = tierOf(recipe);
  specEl.textContent = `${t('lab.specimen')} #${serial === null ? '----' : pad4(serial)} · ${t('claim.tier.' + tier)}`;
  specEl.dataset.tier = tier;
  hintEl.textContent = powering ? t('lab.powering') : t('lab.hint.diy');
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

// ---------- dissect: a category of its own. Parts float apart with white label cards; Ghost Vision sees through the shell ----------
function setGhost(on) {
  ghost = on;
  ws?.setXray(on ? 1 : 0);
  $('#dxRay')?.setAttribute('aria-pressed', String(on));
}
function setDissect(on, quiet) {
  if (!ws || on === dissected) return;
  dissected = on;
  ws.exploded(on ? 1 : 0);
  if (!on) setGhost(false);
  if (!quiet) announce(t(on ? 'dx.live.on' : 'dx.live.off'));
}

// ---------- step 1 and 3 actions ----------
function toStep1() {
  setDissect(false, true);
  setBackdrop(-1);
  go(1);
  pickEl.querySelector('.pick-card')?.focus({ preventScroll: true });
}
function chooseKind(k) {
  if (!ws) return;
  history.length = 0;
  serial = null; fixedSerial = null;
  recipe = { ...DEFAULT, kind: k };
  activeCat = 'palette';
  setBackdrop(k);
  go(2);
  ws.setRecipe(recipe, { animate: true });
  renderDock(); updateSpec();
  announce(t('build.kind.' + KINDS[k]));
}
function summon() {
  if (!ws) return;
  const n = 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9999);
  fixedSerial = n; serial = n; history.length = 0;
  recipe = traits(n);
  setBackdrop(recipe.kind);
  go(3);
  ws.setRecipe(recipe, { animate: false });
  renderDock(); updateSpec();
  announce(t('lab.summoned').replace('{n}', pad4(n)));
  setTimeout(() => { if (step === 3 && !claimed && !powering) pull(); }, rmq.matches ? 100 : 500);
}
function pull() {
  if (!ws || powering || claimed) return;
  setDissect(false, true);
  if (step !== 3) go(3);
  ws.powerOn();
}

// ---------- claim screen ----------
const splitList = (k) => t(k).split('|');
function botInfo(rec) {
  const r = sanitize(rec);
  const kind = KINDS[r.kind];
  const { name, tagline } = localName(r, { pre: splitList('name.pre.' + kind), suf: splitList('name.suf.' + kind), tag: splitList('name.tag'), sep: getLang() === 'en' ? ' ' : '' });
  const tier = tierOf(r);
  const traitsList = [
    [t('claim.kind'), t('build.kind.' + kind)],
    [t('cat.palette'), t(`pal.${kind}.${r.palette}`)],
    [t('cat.eyes'), t('eye.c.' + eyeColorOf(r.eye)) + ', ' + t('eye.l.' + eyeLevelOf(r.eye))],
    [t('cat.finish'), t('fin.' + r.finish)],
    [t('cat.acc'), r.accessory && accOk(r.kind, r.accessory) ? t(`acc.${kind}.${r.accessory}`) : t('acc.none')], // a removed model (lantern) reads as none
    [t('cat.mood'), t('mood.' + r.mood)],
  ];
  return { name, tagline, tier, tierLabel: t('claim.tier.' + tier), traits: traitsList };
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
  $('#claimNote').textContent = '';
  ws.setLeverEnabled(false);
  syncUI();
  renderClaim(); updateMeta();
  ws.claim(true);
  const name = $('#claimName');
  name.tabIndex = -1; name.focus({ preventScroll: true });
  const info = botInfo(c.recipe);
  if (info.tier === 'legendary') { ws.pulse(); ws.emote('celebrate'); }
  announce(t('claim.ready').replace('{name}', info.name));
}

function exitClaim() {
  claimed = null; serial = null; fixedSerial = null;
  ws.claim(false);
  ws.setLeverEnabled(true);
  go(2);
  renderDock(); updateSpec(); updateMeta();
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
      const cv = await drawCover({ avatar, stage: STAGE[c.recipe.kind], serialText: serialText(c.serial), name: info.name, tagline: info.tagline, tier: info.tier, tierLabel: info.tierLabel, traits: info.traits, check, checkLabel: t('claim.check') });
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

// ---------- Take it home: the bot on the desktop ----------
// Chrome and Edge: a Document Picture-in-Picture window (always on top) holding an iframe of companion.html, which owns the
// one renderer and its loop. The main page stops rendering until that window closes. Elsewhere: a small pop-up of the same page.
let pip = null; // the open picture-in-picture window, or null
const homeBtns = () => $$('[data-home]');
function homeSay(msg) {
  $('#claimNote').textContent = msg;
  if (step === 2) hintEl.textContent = msg;
  announce(msg);
}
function closePip() {
  if (!pip) return;
  pip = null;
  homeBtns().forEach((b) => { b.disabled = false; });
  ws?.setPaused(step === 1);
  ws?.poke();
}
function openPopup(url, name) {
  const w = window.open(url, 'bo-companion', POPUP_FEATURES);
  homeSay(t(w ? 'companion.popup' : 'companion.blocked').replace('{name}', name));
}
function adoptPip(w, url, name) {
  const doc = w.document;
  doc.title = 'Bot-o-Lantern';
  const st = doc.createElement('style');
  st.textContent = 'html,body{margin:0;height:100%;overflow:hidden;background:#E3D4F7}iframe{display:block;width:100%;height:100%;border:0}';
  doc.head.append(st);
  const f = doc.createElement('iframe');
  f.title = 'Bot-o-Lantern';
  f.src = url + '&pip=1';
  doc.body.append(f);
  pip = w;
  w.addEventListener('pagehide', closePip, { once: true });
  hideBubble();
  ws.setPaused(true);
  homeBtns().forEach((b) => { b.disabled = true; });
  homeSay(t('companion.live').replace('{name}', name));
}
// Must run synchronously inside the click: requestWindow needs the user gesture.
function takeHome() {
  if (!ws || pip) return;
  const rec = claimed ? claimed.recipe : recipe;
  const url = companionUrl(encode(rec), location.href);
  const name = botInfo(rec).name;
  const dp = window.documentPictureInPicture;
  if (dp && typeof dp.requestWindow === 'function') {
    try {
      dp.requestWindow({ width: COMPANION_W, height: COMPANION_H }).then((w) => adoptPip(w, url, name), () => openPopup(url, name));
      return;
    } catch { /* fall through to the pop-up */ }
  }
  openPopup(url, name);
}

// ---------- speech bubble: click the bot. One line per click, picked by context (speech.js), set with textContent ----------
const bubbleEl = $('#bubble'), bubbleTxt = $('#bubbleText');
const bubbleAt = { x: 0, y: 0 };
const lastLine = {};
let bubble = null, bubbleTimer = 0, botClicks = 0;
const rmNow = () => rmq.matches;
function placeBubble() {
  ws.headScreen(bubbleAt);
  const w = bubbleEl.offsetWidth, h = bubbleEl.offsetHeight;
  const x = Math.min(innerWidth - w / 2 - 12, Math.max(w / 2 + 12, bubbleAt.x));
  const y = Math.max(h + 76, Math.min(innerHeight - 12, bubbleAt.y - 10));
  bubbleEl.style.left = x.toFixed(0) + 'px';
  bubbleEl.style.top = y.toFixed(0) + 'px';
}
function hideBubble() {
  clearTimeout(bubbleTimer);
  bubbleEl.classList.remove('on');
}
function showBubble(cat) {
  const idx = pickIndex(Math.random, lastLine[cat] || 0);
  lastLine[cat] = idx;
  bubble = { cat, idx };
  bubbleTxt.textContent = t(speechKey(cat, idx)); // live region: announced politely
  placeBubble();
  bubbleEl.classList.add('on');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(hideBubble, rmNow() ? 8000 : 6000);
}
function onBotClick(e) {
  if (step === 1) return;
  botClicks += 1;
  const { double, prev } = e.detail;
  showBubble(double ? 'joke' : contextFor({ emotion: prev, awake: ws.isAwake(), clicks: botClicks }));
}

// ---------- keyboard: 1-6 categories, arrows cycle options, Space = lever, R = surprise, Z = undo ----------
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || SHARE) return;
  const tag = e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const k = e.key;
  if (step === 1) {
    if (!e.ctrlKey && !e.metaKey && !e.altKey && k >= '1' && k <= '3') { e.preventDefault(); chooseKind(Number(k) - 1); }
    return;
  }
  if (step !== 2 || claimed) return;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k >= '1' && k <= '6') { e.preventDefault(); showTab(CATS[Number(k) - 1].id, false); }
  else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); arrow(k === 'ArrowRight' ? 1 : -1); }
  else if (k === 'r' || k === 'R') { e.preventDefault(); surpriseMe(); }
  else if (k === 'z' || k === 'Z') { e.preventDefault(); undo(); }
  else if (k === 'Escape' && activeCat === 'dissect') showTab('palette', false);
  else if ((k === ' ' || k === 'Spacebar') && tag !== 'BUTTON' && tag !== 'A') { e.preventDefault(); pull(); } // on a focused button, Space keeps its normal meaning
});

// ---------- boot ----------
function buildThumbs() {
  const cvs = ws.thumbnails(360);
  $$('.pick-card .pc-img').forEach((host, i) => { cvs[i].setAttribute('aria-hidden', 'true'); host.replaceChildren(cvs[i]); });
}

async function boot() {
  const t0 = performance.now();
  applyLang();
  renderDock();
  syncUI();
  try {
    // all three characters load and compile behind the intro; nothing is created or compiled after this
    ws = await createWorkshop($('#stage'), { theme: 'lab', onProgress: (p) => loader.style.setProperty('--p', p) });
  } catch (err) {
    console.error(err);
    loader.querySelector('.label').textContent = t('lab.err');
    announce(t('lab.err'));
    return;
  }
  document.addEventListener('langchange', () => { renderDock(); updateSpec(); renderClaim(); updateMeta(); syncUI(); if (bubble) bubbleTxt.textContent = t(speechKey(bubble.cat, bubble.idx)); });
  ws.events.addEventListener('botclick', onBotClick);
  ws.events.addEventListener('phase', () => {
    powering = true; leverBtn.disabled = true; updateSpec();
    setDissect(false, true);
    if (step !== 3) go(3); // the 3D lever can fire from step 2 too
    announce(t('lab.powering'));
  });
  ws.events.addEventListener('wake', () => {
    powering = false; leverBtn.disabled = false;
    serial = SHARE ? initial.serial : (fixedSerial ?? claimSerial());
    updateSpec();
    enterClaim(serial, recipe);
  });
  ws.events.addEventListener('stitch', () => sfx.stitch());
  ws.events.addEventListener('hop', () => sfx.click());
  ws.events.addEventListener('strike', () => {
    sfx.zap();
    if (rmq.matches) return;
    zapEl.classList.remove('on'); void zapEl.offsetWidth; zapEl.classList.add('on');
  });
  ws.setLabels($('#dxLayer'));

  // controls
  leverBtn.addEventListener('click', pull);
  $('#panels').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b || b.disabled) return;
    if (b.id === 'dxRay') { sfx.click(); setGhost(!ghost); return; }
    if (b.id === 'dxBack') { sfx.click(); showTab('palette', false); return; }
    if (b.dataset.emo) { sfx.click(); ws.emote(b.dataset.emo); if (e.detail > 0) b.blur(); return; }
    if (!b.dataset.field) return;
    sfx.click();
    if (applyChange(b.dataset.field, Number(b.dataset.v))) announce(t('lab.changed').replace('{what}', b.querySelector('span').textContent));
    if (b.dataset.field === 'mood') ws.emote(MOOD_EMOTION[Number(b.dataset.v)]); // preview, even when the mood did not change
    if (e.detail > 0) b.blur(); // a mouse click hands Space back to the lever
  });
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (b) { sfx.click(); showTab(b.dataset.cat, false); if (e.detail > 0) b.blur(); } });
  $('#undo').addEventListener('click', (e) => { undo(); if (e.detail > 0) e.currentTarget.blur(); });
  $('#surprise').addEventListener('click', (e) => { surpriseMe(); if (e.detail > 0) e.currentTarget.blur(); });
  $('#sound').addEventListener('click', (e) => {
    soundOn = !soundOn; sfx.arm();
    e.currentTarget.setAttribute('aria-pressed', String(soundOn));
    const l = $('#soundLabel'); l.dataset.i18n = soundOn ? 'tool.sound.on' : 'tool.sound.off'; l.textContent = t(l.dataset.i18n);
    if (soundOn) sfx.click();
    if (e.detail > 0) e.currentTarget.blur();
  });
  $('#pickGrid').addEventListener('click', (e) => { const c = e.target.closest('.pick-card'); if (c) chooseKind(Number(c.dataset.kind)); });
  $('#summon').addEventListener('click', summon);
  $('#steps').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b && Number(b.dataset.step) === 1 && step === 2) toStep1(); });
  $('.claim-actions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    if (b.dataset.act === 'home') takeHome(); else act(b.dataset.act);
  });
  $('#dock').addEventListener('click', (e) => { if (e.target.closest('.tool[data-home]')) takeHome(); });
  $('#editBtn').addEventListener('click', exitClaim);
  new ResizeObserver(measureDock).observe(dock);
  new ResizeObserver(applyInsets).observe(claimEl);
  matchMedia('(max-width:900px)').addEventListener('change', applyInsets);

  if (SHARE) {
    $('#editBtn').hidden = true; $('#makeBtn').hidden = false;
    setBackdrop(recipe.kind);
  } else buildThumbs();
  ws.setRecipe(sanitize(recipe), { animate: false });
  updateSpec();
  go(step);
  leverBtn.disabled = false;
  // lights stay off for at least 300 ms, then switch on
  await new Promise((r) => setTimeout(r, Math.max(0, 300 - (performance.now() - t0))));
  loader.classList.add('done');
  if (SHARE) setTimeout(() => ws.powerOn(), 700);
}
boot();
