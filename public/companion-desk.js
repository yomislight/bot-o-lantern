// Desktop pet support for companion.html?desk=1 (the macOS app, desktop/mac). companion.js loads this file with a dynamic import
// only in that mode, so the normal companion never fetches or runs it. Design: bot-workshop design section 21.
//   toolbar under the bot (Treat, Pet, Trick, More) and its menu (bars, pomodoro, Ghost Vision, size...), the pet's fullness and mood, window drag, hit rectangles for
//   native click-through, window.bolDesk for the native side, and ?mock=1 to try all of it in a normal browser (messages go to the console).
import { t } from './i18n.js?v=24';
import {
  exceedsDrag, normRects, sameRects, deskSize, isNight, NIGHT_GLOW,
  PET_LINES, NEED_GAP, decayPet, feedPet, canFeed, patPet, trickPet, nextTrick, moodFace, needDue, pickOf, sanitizePet, createStroke,
} from './companion-core.js?v=8';

const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const ICON = {
  feed: SVG('<path d="M3 8.5l4.5 3.5L3 15.5zM21 8.5L16.5 12l4.5 3.5z"/><circle cx="12" cy="12" r="5"/>'),
  pet: SVG('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>'),
  trick: SVG('<path d="M4 20L14 10M14 4v4M12 6h4M19 11v3M17.5 12.5h3M18 3.5v1M17.5 4h1"/>'),
  more: SVG('<path d="M6 9l6 6 6-6"/>'),
};
const HIDE_MS = 1200; // the toolbar goes away this long after the pointer leaves the bot and the toolbar
const HIT_MS = 100; // at most 10 hit messages a second
const PAD = 8; // px around the projected worn-fit box of the bot (the hop is a little above it)
const FEED_COOLDOWN = 2000; // ms
const MOUTH = 0.16; // the mouth is this fraction of the bot box height below the top of the head (tune on a screen)
const FLIGHT_MS = 520;
const PET_KEY = 'bol-pet'; // localStorage, outside the Mac app
const GHOST_KEY = 'bol-ghost'; // localStorage: '1' while Ghost Vision is on, outside the Mac app

// Static markup only (no untrusted text). Labels come from i18n through data-i18n* attributes, see localize().
const BAR_HTML = `
<button type="button" class="dk-btn" id="dkFeed" data-i18n-aria="desk.treat" data-i18n-title="desk.treat">${ICON.feed}</button>
<button type="button" class="dk-btn" id="dkPet" data-i18n-aria="desk.pet" data-i18n-title="desk.pet">${ICON.pet}</button>
<button type="button" class="dk-btn" id="dkTrick" data-i18n-aria="desk.trick" data-i18n-title="desk.trick">${ICON.trick}</button>
<button type="button" class="dk-btn" id="dkMore" aria-haspopup="menu" aria-expanded="false" aria-controls="dkMenu" data-i18n-aria="desk.more" data-i18n-title="desk.more">${ICON.more}<span class="dk-time" id="dkTime"></span></button>`;
// the mood face sits next to the Mood label in the menu (not a button, so it is aria-hidden)
const METER = (id, key, face = '') => `<div class="dk-meter"><span class="dk-ml"><span data-i18n="${key}"></span>${face}</span><span class="dk-track" id="${id}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-i18n-aria="${key}"><i></i></span></div>`;
const MENU_HTML = `
<div class="dk-meters">${METER('dkFull', 'desk.fullness')}${METER('dkMood', 'desk.mood', ' <span class="dk-mface" id="dkFace" aria-hidden="true"></span>')}</div>
<hr class="dk-sep">
<button type="button" class="dk-item" role="menuitem" id="dkPomoItem"><span class="dk-tick" aria-hidden="true"></span><span id="dkPomoText"></span></button>
<button type="button" class="dk-item" role="menuitemcheckbox" aria-checked="false" id="dkGhost"><span class="dk-tick" aria-hidden="true"></span><span data-i18n="dx.xray"></span></button>
<div class="dk-nat" data-native>
<hr class="dk-sep">
<div class="dk-seg" role="group" data-i18n-aria="desk.size">${['s', 'm', 'l'].map((s) => `<button type="button" class="dk-item dk-sz" role="menuitemradio" aria-checked="false" data-size="${s}"><span data-i18n="desk.size.${s}"></span></button>`).join('')}</div>
<hr class="dk-sep">
<button type="button" class="dk-item" role="menuitemcheckbox" aria-checked="false" id="dkLogin"><span class="dk-tick" aria-hidden="true"></span><span data-i18n="desk.login"></span></button>
<button type="button" class="dk-item" role="menuitem" id="dkChange"><span class="dk-tick" aria-hidden="true"></span><span data-i18n="desk.change"></span></button>
<hr class="dk-sep">
<button type="button" class="dk-item" role="menuitem" id="dkHide"><span class="dk-tick" aria-hidden="true"></span><span data-i18n="desk.hide"></span><kbd id="dkKey">\u2325\u2318B</kbd></button>
<button type="button" class="dk-item" role="menuitem" id="dkQuit"><span class="dk-tick" aria-hidden="true"></span><span data-i18n="desk.quit"></span></button>
</div>`;

