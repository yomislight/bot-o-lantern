// Bot-o-Lantern: pure data and logic. No DOM, no three.js, no Math.random, so node tests can import it.
// One whole character per bot, dressed from a per-kind wardrobe. No recolouring: every kind keeps its original texture.
// recipe = { kind, eye, finish, head, face, neck, hand, back, mood }
//   kind    0 pumpkin, 1 ghost, 2 bat
//   eye     0..17 = glow colour (0..5) * 3 + intensity level (0..2)
//   finish  0 jelly gloss, 1 vinyl matte, 2 glow in the dark, 3 gold, 4 holo (3 and 4 are legendary)
//   head, face, neck, hand, back  index into WARDROBE[kind][slot] (0 is always 'none')
//   mood    0 idle, 1 happy, 2 thinking, 3 sleepy, 4 startled

export const KINDS = ['pumpkin', 'ghost', 'bat'];

// Stage colour per kind (the lab backdrop, thumbnails, the cover card).
export const STAGE = ['#E3D4F7', '#D3F0E4', '#FFDCC8'];

// Field sizes: value count and bit width. Order is fixed (it defines the build code).
// The slot fields are sized for the largest list; isValidRecipe also checks the kind's own list length.
export const FIELDS = [
  ['kind', 3, 2],
  ['eye', 18, 5],
  ['finish', 5, 3], // 3 and 4 only come from a summon or a serial, never from the build UI
  ['head', 8, 3],
  ['face', 4, 2],
  ['neck', 4, 2],
  ['hand', 8, 3],
  ['back', 4, 2],
  ['mood', 5, 3],
];

// Wardrobe slots, in the order traits() draws them and wornItems() lists them.
export const SLOTS = ['head', 'face', 'neck', 'hand', 'back'];

// Items per kind and slot. Index 0 is always 'none'. A slot whose list is only ['none'] is hidden in the UI.
// Some props are baked into the base meshes and cannot be removed (pumpkin: witch hat on the head and a candy bucket in the
// right hand; ghost: lantern in the right hand; bat: wings and big ears), so the slots work around them: the pumpkin's head
// slot decorates its baked hat, the bat has no back slot, and 'hand' is always the character's LEFT hand.
export const WARDROBE = {
  pumpkin: {
    head: ['none', 'crow', 'star_charm'],
    face: ['none', 'monocle'],
    neck: ['none', 'neckerchief', 'bowtie'],
    hand: ['none', 'broom', 'wand', 'cane'],
    back: ['none', 'cape'],
  },
  ghost: {
    head: ['none', 'nightcap', 'halo', 'party_hat', 'bow', 'hat_witch'],
    face: ['none'],
    neck: ['none', 'scarf', 'bell_collar', 'bowtie'],
    hand: ['none', 'candle', 'balloon'],
    back: ['none', 'angel_wings'],
  },
  bat: {
    head: ['none', 'top_hat', 'goggles'],
    face: ['none', 'sunglasses'],
    neck: ['none', 'vampire_collar', 'flight_scarf', 'bowtie'],
    hand: ['none', 'tomato_juice', 'flashlight', 'ice_cream'],
    back: ['none'],
  },
};

// Items that load from public/models/acc/<id>.glb. Every other item id is built procedurally in code.
export const GLB_ITEMS = new Set(['hat_witch']);

// Three named costumes per kind, fixed order. A costume sets some slots and leaves the others 'none'.
// Name copy lives in i18n as costume.<kind>.<id>.
export const COSTUMES = {
  pumpkin: [
    { id: 'scarecrow', slots: { head: 'crow', neck: 'neckerchief', hand: 'broom' } },
    { id: 'wizard', slots: { head: 'star_charm', hand: 'wand', back: 'cape' } },
    { id: 'gentleman', slots: { face: 'monocle', neck: 'bowtie', hand: 'cane' } },
  ],
  ghost: [
    { id: 'pajama', slots: { head: 'nightcap', neck: 'scarf', hand: 'candle' } },
    { id: 'angel', slots: { head: 'halo', neck: 'bell_collar', back: 'angel_wings' } },
    { id: 'party', slots: { head: 'party_hat', neck: 'bowtie', hand: 'balloon' } },
  ],
  bat: [
    { id: 'vampire', slots: { head: 'top_hat', neck: 'vampire_collar', hand: 'tomato_juice' } },
    { id: 'pilot', slots: { head: 'goggles', neck: 'flight_scarf', hand: 'flashlight' } },
    { id: 'shades', slots: { face: 'sunglasses', neck: 'bowtie', hand: 'ice_cream' } },
  ],
};

