// Property tests. Run from tests/: `npm install` once, then `npm test` (= node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import fc from 'fast-check';

// bots.js and i18n.js are browser ES modules with no imports and no package.json "type", so load them as data URLs.
const load = (rel) => import('data:text/javascript;base64,' + readFileSync(new URL(rel, import.meta.url)).toString('base64'));
const bots = await load('../public/bots.js');

// i18n.js touches location, localStorage and document when it loads.
globalThis.location = { search: '' };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { addEventListener() {}, querySelectorAll: () => [], documentElement: {}, body: { dataset: {} }, dispatchEvent() {} };
const { STR } = await load('../public/i18n.js');
const emotion = await load('../public/emotion.js');
const speech = await load('../public/speech.js');

const { FIELDS, KINDS, SLOTS, WARDROBE, COSTUMES, GLB_ITEMS, SERIAL_MAX, DEFAULT, EYE_COLORS, EYE_LEVELS, MOODS, FINISHES, STAGE, FIRST_LEGENDARY, PICKABLE_FINISHES, LEGENDARY_FINISHES, isLegendaryFinish, isSummon, FINISH_CUTS, GHOST_FROM,
  encode, decode, sanitize, isValidRecipe, traits, localName, tierOf, isLegendary, cycleField, surprise, mulberry32, makeEye, eyeColorOf, eyeLevelOf,
  itemId, itemIndex, wornItems, applyCostume, costumeOf, visibleSlots,
  canonical, base32, signCheck, checkFromMac, isCheckCode, sameCheck, resolveBot, recipeForVerify, parseSerial, CHECK_LEN } = bots;

// Slot fields are sized for the largest list, so clamp each one to the kind's own list before using a random recipe.
const fit = (r) => { const out = { ...r }; for (const s of SLOTS) out[s] = r[s] % WARDROBE[KINDS[r.kind]][s].length; return out; };
const recipeArb = fc.record(Object.fromEntries(FIELDS.map(([k, n]) => [k, fc.integer({ min: 0, max: n - 1 })]))).map(fit);
const pickableArb = recipeArb.map((r) => ({ ...r, finish: r.finish % PICKABLE_FINISHES }));
const serialArb = fc.integer({ min: 0, max: SERIAL_MAX });
const SECRET = 'test-secret-not-the-real-one';
const size = (field) => FIELDS.find(([k]) => k === field)[1];
const listLen = (r, slot) => WARDROBE[KINDS[r.kind]][slot].length;

// A valid recipe that differs from r in exactly one field (null when that field has one option for this kind).
// Changing the kind also resets the slots, because the slot lists differ per kind.
function changeOne(r, field) {
  const n = field === 'kind' ? KINDS.length : SLOTS.includes(field) ? listLen(r, field) : size(field);
  if (n < 2) return null;
  const out = { ...r, [field]: (r[field] + 1) % n };
  if (field === 'kind') for (const s of SLOTS) out[s] = 0;
  return out;
}

test('recipe shape is {kind, eye, finish, head, face, neck, hand, back, mood}', () => {
  assert.deepEqual(FIELDS.map(([k]) => k), ['kind', 'eye', 'finish', 'head', 'face', 'neck', 'hand', 'back', 'mood']);
  assert.deepEqual(FIELDS.map(([, n, w]) => [n, w]), [[7, 3], [18, 5], [6, 3], [8, 3], [4, 2], [4, 2], [8, 3], [4, 2], [5, 3]]);
  for (const [k, n, w] of FIELDS) assert.ok(n <= 2 ** w, `${k} fits its bit width`);
  const fieldBits = FIELDS.reduce((a, [, , w]) => a + w, 0);
  assert.equal(fieldBits, 26);
  assert.ok(3 + fieldBits + 4 <= 36, 'version + fields + check fit six base64url characters');
  assert.deepEqual(SLOTS, ['head', 'face', 'neck', 'hand', 'back']);
  assert.ok(isValidRecipe(DEFAULT));
  assert.equal(Object.isFrozen(DEFAULT), true);
  assert.ok(!('palette' in DEFAULT) && !('accessory' in DEFAULT), 'no palette or accessory field in v3');
});

test('option tables match the recipe field sizes', () => {
  assert.equal(KINDS.length, size('kind'));
  assert.equal(STAGE.length, KINDS.length);
  assert.deepEqual(Object.keys(WARDROBE), KINDS);
  assert.deepEqual(Object.keys(COSTUMES), KINDS);
  for (const k of KINDS) {
    assert.deepEqual(Object.keys(WARDROBE[k]), SLOTS, `slots of ${k}`);
    for (const s of SLOTS) {
      const list = WARDROBE[k][s];
      assert.equal(list[0], 'none', `${k}.${s} starts with none`);
      assert.ok(list.length <= size(s), `${k}.${s} fits its field`);
      assert.equal(new Set(list).size, list.length, `${k}.${s} has no duplicate ids`);
      assert.ok(list.every((id) => /^[a-z_]+$/.test(id)), `${k}.${s} ids are snake_case`);
    }
  }
  assert.deepEqual([...GLB_ITEMS], ['hat_witch']);
  for (const id of GLB_ITEMS) assert.ok(Object.values(WARDROBE).some((w) => SLOTS.some((s) => w[s].includes(id))), `${id} is in the wardrobe`);
  assert.equal(EYE_COLORS.length * EYE_LEVELS.length, size('eye'));
  assert.equal(FINISHES.length, size('finish'));
  assert.equal(MOODS.length, size('mood'));
  assert.equal(FIRST_LEGENDARY, 3);
});

test('wardrobe sanity: every visible slot offers at least two items, with the listed exceptions', () => {
  // One item is fine for pumpkin face, bat face and pumpkin back (owner brief). Ghost back also has one (angel wings): the brief's
  // catalogue gives it a single item. R22.6 adds the same for the mummy and the cat (monocle, cape). Hidden slots are exactly
  // ghost face, bat back and zombie back.
  const oneIsFine = new Set(['pumpkin.face', 'bat.face', 'pumpkin.back', 'ghost.back', 'mummy.face', 'mummy.back', 'cat.face', 'cat.back']);
  const hidden = [];
  for (const k of KINDS) {
    for (const s of SLOTS) {
      const items = WARDROBE[k][s].length - 1;
      if (items === 0) { hidden.push(`${k}.${s}`); continue; }
      assert.ok(items >= (oneIsFine.has(`${k}.${s}`) ? 1 : 2), `${k}.${s} has ${items} item(s)`);
    }
    assert.deepEqual(visibleSlots(k), SLOTS.filter((s) => WARDROBE[k][s].length > 1));
  }
  assert.deepEqual(hidden.sort(), ['bat.back', 'ghost.face', 'zombie.back']);
});

test('wardrobe helpers agree with the recipe, and slot values are checked against the kind', () => {
  fc.assert(fc.property(recipeArb, (r) => {
    const worn = wornItems(r);
    for (const s of SLOTS) {
      assert.equal(itemId(r, s), WARDROBE[KINDS[r.kind]][s][r[s]]);
      assert.equal(itemIndex(r.kind, s, itemId(r, s)), r[s]);
      assert.equal(worn.some((w) => w.slot === s), itemId(r, s) !== 'none');
    }
    assert.deepEqual(worn.map((w) => w.slot), SLOTS.filter((s) => r[s] > 0), 'worn items follow SLOTS order');
    for (const w of worn) assert.ok(visibleSlots(r.kind).includes(w.slot));
  }));
  assert.equal(itemId(DEFAULT, 'nope'), 'none');
  assert.equal(itemIndex(0, 'head', 'halo'), -1);
  assert.deepEqual(visibleSlots('nope'), []);
  assert.deepEqual(visibleSlots(7), []);
  KINDS.forEach((k, i) => assert.deepEqual(visibleSlots(k), visibleSlots(i)));
  assert.deepEqual(wornItems(DEFAULT), []);
  assert.equal(isValidRecipe({ ...DEFAULT, kind: 1, face: 1 }), false, 'the ghost has no face items');
  assert.equal(isValidRecipe({ ...DEFAULT, kind: 2, back: 1 }), false, 'the bat has no back items');
  assert.equal(isValidRecipe({ ...DEFAULT, kind: 0, head: 3 }), false, 'the pumpkin has two hat charms');
  assert.equal(isValidRecipe({ ...DEFAULT, kind: 1, head: 5 }), true);
  assert.deepEqual(sanitize({ ...DEFAULT, kind: 1, face: 1 }), { ...DEFAULT });
  assert.deepEqual(sanitize({ kind: 0, palette: 1, eye: 1, finish: 0, accessory: 0, mood: 0 }), { ...DEFAULT }, 'a v2-shaped recipe is invalid');
});

test('eye helpers round-trip colour and level', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: size('eye') - 1 }), (e) => {
    assert.equal(makeEye(eyeColorOf(e), eyeLevelOf(e)), e);
    assert.ok(eyeColorOf(e) < EYE_COLORS.length && eyeLevelOf(e) < EYE_LEVELS.length);
  }));
});

test('build code round-trips for every valid recipe', () => {
  fc.assert(fc.property(recipeArb, (r) => {
    const code = encode(r);
    assert.match(code, /^[A-Za-z0-9_-]{6}$/);
    assert.deepEqual(decode(code), r);
  }), { numRuns: 500 });
});

test('decode never throws and only returns valid recipes', () => {
  fc.assert(fc.property(fc.anything(), (x) => {
    const r = decode(x);
    assert.ok(r === null || isValidRecipe(r));
  }), { numRuns: 500 });
  fc.assert(fc.property(fc.string({ maxLength: 8 }), (s) => { const r = decode(s); assert.ok(r === null || isValidRecipe(r)); }));
});

test('codes from older recipes (versions 1 to 3) are rejected', () => {
  assert.equal(decode('IAAAAA'), null); // first three bits are 001, the head/body/item recipe
  assert.equal(decode('QAAAAA'), null); // first three bits are 010, the palette + accessory recipe
  assert.equal(decode('YAAAAA'), null); // first three bits are 011, the three-kind wardrobe recipe (version 3)
  assert.notEqual(encode(DEFAULT).slice(0, 1), 'Q', 'a v4 code never starts with the v2 header');
  assert.ok(/^[g-v]/.test(encode(DEFAULT)), 'a v4 code starts with the 100 header (base64url g..v)');
});

test('build code length is six characters and every field change alters it', () => {
  fc.assert(fc.property(recipeArb, fc.constantFrom(...FIELDS.map(([k]) => k)), (r, field) => {
    const r2 = changeOne(r, field);
    if (!r2) return;
    assert.ok(isValidRecipe(r2));
    assert.notEqual(encode(r2), encode(r), `encode ignores ${field}`);
    assert.deepEqual(decode(encode(r2)), r2);
  }), { numRuns: 300 });
});

test('sanitize always yields a valid recipe', () => {
  fc.assert(fc.property(fc.anything(), (x) => assert.ok(isValidRecipe(sanitize(x)))));
});

test('traits(serial) is deterministic and valid for all serials', () => {
  fc.assert(fc.property(serialArb, (s) => {
    const a = traits(s), b = traits(s);
    assert.deepEqual(a, b);
    assert.ok(isValidRecipe(a));
  }), { numRuns: 500 });
});

// Tier targets over serials 0..9999. Legendary is a summon with a gold or holo finish: the finish draw above 0.5 did not change with the
// seven kinds or with the ghost finish, so that target is exact. Rare and common were measured with seven kinds BEFORE the ghost finish
// (design 22.9: rare 43.64 %, common 48.36 %). The ghost finish (6 % of serials, one rare point like glow) moves them a little and
// they are NOT re-measured yet (design 25.4, task 1l-9): until then they keep those numbers with a wide tolerance. Claude Code
// measures them, writes the numbers into TARGET, design 25.4 and the bots.js comment, and puts RARE_COMMON_TOL back to 0.02.
// If rare moved by more than 6 points, stop and report instead of changing the rule (R25.3.6).
const TARGET = { legendary: 0.08, rare: 0.4624, common: 0.4576 };
const RARE_COMMON_TOL = 0.02; // measured 2026-12-02 with the ghost finish (task 1l-9)
const TOL = { legendary: 0.015, rare: RARE_COMMON_TOL, common: RARE_COMMON_TOL };

test('serial to traits: a gold or holo summon is legendary, and the rarity mix stays near its design', () => {
  let legendary = 0, rare = 0, costumes = 0;
  const kinds = KINDS.map(() => 0), finishes = FINISHES.map(() => 0);
  for (let s = 0; s <= SERIAL_MAX; s++) {
    const r = traits(s);
    kinds[r.kind]++; finishes[r.finish]++;
    if (costumeOf(r)) costumes++;
    const tier = tierOf(r, s);
    assert.equal(tier === 'legendary', isLegendaryFinish(r.finish), `serial ${s}`);
    assert.equal(isLegendary(r, s), isLegendaryFinish(r.finish));
    assert.ok(isSummon(r, s));
    assert.notEqual(tierOf(r), 'legendary', `serial ${s}: without its serial a recipe is never legendary`);
    if (tier === 'legendary') legendary++;
    if (tier === 'rare') rare++;
  }
  const n = SERIAL_MAX + 1;
  const share = { legendary: legendary / n, rare: rare / n, common: (n - legendary - rare) / n };
  console.log('tier shares over serials 0..9999 (record in design 25.4):', JSON.stringify(share), 'costumes', (costumes / n).toFixed(4), 'kinds', JSON.stringify(kinds.map((c) => +(c / n).toFixed(4))), 'finishes', JSON.stringify(finishes.map((c) => +(c / n).toFixed(4))));
  for (const t of ['legendary', 'rare', 'common']) {
    assert.ok(Math.abs(share[t] - TARGET[t]) <= TOL[t], `${t} share ${share[t].toFixed(4)}, target ${TARGET[t]} +- ${TOL[t]} (all: ${JSON.stringify(share)})`);
  }
  assert.ok(Math.abs(share.legendary - 0.08) < 1e-9, 'the finish draw above 0.5 is untouched, so legendary stays exactly 8.00 %');
  assert.ok(costumes / n > 0.45 && costumes / n < 0.58, `costume share ${costumes / n} (half by design, plus free mixes that happen to match one)`);
  kinds.forEach((c, i) => assert.ok(Math.abs(c / n - 1 / KINDS.length) < 0.03, `kind ${i} share ${c / n}, expected about ${1 / KINDS.length}`)); // property 12
  assert.ok(kinds.every((c) => c > 0), 'every kind occurs');
  // finish odds (R25.3.6): jelly 44 %, ghost 6 %, vinyl 28 %, glow 14 %, gold 4 %, holo 4 %
  const near = (f, want) => Math.abs(finishes[f] / n - want) < 0.02;
  assert.ok(near(0, 0.44) && near(5, 0.06) && near(1, 0.28) && near(2, 0.14) && near(3, 0.04) && near(4, 0.04), `finish shares ${JSON.stringify(finishes.map((c) => c / n))}`);
});

