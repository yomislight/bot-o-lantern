// Bot-o-Lantern: pure data and logic. No DOM, no three.js, no Math.random, so node tests can import it.
// recipe = { head, body, item, hat, color, eye, expr, finish }

export const KINDS = ['pumpkin', 'ghost', 'bat'];

// Field sizes: value count and bit width. Order is fixed (it defines the build code).
export const FIELDS = [
  ['head', 3, 2],
  ['body', 3, 2],
  ['item', 4, 4], // 0 none, 1..3 = held item that ships with pumpkin / ghost / bat
  ['hat', 2, 1],
  ['color', 8, 3],
  ['eye', 8, 3],
  ['expr', 4, 2],
  ['finish', 4, 2], // 0 none; legendary shader finishes come from serials only (later task)
];

// Main colours (index 0 keeps the part's own texture). Pumpkin Night family.
export const MAIN_COLORS = ['#ffffff', '#ff7a1a', '#7d3cff', '#f4e3b0', '#8cff3a', '#4a3a78', '#d94a8c', '#4fb6c9'];
// Eye-glow colours.
export const EYE_COLORS = ['#8cff3a', '#ff7a1a', '#7d3cff', '#f4e3b0', '#ff3a5a', '#4fd8ff', '#ffd23a', '#f2ece0'];

export const DEFAULT = Object.freeze({ head: 0, body: 0, item: 0, hat: 0, color: 0, eye: 0, expr: 0, finish: 0 });

export const SERIAL_MAX = 9999;
const VERSION = 1;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function isValidRecipe(r) {
  if (!r || typeof r !== 'object') return false;
  return FIELDS.every(([k, n]) => Number.isInteger(r[k]) && r[k] >= 0 && r[k] < n);
}

// Always returns a valid recipe (invalid input yields DEFAULT, never throws).
export function sanitize(r) {
  return isValidRecipe(r) ? { ...r } : { ...DEFAULT };
}

// 4-bit check over the 22 header+field bits.
function check4(bits) {
  let a = 5;
  for (let i = 0; i < bits.length; i++) a = (a * 31 + bits[i] * (i + 7)) & 0xffff;
  return (a ^ (a >> 4) ^ (a >> 8) ^ (a >> 12)) & 15;
}

const pushBits = (out, v, w) => { for (let i = w - 1; i >= 0; i--) out.push((v >> i) & 1); };

// Build code: 3-bit version + 19 field bits + 4-bit check = 26 bits, padded to 36, six base64url chars.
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

// Stub for the vertical slice: pumpkin-only tables (heads/bodies/items fixed to pumpkin).
// Full weighted tables, tiers and finishes arrive in task 20.
export function traits(serial) {
  const s = validSerial(serial) ? serial : 0;
  const rnd = mulberry32((Math.imul(s + 1, 2654435761) ^ SALT) >>> 0);
  const pick = (n) => Math.min(n - 1, Math.floor(rnd() * n));
  return {
    head: 0,
    body: 0,
    item: rnd() < 0.5 ? 0 : 1,
    hat: rnd() < 0.2 ? 1 : 0,
    color: pick(8),
    eye: pick(8),
    expr: pick(4),
    finish: 0,
  };
}

export const pad4 = (n) => String(n).padStart(4, '0');
