// Desktop companion: the bot alone in a small always-on-top window. companion.html?b=<build code>[&pip=1]
// It runs in its own document (a Document Picture-in-Picture iframe or a pop-up), so it owns one renderer and one loop.
//   idle: the workshop's breathing and sway; blink every 3-5 s; eyes follow the pointer while it is inside the window
//   click: happy, hop and a speech bubble       60 s without input: sleepy (Zzz)       local 22:00-06:00: brighter eyes
//   pomodoro 25/5 (toggle): thinking while focusing, celebrate and an encouraging line at the end, a reminder after the break
// &desk=1 is the macOS app (desktop/mac): a transparent page; the toolbar, menu, drag and hit rectangles live in companion-desk.js,
// which is imported only in that mode. Without desk=1 nothing below changes.
import { t, applyLang } from './i18n.js?v=24';
import { createWorkshop } from './workshop.js?v=34';
import { resolveBot, KINDS } from './bots.js?v=9';
import { contextFor, pickIndex, speechKey } from './speech.js?v=1';
import { IDLE_MS, NIGHT_GLOW, isNight, createPomodoro, fmtClock, deskSize, DESK_FEATHER_PX, DESK_CUT, DESK_KNEE } from './companion-core.js?v=7';

const $ = (s) => document.querySelector(s);
const q = new URLSearchParams(location.search);
const PIP = q.get('pip') === '1';
const DEBUG = q.get('debug') === '1';
const DESK = q.get('desk') === '1'; // the macOS app (desktop/mac): transparent page, toolbar and drag from companion-desk.js, loaded only then
const { recipe, kind: source } = resolveBot({ c: q.get('b') }); // a bad or missing code gives the default bot, never an error
const log = (...a) => { if (DEBUG) console.log('[companion]', ...a); };
const rmq = matchMedia('(prefers-reduced-motion: reduce)');
const live = $('#live'), bubbleEl = $('#bubble'), bubbleTxt = $('#bubbleText'), pomoBtn = $('#pomo'), pomoLabel = $('#pomoLabel');

document.body.dataset.kind = KINDS[recipe.kind];
$('#note').hidden = PIP || DESK; // the note is for the pop-up only
if (DESK) { document.documentElement.classList.add('desk'); document.body.dataset.size = deskSize(q.get('size')); }
applyLang();

let ws = null, lastInput = performance.now(), clicks = 0, bubble = null, bubbleTimer = 0, blinkTimer = 0, tickTimer = 0, nightTimer = 0;
let desk = null; // the desk module's handle (companion-desk.js) once it is loaded
const lastLine = {};
const pomo = createPomodoro();
const announce = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30); };

// ---------- speech bubble: lines come from speech.js and i18n (textContent only) ----------
const at = { x: 0, y: 0 };
function placeBubble() {
  ws.headScreen(at);
  const w = bubbleEl.offsetWidth, h = bubbleEl.offsetHeight;
  const x = Math.min(innerWidth - w / 2 - 6, Math.max(w / 2 + 6, at.x));
  const y = Math.max(h + 8, Math.min(innerHeight - 8, at.y - 6));
  bubbleEl.style.left = x.toFixed(0) + 'px';
  bubbleEl.style.top = y.toFixed(0) + 'px';
}
function hideBubble() { clearTimeout(bubbleTimer); bubbleEl.classList.remove('on'); }
// The bubble shows the text of one i18n key (a speech.* line, or a pet.* line in the Mac app) and remembers the key,
// so a language change re-renders it.
function sayKey(key) {
  bubble = { key };
  bubbleTxt.textContent = t(key);
  placeBubble();
  bubbleEl.classList.add('on');
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(hideBubble, rmq.matches ? 8000 : 6000);
}
function say(cat) {
  const idx = pickIndex(Math.random, lastLine[cat] || 0);
  lastLine[cat] = idx;
  sayKey(speechKey(cat, idx));
}

// ---------- behaviour ----------
function touch() { // real input only: wakes the bot and restarts the 60 s timer
  lastInput = performance.now();
  if (ws && ws.emotion === 'sleepy') ws.emote('idle');
}
function click() {
  const prev = ws.emotion;
  clicks += 1;
  ws.emote('happy');
  ws.hop();
  say(contextFor({ emotion: prev, awake: true, clicks }));
}
function blinkLoop() {
  if (ws.emotion !== 'sleepy') ws.blink();
  blinkTimer = setTimeout(blinkLoop, 3000 + Math.random() * 2000);
}
function night() { ws.setGlowBoost(isNight(new Date().getHours()) ? NIGHT_GLOW : 1); }