test('R25.3: the ghost finish is carved from jelly, the cuts above 0.5 are unchanged, and every finish is pickable', () => {
  assert.equal(FINISHES.length, 6);
  assert.equal(FINISHES[5], 'ghost');
  assert.equal(PICKABLE_FINISHES, 6);
  assert.deepEqual(LEGENDARY_FINISHES, [3, 4]);
  assert.deepEqual(FINISH_CUTS, [0.5, 0.78, 0.92, 0.96]);
  assert.equal(GHOST_FROM, 0.44);
  assert.deepEqual(FINISHES.map((_, i) => isLegendaryFinish(i)), [false, false, false, true, true, false]);
  assert.deepEqual([0.2, 0.43, 0.44, 0.49, 0.5, 0.77, 0.78, 0.91, 0.92, 0.95, 0.96, 0.99].map((f) => (f < GHOST_FROM ? 0 : f < FINISH_CUTS[0] ? 5 : f < FINISH_CUTS[1] ? 1 : f < FINISH_CUTS[2] ? 2 : f < FINISH_CUTS[3] ? 3 : 4)), [0, 0, 5, 5, 1, 1, 2, 2, 3, 3, 4, 4]);
  for (let f = 0; f < 6; f++) assert.ok(isValidRecipe({ ...DEFAULT, finish: f }), `finish ${f} is valid`);
  assert.equal(isValidRecipe({ ...DEFAULT, finish: 6 }), false);
  assert.deepEqual(decode(encode({ ...DEFAULT, finish: 5 })), { ...DEFAULT, finish: 5 }, 'a ghost bot round-trips in the same build code version');
  assert.ok(decode(encode({ ...DEFAULT, finish: 3 })) !== null, 'old gold codes stay valid');
});

test('R25.3.4: legendary only comes from a summon, never from a hand-built recipe', () => {
  assert.deepEqual(EYE_LEVELS, [0.6, 1, 1.8]);
  fc.assert(fc.property(recipeArb, serialArb, (r, s) => {
    // a hand-built recipe is never legendary, whatever its finish and whichever serial it is shown with
    if (!isSummon(r, s)) assert.notEqual(tierOf(r, s), 'legendary');
    assert.notEqual(tierOf(r), 'legendary');
    assert.notEqual(tierOf(r, null), 'legendary');
    for (const f of [3, 4]) assert.notEqual(tierOf({ ...r, finish: f }), 'legendary', 'gold or holo without a summon');
  }), { numRuns: 300 });
  let checked = 0;
  for (let s = 0; s <= SERIAL_MAX && checked < 40; s++) {
    const r = traits(s);
    if (!isLegendaryFinish(r.finish)) continue;
    checked++;
    assert.equal(tierOf(r, s), 'legendary', `serial ${s} is a legendary summon`);
    assert.notEqual(tierOf({ ...r, mood: (r.mood + 1) % 5 }, s), 'legendary', 'one changed field breaks the summon');
    assert.notEqual(tierOf(r, (s + 1) % (SERIAL_MAX + 1)), 'legendary', 'the same recipe with another serial is not a summon');
  }
  assert.equal(checked, 40);
  // hand-built shiny finishes count as rare points: costume (3) + gold = 4 = rare
  const costume = applyCostume({ ...DEFAULT, kind: 0 }, COSTUMES.pumpkin[0].id);
  for (const f of [2, 3, 4, 5]) assert.equal(tierOf({ ...costume, finish: f }), 'rare', `finish ${f} adds a point`);
  for (const f of [0, 1]) assert.equal(tierOf({ ...costume, finish: f }), 'common');
});

test('traits: the outfit draws are deterministic, every slot is used, and the hidden slots stay empty', () => {
  const seen = Object.fromEntries(KINDS.map((k) => [k, Object.fromEntries(SLOTS.map((s) => [s, new Set()]))]));
  const costumeIds = new Set();
  for (let s = 0; s <= SERIAL_MAX; s++) {
    const r = traits(s);
    for (const w of wornItems(r)) seen[KINDS[r.kind]][w.slot].add(w.id);
    const c = costumeOf(r);
    if (c) costumeIds.add(`${KINDS[r.kind]}.${c}`); // ids repeat across kinds (gentleman, party), so count kind.id
  }
  for (const k of KINDS) for (const s of SLOTS) {
    assert.deepEqual([...seen[k][s]].sort(), WARDROBE[k][s].filter((id) => id !== 'none').sort(), `every ${k}.${s} item is reachable from a serial`);
  }
  assert.equal(costumeIds.size, KINDS.length * 3, 'all costumes (three per kind) occur');
});

test('localName is deterministic and draws from the lists', () => {
  const lists = { pre: ['A', 'B', 'C'], suf: ['x', 'y', 'z'], tag: ['t1', 't2', 't3'], sep: ' ' };
  fc.assert(fc.property(recipeArb, (r) => {
    const a = localName(r, lists), b = localName(r, lists);
    assert.deepEqual(a, b);
    const [p, s] = a.name.split(' ');
    assert.ok(lists.pre.includes(p) && lists.suf.includes(s) && lists.tag.includes(a.tagline));
  }));
  assert.deepEqual(localName({}, undefined), { name: '', tagline: '' });
});

test('tierOf returns a known tier: four points make it rare, and without a serial never legendary', () => {
  fc.assert(fc.property(recipeArb, (r) => {
    const tier = tierOf(r);
    assert.ok(['common', 'rare', 'legendary'].includes(tier));
    assert.notEqual(tier, 'legendary', 'without a serial a recipe is never legendary (R25.3.4)');
    const score = wornItems(r).length + ([2, 3, 4, 5].includes(r.finish) ? 1 : 0) + (eyeLevelOf(r.eye) === 2 ? 1 : 0);
    assert.equal(tier, score >= 4 ? 'rare' : 'common', JSON.stringify(r));
  }));
  // a bare bot and a plain costume (three points) are common; a costume with a glow finish or the brightest eyes is rare
  assert.equal(tierOf(DEFAULT), 'common');
  for (const k of KINDS) for (const c of COSTUMES[k]) {
    const base = applyCostume({ ...DEFAULT, kind: KINDS.indexOf(k) }, c.id);
    assert.equal(tierOf(base), 'common', `${k} ${c.id}`);
    assert.equal(tierOf({ ...base, finish: 2 }), 'rare', `${k} ${c.id} glow`);
    assert.equal(tierOf({ ...base, eye: makeEye(eyeColorOf(base.eye), 2) }), 'rare', `${k} ${c.id} bright eyes`);
  }
});

test('cycleField: valid, touches only its field, and a full lap returns to the start', () => {
  fc.assert(fc.property(pickableArb, fc.nat(), fc.constantFrom(1, -1), (r, pickAt, dir) => {
    const fields = ['eye', 'finish', 'mood', ...visibleSlots(r.kind)];
    const field = fields[pickAt % fields.length];
    const next = cycleField(r, field, dir);
    assert.ok(isValidRecipe(next));
    for (const [k] of FIELDS) {
      if (k === field) continue;
      assert.equal(next[k], r[k], `${field} changed ${k}`);
    }
    if (field === 'eye') assert.equal(eyeLevelOf(next.eye), eyeLevelOf(r.eye), 'eye cycling keeps the intensity');
    assert.notDeepEqual(next, r);
    // there and back
    assert.deepEqual(cycleField(next, field, -dir), r);
    // a full lap
    const laps = field === 'eye' ? EYE_COLORS.length : field === 'finish' ? PICKABLE_FINISHES : SLOTS.includes(field) ? listLen(r, field) : size(field);
    let x = r;
    for (let i = 0; i < laps; i++) x = cycleField(x, field, dir);
    assert.deepEqual(x, r);
  }));
});

test('cycleField: hidden slots and retired fields change nothing', () => {
  fc.assert(fc.property(recipeArb, fc.constantFrom(1, -1), (r, dir) => {
    for (const s of SLOTS) if (!visibleSlots(r.kind).includes(s)) assert.deepEqual(cycleField(r, s, dir), r, `${r.kind}.${s} is hidden`);
    for (const f of ['palette', 'accessory', 'nope']) assert.deepEqual(cycleField(r, f, dir), r, f);
  }));
});

test('cycleField never changes the kind and always lands on a pickable finish', () => {
  fc.assert(fc.property(recipeArb, fc.constantFrom(1, -1), (r, dir) => {
    assert.equal(cycleField(r, 'kind', dir).kind, r.kind);
    assert.ok(cycleField(r, 'finish', dir).finish < PICKABLE_FINISHES);
  }));
  // every finish is pickable and cycling visits all six, wrapping at both ends
  assert.equal(cycleField({ ...DEFAULT, finish: 5 }, 'finish', 1).finish, 0);
  assert.equal(cycleField({ ...DEFAULT, finish: 0 }, 'finish', -1).finish, PICKABLE_FINISHES - 1);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((f) => cycleField({ ...DEFAULT, finish: f }, 'finish', 1).finish), [1, 2, 3, 4, 5, 0]);
});

test('surprise: keeps kind and mood, never legendary, always changes something, deterministic for one rng', () => {
  let costumes = 0, mixes = 0;
  fc.assert(fc.property(recipeArb, fc.integer({ min: 0, max: 2 ** 31 }), (r, seed) => {
    const out = surprise(r, mulberry32(seed));
    assert.ok(isValidRecipe(out));
    assert.equal(out.kind, r.kind);
    assert.equal(out.mood, r.mood);
    assert.ok(out.finish < PICKABLE_FINISHES);
    assert.notEqual(encode(out), encode(r));
    assert.deepEqual(out, surprise(r, mulberry32(seed)));
    if (costumeOf(out)) costumes++; else mixes++;
  }), { numRuns: 300 });
  assert.ok(costumes > 50 && mixes > 50, `surprise should use both costumes (${costumes}) and free mixes (${mixes})`);
});

test('base32 matches the RFC 4648 vectors (no padding)', () => {
  const enc = (s) => base32(new TextEncoder().encode(s));
  assert.equal(enc(''), '');
  assert.equal(enc('f'), 'MY');
  assert.equal(enc('fo'), 'MZXQ');
  assert.equal(enc('foobar'), 'MZXW6YTBOI');
});

test('check code: format, determinism and agreement with node:crypto HMAC', async () => {
  await fc.assert(fc.asyncProperty(serialArb, recipeArb, async (s, r) => {
    const a = await signCheck(SECRET, s, r), b = await signCheck(SECRET, s, r);
    assert.equal(a, b);
    assert.equal(a.length, CHECK_LEN);
    assert.ok(isCheckCode(a));
    const mac = createHmac('sha256', SECRET).update(canonical(s, r)).digest();
    assert.equal(a, checkFromMac(mac));
  }), { numRuns: 100 });
});

test('check code: changing any single trait field, or the serial, or the secret changes it', async () => {
  await fc.assert(fc.asyncProperty(serialArb, recipeArb, async (s, r) => {
    const base = await signCheck(SECRET, s, r);
    for (const [k] of FIELDS) {
      const r2 = changeOne(r, k);
      if (!r2) continue; // a hidden slot has only one value for this kind
      assert.ok(isValidRecipe(r2));
      assert.notEqual(canonical(s, r2), canonical(s, r), `canonical ignores ${k}`);
      assert.notEqual(await signCheck(SECRET, s, r2), base, `check ignores ${k}`);
    }
    assert.notEqual(await signCheck(SECRET, (s + 1) % (SERIAL_MAX + 1), r), base);
    assert.notEqual(await signCheck(SECRET + 'x', s, r), base);
  }), { numRuns: 60 });
});

test('canonical and signCheck reject invalid input without throwing', async () => {
  assert.equal(canonical(-1, { ...sanitize(null) }), null);
  assert.equal(canonical(1, { kind: 9 }), null);
  assert.equal(canonical(1, { ...DEFAULT, kind: 1, face: 1 }), null, 'a slot value outside the kind\u2019s list');
  assert.equal(await signCheck(SECRET, 10000, sanitize(null)), null);
  assert.equal(await signCheck('', 1, sanitize(null)), null);
});

test('canonical string is versioned bol4 and lists the fields in build-code order', () => {
  assert.equal(canonical(42, DEFAULT), 'bol4|42|0|1|0|0|0|0|0|0|0');
  assert.equal(canonical(7, { kind: 2, eye: 13, finish: 2, head: 1, face: 1, neck: 3, hand: 2, back: 0, mood: 4 }), 'bol4|7|2|13|2|1|1|3|2|0|4');
  assert.equal(canonical(9, { kind: 6, eye: 0, finish: 1, head: 1, face: 2, neck: 3, hand: 3, back: 0, mood: 1 }), 'bol4|9|6|0|1|1|2|3|3|0|1', 'the zombie: the seventh kind');
});

