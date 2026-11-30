// Bot-o-Lantern: pure data and logic. No DOM, no three.js, no Math.random, so node tests can import it.
// One whole character per bot. recipe = { kind, palette, eye, finish, accessory, mood }
//   kind       0 pumpkin, 1 ghost, 2 bat
//   palette    0..5, index into PALETTES[kind] (0 keeps the original texture)
//   eye        0..17 = glow colour (0..5) * 3 + intensity level (0..2)
//   finish     0 jelly gloss, 1 vinyl matte, 2 glow in the dark, 3 gold, 4 holo (3 and 4 are legendary)
//   accessory  0 none, 1..3 = the kind's own props (ACCESSORIES)
//   mood       0 idle, 1 happy, 2 thinking, 3 sleepy, 4 startled

export const KINDS = ['pumpkin', 'ghost', 'bat'];

// Stage colour per kind (the lab backdrop, thumbnails, the cover card).
export const STAGE = ['#E3D4F7', '#D3F0E4', '#FFDCC8'];

// Field sizes: value count and bit width. Order is fixed (it defines the build code).
export const FIELDS = [
  ['kind', 3, 2],
  ['palette', 6, 3],
  ['eye', 18, 5],
  ['finish', 5, 3], // 3 and 4 only come from a summon or a serial, never from the build UI
  ['accessory', 4, 2],
  ['mood', 5, 3],
];

