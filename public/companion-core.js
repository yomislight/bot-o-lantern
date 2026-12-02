// Desktop companion: pure helpers (no DOM, no imports, no clock reads) so node tests can load it.
// The page logic lives in companion.js; build.js only needs companionUrl().

export const COMPANION_W = 260;
export const COMPANION_H = 300;
export const POPUP_FEATURES = 'popup,width=280,height=320';
export const IDLE_MS = 60000; // no pointer or key input for this long: the bot dozes
export const NIGHT_GLOW = 1.6; // eye glow multiplier at local night

// Local night is 22:00 to 05:59.
export const isNight = (hour) => hour >= 22 || hour < 6;

// companion.html?b=<build code>, resolved against `base` (the page that opens it).
export function companionUrl(code, base) {
  const u = new URL('companion.html', base);
  u.searchParams.set('b', code);
  return u.href;
}

// Seconds as m:ss.
export const fmtClock = (s) => {
  const n = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};

// One pomodoro cycle on caller-supplied timestamps (ms): focus, then break, then off.
//   tick(now) returns 'focus-end' (celebrate and encourage), 'break-end' (remind) or null.
// Timestamps instead of counters, so a throttled or sleeping timer cannot drift.
export function createPomodoro({ focus = 25 * 60, rest = 5 * 60 } = {}) {
  let phase = 'off', end = 0;
  return {
    get phase() { return phase; },
    start(now) { phase = 'focus'; end = now + focus * 1000; },
    stop() { phase = 'off'; end = 0; },
    remaining(now) { return phase === 'off' ? 0 : Math.max(0, Math.ceil((end - now) / 1000)); },
    tick(now) {
      if (phase === 'focus' && now >= end) { phase = 'break'; end = now + rest * 1000; return 'focus-end'; }
      if (phase === 'break' && now >= end) { phase = 'off'; end = 0; return 'break-end'; }
      return null;
    },
  };
}

// ---------- desktop pet (companion.html?desk=1, the macOS app): pure helpers, see design 21 ----------
export const DRAG_PX = 4; // a press that moves farther than this is a window drag, not a click

// True when a move of (dx, dy) px is farther than `px` from where the press started.
export const exceedsDrag = (dx, dy, px = DRAG_PX) => dx * dx + dy * dy > px * px;

// A build code or any code the Mac app accepts: 1 to 64 of A-Z a-z 0-9 - _ (same rule as Settings.swift).
export const DESK_CODE_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const isDeskCode = (s) => typeof s === 'string' && DESK_CODE_RE.test(s);

// botolantern://bot?b=<code> for the lab's "Open in Mac app" link; null when the code would be refused.
export const deskLink = (code) => (isDeskCode(code) ? `botolantern://bot?b=${code}` : null);

// macOS and not an iPad that reports itself as a Mac (it has touch points). `platform` is userAgentData.platform or navigator.platform.
export const isMacPlatform = (platform, touchPoints = 0) => /^mac/i.test(String(platform || '')) && !(touchPoints > 1);

export const DESK_SIZES = ['s', 'm', 'l'];
export const deskSize = (s) => (DESK_SIZES.includes(s) ? s : 'm');

// Where visitors download the Mac app (R29): the latest GitHub release page of the public repository, where the release notes explain the
// first launch (the app is ad-hoc signed, not notarized). Set to null to hide both "Get the Mac app" links on the claim screen (R28.3).
export const MAC_APP_URL = 'https://github.com/yomislight/bot-o-lantern/releases/latest';