test('sameCheck compares equal-length strings only', () => {
  assert.ok(sameCheck('ABCDEFGH', 'ABCDEFGH'));
  assert.ok(!sameCheck('ABCDEFGH', 'ABCDEFGA'));
  assert.ok(!sameCheck('ABC', 'ABCD'));
  assert.ok(!sameCheck(null, 'ABCD'));
});

test('resolveBot, recipeForVerify and parseSerial never throw on arbitrary input', () => {
  fc.assert(fc.property(fc.anything(), fc.anything(), fc.anything(), (s, c, n) => {
    const r = resolveBot({ s, c, n });
    assert.ok(isValidRecipe(r.recipe));
    const v = recipeForVerify(s, c);
    assert.ok(v === null || (isValidRecipe(v.recipe) && parseSerial(v.serial) !== null));
  }), { numRuns: 500 });
  assert.equal(resolveBot().kind, 'default');
  assert.equal(resolveBot({ s: '42' }).kind, 'summon');
  assert.equal(resolveBot({ s: '10000' }).kind, 'default');
});

test('share round trip: build code plus serial resolves to the same bot', () => {
  fc.assert(fc.property(recipeArb, serialArb, (r, n) => {
    const out = resolveBot({ c: encode(r), n: String(n) });
    assert.deepEqual(out.recipe, r);
    assert.equal(out.serial, n);
  }));
});

test('i18n: zh and en have identical key sets and equal word-list lengths', () => {
  const zh = Object.keys(STR.zh).sort(), en = Object.keys(STR.en).sort();
  assert.deepEqual(zh.filter((k) => !(k in STR.en)), [], 'keys missing in en');
  assert.deepEqual(en.filter((k) => !(k in STR.zh)), [], 'keys missing in zh');
  for (const k of zh.filter((k) => k.startsWith('name.'))) {
    assert.equal(STR.zh[k].split('|').length, STR.en[k].split('|').length, k);
  }
  for (const kind of KINDS) {
    for (const part of ['pre', 'suf']) assert.ok(STR.zh[`name.${part}.${kind}`], `name.${part}.${kind}`);
  }
});

test('i18n: every lab option, finish, mood, category and dissect line has copy in both languages', () => {
  const need = [];
  KINDS.forEach((k) => {
    need.push(`build.kind.${k}`, `land.sp.${k}`, `dx.spec.head.${k}`, `dx.spec.body.${k}`, `dx.spec.arms.${k}`);
  });
  ['gold', 'holo'].forEach((f) => need.push(`dx.spec.head.${f}`, `dx.spec.body.${f}`, `dx.spec.arms.${f}`));
  EYE_COLORS.forEach((_, i) => need.push(`eye.c.${i}`));
  EYE_LEVELS.forEach((_, i) => need.push(`eye.l.${i}`));
  FINISHES.forEach((_, i) => need.push(`fin.${i}`));
  MOODS.forEach((_, i) => need.push(`mood.${i}`));
  need.push('eye.group.color', 'eye.group.level', 'dx.part.head', 'dx.part.body', 'dx.part.arms', 'dx.part.acc', 'dx.spec.item', 'dx.xray', 'dx.back', 'claim.kind',
    'step.1', 'step.2', 'step.3', 'pick.title', 'pick.go', 'pick.summon', 'tool.undo', 'tool.surprise', 'tool.sound.on', 'tool.sound.off', 'lab.hint.diy', 'lab.specimen', 'lab.leverHint');
  ['costume', 'head', 'face', 'neck', 'hand', 'back', 'eyes', 'finish', 'mood', 'dissect'].forEach((c) => need.push(`cat.${c}`));
  const missing = need.filter((k) => !STR.en[k] || !STR.zh[k]);
  assert.deepEqual(missing, []);
});

test('i18n: the palette and accessory copy is gone', () => {
  const dead = Object.keys(STR.en).filter((k) => /^(pal\.|acc\.|cat\.(palette|acc)$|dx\.spec\.acc\.)/.test(k));
  assert.deepEqual(dead, []);
});

test('i18n: no cross-kind copy is left in the lab (items, hats, head/body pickers)', () => {
  const dead = Object.keys(STR.en).filter((k) => /^(build\.(tab|item|col|eye|face)\.|claim\.hat|dx\.spec\.held|dx\.part\.held)/.test(k));
  assert.deepEqual(dead, []);
});

// ---------- wardrobe properties (design §19) ----------
test('property 9: every costume applies cleanly, is recognised again, and uses only wardrobe items', () => {
  for (const kind of KINDS) {
    assert.equal(COSTUMES[kind].length, 3, `${kind} has three costumes`);
    assert.equal(new Set(COSTUMES[kind].map((c) => c.id)).size, 3, `${kind} costume ids are unique`);
    for (const c of COSTUMES[kind]) {
      const entries = Object.entries(c.slots);
      assert.ok(entries.length >= 2, `${kind} ${c.id} dresses at least two slots`);
      for (const [slot, id] of entries) {
        assert.ok(SLOTS.includes(slot), `${kind} ${c.id}: unknown slot ${slot}`);
        assert.ok(id !== 'none' && WARDROBE[kind][slot].includes(id), `${kind} ${c.id}: ${id} is not in ${kind}.${slot}`);
      }
      // dressing a bare bot, then taking one item off or adding another, breaks the exact match
      const bare = { ...DEFAULT, kind: KINDS.indexOf(kind) };
      const worn = applyCostume(bare, c.id);
      assert.ok(isValidRecipe(worn));
      assert.equal(costumeOf(worn), c.id);
      assert.equal(costumeOf(bare), null);
      for (const [slot] of entries) assert.equal(costumeOf({ ...worn, [slot]: 0 }), null, `${kind} ${c.id} without ${slot}`);
      for (const slot of visibleSlots(kind)) {
        if (c.slots[slot]) continue;
        assert.equal(costumeOf({ ...worn, [slot]: 1 }), null, `${kind} ${c.id} plus ${slot}`);
      }
    }
  }
  fc.assert(fc.property(recipeArb, fc.nat(), (r, i) => {
    const c = COSTUMES[KINDS[r.kind]][i % 3];
    const out = applyCostume(r, c.id);
    assert.ok(isValidRecipe(out));
    assert.equal(costumeOf(out), c.id);
    for (const k of ['kind', 'eye', 'finish', 'mood']) assert.equal(out[k], r[k], `${k} is kept`);
    assert.deepEqual(wornItems(out).map((w) => `${w.slot}:${w.id}`).sort(), Object.entries(c.slots).map(([s, id]) => `${s}:${id}`).sort());
    assert.deepEqual(applyCostume(out, c.id), out, 'idempotent');
    assert.deepEqual(applyCostume(r, 'no_such_costume'), r, 'an unknown costume leaves the recipe alone');
    const other = COSTUMES[KINDS[(r.kind + 1) % KINDS.length]][0].id;
    assert.deepEqual(applyCostume(r, other), r, 'a costume of another kind is ignored');
  }));
});

test('property 10: every wardrobe item, costume and visible slot has copy in zh and en', () => {
  const need = ['item.none', 'costume.none', 'cat.costume'];
  for (const kind of KINDS) {
    for (const slot of SLOTS) for (const id of WARDROBE[kind][slot]) need.push(`item.${id}`);
    for (const c of COSTUMES[kind]) need.push(`costume.${kind}.${c.id}`);
    for (const slot of visibleSlots(kind)) need.push(`slot.${slot}`, `cat.${slot}`);
  }
  need.push('slot.head.pumpkin');
  for (const lang of ['zh', 'en']) {
    for (const k of new Set(need)) {
      const s = STR[lang][k];
      assert.ok(typeof s === 'string' && s.trim().length > 0, `${lang} ${k} missing`);
    }
    for (const k of Object.keys(STR[lang]).filter((k) => /^(item|costume|slot|cat)\./.test(k) || k === 'dx.spec.item')) {
      assert.ok(!/[!\uFF01]/.test(STR[lang][k]), `${lang} ${k} has an exclamation mark`);
    }
  }
  // no orphan copy: every item.* and costume.* key belongs to something in the catalogue
  const ids = new Set(['none', ...KINDS.flatMap((k) => SLOTS.flatMap((s) => WARDROBE[k][s]))]);
  const costumes = new Set(['none', ...KINDS.flatMap((k) => COSTUMES[k].map((c) => `${k}.${c.id}`))]);
  assert.deepEqual(Object.keys(STR.en).filter((k) => k.startsWith('item.') && !ids.has(k.slice(5))), [], 'orphan item copy');
  assert.deepEqual(Object.keys(STR.en).filter((k) => k.startsWith('costume.') && !costumes.has(k.slice(8))), [], 'orphan costume copy');
  assert.ok(STR.en['dx.spec.item'].includes('{item}') && STR.zh['dx.spec.item'].includes('{item}'));
});


// ---------- speech (R18) ----------
test('speech: every category has 12 lines in en and zh, with identical keys, no exclamation marks and no repeats', () => {
  const { CATS, LINES, speechKey } = speech;
  assert.deepEqual(CATS, ['encourage', 'comfort', 'remind', 'joke']);
  assert.equal(LINES, 12);
  for (const lang of ['en', 'zh']) {
    for (const cat of CATS) {
      const seen = new Set();
      for (let i = 1; i <= LINES; i++) {
        const s = STR[lang][speechKey(cat, i)];
        assert.ok(typeof s === 'string' && s.trim().length > 0, `${lang} ${cat}.${i} missing`);
        assert.ok(!/[!\uFF01]/.test(s), `${lang} ${cat}.${i} has an exclamation mark`);
        assert.ok(s.length <= 120, `${lang} ${cat}.${i} is too long`);
        assert.ok(!seen.has(s), `${lang} ${cat}.${i} repeats a line`);
        seen.add(s);
      }
    }
  }
  const keys = (lang) => Object.keys(STR[lang]).filter((k) => k.startsWith('speech.')).sort();
  assert.deepEqual(keys('en'), keys('zh'), 'speech key parity');
  assert.equal(keys('en').length, CATS.length * LINES, 'no stray speech keys');
});

test('speech: contextFor always names a known category, and pickIndex stays in range and never repeats the last line', () => {
  const { CATS, LINES, contextFor, pickIndex } = speech;
  fc.assert(fc.property(fc.anything(), fc.boolean(), fc.anything(), (emotionName, awake, clicks) => {
    assert.ok(CATS.includes(contextFor({ emotion: emotionName, awake, clicks })));
  }));
  assert.ok(CATS.includes(contextFor()));
  assert.equal(contextFor({ emotion: 'sad', awake: true, clicks: 0 }), 'comfort');
  assert.equal(contextFor({ emotion: 'sleepy', awake: true }), 'remind');
  assert.equal(contextFor({ emotion: 'startled', awake: true }), 'joke');
  assert.equal(contextFor({ emotion: 'idle', awake: false }), 'remind');
  const seen = new Set();
  for (let n = 0; n < 60; n++) seen.add(contextFor({ emotion: 'idle', awake: true, clicks: n }));
  assert.deepEqual([...seen].sort(), [...CATS].sort(), 'a chatty session reaches every category');
  fc.assert(fc.property(fc.double({ min: 0, max: 0.9999999, noNaN: true }), fc.integer({ min: 0, max: LINES }), (r, last) => {
    const i = pickIndex(() => r, last);
    assert.ok(Number.isInteger(i) && i >= 1 && i <= LINES);
    assert.notEqual(i, last);
  }));
  assert.ok(pickIndex(() => NaN) >= 1);
});

// ---------- emotion (R17) ----------
const dtsArb = fc.array(fc.double({ min: 0.004, max: 0.25, noNaN: true }), { minLength: 1, maxLength: 40 });
const runFor = (emo, seconds, dts, reduced = false, check) => {
  let t = 0, i = 0;
  while (t < seconds) {
    const dt = dts[i++ % dts.length];
    emo.tick(dt, undefined, reduced);
    t += dt;
    check?.(emo);
  }
  return t;
};
const sane = (emo) => {
  for (const [k, v] of Object.entries(emo.pose)) assert.ok(Number.isFinite(v), `pose.${k} is ${v}`);
  for (let i = 0; i < emotion.POOL; i++) {
    const k = emo.fx.kind[i];
    assert.ok(k >= -1 && k < emotion.ICONS.length, `particle kind ${k}`);
    assert.ok(emo.fx.a[i] >= 0 && emo.fx.a[i] <= 1, `particle alpha ${emo.fx.a[i]}`);
  }
};

test('emotion: seven states, and every hold time is under 12 s', () => {
  assert.deepEqual(emotion.STATES, ['idle', 'happy', 'thinking', 'sad', 'sleepy', 'startled', 'celebrate']);
  for (const s of emotion.STATES) assert.ok(emotion.HOLD[s] >= 0 && emotion.HOLD[s] < emotion.MAX_HOLD, s);
  assert.equal(emotion.MAX_HOLD, 12);
  assert.equal(emotion.IDLE_SLEEP, 25);
  assert.equal(emotion.ICONS.length, 8);
  assert.equal(emotion.POOL, 12);
  assert.equal(emotion.MOOD_EMOTION.length, MOODS.length);
  assert.ok(emotion.MOOD_EMOTION.every((e) => emotion.STATES.includes(e)));
});

test('emotion: from every state, with no input, the machine is idle within 12 s and has settled (any frame rate, any motion setting)', () => {
  fc.assert(fc.property(fc.constantFrom(...emotion.STATES), dtsArb, fc.boolean(), (state, dts, reduced) => {
    const emo = emotion.createEmotion();
    assert.equal(emo.setEmotion(state, 0), true);
    const t = runFor(emo, 12, dts, reduced, sane);
    assert.ok(t >= 12);
    assert.equal(emo.state, 'idle', `${state} still running after ${t.toFixed(2)} s`);
    for (const k of ['pitch', 'yaw', 'roll', 'lift', 'squash', 'sway', 'armL', 'armR', 'tint', 'spin']) assert.ok(Math.abs(emo.pose[k]) < 0.01, `${state}: ${k} = ${emo.pose[k]}`);
    assert.ok(Math.abs(emo.pose.glow - 1) < 0.01, `${state}: glow = ${emo.pose.glow}`);
    for (let i = 0; i < emotion.POOL; i++) assert.equal(emo.fx.kind[i], -1, `${state}: particle ${i} still alive`);
    assert.equal(emo.busy, false);
  }), { numRuns: 200 });
});

