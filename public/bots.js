// Bot-o-Lantern: pure data and logic. No DOM, no three.js, no Math.random, so node tests can import it.
// One whole character per bot, dressed from a per-kind wardrobe. No recolouring: every kind keeps its original texture.
// recipe = { kind, eye, finish, head, face, neck, hand, back, mood }
//   kind    0 pumpkin, 1 ghost, 2 bat, 3 mummy, 4 cat, 5 skeleton, 6 zombie (weekday order, Monday to Sunday: never reorder)
//   eye     0..17 = glow colour (0..5) * 3 + intensity level (0..2)
//   finish  0 jelly gloss, 1 vinyl matte, 2 glow in the dark, 3 gold, 4 holo, 5 ghost. Anyone may pick any finish in the lab; the
//           "legendary" tier comes only from a summon: a recipe that is exactly traits(serial) with a gold or holo finish (R25.3)
//   head, face, neck, hand, back  index into WARDROBE[kind][slot] (0 is always 'none')
//   mood    0 idle, 1 happy, 2 thinking, 3 sleepy, 4 startled

// Seven kinds, one for every night of the week. The index is the weekday (0 Monday .. 6 Sunday) and is stored in the build
// code and the serial's trait draw, so the order is fixed.
export const KINDS = ['pumpkin', 'ghost', 'bat', 'mummy', 'cat', 'skeleton', 'zombie'];

// Stage colour per kind (the lab backdrop, thumbnails, the cover card, the wall tiles), in KINDS order.
export const STAGE = ['#E3D4F7', '#D3F0E4', '#FFDCC8', '#F5E6C4', '#DCE6FA', '#FADADF', '#DDF5C9'];