// The desktop pet's canvas mask (R28.1). The same maths as the last composer pass in workshop.js (`opts.desk`). Premultiplied RGBA in
// and out, `edgePx` = the pixel's distance to the nearest canvas edge in CSS px. Alpha becomes at least the brightest channel (RGB never
// above alpha), everything under the cut-off becomes exactly 0, and the edge feathers to 0, so a bloom tail cannot show the canvas as a box.
export const DESK_FEATHER_PX = 16;
export const DESK_CUT = 0.02;
const smooth3 = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
export function deskMask({ r, g, b, a }, edgePx, feather = DESK_FEATHER_PX, cut = DESK_CUT) {
  const m = Math.max(a, r, g, b);
  const keep = smooth3(0, feather, edgePx) * smooth3(cut, cut * 2.5, m);
  return { r: r * keep, g: g * keep, b: b * keep, a: m * keep };
}

// The soft knee of the desktop pet's bloom (R28.8). The same maths as the bloom mix pass in workshop.js (`uDesk` 1), done on the bloom's
// linear (HDR) colour before tone mapping and sRGB: the colour is scaled by smoothstep(lo, hi, its brightest channel). A faint tail
// (under `lo`) becomes exactly 0 wherever it is on the canvas, a bright halo (from `hi`) is unchanged, and in between it fades in with no step.
export const DESK_KNEE = Object.freeze([0.02, 0.12]);
export function deskKnee({ r, g, b }, lo = DESK_KNEE[0], hi = DESK_KNEE[1]) {
  const m = Math.max(r, g, b, 0);
  const k = smooth3(lo, hi, m);
  return { r: Math.max(r, 0) * k, g: Math.max(g, 0) * k, b: Math.max(b, 0) * k };
}

// ---------- embed frame (R28.9): the whole worn bot inside the frame with a margin on every side ----------
// The camera looks at (0, ty, 0) from `dist`, with elevation `el` and azimuth `az` (radians), vertical half-angle tanH = tan(fov / 2).
// The old fit used the box height at the target plane, so the near parts (feet, a held staff) grew past the 9% it left. This one projects
// the 8 corners of the box (`min`, `max` = [x, y, z] in the bot's frame, feet at y 0) and takes the nearest camera that keeps every
// one of them within |ndc| <= 1 - 2 * margin (margin = a fraction of the frame, each side). The horizontal aim stays on x = 0, so the
// body is centred; the target height ty is moved until the projected box is centred vertically. Pure, so a test can check it.
export const EMBED_MARGIN = 0.07;
export function fitFrame(min, max, { tanH, aspect, el = 0.12, az = 0, margin = EMBED_MARGIN }) {
  const lim = Math.max(0.2, 1 - 2 * margin);
  const se = Math.sin(el), ce = Math.cos(el), sa = Math.sin(az), ca = Math.cos(az);
  const corners = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) corners.push([x, y, z]);
  // a corner's coordinates seen from the target (0, ty, 0): right, up, toward the camera
  const rel = (p, ty) => { const x = p[0], y = p[1] - ty, z = p[2]; return [x * ca - z * sa, -x * se * sa + y * ce - z * se * ca, x * sa * ce + y * se + z * ca * ce]; };
  const need = (ty) => {
    let dist = 0.1;
    for (const p of corners) {
      const [xc, yc, zc] = rel(p, ty);
      dist = Math.max(dist, zc + Math.abs(xc) / (tanH * aspect * lim), zc + Math.abs(yc) / (tanH * lim));
    }
    return dist;
  };
  let ty = (min[1] + max[1]) / 2, dist = need(ty);
  for (let i = 0; i < 8; i++) {
    let lo = Infinity, hi = -Infinity;
    for (const p of corners) { const [, yc, zc] = rel(p, ty); const v = yc / ((dist - zc) * tanH); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    ty += (((lo + hi) / 2) * dist * tanH) / ce;
    dist = need(ty);
  }
  return { dist, ty };
}