test('emotion: re-triggering restarts the clock but never extends one state past its hold time', () => {
  fc.assert(fc.property(fc.constantFrom(...emotion.STATES), fc.constantFrom(...emotion.STATES), fc.double({ min: 0, max: 5, noNaN: true }), (a, b, gap) => {
    const emo = emotion.createEmotion();
    emo.setEmotion(a, 0);
    runFor(emo, gap, [0.05]);
    emo.setEmotion(b, undefined);
    runFor(emo, 12, [0.05]);
    assert.equal(emo.state, 'idle');
  }), { numRuns: 100 });
  const emo = emotion.createEmotion();
  assert.equal(emo.setEmotion('nope'), false);
  assert.equal(emo.setEmotion(undefined), false);
  assert.equal(emo.state, 'idle');
});

test('emotion: 25 s without input turns idle into sleepy, which ends by itself; input postpones it', () => {
  const emo = emotion.createEmotion();
  let now = 0;
  const step = (n) => { for (let i = 0; i < n; i++) { now += 0.05; emo.tick(0.05, now); } };
  step(480); // 24 s
  assert.equal(emo.state, 'idle');
  assert.equal(emo.idleDue(now), false);
  emo.touch(now);
  step(480); // 24 s after the touch
  assert.equal(emo.state, 'idle');
  step(40); // past 25 s
  assert.equal(emo.state, 'sleepy');
  step(Math.ceil((emotion.HOLD.sleepy + 0.2) / 0.05));
  assert.equal(emo.state, 'idle');
  assert.ok(emo.msToSleep(now) > 20000, 'the idle timer restarts after sleepy ends');
});

test('emotion: tick never replaces pose or fx (no allocation), and keeps at most 12 particles', () => {
  const emo = emotion.createEmotion();
  const pose = emo.pose, fx = emo.fx, kind = fx.kind, x = fx.x;
  fc.assert(fc.property(fc.array(fc.constantFrom(...emotion.STATES), { minLength: 1, maxLength: 12 }), dtsArb, (seq, dts) => {
    for (const s of seq) { emo.setEmotion(s, undefined); runFor(emo, 0.7, dts, false, sane); }
    assert.equal(emo.pose, pose);
    assert.equal(emo.fx, fx);
    assert.equal(fx.kind, kind);
    assert.equal(fx.x, x);
    assert.equal(fx.n, emotion.POOL);
    assert.equal(fx.kind.length, emotion.POOL);
  }), { numRuns: 100 });
});

test('emotion: reduced motion zeroes body motion and particle travel, and keeps glow, colour and one icon', () => {
  const MOTION = ['pitch', 'yaw', 'roll', 'lift', 'squash', 'sway', 'armL', 'armR', 'spin'];
  for (const s of emotion.STATES.slice(1)) {
    const emo = emotion.createEmotion();
    emo.setEmotion(s, 0);
    let alive = 0, y1 = null, y2 = null, glowMoved = false;
    for (let i = 0; i < 40; i++) {
      emo.tick(0.05, undefined, true);
      for (const k of MOTION) assert.equal(emo.pose[k], 0, `${s}: ${k}`);
      if (Math.abs(emo.pose.glow - 1) > 0.05) glowMoved = true;
      const live = [...emo.fx.kind].filter((k) => k >= 0).length;
      alive = Math.max(alive, live);
      const j = [...emo.fx.kind].findIndex((k) => k >= 0);
      if (i === 8 && j >= 0) y1 = emo.fx.y[j];
      if (i === 16 && j >= 0) y2 = emo.fx.y[j];
    }
    assert.equal(alive, 1, `${s}: exactly one static icon`);
    assert.equal(y1, y2, `${s}: the icon does not travel`);
    assert.ok(glowMoved, `${s}: the eyes still change`);
  }
});

test('emotion: the happy state moves the body, and celebrate spins once and ends facing front', () => {
  const emo = emotion.createEmotion();
  emo.setEmotion('happy', 0);
  let peak = 0;
  for (let i = 0; i < 60; i++) { emo.tick(0.05); peak = Math.max(peak, Math.abs(emo.pose.roll), Math.abs(emo.pose.armL), emo.pose.lift); }
  assert.ok(peak > 0.05);
  emo.setEmotion('celebrate', undefined);
  let spun = 0;
  for (let i = 0; i < 40; i++) { emo.tick(0.05); spun = Math.max(spun, emo.pose.spin); }
  assert.ok(spun > 6, 'a full turn');
  for (let i = 0; i < 120; i++) emo.tick(0.05);
  assert.equal(emo.pose.spin, 0);
});

// ---------- desktop companion (plain unit checks, no properties) ----------
const companion = await load('../public/companion-core.js');

test('companion link carries the build code and decodes back to the same recipe', () => {
  const rec = { kind: 2, eye: 13, finish: 2, head: 1, face: 1, neck: 2, hand: 3, back: 0, mood: 1 };
  const code = encode(rec);
  const url = new URL(companion.companionUrl(code, 'https://example.test/lab/build.html#c=' + code));
  assert.equal(url.pathname, '/lab/companion.html');
  assert.equal(url.searchParams.get('b'), code);
  assert.deepEqual(decode(url.searchParams.get('b')), rec);
  assert.deepEqual(resolveBot({ c: url.searchParams.get('b') }).recipe, rec); // what companion.js does
  assert.equal(resolveBot({ c: 'zzzzzz' }).kind, 'default'); // a damaged link opens the default bot
});

test('companion: night is 22:00 to 05:59, pomodoro runs focus then break then off', () => {
  assert.deepEqual([21, 22, 23, 0, 5, 6, 12].map(companion.isNight), [false, true, true, true, true, false, false]);
  assert.equal(companion.fmtClock(1500), '25:00');
  assert.equal(companion.fmtClock(65), '1:05');
  const p = companion.createPomodoro({ focus: 10, rest: 4 });
  assert.equal(p.phase, 'off');
  p.start(1000);
  assert.equal(p.phase, 'focus');
  assert.equal(p.remaining(1000), 10);
  assert.equal(p.tick(10999), null);
  assert.equal(p.tick(11000), 'focus-end');
  assert.equal(p.phase, 'break');
  assert.equal(p.tick(14999), null);
  assert.equal(p.tick(15000), 'break-end');
  assert.equal(p.phase, 'off');
  p.start(0); p.stop();
  assert.equal(p.phase, 'off');
});

test('companion i18n: paired keys exist and the pomodoro labels carry {t}', () => {
  for (const lang of ['zh', 'en']) {
    for (const k of ['companion.btn', 'companion.live', 'companion.popup', 'companion.blocked', 'companion.note', 'companion.pomo.off', 'companion.pomo.started', 'companion.pomo.stopped']) {
      assert.ok(STR[lang][k], `${lang} ${k}`);
    }
    assert.ok(STR[lang]['companion.pomo.focus'].includes('{t}') && STR[lang]['companion.pomo.break'].includes('{t}'));
  }
});

// ---------- desktop pet helpers (property tests, design 21) ----------
const rectArb = fc.record({ x: fc.double({ min: -300, max: 700, noNaN: true }), y: fc.double({ min: -300, max: 700, noNaN: true }), w: fc.double({ min: -50, max: 600, noNaN: true }), h: fc.double({ min: -50, max: 600, noNaN: true }) });
const winArb = fc.record({ w: fc.integer({ min: 1, max: 600 }), h: fc.integer({ min: 1, max: 600 }) });
const CODE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const codeArb = fc.string({ unit: fc.constantFrom(...CODE_CHARS), minLength: 1, maxLength: 64 });

test('desk drag: exceedsDrag is symmetric and means a distance over the threshold', () => {
  fc.assert(fc.property(fc.integer({ min: -40, max: 40 }), fc.integer({ min: -40, max: 40 }), (dx, dy) => {
    assert.equal(companion.exceedsDrag(dx, dy), companion.exceedsDrag(-dx, -dy));
    assert.equal(companion.exceedsDrag(dx, dy), companion.exceedsDrag(dy, dx));
    assert.equal(companion.exceedsDrag(dx, dy), Math.hypot(dx, dy) > companion.DRAG_PX);
  }));
  assert.equal(companion.exceedsDrag(4, 0), false); // exactly 4 px is still a click
  assert.equal(companion.exceedsDrag(5, 0), true);
  assert.equal(companion.exceedsDrag(0, 0), false);
});

test('desk hit rects: normRects gives integers inside the window, drops empties, is idempotent and keeps every covered point', () => {
  fc.assert(fc.property(fc.array(rectArb, { maxLength: 4 }), winArb, (list, win) => {
    const out = companion.normRects(list, win.w, win.h);
    assert.ok(out.length <= 8);
    for (const r of out) {
      assert.ok([r.x, r.y, r.w, r.h].every(Number.isInteger));
      assert.ok(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x + r.w <= win.w && r.y + r.h <= win.h);
    }
    assert.deepEqual(companion.normRects(out, win.w, win.h), out);
    assert.ok(companion.sameRects(out, companion.normRects(list, win.w, win.h)));
    // rounding goes outwards: the top-left corner of any input rectangle that lies in the window is still covered
    for (const r of list) {
      if (!(r.w > 0 && r.h > 0 && r.x >= 0 && r.y >= 0 && r.x < win.w && r.y < win.h)) continue;
      assert.ok(out.some((o) => r.x >= o.x && r.x < o.x + o.w && r.y >= o.y && r.y < o.y + o.h), 'corner covered');
    }
  }));
  assert.deepEqual(companion.normRects([{ x: 1.2, y: 2.7, w: 10.1, h: 5 }], 100, 100), [{ x: 1, y: 2, w: 11, h: 6 }]);
  assert.deepEqual(companion.normRects([{ x: NaN, y: 0, w: 5, h: 5 }, null, { x: 0, y: 0, w: 0, h: 5 }], 100, 100), []);
  assert.deepEqual(companion.normRects('nope', 100, 100), []);
});

test('desk hit rects: sameRects tells a changed rectangle from a repeat', () => {
  fc.assert(fc.property(fc.array(rectArb, { minLength: 1, maxLength: 4 }), (list) => {
    const a = companion.normRects(list, 700, 700);
    assert.ok(companion.sameRects(a, a.map((r) => ({ ...r }))));
    if (a.length) {
      const b = a.map((r) => ({ ...r }));
      b[0].w += 1;
      assert.equal(companion.sameRects(a, b), false);
      assert.equal(companion.sameRects(a, a.slice(1)), false);
    }
  }));
});

test('desk link: a valid code gives a botolantern link that parses back, anything else gives null', () => {
  fc.assert(fc.property(codeArb, (code) => {
    assert.equal(companion.isDeskCode(code), true);
    const link = companion.deskLink(code);
    const u = new URL(link);
    assert.equal(u.protocol, 'botolantern:');
    assert.equal(u.hostname, 'bot');
    assert.equal(u.searchParams.get('b'), code);
  }));
  fc.assert(fc.property(fc.string({ minLength: 1, maxLength: 20 }), fc.constantFrom(' ', '/', '?', '&', '#', '.', '%', '\u00e9', '\n'), (s, bad) => {
    assert.equal(companion.isDeskCode(s + bad), false);
    assert.equal(companion.deskLink(s + bad), null);
  }));
  assert.equal(companion.isDeskCode(''), false);
  assert.equal(companion.isDeskCode('a'.repeat(65)), false);
  assert.equal(companion.isDeskCode('a'.repeat(64)), true);
  assert.equal(companion.isDeskCode(undefined), false);
  assert.equal(companion.deskLink(null), null);
  fc.assert(fc.property(recipeArb, (r) => { // every real build code is accepted
    assert.equal(companion.isDeskCode(encode(r)), true);
    assert.equal(companion.deskLink(encode(r)), `botolantern://bot?b=${encode(r)}`);
  }));
});

test('desk platform test: Mac yes, other systems no, an iPad posing as a Mac no; sizes fall back to m', () => {
  for (const p of ['macOS', 'MacIntel', 'MacPPC', 'macintosh']) assert.equal(companion.isMacPlatform(p, 0), true, p);
  for (const p of ['Win32', 'Windows', 'Linux x86_64', 'Android', 'iPhone', 'iPad', '', undefined, null]) assert.equal(companion.isMacPlatform(p, 0), false, String(p));
  assert.equal(companion.isMacPlatform('MacIntel', 5), false);
  assert.equal(companion.isMacPlatform('MacIntel', 1), true);
  assert.deepEqual(['s', 'm', 'l', 'x', undefined, 'S'].map(companion.deskSize), ['s', 'm', 'l', 'm', 'm', 'm']);
});

test('desk i18n: desk.* keys exist in zh and en with the same key set', () => {
  const keys = (lang) => Object.keys(STR[lang]).filter((k) => k.startsWith('desk.')).sort();
  assert.deepEqual(keys('zh'), keys('en'));
  assert.ok(keys('en').length >= 15);
  for (const lang of ['zh', 'en']) for (const k of keys(lang)) assert.ok(STR[lang][k] && !STR[lang][k].includes('!'), `${lang} ${k}`);
});

test('emotion: idleSleep option moves the sleepy threshold (default 25 s, companion 60 s)', () => {
  const a = emotion.createEmotion(), b = emotion.createEmotion({ idleSleep: 60 });
  a.touch(0); b.touch(0);
  assert.equal(a.idleDue(24.9), false);
  assert.equal(a.idleDue(25), true);
  assert.equal(b.idleDue(59.9), false);
  assert.equal(b.idleDue(60), true);
  assert.equal(emotion.createEmotion({ idleSleep: -1 }).msToSleep(0), emotion.IDLE_SLEEP * 1000); // bad value falls back
});

