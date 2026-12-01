// Property tests. Run from tests/: `npm install` once, then `npm test` (= node --test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const { FIELDS, KINDS, SLOTS, WARDROBE, COSTUMES, GLB_ITEMS, SERIAL_MAX, DEFAULT, EYE_COLORS, EYE_LEVELS, MOODS, FINISHES, STAGE, FIRST_LEGENDARY, PICKABLE_FINISHES,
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
  assert.deepEqual(FIELDS.map(([, n, w]) => [n, w]), [[3, 2], [18, 5], [5, 3], [8, 3], [4, 2], [4, 2], [8, 3], [4, 2], [5, 3]]);
  for (const [k, n, w] of FIELDS) assert.ok(n <= 2 ** w, `${k} fits its bit width`);
  const fieldBits = FIELDS.reduce((a, [, , w]) => a + w, 0);
  assert.equal(fieldBits, 25);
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
  // catalogue gives it a single item, so it is listed here too. Hidden slots are exactly ghost face and bat back.
  const oneIsFine = new Set(['pumpkin.face', 'bat.face', 'pumpkin.back', 'ghost.back']);
  const hidden = [];
  for (const k of KINDS) {
    for (const s of SLOTS) {
      const items = WARDROBE[k][s].length - 1;
      if (items === 0) { hidden.push(`${k}.${s}`); continue; }
      assert.ok(items >= (oneIsFine.has(`${k}.${s}`) ? 1 : 2), `${k}.${s} has ${items} item(s)`);
    }
    assert.deepEqual(visibleSlots(k), SLOTS.filter((s) => WARDROBE[k][s].length > 1));
  }
  assert.deepEqual(hidden.sort(), ['bat.back', 'ghost.face']);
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