// Hit rectangles for the native click-through test: integers in CSS px, inside the w x h window, no empty ones, at most `max`.
// Rounds outwards, so every point of an input rectangle that lies in the window stays covered.
export function normRects(list, w, h, max = 8) {
  const W = Math.floor(Number(w)), H = Math.floor(Number(h));
  if (!Array.isArray(list) || !(W > 0) || !(H > 0)) return [];
  const clamp = (v, hi) => Math.min(hi, Math.max(0, v));
  const out = [];
  for (const r of list) {
    if (!r) continue;
    const x = Number(r.x), y = Number(r.y), rw = Number(r.w), rh = Number(r.h);
    if (![x, y, rw, rh].every(Number.isFinite)) continue;
    const x0 = clamp(Math.floor(x), W), y0 = clamp(Math.floor(y), H);
    const x1 = clamp(Math.ceil(x + rw), W), y1 = clamp(Math.ceil(y + rh), H);
    if (x1 > x0 && y1 > y0) out.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    if (out.length >= max) break;
  }
  return out;
}

// Same rectangles in the same order.
export const sameRects = (a, b) => a.length === b.length && a.every((r, i) => r.x === b[i].x && r.y === b[i].y && r.w === b[i].w && r.h === b[i].h);

// ---------- desktop pet: fullness and mood (design 21.14). Pure; every time is a caller-supplied wall-clock ms value ----------
export const PET_MAX = 100;
export const PET_START = 70; // fullness and mood of a new pet
export const FULL_PER_MS = 1 / (6 * 60000); // fullness: -1 per 6 minutes
export const MOOD_PER_MS = 1 / (10 * 60000); // mood: -1 per 10 minutes, twice as fast while fullness is below HUNGRY_AT
export const HUNGRY_AT = 30;
export const FEED_GAIN = 25, PAT_GAIN = 15, FULL_ABOVE = 90; // feeding is refused above FULL_ABOVE
export const NEED_BELOW = 25; // a hungry or lonely line is due below this
export const NEED_GAP = 20 * 60000; // at most one line of each kind per 20 minutes
export const PET_LINES = Object.freeze({ eat: 6, full: 3, pat: 6, trick: 6, hungry: 4, lonely: 4 });
export const TRICK_GAIN = 8; // mood per trick
export const TRICKS = Object.freeze(['spin', 'spark', 'ghost', 'startle', 'glow']);

const pet01 = (v, d = PET_START) => (Number.isFinite(Number(v)) ? Math.min(PET_MAX, Math.max(0, Number(v))) : d);

// A usable pet from anything (stored JSON, a message): values clamped to 0..100, `at` never in the future.
export function sanitizePet(raw, now) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const at = Number.isFinite(Number(r.at)) && Number(r.at) > 0 ? Math.min(Number(r.at), now) : now;
  return { fullness: pet01(r.fullness), mood: pet01(r.mood), at };
}

// The pet at time `now`. Exact (piecewise linear) integration: mood falls at the normal rate while fullness is at least
// HUNGRY_AT and at twice that rate after, so decaying over two intervals equals decaying over their sum.
export function decayPet(p, now) {
  const f0 = pet01(p.fullness), m0 = pet01(p.mood), at = Number.isFinite(p.at) ? p.at : now;
  const dt = Math.max(0, now - at);
  const tNormal = f0 >= HUNGRY_AT ? Math.min(dt, (f0 - HUNGRY_AT) / FULL_PER_MS) : 0;
  const tHungry = dt - tNormal;
  return {
    fullness: Math.max(0, f0 - FULL_PER_MS * dt),
    mood: Math.max(0, m0 - MOOD_PER_MS * (tNormal + 2 * tHungry)),
    at: Math.max(at, now),
  };
}

export const canFeed = (p) => pet01(p.fullness) <= FULL_ABOVE;
// Apply after decayPet(p, now); the caller keeps `at`. Feeding never lowers fullness; a refused feed is a no-op.
export const feedPet = (p) => (canFeed(p) ? { ...p, fullness: Math.min(PET_MAX, pet01(p.fullness) + FEED_GAIN) } : { ...p });
export const patPet = (p) => ({ ...p, mood: Math.min(PET_MAX, pet01(p.mood) + PAT_GAIN) });
export const trickPet = (p) => ({ ...p, mood: Math.min(PET_MAX, pet01(p.mood) + TRICK_GAIN) });