// ---------- desktop pet: fullness and mood (design 21.14) ----------
const MIN = 60000;
const petArb = fc.record({ fullness: fc.double({ min: 0, max: 100, noNaN: true }), mood: fc.double({ min: 0, max: 100, noNaN: true }), at: fc.integer({ min: 1, max: 2e12 }) });
const gapArb = fc.integer({ min: 0, max: 3 * 24 * 60 * MIN }); // up to three days
const inRange = (p) => p.fullness >= 0 && p.fullness <= 100 && p.mood >= 0 && p.mood <= 100;
const emojiRe = /\p{Extended_Pictographic}/u;

test('pet decay: values stay in 0..100, never rise, and fall monotonically with elapsed time', () => {
  fc.assert(fc.property(petArb, gapArb, gapArb, (p, a, b) => {
    const [t1, t2] = a <= b ? [a, b] : [b, a];
    const d1 = companion.decayPet(p, p.at + t1), d2 = companion.decayPet(p, p.at + t2);
    assert.ok(inRange(d1) && inRange(d2));
    assert.ok(d1.fullness <= p.fullness + 1e-9 && d1.mood <= p.mood + 1e-9);
    assert.ok(d2.fullness <= d1.fullness + 1e-9 && d2.mood <= d1.mood + 1e-9, 'longer gap, lower or equal values');
    assert.equal(d2.at, p.at + t2);
  }));
  const p = { fullness: 80, mood: 80, at: 1000 };
  assert.deepEqual(companion.decayPet(p, 1000), p);
  assert.deepEqual(companion.decayPet(p, 500), p, 'a clock that went back changes nothing');
  assert.ok(Math.abs(companion.decayPet(p, 1000 + 6 * MIN).fullness - 79) < 1e-9, 'fullness: -1 per 6 min');
  assert.ok(Math.abs(companion.decayPet(p, 1000 + 10 * MIN).mood - 79) < 1e-9, 'mood: -1 per 10 min while fed');
  const hungry = { fullness: 20, mood: 80, at: 1000 };
  assert.ok(Math.abs(companion.decayPet(hungry, 1000 + 10 * MIN).mood - 78) < 1e-9, 'mood falls twice as fast below 30');
});

test('pet decay over two intervals equals decay over their sum', () => {
  fc.assert(fc.property(petArb, gapArb, gapArb, (p, a, b) => {
    const two = companion.decayPet(companion.decayPet(p, p.at + a), p.at + a + b);
    const one = companion.decayPet(p, p.at + a + b);
    assert.ok(Math.abs(two.fullness - one.fullness) < 1e-6, `fullness ${two.fullness} vs ${one.fullness}`);
    assert.ok(Math.abs(two.mood - one.mood) < 1e-6, `mood ${two.mood} vs ${one.mood}`);
    assert.equal(two.at, one.at);
  }));
});

test('pet feed and pat: in range, feeding never lowers fullness, over 90 is refused, pat only raises mood', () => {
  fc.assert(fc.property(petArb, (p) => {
    const f = companion.feedPet(p), a = companion.patPet(p);
    assert.ok(inRange(f) && inRange(a));
    assert.ok(f.fullness >= p.fullness && f.mood === p.mood && f.at === p.at);
    assert.ok(a.mood >= p.mood && a.fullness === p.fullness && a.at === p.at);
    if (companion.canFeed(p)) assert.equal(f.fullness, Math.min(100, p.fullness + 25)); else assert.equal(f.fullness, p.fullness);
    assert.equal(companion.canFeed(p), p.fullness <= 90);
    assert.equal(a.mood, Math.min(100, p.mood + 15));
  }));
  assert.equal(companion.feedPet({ fullness: 91, mood: 5, at: 1 }).fullness, 91);
  assert.equal(companion.feedPet({ fullness: 90, mood: 5, at: 1 }).fullness, 100);
});

test('pet mood face follows mood in four steps and sanitizePet repairs bad data', () => {
  assert.deepEqual([100, 75, 74.9, 50, 49.9, 25, 24.9, 0].map(companion.moodFace), ['\u{1F604}', '\u{1F604}', '\u{1F642}', '\u{1F642}', '\u{1F610}', '\u{1F610}', '\u{1F97A}', '\u{1F97A}']);
  fc.assert(fc.property(fc.anything(), fc.integer({ min: 1, max: 2e12 }), (raw, now) => {
    const s = companion.sanitizePet(raw, now);
    assert.ok(inRange(s) && Number.isFinite(s.at) && s.at <= now && s.at > 0);
  }));
  assert.deepEqual(companion.sanitizePet(null, 5000), { fullness: 70, mood: 70, at: 5000 });
  assert.equal(companion.sanitizePet({ fullness: 500, mood: -4, at: 99999 }, 5000).at, 5000, 'a time in the future is pulled back to now');
});

test('pet needs: hungry before lonely, each at most once per 20 min, never during focus', () => {
  const hungry = { fullness: 10, mood: 10, at: 1 }, lonely = { fullness: 80, mood: 10, at: 1 }, fine = { fullness: 80, mood: 80, at: 1 };
  assert.equal(companion.needDue(hungry, {}, 1e9), 'hungry');
  assert.equal(companion.needDue(lonely, {}, 1e9), 'lonely');
  assert.equal(companion.needDue(fine, {}, 1e9), null);
  assert.equal(companion.needDue(hungry, {}, 1e9, true), null);
  assert.equal(companion.needDue(hungry, { hungry: 1e9 - 1 }, 1e9), 'lonely', 'hungry waits, lonely is next');
  assert.equal(companion.needDue(hungry, { hungry: 1e9 - 1, lonely: 1e9 - 1 }, 1e9), null);
  assert.equal(companion.needDue(hungry, { hungry: 1e9 - 20 * MIN }, 1e9), 'hungry');
  fc.assert(fc.property(petArb, fc.integer({ min: 0, max: 40 * MIN }), fc.boolean(), (p, since, focus) => {
    const now = 1e12;
    const kind = companion.needDue(p, { hungry: now - since, lonely: now - since }, now, focus);
    if (focus || since < 20 * MIN) assert.equal(kind, null);
    if (kind === 'hungry') assert.ok(p.fullness < 25);
    if (kind === 'lonely') assert.ok(p.mood < 25 && p.fullness >= 25);
  }));
});

test('pet lines: pickOf stays in 1..n and never repeats the last line', () => {
  fc.assert(fc.property(fc.double({ min: 0, max: 0.9999999, noNaN: true }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 0, max: 12 }), (r, n, last) => {
    const i = companion.pickOf(() => r, n, last);
    assert.ok(Number.isInteger(i) && i >= 1 && i <= n);
    if (n > 1) assert.notEqual(i, last);
  }));
  assert.equal(companion.pickOf(() => NaN, 4, 0), 1);
});

test('pet stroke: a steady move or jitter never counts, a back-and-forth does, and a pause starts it over', () => {
  const run = (xs, step = 100) => { const s = companion.createStroke(); let n = 0; xs.forEach((x, i) => { if (s.move(x, i * step)) n++; }); return n; };
  fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 0, max: 20 }), (n, d) => {
    const mono = Array.from({ length: n }, (_, i) => i * (d + 1));
    assert.equal(run(mono), 0, 'monotonic');
    assert.equal(run(Array.from({ length: 30 }, (_, i) => (i % 2) * 5)), 0, 'jitter under 6 px');
  }));
  assert.equal(run([0, 20, 0, 20, 0, 20]), 1);
  assert.equal(run([0, 20, 0, 20, 0, 20], 450), 0, 'a pause over 0.4 s starts it over');
  assert.equal(run(Array.from({ length: 12 }, (_, i) => (i % 2) * 20)), 2, 'it starts over after each stroke');
  const s = companion.createStroke();
  assert.equal(s.move(NaN, 0), false);
});

test('pet i18n: pet.* lines match PET_LINES in zh and en, no exclamation marks, emoji at the end; every speech line has emoji', () => {
  for (const lang of ['zh', 'en']) {
    for (const [cat, n] of Object.entries(companion.PET_LINES)) {
      const seen = new Set();
      for (let i = 1; i <= n; i++) {
        const s = STR[lang][`pet.${cat}.${i}`];
        assert.ok(typeof s === 'string' && s.length > 0 && s.length <= 120, `${lang} pet.${cat}.${i}`);
        assert.ok(!/[!\uFF01]/.test(s), `${lang} pet.${cat}.${i} has an exclamation mark`);
        assert.ok(emojiRe.test(s), `${lang} pet.${cat}.${i} has no emoji`);
        assert.ok(!seen.has(s), `${lang} pet.${cat}.${i} repeats`);
        seen.add(s);
      }
      assert.equal(STR[lang][`pet.${cat}.${n + 1}`], undefined, `${lang} pet.${cat} has a stray line`);
    }
    for (const cat of speech.CATS) for (let i = 1; i <= speech.LINES; i++) assert.ok(emojiRe.test(STR[lang][speech.speechKey(cat, i)]), `${lang} speech.${cat}.${i} has no emoji`);
  }
  const keys = (lang) => Object.keys(STR[lang]).filter((k) => k.startsWith('pet.')).sort();
  assert.deepEqual(keys('en'), keys('zh'));
  assert.equal(keys('en').length, 29);
});

test('pet trick: the picker returns one of the five and never the previous one; a trick adds 8 mood and nothing else', () => {
  assert.deepEqual([...companion.TRICKS], ['spin', 'spark', 'ghost', 'startle', 'glow']);
  fc.assert(fc.property(fc.double({ min: 0, max: 0.9999999, noNaN: true }), fc.oneof(fc.constantFrom('', ...companion.TRICKS), fc.string()), (r, last) => {
    const k = companion.pickTrick(() => r, last);
    assert.ok(companion.TRICKS.includes(k));
    assert.notEqual(k, last);
  }));
  // a long run with a real PRNG never repeats, and every trick shows up
  const rnd = bots.mulberry32(7);
  let prev = '';
  const seen = new Set();
  for (let i = 0; i < 400; i++) { const k = companion.pickTrick(rnd, prev); assert.notEqual(k, prev); seen.add(k); prev = k; }
  assert.equal(seen.size, 5);
  assert.ok(companion.TRICKS.includes(companion.pickTrick(() => NaN)));
  fc.assert(fc.property(petArb, (p) => {
    const q = companion.trickPet(p);
    assert.ok(inRange(q) && q.fullness === p.fullness && q.at === p.at);
    assert.equal(q.mood, Math.min(100, p.mood + 8));
  }));
  assert.equal(companion.PET_LINES.trick, 6);
});

test('pet trick order: ghost first, then spark, spin, glow, startle and round again; skipping ghost leaves a four-trick cycle', () => {
  const { TRICK_ORDER, TRICKS, nextTrick } = companion;
  assert.deepEqual([...TRICK_ORDER], ['ghost', 'spark', 'spin', 'glow', 'startle']);
  assert.deepEqual([...TRICK_ORDER].sort(), [...TRICKS].sort(), 'the same five tricks');
  assert.equal(nextTrick(), 'ghost', 'the first press is always ghost');
  assert.equal(nextTrick(''), 'ghost');
  let last = '';
  const run = [];
  for (let i = 0; i < 10; i++) { last = nextTrick(last); run.push(last); }
  assert.deepEqual(run, [...TRICK_ORDER, ...TRICK_ORDER], 'five presses show every trick, then it repeats');
  assert.equal(nextTrick('startle'), 'ghost');
  assert.equal(nextTrick('startle', ['ghost']), 'spark', 'with the user\u2019s Ghost Vision on, ghost is skipped');
  assert.equal(nextTrick('', ['ghost']), 'spark', 'even for the first press');
  fc.assert(fc.property(fc.oneof(fc.constantFrom('', ...TRICKS), fc.string()), fc.subarray([...TRICKS], { maxLength: 3 }), (lastName, skip) => {
    const k = nextTrick(lastName, skip);
    assert.ok(TRICKS.includes(k));
    assert.ok(!skip.includes(k));
    assert.notEqual(k, lastName);
  }));
  // a long run with ghost skipped never shows ghost and never repeats; with it allowed it never skips a trick
  let p = '';
  const seen = new Set();
  for (let i = 0; i < 40; i++) { const k = nextTrick(p, ['ghost']); assert.notEqual(k, 'ghost'); assert.notEqual(k, p); seen.add(k); p = k; }
  assert.equal(seen.size, 4);
});

// ---------- seven kinds (R22, design 22.11 properties 11 to 14) ----------
const { kindOfWeekday, weekdayOfKind, tonightKind, wallSerials, WALL_PER_KIND, WALL_MIN_LEGENDARY } = bots;