// Eye glow colours and the three intensity levels.
export const EYE_COLORS = ['#8CFF3A', '#FFB020', '#FF4F8B', '#4FD8FF', '#B07CFF', '#FFF4D6'];
export const EYE_LEVELS = [0.55, 1, 1.6];
export const eyeColorOf = (e) => Math.floor(e / 3);
export const eyeLevelOf = (e) => e % 3;
export const makeEye = (color, level) => color * 3 + level;

export const FINISHES = ['jelly', 'vinyl', 'glow', 'gold', 'holo'];
export const PICKABLE_FINISHES = 3; // the build UI offers 0..2 only
export const FIRST_LEGENDARY = 3;

export const MOODS = ['idle', 'happy', 'thinking', 'sleepy', 'startled'];

export const DEFAULT = Object.freeze({ kind: 0, eye: 1, finish: 0, head: 0, face: 0, neck: 0, hand: 0, back: 0, mood: 0 });

export const SERIAL_MAX = 9999;
const VERSION = 3; // 1 was head/body/item, 2 was the palette + accessory recipe; old codes decode to null on purpose
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const kindName = (k) => (typeof k === 'string' ? k : KINDS[k]);
const wardrobeOf = (k) => { const n = kindName(k); return typeof n === 'string' && Object.hasOwn(WARDROBE, n) ? WARDROBE[n] : null; };
const fieldSize = (name) => FIELDS.find(([k]) => k === name)[1];

export function isValidRecipe(r) {
  if (!r || typeof r !== 'object') return false;
  if (!FIELDS.every(([k, n]) => Number.isInteger(r[k]) && r[k] >= 0 && r[k] < n)) return false;
  const w = WARDROBE[KINDS[r.kind]];
  return SLOTS.every((s) => r[s] < w[s].length);
}

// Always returns a valid recipe (invalid input yields DEFAULT, never throws).
export function sanitize(r) {
  if (!isValidRecipe(r)) return { ...DEFAULT };
  const out = {};
  for (const [k] of FIELDS) out[k] = r[k];
  return out;
}

// ---------- wardrobe helpers (pure) ----------
// Slots that offer more than 'none' for this kind (kind index or name). Hidden slots are skipped by the UI.
export function visibleSlots(kind) {
  const w = wardrobeOf(kind);
  return w ? SLOTS.filter((s) => w[s].length > 1) : [];
}

// Index of an item id in the kind's slot list, or -1.
export function itemIndex(kind, slot, id) {
  const w = wardrobeOf(kind);
  return w && SLOTS.includes(slot) ? w[slot].indexOf(id) : -1;
}

// The item id worn in one slot ('none' for an unknown slot).
export function itemId(recipe, slot) {
  const r = sanitize(recipe);
  return SLOTS.includes(slot) ? WARDROBE[KINDS[r.kind]][slot][r[slot]] : 'none';
}

// Worn items in SLOTS order: [{ slot, id }], 'none' left out.
export function wornItems(recipe) {
  const r = sanitize(recipe);
  const w = WARDROBE[KINDS[r.kind]];
  return SLOTS.filter((s) => r[s] > 0).map((s) => ({ slot: s, id: w[s][r[s]] }));
}

// The recipe wearing exactly this costume: its slots set, every other slot 'none'. Kind, eye, finish and mood are kept.
// An id that is not one of the kind's costumes returns the sanitized recipe unchanged.
export function applyCostume(recipe, costumeId) {
  const r = sanitize(recipe);
  const c = COSTUMES[KINDS[r.kind]].find((x) => x.id === costumeId);
  if (!c) return r;
  for (const s of SLOTS) r[s] = c.slots[s] ? itemIndex(r.kind, s, c.slots[s]) : 0;
  return r;
}

// The costume id when the worn set equals a costume exactly, else null.
export function costumeOf(recipe) {
  const r = sanitize(recipe);
  const worn = wornItems(r);
  const c = COSTUMES[KINDS[r.kind]].find((x) => Object.keys(x.slots).length === worn.length && worn.every((w) => x.slots[w.slot] === w.id));
  return c ? c.id : null;
}

// 4-bit check over the header+field bits.
function check4(bits) {
  let a = 5;
  for (let i = 0; i < bits.length; i++) a = (a * 31 + bits[i] * (i + 7)) & 0xffff;
  return (a ^ (a >> 4) ^ (a >> 8) ^ (a >> 12)) & 15;
}

const pushBits = (out, v, w) => { for (let i = w - 1; i >= 0; i--) out.push((v >> i) & 1); };