// Field sizes: value count and bit width. Order is fixed (it defines the build code).
// The slot fields are sized for the largest list; isValidRecipe also checks the kind's own list length.
export const FIELDS = [
  ['kind', 7, 3],
  ['eye', 18, 5],
  ['finish', 6, 3], // all six are pickable in the lab (R25.3); only a summon can make a gold or holo bot "legendary"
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
  // The four kinds below were added by R22 (2026-12-01). Items marked * are new procedural props in wardrobe.js.
  mummy: {
    head: ['none', 'pith_helmet', 'nightcap', 'top_hat'], // pith_helmet*
    face: ['none', 'monocle'],
    neck: ['none', 'neckerchief', 'scarf', 'bowtie'],
    hand: ['none', 'flashlight', 'candle', 'wand'],
    back: ['none', 'cape'],
  },
  cat: {
    head: ['none', 'hat_witch', 'top_hat', 'bow'],
    face: ['none', 'monocle'],
    neck: ['none', 'bell_collar', 'bowtie'],
    hand: ['none', 'broom', 'cane', 'fish'], // fish*
    back: ['none', 'cape'],
  },
  skeleton: {
    head: ['none', 'pirate_hat', 'halo', 'party_hat'], // pirate_hat*
    face: ['none', 'eyepatch', 'sunglasses'], // eyepatch*
    neck: ['none', 'bowtie', 'flight_scarf', 'bell_collar'],
    hand: ['none', 'ice_cream', 'tomato_juice', 'balloon'],
    back: ['none', 'cape', 'angel_wings'],
  },
  zombie: {
    head: ['none', 'chef_hat', 'party_hat', 'nightcap'], // chef_hat*
    face: ['none', 'goggles', 'sunglasses'],
    neck: ['none', 'neckerchief', 'scarf', 'bowtie'],
    hand: ['none', 'spatula', 'flashlight', 'balloon'], // spatula*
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
  // R22 kinds (name copy: costume.<kind>.<id>)
  mummy: [
    { id: 'explorer', slots: { head: 'pith_helmet', neck: 'neckerchief', hand: 'flashlight' } },
    { id: 'bedtime', slots: { head: 'nightcap', neck: 'scarf', hand: 'candle' } },
    { id: 'magician', slots: { head: 'top_hat', hand: 'wand', back: 'cape' } },
  ],
  cat: [
    { id: 'witch', slots: { head: 'hat_witch', neck: 'bell_collar', hand: 'broom' } },
    { id: 'gentleman', slots: { head: 'top_hat', face: 'monocle', hand: 'cane' } },
    { id: 'snack', slots: { head: 'bow', neck: 'bowtie', hand: 'fish' } },
  ],
  skeleton: [
    { id: 'pirate', slots: { head: 'pirate_hat', face: 'eyepatch', back: 'cape' } },
    { id: 'good_bones', slots: { head: 'halo', neck: 'bell_collar', back: 'angel_wings' } },
    { id: 'beach', slots: { face: 'sunglasses', neck: 'flight_scarf', hand: 'ice_cream' } },
  ],
  zombie: [
    { id: 'chef', slots: { head: 'chef_hat', neck: 'neckerchief', hand: 'spatula' } },
    { id: 'lab', slots: { face: 'goggles', neck: 'scarf', hand: 'flashlight' } },
    { id: 'party', slots: { head: 'party_hat', face: 'sunglasses', hand: 'balloon' } },
  ],
};

// Eye glow colours and the three intensity levels.
export const EYE_COLORS = ['#8CFF3A', '#FFB020', '#FF4F8B', '#4FD8FF', '#B07CFF', '#FFF4D6'];
export const EYE_LEVELS = [0.6, 1, 1.8]; // soft, normal, bright (R25.2.3)
// How strongly an intensity level shows in the eye shader (R27.1). `uGlow` already carries EYE_LEVELS (0.6, 1, 1.8) into the emission,
// but the eye's lit albedo is the same at every level and saturates in tone mapping, so on some finishes the level did not show.
// The shader now also scales the eye albedo (`albedo`) and gives the emission a second, gentler factor (`emission`).
// Level 1 is exactly 1 and 1, so the normal look is untouched. Both factors rise strictly with the level.
export function eyeLevelGain(level) {
  const l = EYE_LEVELS[level] ?? 1;
  return { albedo: 1 + (l - 1) * 0.8, emission: Math.pow(l, 0.7) };
}
export const eyeColorOf = (e) => Math.floor(e / 3);
export const eyeLevelOf = (e) => e % 3;
export const makeEye = (color, level) => color * 3 + level;

export const FINISHES = ['jelly', 'vinyl', 'glow', 'gold', 'holo', 'ghost'];
export const PICKABLE_FINISHES = 6; // the lab offers every finish (R25.3)
export const FIRST_LEGENDARY = 3; // kept for old imports: gold is 3, holo is 4
export const LEGENDARY_FINISHES = [3, 4]; // the finishes a summon needs to be legendary
export const isLegendaryFinish = (f) => f === 3 || f === 4;
const SHINY_FINISHES = [2, 3, 4, 5]; // glow, gold, holo and ghost each count one point towards "rare"

export const MOODS = ['idle', 'happy', 'thinking', 'sleepy', 'startled'];

export const DEFAULT = Object.freeze({ kind: 0, eye: 1, finish: 0, head: 0, face: 0, neck: 0, hand: 0, back: 0, mood: 0 });

export const SERIAL_MAX = 9999;
const VERSION = 4; // 1 was head/body/item, 2 the palette + accessory recipe, 3 the three-kind wardrobe; old codes decode to null on purpose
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

// Build code: 3-bit version + 26 field bits + 4-bit check = 33 bits, padded to 36, six base64url chars.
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

// Cumulative finish odds for a serial. The old cuts are kept: 0.5 vinyl starts, 0.78 glow, 0.92 gold, 0.96 holo, so legendary
// (gold or holo, from a summon) is exactly 8 %. Since R25 the top 6 % of the old jelly range (0.44 to 0.5) is the ghost finish:
// jelly 44 %, ghost 6 %, vinyl 28 %, glow 14 %, gold 4 %, holo 4 %.
export const FINISH_CUTS = [0.5, 0.78, 0.92, 0.96];
export const GHOST_FROM = 0.44;

// Share of serials that come out wearing a full costume (the rest get a free mix of slots).
export const COSTUME_ODDS = 0.5;

// A serial maps to a full recipe, deterministically (seeded PRNG, fixed draw order):
// kind, eye, finish, then the outfit (one draw: costume or free mix; costume picks one of three, free mix draws every
// slot in SLOTS order from its whole list, 'none' included), then mood.
export function traits(serial) {
  const s = validSerial(serial) ? serial : 0;
  const rnd = mulberry32((Math.imul(s + 1, 2654435761) ^ SALT) >>> 0);
  const pick = (n) => Math.min(n - 1, Math.floor(rnd() * n));
  const kind = pick(KINDS.length); // uniform over the seven kinds
  const eye = pick(18);
  const f = rnd();
  const finish = f < GHOST_FROM ? 0 : f < FINISH_CUTS[0] ? 5 : f < FINISH_CUTS[1] ? 1 : f < FINISH_CUTS[2] ? 2 : f < FINISH_CUTS[3] ? 3 : 4;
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

// ---------- tier: legendary only from a summon; rare = four or more points (R25.3) ----------
// A point is each worn item, a glow, gold, holo or ghost finish, and the brightest eye level.
// A costume alone (three items) is common; it turns rare with one of those finishes or the brightest eyes.
// LEGENDARY: a recipe is legendary only when it is exactly traits(serial) for that serial and its finish is gold or holo (a summon,
// or a #s= link). A hand-built recipe is never legendary, whatever its finish: it can be rare through the points.
// Measured over serials 0..9999 with seven kinds and the ghost finish (design 25.4, Claude Code, 2026-12-02): common 45.76 %,
// rare 46.24 %, legendary 8.00 %. Before the ghost finish (design 22.9): common 48.36 %, rare 43.64 %, legendary 8.00 %, whole
// costumes 50.30 %. Rare moved +2.6 points, under the 6-point limit, so the rule is unchanged. Legendary does not move (the finish
// cuts above 0.5 are unchanged).
export const TIERS = ['common', 'rare', 'legendary'];
// True when the recipe is exactly what traits(serial) gives for that serial.
export function isSummon(recipe, serial) {
  if (!validSerial(serial)) return false;
  const r = sanitize(recipe), s = traits(serial);
  return FIELDS.every(([k]) => r[k] === s[k]);
}
export function tierOf(recipe, serial = null) {
  const r = sanitize(recipe);
  if (isLegendaryFinish(r.finish) && isSummon(r, serial)) return 'legendary';
  const score = wornItems(r).length + (SHINY_FINISHES.includes(r.finish) ? 1 : 0) + (eyeLevelOf(r.eye) === 2 ? 1 : 0);
  return score >= 4 ? 'rare' : 'common';
}
export const isLegendary = (recipe, serial = null) => tierOf(recipe, serial) === 'legendary';

// ---------- weekdays (R22.1): KINDS is in weekday order, Monday first; Date.getDay() counts Sunday as 0 ----------
// kindOfWeekday and weekdayOfKind are inverse bijections between the seven JS weekdays and the seven kinds.
// Any integer is accepted (it wraps); anything else gives -1. tonightKind is the only reader of the clock.
export const kindOfWeekday = (jsDay) => (Number.isInteger(jsDay) ? (((jsDay + 6) % 7) + 7) % 7 : -1);
export function weekdayOfKind(kind) {
  const i = typeof kind === 'string' ? KINDS.indexOf(kind) : kind;
  return Number.isInteger(i) && i >= 0 && i < KINDS.length ? (i + 1) % 7 : -1;
}
// The kind for the visitor's local weekday (Mon pumpkin .. Sun zombie). An invalid date gives the default kind.
export function tonightKind(date = new Date()) {
  const d = date instanceof Date ? date.getDay() : NaN;
  return Number.isNaN(d) ? DEFAULT.kind : kindOfWeekday(d);
}

// ---------- the bot wall (R23.3): 35 serials, five per kind ----------
// Flat array, kind-major: slice [5k, 5k + 5) is the column of KINDS[k], ascending. Pure and deterministic (only traits and
// tierOf are used; no Math.random, no clock, no language). Rules (design 23.2):
//   1. each kind starts with the first five serials >= 1 whose traits(serial).kind is that kind;
//   2. a column without a 'rare' tile swaps its last 'common' tile (else its last tile) for the next 'rare' serial of that kind;
//   3. while the wall has fewer than three 'legendary' tiles, the first kind (KINDS order) with no legendary tile swaps its
//      last 'common' tile (else a 'rare' one, only if the column keeps another rare) for its next 'legendary' serial.
//   4. (R25.3.7) every column then shows a mix of finishes: at least one jelly tile and one tile that is vinyl, glow or ghost. A
//      missing one swaps in the next serial of that kind with such a finish, in place of the last 'common' tile that is not the only
//      tile giving the other half of the mix. Rules 2 and 3 are never undone (only 'common' tiles are swapped here).
// The tile images in public/img/wall depend on this result: re-render them after any change to traits, tierOf, a wardrobe or a costume.
export const WALL_PER_KIND = 5;
export const WALL_MIN_LEGENDARY = 3;
let wallCache = null;
export function wallSerials() {
  if (wallCache) return wallCache.slice();
  const next = KINDS.map(() => 1); // per kind: the next serial still to look at (only ever moves forward, so serials never repeat)
  // The next serial >= next[k] of kind k (with tier `want` and a finish accepted by `finOk`, when given), or null once 9999 is passed.
  const take = (k, want, finOk) => {
    for (let s = next[k]; s <= SERIAL_MAX; s++) {
      const r = traits(s);
      if (r.kind !== k) continue;
      const tier = tierOf(r, s);
      if ((want && tier !== want) || (finOk && !finOk(r.finish))) continue;
      next[k] = s + 1;
      return { s, tier, fin: r.finish };
    }
    next[k] = SERIAL_MAX + 1;
    return null;
  };
  const cols = KINDS.map((_, k) => {
    const col = [];
    for (let i = 0; i < WALL_PER_KIND; i++) { const e = take(k); if (e) col.push(e); }
    return col;
  });
  // Replace the last tile whose tier is in `tiers`; false when there is none.
  const swapLast = (col, tiers, e) => {
    for (let i = col.length - 1; i >= 0; i--) if (tiers.includes(col[i].tier)) { col[i] = e; return true; }
    return false;
  };
  const count = (col, tier) => col.filter((e) => e.tier === tier).length;
  cols.forEach((col, k) => {
    if (!col.length || count(col, 'rare')) return;
    const e = take(k, 'rare');
    if (e && !swapLast(col, ['common'], e)) col[col.length - 1] = e;
  });
  const skip = new Set();
  while (cols.reduce((a, c) => a + count(c, 'legendary'), 0) < WALL_MIN_LEGENDARY) {
    const k = cols.findIndex((c, i) => c.length && !skip.has(i) && !count(c, 'legendary'));
    if (k < 0) break;
    const e = take(k, 'legendary');
    if (!e) { skip.add(k); continue; }
    if (swapLast(cols[k], ['common'], e)) continue;
    if (count(cols[k], 'rare') >= 2 && swapLast(cols[k], ['rare'], e)) continue;
    skip.add(k);
  }
  // rule 4: a mix of finishes in every column
  const isJelly = (f) => f === 0, isOther = (f) => f === 1 || f === 2 || f === 5;
  const has = (col, test) => col.some((e) => test(e.fin));
  const mix = (col, k, need, needTest, otherTest) => { // add a tile that passes needTest, keeping one that passes otherTest
    const e = take(k, null, needTest);
    if (!e || e.tier === 'legendary') return;
    for (let i = col.length - 1; i >= 0; i--) {
      if (col[i].tier !== 'common') continue;
      const rest = col.filter((_, j) => j !== i);
      if (!rest.some((x) => otherTest(x.fin)) && !otherTest(e.fin)) continue; // would lose the other half of the mix
      col[i] = e; return;
    }
  };
  cols.forEach((col, k) => {
    if (!col.length) return;
    if (!has(col, isJelly)) mix(col, k, 'jelly', isJelly, isOther);
    if (!has(col, isOther)) mix(col, k, 'other', isOther, isJelly);
  });
  wallCache = cols.flatMap((col) => col.map((e) => e.s).sort((a, b) => a - b));
  return wallCache.slice();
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
  return ['bol4', serial, ...FIELDS.map(([k]) => recipe[k])].join('|');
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