test('property 11: seven kinds in weekday order, their stage colours, field size, wardrobes and costumes (R22.1, R22.4, R22.6, R22.7)', () => {
  assert.deepEqual(KINDS, ['pumpkin', 'ghost', 'bat', 'mummy', 'cat', 'skeleton', 'zombie']);
  assert.deepEqual(STAGE, ['#E3D4F7', '#D3F0E4', '#FFDCC8', '#F5E6C4', '#DCE6FA', '#FADADF', '#DDF5C9']);
  assert.equal(size('kind'), 7);
  assert.deepEqual(WARDROBE.mummy, { head: ['none', 'pith_helmet', 'nightcap', 'top_hat'], face: ['none', 'monocle'], neck: ['none', 'neckerchief', 'scarf', 'bowtie'], hand: ['none', 'flashlight', 'candle', 'wand'], back: ['none', 'cape'] });
  assert.deepEqual(WARDROBE.cat, { head: ['none', 'hat_witch', 'top_hat', 'bow'], face: ['none', 'monocle'], neck: ['none', 'bell_collar', 'bowtie'], hand: ['none', 'broom', 'cane', 'fish'], back: ['none', 'cape'] });
  assert.deepEqual(WARDROBE.skeleton, { head: ['none', 'pirate_hat', 'halo', 'party_hat'], face: ['none', 'eyepatch', 'sunglasses'], neck: ['none', 'bowtie', 'flight_scarf', 'bell_collar'], hand: ['none', 'ice_cream', 'tomato_juice', 'balloon'], back: ['none', 'cape', 'angel_wings'] });
  assert.deepEqual(WARDROBE.zombie, { head: ['none', 'chef_hat', 'party_hat', 'nightcap'], face: ['none', 'goggles', 'sunglasses'], neck: ['none', 'neckerchief', 'scarf', 'bowtie'], hand: ['none', 'spatula', 'flashlight', 'balloon'], back: ['none'] });
  const costumes = (k) => COSTUMES[k].map((c) => `${c.id}:${SLOTS.filter((s) => c.slots[s]).map((s) => `${s}=${c.slots[s]}`).join(',')}`);
  assert.deepEqual(costumes('mummy'), ['explorer:head=pith_helmet,neck=neckerchief,hand=flashlight', 'bedtime:head=nightcap,neck=scarf,hand=candle', 'magician:head=top_hat,hand=wand,back=cape']);
  assert.deepEqual(costumes('cat'), ['witch:head=hat_witch,neck=bell_collar,hand=broom', 'gentleman:head=top_hat,face=monocle,hand=cane', 'snack:head=bow,neck=bowtie,hand=fish']);
  assert.deepEqual(costumes('skeleton'), ['pirate:head=pirate_hat,face=eyepatch,back=cape', 'good_bones:head=halo,neck=bell_collar,back=angel_wings', 'beach:face=sunglasses,neck=flight_scarf,hand=ice_cream']);
  assert.deepEqual(costumes('zombie'), ['chef:head=chef_hat,neck=neckerchief,hand=spatula', 'lab:face=goggles,neck=scarf,hand=flashlight', 'party:head=party_hat,face=sunglasses,hand=balloon']);
  assert.deepEqual([...GLB_ITEMS], ['hat_witch'], 'the cat reuses the one GLB item');
  KINDS.forEach((k, i) => {
    const bare = { ...DEFAULT, kind: i };
    assert.ok(isValidRecipe(bare));
    assert.deepEqual(decode(encode(bare)), bare, `${k} bare round trip`);
    for (const c of COSTUMES[k]) {
      const r = applyCostume(bare, c.id);
      assert.deepEqual(decode(encode(r)), r, `${k} ${c.id} round trip`);
      assert.equal(costumeOf(r), c.id);
      assert.equal(wornItems(r).length, 3, `${k} ${c.id} wears three items`);
    }
    for (const s of SLOTS) {
      assert.ok(WARDROBE[k][s].length <= size(s), `${k}.${s} fits its field`);
      WARDROBE[k][s].forEach((id, j) => assert.equal(itemIndex(i, s, id), j));
    }
  });
  fc.assert(fc.property(recipeArb, (r) => { assert.deepEqual(decode(encode(r)), r); }), { numRuns: 500 }); // recipeArb draws all seven kinds
});

test('property 12: traits reaches every one of the seven kinds (the exact shares are checked in the rarity test)', () => {
  const seen = new Set(), n = 3000;
  for (let s = 0; s < n; s++) seen.add(traits(s).kind);
  assert.equal(seen.size, KINDS.length, 'all seven kinds appear within 3000 serials');
  assert.ok(traits(0).kind >= 0 && traits(0).kind < KINDS.length);
});

test('property 13: every kind has its copy in zh and en (names, tempers, name lists, dissect lines), and the picker lines carry {kind}', () => {
  const NAMES = { mummy: ['木乃伊', 'Mummy'], cat: ['黑貓', 'Black Cat'], skeleton: ['骷髏', 'Skeleton'], zombie: ['殭屍', 'Zombie'] };
  for (const [k, [zh, en]] of Object.entries(NAMES)) { assert.equal(STR.zh[`build.kind.${k}`], zh); assert.equal(STR.en[`build.kind.${k}`], en); }
  for (const lang of ['zh', 'en']) {
    for (const k of KINDS) {
      for (const key of [`build.kind.${k}`, `land.sp.${k}`, `dx.spec.head.${k}`, `dx.spec.body.${k}`, `dx.spec.arms.${k}`]) {
        assert.ok(typeof STR[lang][key] === 'string' && STR[lang][key].trim(), `${lang} ${key}`);
      }
      for (const part of ['pre', 'suf']) {
        const list = STR[lang][`name.${part}.${k}`].split('|');
        assert.equal(list.length, 6, `${lang} name.${part}.${k} has six entries`);
        assert.ok(list.every((w) => w.trim()), `${lang} name.${part}.${k} has an empty entry`);
      }
    }
    for (const key of ['pick.tonight', 'pick.loading', 'pick.err']) assert.ok(STR[lang][key], `${lang} ${key}`);
    assert.ok(STR[lang]['pick.loading'].includes('{kind}') && STR[lang]['pick.err'].includes('{kind}'));
    for (const key of Object.keys(STR[lang]).filter((k) => /^(build\.kind|land\.sp|land\.1|dx\.spec|name\.|pick\.|costume\.|item\.)/.test(k))) {
      assert.ok(!/[!\uFF01]/.test(STR[lang][key]), `${lang} ${key} has an exclamation mark`);
    }
  }
  assert.equal(STR.zh['pick.tonight'], '今晚');
  assert.equal(STR.en['pick.tonight'], 'Tonight');
  for (const lang of ['zh', 'en']) assert.ok(!/(三個|三隻|[Tt]hree whole)/.test(STR[lang]['pick.sub'] + STR[lang]['land.1.b']), `${lang}: the copy no longer says three`);
});

test('property 14: the weekday map is a bijection between 0..6 and KINDS, Monday is the pumpkin and Sunday the zombie (R22.1)', () => {
  const days = [0, 1, 2, 3, 4, 5, 6];
  assert.deepEqual(days.map(kindOfWeekday).sort(), [0, 1, 2, 3, 4, 5, 6], 'seven weekdays reach seven different kinds');
  for (const d of days) assert.equal(weekdayOfKind(kindOfWeekday(d)), d);
  KINDS.forEach((k, i) => { assert.equal(kindOfWeekday(weekdayOfKind(i)), i); assert.equal(weekdayOfKind(k), weekdayOfKind(i), 'by name or by index'); });
  assert.equal(KINDS[kindOfWeekday(1)], 'pumpkin'); // Monday
  assert.equal(KINDS[kindOfWeekday(2)], 'ghost');
  assert.equal(KINDS[kindOfWeekday(3)], 'bat');
  assert.equal(KINDS[kindOfWeekday(4)], 'mummy');
  assert.equal(KINDS[kindOfWeekday(5)], 'cat');
  assert.equal(KINDS[kindOfWeekday(6)], 'skeleton');
  assert.equal(KINDS[kindOfWeekday(0)], 'zombie'); // Sunday
  fc.assert(fc.property(fc.integer({ min: -1000, max: 1000 }), (d) => {
    const k = kindOfWeekday(d);
    assert.ok(k >= 0 && k < KINDS.length);
    assert.equal(k, kindOfWeekday(d + 7), 'a week later is the same kind');
  }));
  assert.equal(kindOfWeekday(1.5), -1);
  assert.equal(kindOfWeekday('x'), -1);
  assert.equal(weekdayOfKind('nope'), -1);
  assert.equal(weekdayOfKind(7), -1);
  assert.equal(KINDS[tonightKind(new Date(2026, 11, 1))], 'ghost', '1 December 2026 is a Tuesday (local time)');
  assert.equal(KINDS[tonightKind(new Date(2026, 11, 6))], 'zombie', 'a Sunday');
  assert.equal(tonightKind(new Date(NaN)), DEFAULT.kind);
  assert.equal(tonightKind('today'), DEFAULT.kind);
});

// ---------- the bot wall (R23, design 23.9 properties 15 to 18) ----------
test('property 15: wallSerials returns 35 distinct valid serials, five per kind in KINDS order, none of them 0', () => {
  const w = wallSerials();
  assert.equal(WALL_PER_KIND, 5);
  assert.equal(w.length, KINDS.length * WALL_PER_KIND);
  assert.equal(new Set(w).size, w.length, 'distinct');
  for (const s of w) assert.ok(Number.isInteger(s) && s >= 1 && s <= SERIAL_MAX, `serial ${s}`);
  KINDS.forEach((k, i) => {
    for (const s of w.slice(i * WALL_PER_KIND, (i + 1) * WALL_PER_KIND)) assert.equal(traits(s).kind, i, `serial ${s} belongs to ${k}`);
  });
});

test('property 16: every column has a rare tile and the wall has at least three legendary tiles', () => {
  const w = wallSerials();
  assert.equal(WALL_MIN_LEGENDARY, 3);
  KINDS.forEach((k, i) => {
    const col = w.slice(i * WALL_PER_KIND, (i + 1) * WALL_PER_KIND);
    assert.ok(col.some((s) => tierOf(traits(s), s) === 'rare'), `${k} column has a rare tile`);
  });
  assert.ok(w.filter((s) => tierOf(traits(s), s) === 'legendary').length >= WALL_MIN_LEGENDARY);
});

test('property 17: wallSerials is deterministic, each column ascends, and the caller cannot change the cached result', () => {
  const a = wallSerials(), b = wallSerials();
  assert.deepEqual(a, b);
  KINDS.forEach((k, i) => {
    const col = a.slice(i * WALL_PER_KIND, (i + 1) * WALL_PER_KIND);
    assert.deepEqual(col, [...col].sort((x, y) => x - y), `${k} column ascends`);
    assert.ok(new Set(col).size === col.length);
  });
  assert.ok(!a.includes(0), 'serial 0 is never on the wall');
  const c = wallSerials();
  c[0] = -1; c.length = 3;
  assert.deepEqual(wallSerials(), a, 'a copy is returned');
});

// Tile and picker images are made by tools/wall/render.html (task 1j-15). The check starts once the folders exist.
const wallDir = new URL('../public/img/wall/', import.meta.url), kindDir = new URL('../public/img/kind/', import.meta.url);
test('property 17b: every wall serial has its tile image once public/img/wall exists', { skip: !existsSync(wallDir) && 'public/img/wall does not exist yet (task 1j-15)' }, () => {
  const missing = wallSerials().filter((s) => !existsSync(new URL(`${s}.webp`, wallDir)));
  assert.deepEqual(missing, [], 'the wall changed since the tiles were rendered: run tools/wall/render.html again');
});
test('property 17c: every kind has its picker image once public/img/kind exists', { skip: !existsSync(kindDir) && 'public/img/kind does not exist yet (task 1j-15)' }, () => {
  assert.deepEqual(KINDS.filter((k) => !existsSync(new URL(`${k}.webp`, kindDir))), []);
});

test('property 18: wall.* copy exists in zh and en with the same keys, weekday names for both pickers and the wall, and no exclamation marks', () => {
  const keys = (lang) => Object.keys(STR[lang]).filter((k) => k.startsWith('wall.')).sort();
  assert.deepEqual(keys('zh'), keys('en'));
  const need = ['wall.c', 'wall.t', 'wall.b', 'wall.tonight', 'wall.shuffle', 'wall.shuffle.aria', 'wall.open', 'wall.col', 'wall.mix', 'wall.bare'];
  for (let i = 0; i < 7; i++) need.push(`wall.day.${i}`, `wall.dayl.${i}`);
  assert.deepEqual(need.filter((k) => !keys('en').includes(k)), [], 'missing wall keys');
  assert.equal(keys('en').length, need.length, 'no stray wall keys');
  for (const lang of ['zh', 'en']) {
    for (const k of keys(lang)) assert.ok(STR[lang][k].trim() && !/[!\uFF01]/.test(STR[lang][k]), `${lang} ${k}`);
    for (const p of ['{name}', '{costume}', '{serial}', '{tier}']) assert.ok(STR[lang]['wall.open'].includes(p), `${lang} wall.open has ${p}`);
    assert.ok(STR[lang]['wall.col'].includes('{day}') && STR[lang]['wall.col'].includes('{kind}'));
    assert.ok(STR[lang]['wall.t'].includes('<br>'), `${lang} wall.t breaks the line`);
  }
  assert.equal(STR.en['wall.day.0'], 'Mon');
  assert.equal(STR.en['wall.day.6'], 'Sun');
  assert.equal(STR.en['wall.tonight'], STR.en['pick.tonight']);
  assert.equal(STR.zh['wall.tonight'], STR.zh['pick.tonight']);
});

// ---------- owner review fixes (R24, design 24) ----------
test('property 19: every kind has a cute name in zh and en (two characters / one or two syllables, unique, not a name-list word)', () => {
  for (const lang of ['zh', 'en']) {
    const seen = new Set();
    const listed = new Set(Object.keys(STR[lang]).filter((k) => /^name\.(pre|suf)\./.test(k)).flatMap((k) => STR[lang][k].split('|')));
    for (const k of KINDS) {
      const nick = STR[lang][`kind.nick.${k}`];
      assert.ok(typeof nick === 'string' && nick.trim(), `${lang} kind.nick.${k}`);
      assert.ok(!seen.has(nick), `${lang} nickname ${nick} repeats`);
      seen.add(nick);
      assert.ok(!listed.has(nick), `${lang} nickname ${nick} is also a word in the name lists`);
      assert.ok(!/[!\uFF01]/.test(nick));
      if (lang === 'zh') assert.equal([...nick].length, 2, `zh nickname ${nick} is two characters`);
      else assert.ok(/^[A-Z][a-z]{2,8}$/.test(nick), `en nickname ${nick} is one short word`);
      assert.notEqual(nick, STR[lang][`build.kind.${k}`], `${k}: the nickname is not the kind name`);
    }
    assert.equal(seen.size, KINDS.length);
  }
  const keys = (lang) => Object.keys(STR[lang]).filter((k) => k.startsWith('kind.nick.')).sort();
  assert.deepEqual(keys('zh'), keys('en'));
  assert.equal(keys('en').length, KINDS.length, 'no stray nickname keys');
});