/**
 * ctx: { ws, canvas, bubbleEl, mock, size, pomodoro(on|undefined), pomoPhase(), hideBubble(), sayKey(key), log(...) }
 * returns { pomoView(on, clock), consumeDrag(), hits() }
 */
export function initDesk(ctx) {
  const { ws, canvas, bubbleEl, mock = false, pomodoro, pomoPhase, hideBubble, sayKey, log = () => {} } = ctx;
  const real = window.webkit?.messageHandlers?.bol || null;
  const native = !!real || mock; // items that need the native shell exist only then
  const state = { size: deskSize(ctx.size), login: false };
  const rmq = matchMedia('(prefers-reduced-motion: reduce)');

  // JS to native (design 21.3). Without the native shell nothing is sent; with ?mock=1 the message goes to the console.
  const post = (msg) => {
    if (real) { try { real.postMessage(msg); } catch (err) { log('post failed', err); } } else if (mock) console.log('[desk -> native]', JSON.stringify(msg));
  };

  // debug log (R21.19): the native side says debug:true in set(); until then up to 20 lines wait, and they are dropped if it stays off
  let debug = null;
  const pending = [];
  function dlog(text) {
    if (!real) { if (mock) console.log('[desk log]', text); return; }
    if (debug === true) post({ type: 'log', text: String(text).slice(0, 400) });
    else if (debug === null && pending.length < 20) pending.push(String(text));
  }
  addEventListener('error', (e) => dlog(`error: ${e.message} (${String(e.filename).split('/').pop()}:${e.lineno})`));
  addEventListener('unhandledrejection', (e) => dlog(`unhandled rejection: ${e.reason && e.reason.message ? e.reason.message : String(e.reason)}`));

  // ---------- DOM ----------
  const bar = document.createElement('div');
  bar.className = 'dk-bar';
  bar.id = 'dkBar';
  bar.setAttribute('role', 'toolbar');
  bar.dataset.i18nAria = 'desk.toolbar';
  bar.innerHTML = BAR_HTML;
  document.body.append(bar);
  const menu = document.createElement('div');
  menu.className = 'dk-menu';
  menu.id = 'dkMenu';
  menu.setAttribute('role', 'menu');
  menu.dataset.i18nAria = 'desk.menu';
  menu.hidden = true;
  menu.innerHTML = MENU_HTML;
  document.body.append(menu);
  // the candy is created once and only moved (design 21.14): no allocation and no shader program per feed
  const candy = document.createElement('span');
  candy.className = 'dk-candy';
  candy.setAttribute('aria-hidden', 'true');
  candy.innerHTML = ICON.feed;
  document.body.append(candy);

  const $b = (sel) => bar.querySelector(sel), $m = (sel) => menu.querySelector(sel);
  const btnFeed = $b('#dkFeed'), btnPet = $b('#dkPet'), btnTrick = $b('#dkTrick'), btnMore = $b('#dkMore'), timeEl = $b('#dkTime'), faceEl = $m('#dkFace');
  const pomoItem = $m('#dkPomoItem'), pomoText = $m('#dkPomoText');
  for (const el of menu.querySelectorAll('[data-native]')) el.hidden = !native; // nothing to ask of the app without it

  // labels: aria-label, tooltip and text come from i18n; run again on langchange
  function localize() {
    for (const root of [bar, menu]) {
      for (const el of [root, ...root.querySelectorAll('*')]) {
        const d = el.dataset;
        if (d.i18n) el.textContent = t(d.i18n);
        if (d.i18nAria) el.setAttribute('aria-label', t(d.i18nAria));
        if (d.i18nTitle) el.title = t(d.i18nTitle);
      }
    }
    setPomo(lastOn, lastClock, true);
    paintPet(true);
  }

  // ---------- pomodoro: it lives in the More menu; the time also shows next to the chevron while it runs ----------
  let lastOn = false, lastClock = '';
  function setPomo(on, clock, force) {
    if (on === lastOn && clock === lastClock && !force) return;
    const was = lastOn;
    lastOn = on; lastClock = clock;
    pomoText.textContent = on ? `${t('desk.pomo.stop')} ${clock}` : t('desk.pomo.start');
    timeEl.textContent = on ? clock : '';
    if (on !== was) post({ type: 'pomo', on });
    scheduleHits();
  }

  // ---------- the pet: fullness and mood (design 21.14). `base` is the last exact state; the current value is decayPet(base, now) ----------
  const loadLocal = () => {
    const now = Date.now();
    try { return sanitizePet(JSON.parse(localStorage.getItem(PET_KEY)), now); } catch { return sanitizePet(null, now); }
  };
  let base = real ? sanitizePet(null, Date.now()) : loadLocal(); // in the app the real state arrives with set({pet})
  let petSeeded = !real;
  // Ghost Vision (R25.11): the user's choice. In the app it is saved with the pet (a `ghost` field), in a browser in localStorage.
  const loadGhost = () => { try { return localStorage.getItem(GHOST_KEY) === '1'; } catch { return false; } };
  let ghostOn = real ? false : loadGhost(); // in the app the saved value arrives with set({pet})
  function savePet() {
    post({ type: 'pet', fullness: base.fullness, mood: base.mood, at: base.at, ghost: ghostOn });
    if (!real) { try { localStorage.setItem(PET_KEY, JSON.stringify(base)); } catch { /* private mode: it just will not persist */ } }
  }
  // on: Ghost Vision on or off. The workshop eases xr toward its goal (instantly under reduced motion), so there is no pop.
  // save: false when the value is being restored from storage or the native side, which already has it.
  function setGhost(on, save) {
    ghostOn = !!on;
    ws.setXray(ghostOn ? 1 : 0);
    $m('#dkGhost').setAttribute('aria-checked', String(ghostOn));
    if (!save) return;
    if (real && !petSeeded) return; // the saved state has not arrived yet; saving now would overwrite it with the defaults
    dlog(`ghost vision ${ghostOn ? 'on' : 'off'}`);
    if (!real) { try { if (ghostOn) localStorage.setItem(GHOST_KEY, '1'); else localStorage.removeItem(GHOST_KEY); } catch { /* private mode */ } }
    savePet(); // in the app this carries the choice to user defaults (the base state is exact, so saving it changes nothing)
  }
  let paintKey = '';
  function paintPet(force) {
    const p = decayPet(base, Date.now());
    const f = Math.round(p.fullness), m = Math.round(p.mood);
    const key = `${f}|${m}|${moodFace(p.mood)}`;
    if (key === paintKey && !force) return p;
    paintKey = key;
    faceEl.textContent = moodFace(p.mood);
    for (const [id, v] of [['#dkFull', f], ['#dkMood', m]]) {
      const el = $m(id);
      el.setAttribute('aria-valuenow', String(v));
      el.firstElementChild.style.width = `${v}%`;
    }
    return p;
  }

  const lastLine = {};
  function line(cat) { // one line of a pet.<cat>.<n> category, never the same twice in a row
    const i = pickOf(Math.random, PET_LINES[cat], lastLine[cat] || 0);
    lastLine[cat] = i;
    sayKey(`pet.${cat}.${i}`);
  }

  // the candy flies from the Feed button to the bot's mouth, then `done` runs (at once under reduced motion)
  const hs = { x: 0, y: 0 }, box = { x: 0, y: 0, w: 0, h: 0 };
  function flyCandy(done) {
    if (rmq.matches || typeof candy.animate !== 'function') { done(); return; }
    const r = btnFeed.getBoundingClientRect();
    ws.headScreen(hs); ws.botScreen(box);
    const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, x1 = hs.x, y1 = hs.y + box.h * MOUTH;
    candy.classList.add('on');
    let landed = false;
    const anim = candy.animate([
      { transform: `translate(${x0}px, ${y0}px) scale(1) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${x1}px, ${y1}px) scale(0.5) rotate(300deg)`, opacity: 0.9 },
    ], { duration: FLIGHT_MS, easing: 'cubic-bezier(.3,.7,.4,1)' });
    const land = () => { if (landed) return; landed = true; candy.classList.remove('on'); anim.cancel(); done(); };
    anim.onfinish = land;
    setTimeout(land, FLIGHT_MS + 200); // in case the animation never reports back
  }

  let lastFeed = -1e9, lastPat = -1e9, lastStroke = -1e9;
  function feed() {
    const perf = performance.now();
    if (perf - lastFeed < FEED_COOLDOWN) return;
    lastFeed = perf;
    dlog('action feed');
    const now = Date.now(), p = decayPet(base, now);
    base = p; // equivalent to the stored state, but exact at `now`
    if (!canFeed(p)) { paintPet(); ws.emote('thinking'); line('full'); return; } // too full: no change
    base = { ...feedPet(p), at: now };
    savePet(); paintPet();
    flyCandy(() => { ws.emote('happy'); ws.chomp(); line('eat'); });
  }
  function petIt() {
    const perf = performance.now();
    if (perf - lastPat < 300) return;
    lastPat = perf;
    dlog('action pet');
    const now = Date.now();
    base = { ...patPet(decayPet(base, now)), at: now };
    savePet(); paintPet();
    ws.emote('happy'); // its hearts float up
    line('pat');
  }

  // tricks (R21.29, R25.15): each press plays the next trick of a fixed cycle (ghost first, then spark, spin, glow, startle) and always
  // a magic sparkle burst; all built from what the workshop already has (no new program, no allocation)
  const trickTimers = [];
  let lastTrick = '', lastTrickAt = -1e9;
  const nightGlow = () => (isNight(new Date().getHours()) ? NIGHT_GLOW : 1);
  function trickReset() { // whatever the last trick left on goes off before the next starts; the user's Ghost Vision stays as it is
    trickTimers.forEach(clearTimeout);
    trickTimers.length = 0;
    ws.setXray(ghostOn ? 1 : 0);
    ws.setGlowBoost(nightGlow());
  }
  function trick() {
    const perf = performance.now();
    if (perf - lastTrickAt < 1500) return;
    lastTrickAt = perf;
    const name = nextTrick(lastTrick, ghostOn ? ['ghost'] : []); // with the user's Ghost Vision on, the ghost trick is skipped
    lastTrick = name;
    dlog(`action trick ${name}`);
    const now = Date.now();
    base = { ...trickPet(decayPet(base, now)), at: now };
    savePet(); paintPet();
    trickReset();
    const later = (fn, ms) => trickTimers.push(setTimeout(fn, ms));
    const glow = (k, ms) => { ws.setGlowBoost(k); later(() => ws.setGlowBoost(nightGlow()), ms); };
    if (rmq.matches) glow(1.6, 1500); // reduced motion: no burst, spin or flash, only a small glow and the line
    else {
      if (name === 'spark') ws.pulse(); // also the hop and the seam ring; before sparkle(), which sets the longer flash
      ws.sparkle(); // the star glints and the light flash, whatever the trick
      if (name === 'spin') ws.emote('celebrate');
      else if (name === 'ghost') { ws.setXray(1); later(() => ws.setXray(ghostOn ? 1 : 0), 1600); }
      else if (name === 'startle') ws.emote('startled');
      else if (name === 'glow') glow(2.5, 1500);
      // 'spark' was done above
    }
    line('trick');
  }

  // needs: a hungry or lonely line, each at most once per 20 min, never during a pomodoro focus phase
  const lastNeed = { hungry: Date.now() - NEED_GAP + 60000, lonely: Date.now() - NEED_GAP + 60000 }; // the first one may come after a minute
  function petTick() {
    const p = paintPet();
    if (document.hidden) return;
    const kind = needDue(p, lastNeed, Date.now(), pomoPhase() === 'focus');
    if (kind) { lastNeed[kind] = Date.now(); dlog(`need ${kind}`); ws.emote('sad'); line(kind); }
  }

  // stroking the head with the cursor (no button) counts as a pet, at most every 3 s
  const stroke = createStroke();
  function strokeAt(x, y) {
    if (down) { stroke.reset(); return; }
    ws.headScreen(hs); ws.botScreen(box);
    const inHead = box.w > 0 && Math.abs(x - hs.x) <= box.w * 0.3 && y >= hs.y - 10 && y <= hs.y + box.h * 0.35;
    if (!inHead) { stroke.reset(); return; }
    if (stroke.move(x, performance.now()) && performance.now() - lastStroke >= 3000) { lastStroke = performance.now(); petIt(); }
  }

  // ---------- toolbar visibility: 1.2 s after the pointer leaves the bot and the toolbar ----------
  let barOn = false, menuOpen = false, hover = false, hideTimer = 0;
  const kbdFocus = () => {
    const a = document.activeElement;
    return !!a && (bar.contains(a) || menu.contains(a)) && a.matches(':focus-visible');
  };
  function showBar() {
    clearTimeout(hideTimer);
    if (barOn) return;
    barOn = true;
    bar.classList.add('on');
    scheduleHits();
  }
  function hideBar() {
    if (menuOpen || kbdFocus()) { hideBarSoon(); return; }
    barOn = false;
    bar.classList.remove('on');
    scheduleHits();
  }
  function hideBarSoon() { clearTimeout(hideTimer); hideTimer = setTimeout(hideBar, HIDE_MS); }

  // ---------- hit rectangles for native click-through (design 21.4, 21.6): at most 10 posts a second, repeats suppressed ----------
  const elRect = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  // the projected worn-fit box of the bot (ws.botScreen) plus PAD on every side; null before the first frame
  function botRect() {
    ws.botScreen(box);
    return box.w > 0 ? { x: box.x - PAD, y: box.y - PAD, w: box.w + 2 * PAD, h: box.h + 2 * PAD } : null;
  }
  function rects() {
    const list = [];
    const b = botRect();
    if (b) list.push(b);
    if (barOn) list.push(elRect(bar));
    if (bubbleEl.classList.contains('on')) list.push(elRect(bubbleEl));
    if (menuOpen) list.push(elRect(menu));
    return list;
  }
  let lastHits = [], lastFlush = -1e9, hitTimer = 0;
  function flushHits() {
    hitTimer = 0;
    lastFlush = performance.now();
    const list = normRects(rects(), innerWidth, innerHeight);
    if (sameRects(list, lastHits)) return;
    lastHits = list;
    post({ type: 'hit', rects: list });
  }
  function scheduleHits() {
    if (hitTimer) return;
    hitTimer = setTimeout(flushHits, Math.max(0, HIT_MS - (performance.now() - lastFlush)));
  }

  // ---------- hover: decided from pointer positions, because a click-through window gets no mouseexited ----------
  const inside = (r, x, y, m = 0) => !!r && x >= r.x - m && x <= r.x + r.w + m && y >= r.y - m && y <= r.y + r.h + m;
  function hoverAt(x, y) {
    const over = inside(botRect(), x, y) || (barOn && inside(elRect(bar), x, y, 6)) || (menuOpen && inside(elRect(menu), x, y, 6));
    if (over) { hover = true; showBar(); } else if (hover) { hover = false; hideBarSoon(); }
    strokeAt(x, y);
  }

  // ---------- buttons and menu items: act on pointerup, ignore the click that follows (design 21.13) ----------
  // The Mac panel did not always deliver `click` (the press counted as the window-activation click), so an action runs on a primary-button
  // pointerup whose pointerdown began on the same element; a click within 400 ms of that is the same press and is ignored. A click with
  // nothing before it (the keyboard, detail 0) still acts.
  const disarm = [];
  function press(el, fn) {
    let armed = false, firedAt = -1e9;
    disarm.push(() => { armed = false; });
    el.addEventListener('pointerdown', (e) => { armed = e.button === 0 && e.isPrimary !== false; });
    el.addEventListener('pointerup', (e) => {
      if (!armed || e.button !== 0) return;
      armed = false;
      firedAt = performance.now();
      fn(e, false);
    });
    el.addEventListener('pointercancel', () => { armed = false; });
    el.addEventListener('click', (e) => {
      if (performance.now() - firedAt < 400) return;
      fn(e, e.detail === 0);
    });
  }
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => setTimeout(() => disarm.forEach((f) => f()), 0), true); // a press that ended elsewhere

  // ---------- More menu ----------
  function paintMenu() {
    for (const b of menu.querySelectorAll('[data-size]')) b.setAttribute('aria-checked', String(b.dataset.size === state.size));
    $m('#dkLogin').setAttribute('aria-checked', String(state.login));
    $m('#dkGhost').setAttribute('aria-checked', String(ghostOn));
  }
  function openMenu(viaKeyboard) {
    if (menuOpen) return;
    menuOpen = true;
    menu.hidden = false;
    btnMore.setAttribute('aria-expanded', 'true');
    showBar();
    paintMenu();
    paintPet(true);
    if (viaKeyboard) menu.querySelector('.dk-item')?.focus();
    scheduleHits();
  }
  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    menu.hidden = true;
    btnMore.setAttribute('aria-expanded', 'false');
    if (!hover) hideBarSoon();
    scheduleHits();
  }
  // without the app (?mock=1) nobody answers a message, so the page answers itself
  const mockSet = (o) => { if (mock && !real) api.set(o); };

  press(btnFeed, () => { feed(); showBar(); });
  press(btnPet, () => { petIt(); showBar(); });
  press(btnTrick, () => { trick(); showBar(); });
  press(btnMore, (e, kbd) => { dlog('action more'); if (menuOpen) closeMenu(); else openMenu(kbd); });
  press(pomoItem, () => { dlog('action pomodoro'); pomodoro(undefined); closeMenu(); });
  press($m('#dkGhost'), () => { dlog('action ghost'); setGhost(!ghostOn, true); closeMenu(); });
  for (const b of menu.querySelectorAll('[data-size]')) {
    press(b, () => { dlog(`action size ${b.dataset.size}`); post({ type: 'size', size: b.dataset.size }); mockSet({ size: b.dataset.size }); closeMenu(); });
  }
  press($m('#dkLogin'), () => { const on = !state.login; dlog(`action login ${on}`); post({ type: 'login', on }); mockSet({ login: on }); closeMenu(); });
  press($m('#dkChange'), () => { dlog('action change'); post({ type: 'openLab' }); closeMenu(); });
  press($m('#dkHide'), () => {
    dlog('action hide');
    post({ type: 'hide' });
    closeMenu();
    hover = false; clearTimeout(hideTimer); barOn = false; bar.classList.remove('on'); scheduleHits();
  });
  press($m('#dkQuit'), () => { dlog('action quit'); post({ type: 'quit' }); closeMenu(); });

  document.addEventListener('pointerdown', (e) => { // a press outside the menu closes it
    if (menuOpen && !menu.contains(e.target) && !btnMore.contains(e.target)) closeMenu();
  }, true);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menuOpen) { closeMenu(); btnMore.focus(); }
    else if (e.key === 'Tab') { showBar(); hideBarSoon(); } // keyboard users can reach a toolbar that is otherwise hidden
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- window drag: a press that moves more than 4 px (design 21.5) ----------
  let down = null, dragFlag = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !native) return;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.screenX, sy: e.screenY, drag: false };
    dragFlag = false;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return;
    if (!down.drag) {
      if (!exceedsDrag(e.clientX - down.x, e.clientY - down.y)) return;
      down.drag = true; dragFlag = true;
      post({ type: 'drag', phase: 'start', sx: down.sx, sy: down.sy });
    }
    post({ type: 'drag', phase: 'move', sx: e.screenX, sy: e.screenY });
  });
  const endDrag = (e) => {
    if (!down || e.pointerId !== down.id) return;
    if (down.drag) post({ type: 'drag', phase: 'end', sx: e.screenX, sy: e.screenY });
    down = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  bubbleEl.addEventListener('click', () => hideBubble());
  new MutationObserver(scheduleHits).observe(bubbleEl, { attributes: true, attributeFilter: ['class', 'style'] });

  // ---------- what the native side calls ----------
  const api = {
    // {size, login, hotkey, native, debug, pet}: any subset
    set(o) {
      if (!o || typeof o !== 'object') return;
      if (o.size) { state.size = deskSize(o.size); document.body.dataset.size = state.size; }
      if ('login' in o) state.login = !!o.login;
      if (typeof o.hotkey === 'string') $m('#dkKey').textContent = o.hotkey.slice(0, 8);
      if ('debug' in o) {
        debug = !!o.debug;
        if (debug) while (pending.length) post({ type: 'log', text: pending.shift() });
        pending.length = 0;
      }
      if (o.pet && typeof o.pet === 'object') { // the saved pet; the first one wins over the default, later ones only if not older
        const p = sanitizePet(o.pet, Date.now());
        if (!petSeeded || p.at >= base.at) { base = p; petSeeded = true; paintPet(true); }
        if ('ghost' in o.pet) setGhost(!!o.pet.ghost, false); // restore the saved Ghost Vision choice
      }
      if ('ghost' in o) setGhost(!!o.ghost, true); // the status bar menu asks: apply and save
      paintMenu();
      scheduleHits();
    },
    // window-relative CSS px of the cursor (any distance outside the window is fine)
    pointer(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      ws.gazeAt(x, y);
      hoverAt(x, y);
    },
    // true starts, false stops, nothing toggles
    pomodoro(on) { pomodoro(on); },
    // companion.js asks this before it counts a pointer release as a click: true once after a drag
    consumeDrag() { const v = dragFlag; dragFlag = false; return v; },
  };
  window.bolDesk = api;

  // browser pointer events feed the same hover logic (they are all there is outside the app)
  addEventListener('pointermove', (e) => { if (e.isTrusted) hoverAt(e.clientX, e.clientY); }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (hover) { hover = false; hideBarSoon(); } stroke.reset(); });
  addEventListener('resize', scheduleHits);
  document.addEventListener('langchange', localize);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) petTick(); });
  document.body.dataset.size = state.size;
  localize();
  paintMenu();
  if (ghostOn) ws.setXray(1); // a saved Ghost Vision choice (browser); in the app it arrives with set({pet})
  setInterval(petTick, 5000);
  setTimeout(scheduleHits, 300); setTimeout(scheduleHits, 1200); // after the camera has settled
  setInterval(scheduleHits, 1000); // safety net: repeats are dropped, so it costs one rectangle read a second

  post({ type: 'ready' });
  if (mock && !real) setTimeout(() => api.set({ size: state.size, login: false, hotkey: '\u2325\u2318B', native: true, debug: false }), 0);

  return {
    pomoView(on, clock) { setPomo(!!on, clock, false); },
    consumeDrag: api.consumeDrag,
    hits: scheduleHits,
  };
}
