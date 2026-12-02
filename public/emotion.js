// Bot-o-Lantern emotion state machine. Pure: no DOM, no three.js, no imports, no Math.random, so node tests can load it.
//
// States: idle, happy, thinking, sad, sleepy, startled, celebrate. Every state other than idle ends by itself (HOLD seconds,
// all under 12) and returns to idle. The machine never allocates after createEmotion(): tick() only writes numbers into
// `pose` and the typed arrays of `fx`, which the renderer reads each frame.
//
// pose (all lengths are fractions of the bot's height, angles are radians, eased so a change never snaps):
//   pitch yaw roll   head rotation offsets          lift   body hop           squash  body scale-y offset
//   sway             body roll                      spin   body turn about y (0 outside celebrate)
//   armL armR        arm swing outward              glow   eye-glow multiplier (rest 1)
//   tint tr tg tb    eye colour shifts towards (tr,tg,tb) by `tint` (0 = untouched)
// fx: pool of POOL sprite particles. kind[i] is -1 (free) or an index into ICONS. x/y are offsets from the head top in bot
//   heights, s is the size in bot heights, a is opacity.
// Reduced motion (tick's third argument): motion keys and particle travel are zero. Glow, colour and one static icon remain.

export const STATES = ['idle', 'happy', 'thinking', 'sad', 'sleepy', 'startled', 'celebrate'];
export const ICONS = ['heart', 'candy', 'dots', 'question', 'cloud', 'zzz', 'smoke', 'bolt'];
export const POOL = 12;
export const IDLE_SLEEP = 25; // seconds without input before the bot gets sleepy
export const MAX_HOLD = 12; // no state may last longer than this
export const HOLD = Object.freeze({ idle: 0, happy: 3, thinking: 5, sad: 6, sleepy: 8, startled: 2, celebrate: 5 });
// recipe mood index (bots.js MOODS) -> emotion previewed when the mood is picked
export const MOOD_EMOTION = Object.freeze(['idle', 'happy', 'thinking', 'sleepy', 'startled']);

const HOLD_A = STATES.map((s) => Math.min(MAX_HOLD, HOLD[s]));
const IDX = Object.create(null); // no prototype: a name like 'constructor' must not resolve to a state
STATES.forEach((s, i) => { IDX[s] = i; });
const KEYS = ['pitch', 'yaw', 'roll', 'lift', 'squash', 'sway', 'armL', 'armR', 'glow', 'tint', 'tr', 'tg', 'tb'];
const REST = [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1];
const N = KEYS.length, MOTION = 8; // the first 8 keys are body motion
const [P, Y, R, L, Q, S, AL, AR, G, TI] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const HEART = 0, CANDY = 1, DOTS = 2, QUEST = 3, CLOUD = 4, ZZZ = 5, SMOKE = 6, BOLT = 7;
const CELEBRATE_ICONS = [SMOKE, BOLT, HEART, SMOKE, CANDY, BOLT];
const EASE_RATE = 12;

const sm = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const env = (t, h, a, b) => Math.min(sm(t / a), sm((h - t) / b)); // 0 -> 1 -> 0 over the state's hold time