test('property 20: the landing, hero and wall copy has no exclamation marks, em-dashes or the banned machine-written turns (R24.2)', () => {
  const BANNED = { zh: [/不僅/, /同一隻/, /讓它成為/, /不是[^，。]*而是/], en: [/(^|[.!?]\s)Same /, /\bnot just\b/i, /\bnot only\b/i] };
  for (const lang of ['zh', 'en']) {
    for (const k of Object.keys(STR[lang]).filter((k) => /^(land|hero|wall)\./.test(k))) {
      const s = STR[lang][k];
      assert.ok(!/[!\uFF01\u2014]/.test(s), `${lang} ${k} has an exclamation mark or an em-dash: ${s}`);
      for (const re of BANNED[lang]) assert.ok(!re.test(s), `${lang} ${k} matches ${re}: ${s}`);
    }
  }
  // the hero block is short enough to set calmly (R24.3): the lede fits in about three lines of 34 characters
  assert.ok(STR.en['land.sub'].length <= 110, `en lede is ${STR.en['land.sub'].length} characters`);
  assert.ok([...STR.zh['land.sub']].length <= 45, 'zh lede is short');
  for (const lang of ['zh', 'en']) assert.ok(STR[lang]['land.h1'].split('<br>').length <= 3, `${lang} headline has at most three lines`);
});

// ---------- Halloween week, finishes, eyes, lab night (R25, design 25) ----------
test('R25.3.7: the wall shows a mix of finishes in every column (jelly, and one of vinyl, glow or ghost)', () => {
  const w = wallSerials();
  KINDS.forEach((k, i) => {
    const fin = w.slice(i * WALL_PER_KIND, (i + 1) * WALL_PER_KIND).map((s) => traits(s).finish);
    assert.ok(fin.includes(0), `${k} column has a jelly tile (${fin})`);
    assert.ok(fin.some((f) => f === 1 || f === 2 || f === 5), `${k} column has a vinyl, glow or ghost tile (${fin})`);
  });
  assert.ok(new Set(w.map((s) => traits(s).finish)).size >= 4, 'at least four different finishes on the wall');
});

test('R25.5: the sleepy emotion never shows two Zzz at once', () => {
  for (const reduced of [false, true]) {
    const emo = emotion.createEmotion();
    emo.setEmotion('sleepy', 0);
    const zzz = emotion.ICONS.indexOf('zzz');
    let most = 0, seen = 0;
    for (let i = 0; i < 400; i++) { // 20 s at 20 fps, longer than the 8 s hold
      emo.tick(0.05, undefined, reduced);
      const live = [...emo.fx.kind].filter((k) => k === zzz).length;
      most = Math.max(most, live);
      if (live) seen++;
    }
    assert.equal(most, 1, `reduced=${reduced}: at most one Zzz at a time`);
    assert.ok(seen > 0, 'a Zzz does show');
  }
});

test('R25.1: chapter 01 says Halloween all week, and the finish tab copy exists for all six finishes', () => {
  assert.equal(STR.en['land.1.t'], 'Halloween,<br>all week long.');
  assert.equal(STR.zh['land.1.t'], '萬聖節，<br>狂歡一整週。');
  assert.ok(/different one of the seven/.test(STR.en['land.1.b']) && /每晚/.test(STR.zh['land.1.b']));
  for (const lang of ['zh', 'en']) for (let f = 0; f < FINISHES.length; f++) assert.ok(STR[lang][`fin.${f}`], `${lang} fin.${f}`);
  assert.equal(STR.zh['fin.5'], '幽靈');
  assert.equal(STR.en['fin.5'], 'Ghost');
  assert.equal(STR.en['fin.locked'], undefined, 'the summon-only lock copy is gone');
});

test('R26.1: the header label exists in zh and en and is short', () => {
  assert.equal(typeof STR.zh['land.ctaTop'], 'string');
  assert.equal(typeof STR.en['land.ctaTop'], 'string');
  assert.ok(STR.en['land.ctaTop'].length > 0 && STR.en['land.ctaTop'].length <= 8, `en label "${STR.en['land.ctaTop']}" is at most 8 characters`);
  assert.ok([...STR.zh['land.ctaTop']].length > 0 && [...STR.zh['land.ctaTop']].length <= 4, `zh label "${STR.zh['land.ctaTop']}" is at most 4 characters`);
  assert.notEqual(STR.en['land.ctaTop'], STR.en['land.cta'], 'the hero button keeps its own, longer label');
});

test('R27.1: eyeLevelGain is 1 and 1 at the normal level, rises strictly with the level, and falls back to normal', () => {
  const g = [0, 1, 2].map((l) => bots.eyeLevelGain(l));
  assert.deepEqual(g[1], { albedo: 1, emission: 1 }, 'level 1 is exactly the look the owner approved');
  assert.ok(g[0].albedo > 0 && g[0].emission > 0);
  assert.ok(g[0].albedo < g[1].albedo && g[1].albedo < g[2].albedo, 'albedo rises with the level');
  assert.ok(g[0].emission < g[1].emission && g[1].emission < g[2].emission, 'emission rises with the level');
  // the shader applies the same factors to every finish (one program), so the property holds for all six
  for (const f of FINISHES.keys()) assert.ok(isValidRecipe({ ...DEFAULT, finish: f }));
  for (const bad of [-1, 3, 99, NaN, undefined]) assert.deepEqual(bots.eyeLevelGain(bad), { albedo: 1, emission: 1 }, `level ${bad} is treated as normal`);
  fc.assert(fc.property(fc.integer({ min: 0, max: EYE_COLORS.length * 3 - 1 }), (e) => {
    const lv = eyeLevelOf(e), next = (lv + 1) % 3;
    if (lv < 2) assert.ok(bots.eyeLevelGain(next).albedo > bots.eyeLevelGain(lv).albedo);
  }));
});

test('R27.2: the embed copy button and its hint have copy in zh and en', () => {
  for (const lang of ['zh', 'en']) {
    for (const k of ['claim.copy', 'claim.embedCopyAria', 'claim.embedHint', 'claim.copied', 'claim.copyfail']) {
      assert.ok(typeof STR[lang][k] === 'string' && STR[lang][k].trim(), `${lang} ${k}`);
    }
    assert.ok(!/[!\uFF01]/.test(STR[lang]['claim.embedHint']), `${lang} claim.embedHint has an exclamation mark`);
  }
  assert.equal(STR.zh['claim.copy'], '複製');
  assert.equal(STR.en['claim.copy'], 'Copy');
  assert.ok(/HTML/.test(STR.zh['claim.embedHint']) && /HTML/.test(STR.en['claim.embedHint']), 'the hint says where the snippet goes');
  assert.ok(STR.en['claim.copy'].length <= 8 && [...STR.zh['claim.copy']].length <= 4, 'the label fits the button');
});

// ---------- R28: desktop pet canvas mask, one claim action ----------
test('R28.1: deskMask keeps RGB under alpha, empties the faint haze and the canvas edge, and leaves an opaque pixel inside alone', () => {
  const chan = fc.double({ min: 0, max: 2, noNaN: true });
  const px = fc.record({ r: chan, g: chan, b: chan, a: fc.double({ min: 0, max: 1, noNaN: true }) });
  const zero = { r: 0, g: 0, b: 0, a: 0 };
  fc.assert(fc.property(px, fc.double({ min: -5, max: 400, noNaN: true }), (p, edge) => {
    const o = companion.deskMask(p, edge);
    const m = Math.max(p.a, p.r, p.g, p.b);
    for (const k of ['r', 'g', 'b']) assert.ok(o[k] >= 0 && o[k] <= o.a + 1e-12, `${k} stays under alpha`);
    assert.ok(o.a >= 0 && o.a <= m + 1e-12, 'the mask never adds light');
    if (m <= companion.DESK_CUT) assert.deepEqual(o, zero, 'under the cut-off the pixel is exactly transparent');
    if (edge <= 0) assert.deepEqual(o, zero, 'the canvas edge is exactly transparent');
  }));
  fc.assert(fc.property(px, fc.double({ min: 0, max: 100, noNaN: true }), fc.double({ min: 0, max: 100, noNaN: true }), (p, e1, e2) => {
    const [lo, hi] = e1 <= e2 ? [e1, e2] : [e2, e1];
    assert.ok(companion.deskMask(p, lo).a <= companion.deskMask(p, hi).a + 1e-12, 'a pixel is never fainter nearer the middle');
  }));
  assert.deepEqual(companion.deskMask({ r: 0.4, g: 0.3, b: 0.2, a: 1 }, 100), { r: 0.4, g: 0.3, b: 0.2, a: 1 }, 'an opaque pixel inside the canvas is unchanged');
  const haze = companion.deskMask({ r: 0.5, g: 0.1, b: 0.1, a: 0.2 }, 100);
  assert.equal(haze.a, 0.5, 'alpha rises to the brightest channel (premultiplied output)');
  assert.deepEqual(companion.deskMask({ r: 0.01, g: 0.01, b: 0.01, a: 0.01 }, 100), zero, 'the bloom tail of a pale box is removed');
  assert.ok(companion.DESK_FEATHER_PX > 0 && companion.DESK_CUT > 0 && companion.DESK_CUT < 0.1);
});

test('R28.3: the claim screen copy exists in zh and en, the Mac hint no longer points to a README, and the download link is a release page (R29)', () => {
  for (const lang of ['zh', 'en']) {
    for (const k of ['desk.open', 'desk.open.aria', 'desk.hint', 'desk.get', 'desk.miss', 'claim.more', 'companion.btn']) {
      assert.ok(typeof STR[lang][k] === 'string' && STR[lang][k].trim(), `${lang} ${k}`);
    }
    assert.ok(!/readme/i.test(STR[lang]['desk.hint']), `${lang} desk.hint does not mention the README`);
    for (const k of ['desk.hint', 'desk.get', 'desk.miss', 'claim.more']) assert.ok(!/[!\uFF01]/.test(STR[lang][k]), `${lang} ${k} has an exclamation mark`);
  }
  assert.equal(STR.zh['desk.hint'], '需要免費的 Bot-o-Lantern Mac App。');
  assert.equal(STR.en['desk.hint'], 'Needs the free Bot-o-Lantern Mac app.');
  assert.equal(STR.zh['desk.miss'], '沒有反應？先安裝 Mac App。');
  assert.equal(STR.en['desk.miss'], 'Nothing happened? Install the Mac app first.');
  assert.equal(STR.zh['claim.more'], '更多帶走方式');
  assert.equal(STR.en['claim.more'], 'More ways to take it');
  assert.match(companion.MAC_APP_URL, /^https:\/\/github\.com\/.+\/releases\/latest$/, 'R29: the download link is the latest GitHub release page');
});

// ---------- R28.8 to R28.10: desktop pet bloom knee, embed frame margin, claim sheet fit (round R28b) ----------
test('R28.8: deskKnee is exactly 0 under the knee, never adds light, is the identity from the top of the knee, and never gets fainter as the bloom grows', () => {
  const [lo, hi] = companion.DESK_KNEE;
  assert.ok(lo > 0 && hi > lo && hi < 1, 'a soft knee: 0 < lo < hi < 1');
  const chan = fc.double({ min: 0, max: 3, noNaN: true });
  fc.assert(fc.property(fc.record({ r: chan, g: chan, b: chan }), (p) => {
    const o = companion.deskKnee(p);
    const m = Math.max(p.r, p.g, p.b);
    for (const k of ['r', 'g', 'b']) assert.ok(o[k] >= 0 && o[k] <= p[k] + 1e-12, `${k} never exceeds the input`);
    if (m <= lo) assert.deepEqual(o, { r: 0, g: 0, b: 0 }, 'under the knee the bloom is exactly 0');
    if (m >= hi) assert.deepEqual(o, p, 'from the top of the knee the bloom is unchanged');
  }));
  fc.assert(fc.property(fc.record({ r: chan, g: chan, b: chan }), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), (p, s1, s2) => {
    const [a, b] = s1 <= s2 ? [s1, s2] : [s2, s1];
    const scale = (s) => ({ r: p.r * s, g: p.g * s, b: p.b * s });
    const oa = companion.deskKnee(scale(a)), ob = companion.deskKnee(scale(b));
    for (const k of ['r', 'g', 'b']) assert.ok(oa[k] <= ob[k] + 1e-12, `${k}: a brighter bloom is never fainter after the knee`);
  }));
  // no step: a tiny change of the input moves the output by about as much (the knee is continuous)
  fc.assert(fc.property(fc.double({ min: 0, max: 0.4, noNaN: true }), (m) => {
    const a = companion.deskKnee({ r: m, g: 0, b: 0 }).r, b = companion.deskKnee({ r: m + 1e-6, g: 0, b: 0 }).r;
    assert.ok(Math.abs(b - a) < 1e-5, 'no step anywhere along the knee');
  }));
});