// Curated palettes per kind. Index 0 keeps the original texture (hex is only the swatch colour).
// A palette tints the body and arms only (shader tint, texture detail kept). Optional `head: { hex, mix }` adds a gentle
// head tint (mix 0..1, default 0.3); without it the head keeps its original colours.
export const PALETTES = {
  pumpkin: [
    { hex: '#F28A2E', orig: true }, { hex: '#FFB48A' }, { hex: '#E0568F' },
    { hex: '#9B7BE8' }, { hex: '#52C9A0' }, { hex: '#4A3A78' },
  ],
  ghost: [
    { hex: '#F4F1FA', orig: true }, { hex: '#7FD8B5' }, { hex: '#FF9EC4' },
    { hex: '#7EB6FF' }, { hex: '#B59CF0' }, { hex: '#F6D56B' },
  ],
  bat: [
    { hex: '#6B4FA0', orig: true }, { hex: '#8B5CC8' }, { hex: '#FF8A6B' },
    { hex: '#3FB5B0' }, { hex: '#E85C9A' }, { hex: '#5C6B8C' },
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

// Procedural props per kind. Index = recipe.accessory. Ids in PROCEDURAL are built in code; every other id is a GLB
// at public/models/acc/<id>.glb (workshop.js hides the option when the file is missing). Keep index 1..2 stable for old codes.
export const PROCEDURAL = new Set(['leaf', 'bow', 'fang']);
export const ACCESSORIES = {
  pumpkin: ['none', 'leaf', 'bucket', 'hat_witch'],
  ghost: ['none', 'bow', 'lantern', 'hat_witch'],
  bat: ['none', 'wings_bat', 'fang', 'bucket'],
};

export const MOODS = ['idle', 'happy', 'thinking', 'sleepy', 'startled'];

export const DEFAULT = Object.freeze({ kind: 0, palette: 0, eye: 1, finish: 0, accessory: 0, mood: 0 });

export const SERIAL_MAX = 9999;
const VERSION = 2; // 1 was the head/body/item recipe; old codes decode to null
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function isValidRecipe(r) {
  if (!r || typeof r !== 'object') return false;
  return FIELDS.every(([k, n]) => Number.isInteger(r[k]) && r[k] >= 0 && r[k] < n);
}

// Always returns a valid recipe (invalid input yields DEFAULT, never throws).
export function sanitize(r) {
  if (!isValidRecipe(r)) return { ...DEFAULT };
  const out = {};
  for (const [k] of FIELDS) out[k] = r[k];
  return out;
}

// 4-bit check over the header+field bits.
function check4(bits) {
  let a = 5;
  for (let i = 0; i < bits.length; i++) a = (a * 31 + bits[i] * (i + 7)) & 0xffff;
  return (a ^ (a >> 4) ^ (a >> 8) ^ (a >> 12)) & 15;
}

const pushBits = (out, v, w) => { for (let i = w - 1; i >= 0; i--) out.push((v >> i) & 1); };

// Build code: 3-bit version + 18 field bits + 4-bit check = 25 bits, padded to 36, six base64url chars.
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

// A serial maps to a full recipe, deterministically (seeded PRNG, fixed draw order).
export function traits(serial) {
  const s = validSerial(serial) ? serial : 0;
  const rnd = mulberry32((Math.imul(s + 1, 2654435761) ^ SALT) >>> 0);
  const pick = (n) => Math.min(n - 1, Math.floor(rnd() * n));
  const kind = pick(3);
  const palette = pick(6);
  const eye = pick(18);
  const f = rnd();
  const finish = f < FINISH_CUTS[0] ? 0 : f < FINISH_CUTS[1] ? 1 : f < FINISH_CUTS[2] ? 2 : f < FINISH_CUTS[3] ? 3 : 4;
  const accessory = pick(4);
  const mood = pick(5);
  return { kind, palette, eye, finish, accessory, mood };
}

export const pad4 = (n) => String(n).padStart(4, '0');

// ---------- tier: legendary = gold or holo finish; rare = three or more uncommon picks ----------
export const TIERS = ['common', 'rare', 'legendary'];
export const isLegendary = (recipe) => sanitize(recipe).finish >= FIRST_LEGENDARY;
export function tierOf(recipe) {
  const r = sanitize(recipe);
  if (r.finish >= FIRST_LEGENDARY) return 'legendary';
  const pts = (r.palette >= 4 ? 1 : 0) + (eyeColorOf(r.eye) >= 4 ? 1 : 0) + (eyeLevelOf(r.eye) === 2 ? 1 : 0) + (r.finish === 2 ? 1 : 0) + (r.accessory > 0 ? 1 : 0);
  return pts >= 3 ? 'rare' : 'common';
}

// ---------- lab helpers (pure, so the keyboard and Surprise me behaviour is testable) ----------
// Next or previous option of one field. Kind is never cycled here (it is chosen in step 1).
// Eyes cycle the glow colour and keep the intensity. Finish cycles the three pickable finishes only.
// `ok(kindIndex, accessoryIndex)` is optional: workshop.js says which accessory GLBs actually loaded.
export function cycleField(recipe, field, dir = 1, ok) {
  const r = sanitize(recipe);
  const d = dir < 0 ? -1 : 1;
  const wrap = (v, n) => (((v + d) % n) + n) % n;
  if (field === 'eye') r.eye = makeEye(wrap(eyeColorOf(r.eye), EYE_COLORS.length), eyeLevelOf(r.eye));
  else if (field === 'finish') r.finish = r.finish >= PICKABLE_FINISHES ? (d > 0 ? 0 : PICKABLE_FINISHES - 1) : wrap(r.finish, PICKABLE_FINISHES);
  else if (field === 'accessory') {
    const n = FIELDS.find(([k]) => k === 'accessory')[1];
    let v = r.accessory;
    for (let i = 0; i < n; i++) { v = wrap(v, n); if (!ok || v === 0 || ok(r.kind, v)) { r.accessory = v; break; } }
  } else if (field === 'palette' || field === 'mood') {
    const n = FIELDS.find(([k]) => k === field)[1];
    r[field] = wrap(r[field], n);
  }
  return r;
}

// Randomises palette, eye, finish (never legendary) and accessory; keeps kind and mood. Always differs from the input.
export function surprise(recipe, rnd, ok) {
  const r = sanitize(recipe);
  const pick = (n) => Math.min(n - 1, Math.floor(rnd() * n));
  const accs = [0, 1, 2, 3].filter((i) => !ok || i === 0 || ok(r.kind, i));
  const out = { ...r, palette: pick(6), eye: pick(18), finish: pick(PICKABLE_FINISHES), accessory: accs[pick(accs.length)] };
  if (FIELDS.every(([k]) => out[k] === r[k])) out.palette = (out.palette + 1) % 6;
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
  return ['bol2', serial, ...FIELDS.map(([k]) => recipe[k])].join('|');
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