// The press order of the tricks (R25.15): ghost first, then spark, spin, glow, startle, then round again, so five presses show them all.
export const TRICK_ORDER = Object.freeze(['ghost', 'spark', 'spin', 'glow', 'startle']);
// The trick after `last` in TRICK_ORDER (the first one when `last` is empty or unknown), leaving out the names in `skip`
// (the ghost trick while the user has Ghost Vision on). Never `last` while at least two tricks are left.
export function nextTrick(last = '', skip = []) {
  const n = TRICK_ORDER.length, from = TRICK_ORDER.indexOf(last);
  for (let step = 1; step <= n; step++) {
    const name = TRICK_ORDER[(from + step + n) % n]; // from = -1 starts at index 0
    if (!skip.includes(name)) return name;
  }
  return TRICK_ORDER[0];
}

// One of TRICKS that is not `last` (anything that is not a trick name, such as '' at the start, excludes nothing). `rnd` returns [0, 1).
export function pickTrick(rnd, last = '') {
  const pool = TRICKS.filter((x) => x !== last);
  const r = Number(rnd());
  return pool[Math.min(pool.length - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * pool.length)))];
}

// A face for the toolbar.
export const moodFace = (mood) => { const m = pet01(mood); return m >= 75 ? '\u{1F604}' : m >= 50 ? '\u{1F642}' : m >= 25 ? '\u{1F610}' : '\u{1F97A}'; };

// Which need is due: 'hungry' (fullness below NEED_BELOW) before 'lonely' (mood below NEED_BELOW), each at most once per NEED_GAP
// (`last` = { hungry, lonely } times of the last line) and never during a pomodoro focus phase.
export function needDue(p, last, now, focus = false) {
  if (focus) return null;
  const l = last || {};
  const ok = (k) => !(now - (Number.isFinite(l[k]) ? l[k] : -Infinity) < NEED_GAP);
  if (pet01(p.fullness) < NEED_BELOW && ok('hungry')) return 'hungry';
  if (pet01(p.mood) < NEED_BELOW && ok('lonely')) return 'lonely';
  return null;
}

// A line number 1..n that is never `last` (unless n is 1). `rnd` returns [0, 1).
export function pickOf(rnd, n, last = 0) {
  const k = Math.max(1, Math.floor(Number(n)) || 1);
  const r = Number(rnd());
  const i = 1 + Math.min(k - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * k)));
  return k > 1 && i === last ? (i % k) + 1 : i;
}

// Stroking: the cursor moving back and forth. A reversal is a turn of at least `minDx` px; `reversals` of them within `windowMs`,
// with no pause longer than `pauseMs`, make a stroke. move(x, now) returns true when one is complete (then it starts over).
export function createStroke({ minDx = 6, reversals = 4, windowMs = 1500, pauseMs = 400 } = {}) {
  let ext = null, dir = 0, lastT = -Infinity, turns = [];
  const reset = () => { ext = null; dir = 0; turns = []; };
  return {
    reset,
    move(x, now) {
      if (!Number.isFinite(x) || !Number.isFinite(now)) return false;
      if (now - lastT > pauseMs) reset();
      lastT = now;
      if (ext === null) { ext = x; return false; }
      if (dir === 0) {
        if (Math.abs(x - ext) >= minDx) { dir = Math.sign(x - ext); ext = x; }
      } else if ((x - ext) * dir > 0) {
        ext = x; // still going the same way
      } else if (Math.abs(x - ext) >= minDx) { // turned
        dir = -dir; ext = x; turns.push(now);
        turns = turns.filter((t) => now - t <= windowMs);
        if (turns.length >= reversals) { reset(); return true; }
      }
      return false;
    },
  };
}