test('R28.8: the desk bloom is set up in workshop.js with uniform and property writes only (radius 0, two coarse levels off, knee in the mix pass)', () => {
  const src = readFileSync(new URL('../public/workshop.js', import.meta.url), 'utf8');
  assert.ok(/bloomPass\.radius = 0;/.test(src), 'radius 0 in desk mode');
  assert.ok(/arr\[3\]\?\.set\(0, 0, 0\); arr\[4\]\?\.set\(0, 0, 0\)/.test(src), 'the two coarsest levels get a black tint');
  assert.ok(/uDesk: \{ value: opts\.desk \? 1 : 0 \}/.test(src), 'one program serves both: the knee is switched by a uniform');
  assert.ok(/g \*= mix\(1\.0, smoothstep\(uKnee\.x, uKnee\.y, max\(g\.r, max\(g\.g, g\.b\)\)\), uDesk\)/.test(src), 'the knee runs on the linear bloom before OutputPass');
  assert.ok(/w \/ pr/.test(src) && /h \/ pr/.test(src), 'the desk bloom is sized in CSS pixels, so the halo does not depend on the device pixel ratio');
  const after = src.slice(src.indexOf('composer.addPass(mixPass)'));
  assert.ok(after.indexOf('new OutputPass()') >= 0 && after.indexOf('new OutputPass()') < after.indexOf('deskPass = new ShaderPass'), 'the knee (mixPass) comes before OutputPass, the canvas mask after it');
});

test('R28.9: fitFrame keeps the whole box inside the frame with the margin on every side, at random sizes, aspects and angles', () => {
  const proj = (min, max, { dist, ty }, { tanH, aspect, el, az }) => { // an independent camera: position, look-at, right/up from cross products
    const T = [0, ty, 0], C = [T[0] + dist * Math.sin(az) * Math.cos(el), T[1] + dist * Math.sin(el), T[2] + dist * Math.cos(az) * Math.cos(el)];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
    const f = norm(sub(T, C)), right = norm(cross(f, [0, 1, 0])), up = cross(right, f);
    let worst = 0, minDepth = Infinity;
    for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
      const v = sub([x, y, z], C), depth = dot(v, f);
      minDepth = Math.min(minDepth, depth);
      worst = Math.max(worst, Math.abs(dot(v, right) / (depth * tanH * aspect)), Math.abs(dot(v, up) / (depth * tanH)));
    }
    return { worst, minDepth };
  };
  const size = fc.double({ min: 0.1, max: 2.5, noNaN: true });
  const boxArb = fc.record({ x0: fc.double({ min: -1.2, max: 0.1, noNaN: true }), w: size, y0: fc.double({ min: -0.2, max: 0.1, noNaN: true }), h: size, z0: fc.double({ min: -0.8, max: 0.1, noNaN: true }), d: fc.double({ min: 0.05, max: 1.2, noNaN: true }) });
  const camArb = fc.record({ tanH: fc.double({ min: 0.15, max: 0.6, noNaN: true }), aspect: fc.double({ min: 0.35, max: 3, noNaN: true }), el: fc.double({ min: -0.1, max: 0.6, noNaN: true }), az: fc.double({ min: -0.6, max: 0.6, noNaN: true }) });
  fc.assert(fc.property(boxArb, camArb, fc.double({ min: 0.02, max: 0.15, noNaN: true }), (b, cam, margin) => {
    const min = [b.x0, b.y0, b.z0], max = [b.x0 + b.w, b.y0 + b.h, b.z0 + b.d];
    const fit = companion.fitFrame(min, max, { ...cam, margin });
    const { worst, minDepth } = proj(min, max, fit, cam);
    assert.ok(minDepth > 0, 'the whole box is in front of the camera');
    assert.ok(worst <= 1 - 2 * margin + 1e-9, `a box corner is closer to the frame edge than the margin (${worst} > ${1 - 2 * margin})`);
  }), { numRuns: 400 });
  // the four embed sizes, a tall bot with a staff and a hat (box about 0.9 wide, 1.9 high, 0.5 deep): at least 6% of the frame on every side
  for (const [w, h] of [[320, 400], [300, 300], [400, 320], [1280, 800]]) {
    const aspect = w / h, tanH = Math.tan(((aspect < 0.9 ? 34 : 28) * Math.PI) / 360);
    const min = [-0.45, -0.1, -0.25], max = [0.45, 1.8, 0.25];
    const cam = { tanH, aspect, el: 0.12, az: 0 };
    const { worst } = proj(min, max, companion.fitFrame(min, max, cam), cam);
    assert.ok((1 - worst) / 2 >= 0.06, `${w}x${h}: margin ${(1 - worst) / 2} is under 6% of the frame`);
  }
  assert.equal(companion.EMBED_MARGIN, 0.07, 'the embed asks for 7%, so the 6% floor has room for a little idle motion');
});

test('R28.9 and R28.10: the embed and the claim sheet use the fit, the page tells the engine where the top bar ends, and the engine keeps the old fit elsewhere', () => {
  const ws = readFileSync(new URL('../public/workshop.js', import.meta.url), 'utf8');
  const bj = readFileSync(new URL('../public/build.js', import.meta.url), 'utf8');
  assert.ok(/const embBox = embed \? fit\.box \|\| \(R && R\.bareBox\) : null;/.test(ws) && /if \(embBox\) \{/.test(ws), 'the embed frames the worn box (or the bare box when there is none)');
  assert.ok(/const claimM = !embed && stepGoal === 1 && insetBottom > 0 && topClaim > 0 && fit\.box;/.test(ws), 'the claim fit is only for the narrow sheet (bottom inset, set top inset, claim open)');
  assert.ok(/setTopInset\(px\)/.test(ws), 'the engine has setTopInset');
  assert.ok(/ws\.setTopInset\(bar \? Math\.ceil\(bar\.getBoundingClientRect\(\)\.bottom\) \+ 6 : 0\)/.test(bj), 'build.js passes the real bottom of the top bar on a narrow screen');
  assert.ok((bj.match(/ws\.setTopInset\(0\)/g) || []).length >= 2, 'the top inset is 0 on the wide claim card and when the claim is closed');
  assert.ok(/Math\.max\(0\.3, sz\.y\), hw: Math\.max\(0\.3, Math\.abs\(u\.min\.x\), Math\.abs\(u\.max\.x\)\), box: ub/.test(ws), 'cy, hh and hw of the shared fit are unchanged');
});

// ---------- R28.13: the embed's default recipe (nothing worn) gets a frame box (round R28c, B3) ----------
test('R28.13: a kind that is shown always has a fit box (the bare box at first), so the embed with no worn item uses the new framing', () => {
  const ws = readFileSync(new URL('../public/workshop.js', import.meta.url), 'utf8');
  const sw = ws.slice(ws.indexOf('function switchRig('), ws.indexOf('function setRecipe('));
  assert.ok(/fit\.box = R\.bareBox \? R\.bareBox\.clone\(\) : null;/.test(sw), 'switchRig sets the bare box instead of clearing it');
  assert.ok(!/fit\.box = null;/.test(sw), 'switchRig no longer leaves the box empty');
  const pc = ws.slice(ws.indexOf('function placeCamera('), ws.indexOf('// ---------- scroll director'));
  assert.ok(/const embBox = embed \? fit\.box \|\| \(R && R\.bareBox\) : null;/.test(pc), 'the embed branch falls back to the bare box when fit.box is empty');
  assert.ok(/if \(embBox\) \{/.test(pc) && /const b = embBox, f = fitFrame\(/.test(pc), 'the embed branch frames that box with fitFrame');
  assert.ok(/const claimM = !embed && /.test(pc), 'the claim fit stays off the embed page');
  // createWorkshop applies the default recipe at the end of its load, so even an embed with no code goes through switchRig and wornFit
  const init = ws.slice(ws.indexOf('switchRig(rigs[0].idx, false);'));
  assert.ok(/setRecipe\(\{ \.\.\.DEFAULT, kind: rigs\[0\]\.idx \}/.test(init), 'the default recipe is applied at load');
  assert.ok(/fitBox: fit\.box/.test(ws), 'debugInfo shows the box, so a real-GPU check can read it');
});

// ---------- R29: where visitors get the Mac app (GitHub Releases) ----------
test('R29: the download link opens in a new tab with rel noopener, build.sh --zip writes the release zip, the README has the install steps', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const html = read('../public/build.html');
  for (const id of ['macGet', 'macMissGet']) {
    const a = html.match(new RegExp(`<a id="${id}"[^>]*>`));
    assert.ok(a, `${id} exists`);
    assert.ok(/target="_blank"/.test(a[0]) && /rel="noopener"/.test(a[0]), `${id} opens in a new tab with rel="noopener"`);
  }
  assert.ok(/a\.hidden = !MAC_APP_URL; if \(MAC_APP_URL\) a\.href = MAC_APP_URL;/.test(read('../public/build.js')), 'the links show only when the constant is set');
  const sh = read('../desktop/mac/build.sh');
  assert.ok(/--zip\) MAKEZIP=1/.test(sh), 'build.sh knows --zip');
  assert.ok(/ditto -c -k --keepParent "\$APP" "\$ZIP"/.test(sh), 'the zip is made with ditto, keeping the bundle and its signature');
  assert.ok(/ZIP="\$OUT\/\$NAME-mac\.zip"/.test(sh) && /rm -f "\$ZIP"/.test(sh), 'the zip is build/Bot-o-Lantern-mac.zip and replaces an old one');
  const md = read('../desktop/mac/README.md');
  assert.ok(md.indexOf('## Install (download)') > 0 && md.indexOf('## Install (download)') < md.indexOf('## Build and run'), 'the install section comes before the build section');
  for (const s of ['Bot-o-Lantern-mac.zip', 'Open Anyway', 'xattr -dr com.apple.quarantine /Applications/Bot-o-Lantern.app', './build.sh --zip', companion.MAC_APP_URL]) assert.ok(md.includes(s), `README mentions ${s}`);
  assert.ok(!/never been built|has not been built|not been built or run/i.test(md), 'the README no longer says the app was never built');
});

// ---------- R30: English first (Mac app and website) ----------
test('R30: the Mac app is English unless the user picked Chinese, and the 🎃 menu has a Language submenu', () => {
  const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
  const st = read('../desktop/mac/Sources/Settings.swift');
  assert.ok(!/preferredLanguages/.test(st), 'L10n no longer reads the system language');
  assert.ok(!/static let isChinese/.test(st), 'isChinese is no longer fixed at launch');
  assert.ok(/static var lang: String \{ Settings\.lang \}/.test(st), 'L10n.lang reads the saved choice');
  assert.ok(/static func normalizedLang\(_ s: String\?\) -> String \{ s == "zh" \? "zh" : "en" \}/.test(st), 'only "zh" reads as Chinese, anything else is "en"');
  assert.ok(/static let lang = "lang"/.test(st) && /Key\.lang/.test(st), 'the choice is saved under a UserDefaults key');
  assert.ok(/"language": "Language"/.test(st) && /"language": "語言"/.test(st), 'the submenu title follows the language');
  const sm = read('../desktop/mac/Sources/StatusMenu.swift');
  assert.ok(/\("en", "English"\), \("zh", "中文"\)/.test(sm), 'two items, each labelled in its own language');
  assert.ok(/func menuSetLanguage\(_ lang: String\)/.test(sm) && /var appLanguage: String/.test(sm), 'the menu talks to the app through the protocol');
  assert.ok(sm.indexOf('menu.addItem(sizeItem)') < sm.indexOf('menu.addItem(languageItem)') && sm.indexOf('menu.addItem(languageItem)') < sm.indexOf('menu.addItem(loginItem)'), 'Language sits next to Size');
  const refresh = sm.slice(sm.indexOf('func refresh()'), sm.indexOf('@objc private func toggleVisibility'));
  for (const s of ['quitItem.title', 'changeItem.title', 'sizeItem.title', 'languageItem.title', 'mi.state = (code == a.appLanguage)']) assert.ok(refresh.includes(s), `refresh() updates ${s}`);
  const ad = read('../desktop/mac/Sources/AppDelegate.swift');
  const set = ad.slice(ad.indexOf('func menuSetLanguage('), ad.indexOf('func menuToggleLaunchAtLogin'));
  assert.ok(/Settings\.lang = next/.test(set) && /reloadPage\(\)/.test(set) && /statusMenu\?\.refresh\(\)/.test(set), 'picking saves, reloads the page and retitles the menu');
});

test('R30: the language switch reads EN / 中 on every page that has one, the pages start with lang="en", the meta descriptions are English only, and index and build have og tags', () => {
  const dir = new URL('../public/', import.meta.url);
  const pages = readdirSync(dir).filter((f) => f.endsWith('.html'));
  const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
  let withSwitch = 0;
  for (const f of pages) {
    const html = readFileSync(new URL(f, dir), 'utf8');
    const sw = html.match(/<div class="lang"[^>]*>(.*?)<\/div>/);
    if (sw) {
      withSwitch++;
      assert.ok(sw[1].indexOf('data-lang="en"') >= 0 && sw[1].indexOf('data-lang="en"') < sw[1].indexOf('data-lang="zh"'), `${f}: EN comes before 中`);
      assert.ok(sw[1].includes('<span>/</span>'), `${f}: the separator stays`);
    }
    for (const m of html.matchAll(/<meta[^>]*name="description"[^>]*>/g)) assert.ok(!CJK.test(m[0]), `${f}: the meta description has no Chinese`);
  }
  assert.ok(withSwitch >= 5, 'index, build, verify, bt4 and play have the switch');
  for (const f of ['embed.html', 'verify.html', 'bt4.html', 'play.html']) assert.ok(/^<!doctype html>\s*<html lang="en">/i.test(readFileSync(new URL(f, dir), 'utf8')), `${f} starts as lang="en"`);
  for (const f of ['index.html', 'build.html']) {
    const html = readFileSync(new URL(f, dir), 'utf8');
    const desc = html.match(/<meta name="description"[^>]*content="([^"]*)"/)[1];
    assert.ok(html.includes('<meta property="og:title" content="Bot-o-Lantern">'), `${f}: og:title`);
    assert.ok(html.includes(`<meta property="og:description" content="${desc}">`), `${f}: og:description is the English meta description`);
    assert.ok(html.includes('<meta property="og:type" content="website">'), `${f}: og:type`);
    assert.ok(html.includes('<meta name="twitter:card" content="summary">'), `${f}: twitter:card`);
    assert.ok(!/og:image|twitter:image/.test(html), `${f}: no image tag until there is a deployed absolute URL`);
  }
});