function pomoView() {
  const now = performance.now();
  const on = pomo.phase !== 'off';
  pomoBtn.setAttribute('aria-pressed', String(on));
  pomoLabel.dataset.i18n = on ? 'companion.pomo.' + pomo.phase : 'companion.pomo.off';
  pomoLabel.textContent = t(pomoLabel.dataset.i18n).replace('{t}', fmtClock(pomo.remaining(now)));
  desk?.pomoView(on, fmtClock(pomo.remaining(now)));
}
function pomoToggle() {
  if (pomo.phase === 'off') { pomo.start(performance.now()); announce(t('companion.pomo.started')); }
  else { pomo.stop(); announce(t('companion.pomo.stopped')); }
  pomoView();
  drive();
}
// window.bolDesk.pomodoro(on) from the Mac app's menu: true starts, false stops, nothing toggles
function deskPomodoro(on) {
  if (!ws) return;
  if (on === undefined || on !== (pomo.phase !== 'off')) pomoToggle();
}

// Runs a few times a second: pomodoro events, then the ambient state (thinking while focusing, sleepy when idle).
function drive() {
  const now = performance.now();
  const ev = pomo.tick(now);
  if (ev === 'focus-end') { ws.emote('celebrate'); say('encourage'); }
  else if (ev === 'break-end') { ws.emote('happy'); say('remind'); }
  pomoView();
  if (ws.emotion !== 'idle') return; // a state is playing; look again when it ends
  if (pomo.phase === 'focus') ws.emote('thinking');
  else if (now - lastInput >= IDLE_MS) ws.emote('sleepy');
}

function dispose() {
  clearTimeout(blinkTimer); clearTimeout(bubbleTimer); clearInterval(tickTimer); clearInterval(nightTimer);
  ws?.dispose();
  ws = null;
}

try {
  ws = await createWorkshop($('#stage'), { embed: true, theme: 'lab', idleSleep: IDLE_MS / 1000, kinds: [recipe.kind], desk: DESK ? { feather: DESK_FEATHER_PX, cut: DESK_CUT, knee: DESK_KNEE } : false }); // one kind only (R22.10.1); desk: the bloom knee and the last pass that keep the canvas free of a pale box (R28.1, R28.8)
  ws.setRecipe(recipe, { animate: false });
  ws.wakeNow();
  if (DESK) ws.setStage(false); // no contact shadow: the bot floats on the desktop (the props are already hidden by embed)
  // First frame without waiting for rAF (it never fires in a hidden document and the stage may still be settling), then
  // again once layout has settled: the 280 x 340 window changes size after fonts and the bar are laid out.
  const redraw = () => { if (ws) { ws.renderNow(); ws.poke(); } };
  redraw();
  requestAnimationFrame(redraw);
  setTimeout(redraw, 250);
  setTimeout(redraw, 1000);
  document.addEventListener('visibilitychange', redraw);
  addEventListener('resize', redraw);
  if (DEBUG) {
    log('source', source, 'recipe', JSON.stringify(recipe), 'pip', PIP, 'url', location.search);
    const dump = (tag) => log(tag, JSON.stringify(ws?.debugInfo()));
    dump('init'); setTimeout(() => dump('+500ms'), 500); setTimeout(() => dump('+3s'), 3000);
    window.__companion = ws;
  }
  night();
  nightTimer = setInterval(night, 60000);
  blinkTimer = setTimeout(blinkLoop, 3000 + Math.random() * 2000);
  tickTimer = setInterval(drive, 300);

  // pointer input only reaches this window while the pointer is inside it (nothing outside can be read)
  const cv = ws.renderer.domElement;
  let down = null;
  cv.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  cv.addEventListener('pointerup', (e) => {
    if (DESK && desk?.consumeDrag()) { down = null; return; } // the press moved the window: not a click
    if (down && Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y) <= 6 && performance.now() - down.t < 600) click();
    down = null;
  });
  ['pointermove', 'pointerdown', 'keydown'].forEach((n) => addEventListener(n, (e) => { if (e.isTrusted) touch(); }, { passive: true }));
  // when the pointer leaves, the eyes come back to the front (the workshop reads a window pointermove for its gaze).
  // In the Mac app the native side keeps sending the cursor, so the eyes keep following it instead.
  if (!DESK) {
    document.documentElement.addEventListener('pointerleave', () => {
      dispatchEvent(new PointerEvent('pointermove', { clientX: innerWidth / 2, clientY: innerHeight * 0.4, pointerType: 'mouse' }));
    });
  }
  pomoBtn.addEventListener('click', pomoToggle);
  document.addEventListener('langchange', () => { pomoView(); if (bubble) bubbleTxt.textContent = t(bubble.key); });
  addEventListener('resize', () => { if (bubbleEl.classList.contains('on')) placeBubble(); });
  addEventListener('pagehide', dispose, { once: true });
  if (DESK) { // toolbar, menu, drag, hit rectangles and window.bolDesk; a failure here leaves the bot running without them
    try {
      const { initDesk } = await import('./companion-desk.js?v=11');
      desk = initDesk({ ws, canvas: cv, bubbleEl, mock: q.get('mock') === '1', size: q.get('size'), pomodoro: deskPomodoro, pomoPhase: () => pomo.phase, hideBubble, sayKey, log });
    } catch (err) { console.error(err); }
  }
  pomoView();
} catch (err) {
  console.error(err);
  dispose();
}