// opts.idleSleep: seconds of no input before the bot gets sleepy (default IDLE_SLEEP; the desktop companion uses 60).
export function createEmotion(opts = {}) {
  const idleSleep = Number.isFinite(opts.idleSleep) && opts.idleSleep > 0 ? opts.idleSleep : IDLE_SLEEP;
  const pose = { pitch: 0, yaw: 0, roll: 0, lift: 0, squash: 0, sway: 0, armL: 0, armR: 0, glow: 1, tint: 0, tr: 1, tg: 1, tb: 1, spin: 0 };
  const tgt = new Float64Array(N);
  const fx = {
    n: POOL,
    kind: new Int8Array(POOL).fill(-1),
    x: new Float32Array(POOL), y: new Float32Array(POOL), s: new Float32Array(POOL), a: new Float32Array(POOL),
  };
  const age = new Float32Array(POOL), life = new Float32Array(POOL), x0 = new Float32Array(POOL), y0 = new Float32Array(POOL);
  const rise = new Float32Array(POOL), drift = new Float32Array(POOL), size = new Float32Array(POOL), ph = new Float32Array(POOL);
  let state = 0, t = 0, hold = 0, clock = 0, lastTouch = 0, spawnT = 0, spawnN = 0, busy = false, seed = 0x2545f491;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };

  function spawn(kind, ax, ay, up, sway, lifeS, sz) {
    for (let i = 0; i < POOL; i++) {
      if (fx.kind[i] >= 0) continue;
      fx.kind[i] = kind; age[i] = 0; life[i] = Math.max(0.2, lifeS); x0[i] = ax; y0[i] = ay; rise[i] = up; drift[i] = sway; size[i] = sz; ph[i] = rnd() * 6.2832;
      fx.x[i] = ax; fx.y[i] = ay; fx.s[i] = sz * 0.6; fx.a[i] = 0;
      return;
    }
  }

  function enter(i, now) {
    state = i; t = 0; hold = HOLD_A[i]; spawnT = 0; spawnN = 0; lastTouch = now;
    for (let k = 0; k < POOL; k++) if (fx.kind[k] >= 0) life[k] = Math.min(life[k], age[k] + 0.3); // old icons fade out quickly
  }

  function emit(rm) {
    const n = spawnN++;
    const j = (rnd() - 0.5) * 0.06;
    const left = Math.max(0.3, hold - t - 0.4); // reduced motion: the icon stays until the state ends
    switch (state) {
      case 1: spawn(n % 4 === 3 ? CANDY : HEART, 0.13 + j, 0.1, rm ? 0 : 0.16, rm ? 0 : 0.02, rm ? left : 1.6, 0.11); spawnT = 0.42; break;
      case 2: spawn(n % 2 ? QUEST : DOTS, 0.14, 0.1, rm ? 0 : 0.03, rm ? 0 : 0.01, rm ? left : 2.4, 0.12); spawnT = 2.5; break;
      case 3: spawn(CLOUD, 0, 0.14, 0, rm ? 0 : 0.01, Math.max(0.3, hold - t - 0.2), 0.17); spawnT = 99; break;
      case 4: spawn(ZZZ, 0.14 + j, 0.08, rm ? 0 : 0.1, rm ? 0 : 0.03, rm ? left : 2.4, 0.11); spawnT = 2.5; break; // one at a time: the next appears after this one (2.4 s) is gone (R25.5)
      case 5:
        if (n === 0) spawn(BOLT, 0.12, 0.1, rm ? 0 : 0.05, 0, rm ? left : 0.9, 0.14);
        else spawn(SMOKE, j, 0.1, 0.18, 0.02, 1.2, 0.14);
        spawnT = 0.6; break;
      default: spawn(CELEBRATE_ICONS[n % 6], j * 3 + (n % 2 ? 0.14 : -0.14), 0.08, rm ? 0 : 0.2, rm ? 0 : 0.03, rm ? left : 1.4, 0.12); spawnT = 0.28;
    }
    if (rm) spawnT = 99; // reduced motion: one static icon per state
  }

  function col(r, g, b) { tgt[10] = r; tgt[11] = g; tgt[12] = b; }

  function aim(rm) {
    for (let i = 0; i < N; i++) tgt[i] = REST[i];
    const h = hold, x = t;
    switch (state) {
      case 1: { // happy: nod, wiggle, bounce, arms up, warm eyes
        const e = env(x, h, 0.2, 0.5);
        tgt[P] = -0.12 * e; tgt[R] = 0.09 * Math.sin(x * 10) * e; tgt[L] = 0.035 * Math.abs(Math.sin(x * 6.5)) * e; tgt[Q] = 0.03 * Math.sin(x * 13) * e;
        tgt[AL] = tgt[AR] = (0.5 + 0.3 * Math.sin(x * 12)) * e; tgt[G] = 1 + 0.35 * e; tgt[TI] = 0.35 * e; col(1, 0.62, 0.12);
        break;
      }
      case 2: { // thinking: head tilt, slow sway, cool eyes
        const e = env(x, h, 0.4, 0.6);
        tgt[P] = 0.06 * e; tgt[R] = (0.22 + 0.04 * Math.sin(x * 1.4)) * e; tgt[Y] = 0.18 * Math.sin(x * 0.9) * e; tgt[S] = 0.03 * Math.sin(x * 1.2) * e;
        tgt[G] = 1 - 0.12 * e; tgt[TI] = 0.4 * e; col(0.3, 0.55, 1);
        break;
      }
      case 3: { // sad: head down, body shrinks, dim blue eyes
        const e = env(x, h, 0.6, 0.8);
        tgt[P] = 0.34 * e; tgt[Q] = -0.05 * e; tgt[G] = 1 - 0.65 * e; tgt[TI] = 0.55 * e; col(0.2, 0.35, 1);
        break;
      }
      case 4: { // sleepy: head droops and nods, dim amber eyes
        const e = env(x, h, 1, 1);
        tgt[P] = (0.36 + 0.06 * Math.sin(x * 1.3)) * e; tgt[Q] = -0.03 * e; tgt[S] = 0.02 * Math.sin(x * 1.1) * e; tgt[G] = 1 - 0.75 * e; tgt[TI] = 0.3 * e; col(1, 0.6, 0.25);
        break;
      }
      case 5: { // startled: jump, shake, arms up, white eye flash
        const f = Math.exp(-x * 4.5), e = env(x, h, 0.04, 0.5);
        tgt[L] = x < 0.5 ? 0.08 * Math.sin((x / 0.5) * Math.PI) : 0; tgt[P] = -0.25 * e; tgt[R] = 0.12 * Math.sin(x * 50) * Math.exp(-x * 3); tgt[Q] = 0.05 * e;
        tgt[AL] = tgt[AR] = 0.95 * e; tgt[G] = 1 + f; tgt[TI] = 0.6 * f; col(1, 1, 1);
        break;
      }
      case 6: { // celebrate: spin, hop, arms up, shimmering eyes
        const e = env(x, h, 0.15, 0.6);
        tgt[L] = 0.05 * Math.abs(Math.sin(x * 5)) * e; tgt[R] = 0.06 * Math.sin(x * 8) * e; tgt[Q] = 0.03 * Math.sin(x * 10) * e;
        tgt[AL] = tgt[AR] = (0.9 + 0.4 * Math.sin(x * 14)) * e; tgt[G] = 1 + 0.55 * e; tgt[TI] = 0.7 * e;
        col(0.5 + 0.5 * Math.sin(x * 4), 0.5 + 0.5 * Math.sin(x * 4 + 2.1), 0.5 + 0.5 * Math.sin(x * 4 + 4.2));
        break;
      }
      default: break;
    }
    if (rm) for (let i = 0; i < MOTION; i++) tgt[i] = 0;
    pose.spin = !rm && state === 6 && t < 1.3 ? 6.2832 * sm(t / 1.3) : 0;
  }

  function tick(dt, now, reduced = false) {
    if (!(dt > 0)) dt = 0;
    clock += dt;
    const nw = now === undefined ? clock : now;
    if (state === 0) {
      if (nw - lastTouch >= idleSleep) enter(4, nw); // idle for 25 s (default): sleepy
    } else {
      t += dt;
      if (t >= hold) { state = 0; t = 0; hold = 0; lastTouch = nw; }
    }
    if (state !== 0 && t < hold - 0.6) {
      spawnT -= dt;
      if (spawnT <= 0) emit(reduced);
    }
    aim(reduced);
    const f = 1 - Math.exp(-dt * EASE_RATE);
    let moving = state !== 0 || pose.spin !== 0;
    for (let i = 0; i < N; i++) {
      const k = KEYS[i];
      pose[k] += (tgt[i] - pose[k]) * f;
      if (Math.abs(pose[k] - REST[i]) > 0.002 && (i < 10)) moving = true;
    }
    for (let i = 0; i < POOL; i++) {
      if (fx.kind[i] < 0) continue;
      age[i] += dt;
      const a = age[i], l = life[i];
      if (a >= l) { fx.kind[i] = -1; fx.a[i] = 0; continue; }
      moving = true;
      const fade = Math.min(0.35, l * 0.4);
      fx.a[i] = Math.max(0, Math.min(1, a / 0.12, (l - a) / fade));
      if (reduced) { fx.x[i] = x0[i]; fx.y[i] = y0[i]; fx.s[i] = size[i]; }
      else {
        fx.x[i] = x0[i] + drift[i] * Math.sin(a * 3 + ph[i]);
        fx.y[i] = y0[i] + rise[i] * a;
        fx.s[i] = size[i] * (0.6 + 0.4 * Math.min(1, a / 0.2));
      }
    }
    busy = moving;
  }

  return {
    pose,
    fx,
    get state() { return STATES[state]; },
    get busy() { return busy; },
    get time() { return t; },
    // Starts a state (or ends one with 'idle'). Returns false for an unknown name. Counts as input for the idle timer.
    setEmotion(name, now) {
      const i = IDX[name];
      if (i === undefined) return false;
      enter(i, now === undefined ? clock : now);
      if (i === 0) { state = 0; hold = 0; }
      return true;
    },
    tick,
    touch(now) { lastTouch = now === undefined ? clock : now; },
    idleDue(now) { return state === 0 && (now === undefined ? clock : now) - lastTouch >= idleSleep; },
    // Milliseconds until the idle timer could next fire (a running state delays it by its remaining time).
    msToSleep(now) {
      const nw = now === undefined ? clock : now;
      const wait = state === 0 ? lastTouch + idleSleep - nw : hold - t + idleSleep;
      return Math.max(0, wait) * 1000;
    },
  };
}