test('codes from older recipes (versions 1 and 2) are rejected', () => {
  assert.equal(decode('IAAAAA'), null); // first three bits are 001, the head/body/item recipe
  assert.equal(decode('QAAAAA'), null); // first three bits are 010, the palette + accessory recipe
  assert.notEqual(encode(DEFAULT).slice(0, 1), 'Q', 'a v3 code never starts with the v2 header');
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

// Tier targets over serials 0..9999 (design §19.4). legendary = finish 8 % (unchanged). rare = score >= 4, where a costume alone
// scores 3, so a costume is rare only with a glow finish or the brightest eyes. Measured by Claude Code over serials 0..9999:
// common 52.06 %, rare 39.94 %, legendary 8.00 %.
const TARGET = { legendary: 0.08, rare: 0.3994, common: 0.5206 };
const TOL = { legendary: 0.015, rare: 0.02, common: 0.02 };

test('serial to traits: legendary means gold or holo, and the rarity mix stays near its design', () => {
  let legendary = 0, rare = 0, costumes = 0;
  const kinds = [0, 0, 0], finishes = [0, 0, 0, 0, 0];
  for (let s = 0; s <= SERIAL_MAX; s++) {
    const r = traits(s);
    kinds[r.kind]++; finishes[r.finish]++;
    if (costumeOf(r)) costumes++;
    const tier = tierOf(r);
    assert.equal(tier === 'legendary', r.finish >= FIRST_LEGENDARY, `serial ${s}`);
    assert.equal(isLegendary(r), r.finish >= FIRST_LEGENDARY);
    if (tier === 'legendary') legendary++;
    if (tier === 'rare') rare++;
  }
  const n = SERIAL_MAX + 1;
  const share = { legendary: legendary / n, rare: rare / n, common: (n - legendary - rare) / n };
  for (const t of ['legendary', 'rare', 'common']) {
    assert.ok(Math.abs(share[t] - TARGET[t]) <= TOL[t], `${t} share ${share[t].toFixed(4)}, target ${TARGET[t]} +- ${TOL[t]} (all: ${JSON.stringify(share)})`);
  }
  assert.ok(costumes / n > 0.46 && costumes / n < 0.56, `costume share ${costumes / n} (half by design, plus free mixes that happen to match one)`);
  kinds.forEach((c, i) => assert.ok(c / n > 0.28 && c / n < 0.39, `kind ${i} share ${c / n}`));
  assert.ok(finishes[0] / n > 0.44 && finishes[0] / n < 0.56, 'jelly share');
  assert.ok(finishes[3] > 0 && finishes[4] > 0, 'gold and holo both occur');
});

test('traits: the outfit draws are deterministic, every slot is used, and the hidden slots stay empty', () => {
  const seen = Object.fromEntries(KINDS.map((k) => [k, Object.fromEntries(SLOTS.map((s) => [s, new Set()]))]));
  const costumeIds = new Set();
  for (let s = 0; s <= SERIAL_MAX; s++) {
    const r = traits(s);
    for (const w of wornItems(r)) seen[KINDS[r.kind]][w.slot].add(w.id);
    const c = costumeOf(r);
    if (c) costumeIds.add(c);
  }
  for (const k of KINDS) for (const s of SLOTS) {
    assert.deepEqual([...seen[k][s]].sort(), WARDROBE[k][s].filter((id) => id !== 'none').sort(), `every ${k}.${s} item is reachable from a serial`);
  }
  assert.equal(costumeIds.size, 9, 'all nine costumes occur');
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

test('tierOf returns a known tier: gold or holo is legendary, otherwise four points make it rare', () => {
  fc.assert(fc.property(recipeArb, (r) => {
    const tier = tierOf(r);
    assert.ok(['common', 'rare', 'legendary'].includes(tier));
    assert.equal(tier === 'legendary', r.finish >= FIRST_LEGENDARY);
    if (r.finish < FIRST_LEGENDARY) {
      const score = wornItems(r).length + (r.finish === 2 ? 1 : 0) + (eyeLevelOf(r.eye) === 2 ? 1 : 0);
      assert.equal(tier, score >= 4 ? 'rare' : 'common', JSON.stringify(r));
    }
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

test('cycleField never changes the kind and never lands on a legendary finish', () => {
  fc.assert(fc.property(recipeArb, fc.constantFrom(1, -1), (r, dir) => {
    assert.equal(cycleField(r, 'kind', dir).kind, r.kind);
    assert.ok(cycleField(r, 'finish', dir).finish < PICKABLE_FINISHES);
  }));
  assert.deepEqual(cycleField({ ...DEFAULT, finish: 4 }, 'finish', 1).finish, 0);
  assert.deepEqual(cycleField({ ...DEFAULT, finish: 3 }, 'finish', -1).finish, PICKABLE_FINISHES - 1);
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

test('canonical string is versioned bol3 and lists the fields in build-code order', () => {
  assert.equal(canonical(42, DEFAULT), 'bol3|42|0|1|0|0|0|0|0|0|0');
  assert.equal(canonical(7, { kind: 2, eye: 13, finish: 2, head: 1, face: 1, neck: 3, hand: 2, back: 0, mood: 4 }), 'bol3|7|2|13|2|1|1|3|2|0|4');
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
  need.push('fin.locked', 'eye.group.color', 'eye.group.level', 'dx.part.head', 'dx.part.body', 'dx.part.arms', 'dx.part.acc', 'dx.spec.item', 'dx.xray', 'dx.back', 'claim.kind',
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
    const other = COSTUMES[KINDS[(r.kind + 1) % 3]][0].id;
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

test('emotion: idleSleep option moves the sleepy threshold (default 25 s, companion 60 s)', () => {
  const a = emotion.createEmotion(), b = emotion.createEmotion({ idleSleep: 60 });
  a.touch(0); b.touch(0);
  assert.equal(a.idleDue(24.9), false);
  assert.equal(a.idleDue(25), true);
  assert.equal(b.idleDue(59.9), false);
  assert.equal(b.idleDue(60), true);
  assert.equal(emotion.createEmotion({ idleSleep: -1 }).msToSleep(0), emotion.IDLE_SLEEP * 1000); // bad value falls back
});