// Build code: 3-bit version + 25 field bits + 4-bit check = 32 bits, padded to 36, six base64url chars.
export function encode(recipe) {
  const r = sanitize(recipe);
  const bits = [];
  pushBits(bits, VERSION, 3);
  for (const [k, , w] of FIELDS) pushBits(bits, r[k], w);
  pushBits(bits, check4(bits), 4);
  while (bits.length < 36) bits.push(0);
  let s = '';
  for (let i = 0; i < 36; i += 6) {
    let v = 0;
    for (let j = 0; j < 6; j++) v = (v << 1) | bits[i + j];
    s += B64[v];
  }
  return s;
}

// Returns a recipe or null. Never throws.
export function decode(code) {
  try {
    if (typeof code !== 'string' || code.length !== 6) return null;
    const bits = [];
    for (const ch of code) {
      const v = B64.indexOf(ch);
      if (v < 0) return null;
      pushBits(bits, v, 6);
    }
    const take = (from, w) => { let v = 0; for (let i = 0; i < w; i++) v = (v << 1) | bits[from + i]; return v; };
    if (take(0, 3) !== VERSION) return null;
    const r = {};
    let at = 3;
    for (const [k, , w] of FIELDS) { r[k] = take(at, w); at += w; }
    if (take(at, 4) !== check4(bits.slice(0, at))) return null;
    for (let i = at + 4; i < 36; i++) if (bits[i]) return null; // padding must be zero
    return isValidRecipe(r) ? r : null;
  } catch {
    return null;
  }
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SALT = 0x0b07a17e;
export function validSerial(s) {
  return Number.isInteger(s) && s >= 0 && s <= SERIAL_MAX;
}

// Cumulative finish odds for a serial: jelly 50%, vinyl 28%, glow 14%, gold 4%, holo 4%. Legendary = gold or holo (8%).
export const FINISH_CUTS = [0.5, 0.78, 0.92, 0.96];

// Share of serials that come out wearing a full costume (the rest get a free mix of slots).
export const COSTUME_ODDS = 0.5;

// A serial maps to a full recipe, deterministically (seeded PRNG, fixed draw order):
// kind, eye, finish, then the outfit (one draw: costume or free mix; costume picks one of three, free mix draws every
// slot in SLOTS order from its whole list, 'none' included), then mood.
export function traits(serial) {
  const s = validSerial(serial) ? serial : 0;
  const rnd = mulberry32((Math.imul(s + 1, 2654435761) ^ SALT) >>> 0);
  const pick = (n) => Math.min(n - 1, Math.floor(rnd() * n));
  const kind = pick(3);
  const eye = pick(18);
  const f = rnd();
  const finish = f < FINISH_CUTS[0] ? 0 : f < FINISH_CUTS[1] ? 1 : f < FINISH_CUTS[2] ? 2 : f < FINISH_CUTS[3] ? 3 : 4;
  const base = { kind, eye, finish, head: 0, face: 0, neck: 0, hand: 0, back: 0, mood: 0 };
  const kn = KINDS[kind];
  let out;
  if (rnd() < COSTUME_ODDS) {
    out = applyCostume(base, COSTUMES[kn][pick(COSTUMES[kn].length)].id);
  } else {
    out = { ...base };
    for (const slot of SLOTS) out[slot] = pick(WARDROBE[kn][slot].length);
  }
  out.mood = pick(5);
  return out;
}

export const pad4 = (n) => String(n).padStart(4, '0');

// ---------- tier: legendary = gold or holo finish; rare = four or more points ----------
// A point is each worn item, the glow-in-the-dark finish, and the brightest eye level.
// A costume alone (three items) is common; it turns rare with a glow finish or the brightest eyes.
// Measured over serials 0..9999: common 52.06 %, rare 39.94 %, legendary 8.00 %.
export const TIERS = ['common', 'rare', 'legendary'];
export const isLegendary = (recipe) => sanitize(recipe).finish >= FIRST_LEGENDARY;
export function tierOf(recipe) {
  const r = sanitize(recipe);
  if (r.finish >= FIRST_LEGENDARY) return 'legendary';
  const score = wornItems(r).length + (r.finish === 2 ? 1 : 0) + (eyeLevelOf(r.eye) === 2 ? 1 : 0);
  return score >= 4 ? 'rare' : 'common';
}

// ---------- lab helpers (pure, so the keyboard and Surprise me behaviour is testable) ----------
// Next or previous option of one field. Kind is never cycled here (it is chosen in step 1).
// Eyes cycle the glow colour and keep the intensity. Finish cycles the three pickable finishes only.
// Slot fields cycle through the kind's own list (a hidden slot stays 'none').
export function cycleField(recipe, field, dir = 1) {
  const r = sanitize(recipe);
  const d = dir < 0 ? -1 : 1;
  const wrap = (v, n) => (((v + d) % n) + n) % n;
  if (field === 'eye') r.eye = makeEye(wrap(eyeColorOf(r.eye), EYE_COLORS.length), eyeLevelOf(r.eye));
  else if (field === 'finish') r.finish = r.finish >= PICKABLE_FINISHES ? (d > 0 ? 0 : PICKABLE_FINISHES - 1) : wrap(r.finish, PICKABLE_FINISHES);
  else if (field === 'mood') r.mood = wrap(r.mood, fieldSize('mood'));
  else if (SLOTS.includes(field)) r[field] = wrap(r[field], WARDROBE[KINDS[r.kind]][field].length);
  return r;
}

// Randomises eye, finish (never legendary) and outfit (half the time a whole costume, else a random item per slot).
// Keeps kind and mood. Always differs from the input.
export function surprise(recipe, rnd) {
  const r = sanitize(recipe);
  const pick = (n) => Math.min(n - 1, Math.floor(rnd() * n));
  const kn = KINDS[r.kind];
  let out = { ...r, eye: pick(fieldSize('eye')), finish: pick(PICKABLE_FINISHES) };
  if (rnd() < COSTUME_ODDS) out = applyCostume(out, COSTUMES[kn][pick(COSTUMES[kn].length)].id);
  else for (const s of SLOTS) out[s] = pick(WARDROBE[kn][s].length);
  if (FIELDS.every(([k]) => out[k] === r[k])) out.eye = (out.eye + 1) % fieldSize('eye');
  return out;
}

// ---------- name and tagline (deterministic from the recipe, no Math.random) ----------
function hashStr(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// lists = { pre: [..], suf: [..], tag: [..], sep: '' | ' ' } for the kind and language.
// build.js reads them from i18n (`name.*`), so this file stays free of copy.
export function localName(recipe, lists) {
  const r = sanitize(recipe);
  const rnd = mulberry32(hashStr(encode(r)) ^ 0x6e616d65);
  const pick = (a) => (Array.isArray(a) && a.length ? a[Math.min(a.length - 1, Math.floor(rnd() * a.length))] : '');
  const pre = pick(lists?.pre), suf = pick(lists?.suf), tagline = pick(lists?.tag);
  return { name: [pre, suf].filter(Boolean).join(lists?.sep ?? ''), tagline };
}

// ---------- share links and verification inputs ----------
export function parseSerial(v) {
  if (typeof v === 'number') return validSerial(v) ? v : null;
  if (typeof v !== 'string' || !/^\d{1,4}$/.test(v)) return null;
  const n = Number(v);
  return validSerial(n) ? n : null;
}

// s = summon serial, c = build code, n = serial that goes with a build code. Never throws.
export function resolveBot({ s, c, n } = {}) {
  const build = typeof c === 'string' ? decode(c) : null;
  const ns = parseSerial(n), ss = parseSerial(s);
  if (build) return { recipe: build, serial: ns ?? ss, kind: 'build' };
  if (ss !== null) return { recipe: traits(ss), serial: ss, kind: 'summon' };
  return { recipe: { ...DEFAULT }, serial: null, kind: 'default' };
}

// What verify.js signs: a build code if given, else the serial's own traits. Null when the input is malformed.
export function recipeForVerify(s, b) {
  const serial = parseSerial(s);
  if (serial === null) return null;
  const recipe = b === undefined || b === null || b === '' ? traits(serial) : decode(b);
  return recipe ? { serial, recipe } : null;
}

// ---------- check code: HMAC-SHA-256 over a canonical string, first 8 base32 characters ----------
// The secret lives only on the server (env.SIGN_SECRET). These helpers are pure so tests can use a test secret.
export const CHECK_LEN = 8;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// Fixed field order, version-prefixed. Returns null for an invalid serial or recipe.
export function canonical(serial, recipe) {
  if (!validSerial(serial) || !isValidRecipe(recipe)) return null;
  return ['bol3', serial, ...FIELDS.map(([k]) => recipe[k])].join('|');
}

// RFC 4648 base32 without padding.
export function base32(bytes) {
  let out = '', buf = 0, bits = 0;
  for (const b of bytes) {
    buf = (buf << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(buf >>> (bits - 5)) & 31]; bits -= 5; }
    buf &= (1 << bits) - 1;
  }
  if (bits > 0) out += B32[(buf << (5 - bits)) & 31];
  return out;
}

export const checkFromMac = (mac) => base32(mac).slice(0, CHECK_LEN);
export const isCheckCode = (c) => typeof c === 'string' && /^[A-Z2-7]{8}$/.test(c);

// WebCrypto exists in browsers, Workers and Node 20+. Returns null when the input is invalid.
export async function signCheck(secret, serial, recipe) {
  const msg = canonical(serial, recipe);
  if (msg === null || typeof secret !== 'string' || !secret) return null;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return checkFromMac(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg))));
}

// Constant-time string compare for equal-length codes.
export function sameCheck(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
