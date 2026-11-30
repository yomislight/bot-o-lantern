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

const { FIELDS, KINDS, SERIAL_MAX, DEFAULT, PALETTES, ACCESSORIES, EYE_COLORS, EYE_LEVELS, MOODS, FINISHES, STAGE, FIRST_LEGENDARY, PICKABLE_FINISHES,
  encode, decode, sanitize, isValidRecipe, traits, localName, tierOf, isLegendary, cycleField, surprise, mulberry32, makeEye, eyeColorOf, eyeLevelOf,
  canonical, base32, signCheck, checkFromMac, isCheckCode, sameCheck, resolveBot, recipeForVerify, parseSerial, CHECK_LEN } = bots;

const recipeArb = fc.record(Object.fromEntries(FIELDS.map(([k, n]) => [k, fc.integer({ min: 0, max: n - 1 })])));
const pickableArb = recipeArb.map((r) => ({ ...r, finish: r.finish % PICKABLE_FINISHES }));
const serialArb = fc.integer({ min: 0, max: SERIAL_MAX });
const SECRET = 'test-secret-not-the-real-one';
const size = (field) => FIELDS.find(([k]) => k === field)[1];

test('recipe shape is {kind, palette, eye, finish, accessory, mood}', () => {
  assert.deepEqual(FIELDS.map(([k]) => k), ['kind', 'palette', 'eye', 'finish', 'accessory', 'mood']);
  assert.ok(isValidRecipe(DEFAULT));
  assert.equal(Object.isFrozen(DEFAULT), true);
});

test('option tables match the recipe field sizes', () => {
  assert.equal(KINDS.length, size('kind'));
  assert.equal(STAGE.length, KINDS.length);
  for (const k of KINDS) {
    assert.equal(PALETTES[k].length, size('palette'), `palettes of ${k}`);
    assert.ok(PALETTES[k][0].orig, `${k} palette 0 keeps the original texture`);
    assert.equal(ACCESSORIES[k].length, size('accessory'), `accessories of ${k}`);
    assert.equal(ACCESSORIES[k][0], 'none');
  }
  assert.equal(EYE_COLORS.length * EYE_LEVELS.length, size('eye'));
  assert.equal(FINISHES.length, size('finish'));
  assert.equal(MOODS.length, size('mood'));
  assert.equal(FIRST_LEGENDARY, 3);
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

test('codes from the old head/body/item recipe (version 1) are rejected', () => {
  assert.equal(decode('IAAAAA'), null); // first three bits are 001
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

test('serial to traits: legendary means gold or holo, and the rarity mix stays near its design', () => {
  let legendary = 0, rare = 0;
  const kinds = [0, 0, 0], finishes = [0, 0, 0, 0, 0];
  for (let s = 0; s <= SERIAL_MAX; s++) {
    const r = traits(s);
    kinds[r.kind]++; finishes[r.finish]++;
    const tier = tierOf(r);
    assert.equal(tier === 'legendary', r.finish >= FIRST_LEGENDARY, `serial ${s}`);
    assert.equal(isLegendary(r), r.finish >= FIRST_LEGENDARY);
    if (tier === 'legendary') legendary++;
    if (tier === 'rare') rare++;
  }
  const n = SERIAL_MAX + 1;
  assert.ok(legendary / n > 0.05 && legendary / n < 0.11, `legendary share ${legendary / n}`);
  assert.ok(rare > 0 && rare / n < 0.5, `rare share ${rare / n}`);
  kinds.forEach((c, i) => assert.ok(c / n > 0.28 && c / n < 0.39, `kind ${i} share ${c / n}`));
  assert.ok(finishes[0] / n > 0.44 && finishes[0] / n < 0.56, 'jelly share');
  assert.ok(finishes[3] > 0 && finishes[4] > 0, 'gold and holo both occur');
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

test('tierOf returns a known tier, and only gold or holo is legendary', () => {
  fc.assert(fc.property(recipeArb, (r) => {
    const tier = tierOf(r);
    assert.ok(['common', 'rare', 'legendary'].includes(tier));
    assert.equal(tier === 'legendary', r.finish >= FIRST_LEGENDARY);
  }));
});

test('cycleField: valid, touches only its field, and a full lap returns to the start', () => {
  const FIELDS_CYCLED = ['palette', 'eye', 'finish', 'accessory', 'mood'];
  fc.assert(fc.property(pickableArb, fc.constantFrom(...FIELDS_CYCLED), fc.constantFrom(1, -1), (r, field, dir) => {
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
    const laps = field === 'eye' ? EYE_COLORS.length : field === 'finish' ? PICKABLE_FINISHES : size(field);
    let x = r;
    for (let i = 0; i < laps; i++) x = cycleField(x, field, dir);
    assert.deepEqual(x, r);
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
  fc.assert(fc.property(recipeArb, fc.integer({ min: 0, max: 2 ** 31 }), (r, seed) => {
    const out = surprise(r, mulberry32(seed));
    assert.ok(isValidRecipe(out));
    assert.equal(out.kind, r.kind);
    assert.equal(out.mood, r.mood);
    assert.ok(out.finish < PICKABLE_FINISHES);
    assert.notEqual(encode(out), encode(r));
    assert.deepEqual(out, surprise(r, mulberry32(seed)));
  }), { numRuns: 300 });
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
    for (const [k, n] of FIELDS) {
      const r2 = { ...r, [k]: (r[k] + 1) % n };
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
  assert.equal(await signCheck(SECRET, 10000, sanitize(null)), null);
  assert.equal(await signCheck('', 1, sanitize(null)), null);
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
    PALETTES[k].forEach((_, i) => need.push(`pal.${k}.${i}`));
    ACCESSORIES[k].forEach((a, i) => need.push(i ? `acc.${k}.${i}` : 'acc.none', ...(i ? [`dx.spec.acc.${k}.${i}`] : [])));
  });
  ['gold', 'holo'].forEach((f) => need.push(`dx.spec.head.${f}`, `dx.spec.body.${f}`, `dx.spec.arms.${f}`));
  EYE_COLORS.forEach((_, i) => need.push(`eye.c.${i}`));
  EYE_LEVELS.forEach((_, i) => need.push(`eye.l.${i}`));
  FINISHES.forEach((_, i) => need.push(`fin.${i}`));
  MOODS.forEach((_, i) => need.push(`mood.${i}`));
  need.push('fin.locked', 'eye.group.color', 'eye.group.level', 'dx.part.head', 'dx.part.body', 'dx.part.arms', 'dx.part.acc', 'dx.xray', 'dx.back', 'claim.kind',
    'step.1', 'step.2', 'step.3', 'pick.title', 'pick.go', 'pick.summon', 'tool.undo', 'tool.surprise', 'tool.sound.on', 'tool.sound.off', 'lab.hint.diy', 'lab.specimen', 'lab.leverHint');
  ['palette', 'eyes', 'finish', 'acc', 'mood', 'dissect'].forEach((c) => need.push(`cat.${c}`));
  const missing = need.filter((k) => !STR.en[k] || !STR.zh[k]);
  assert.deepEqual(missing, []);
});

test('i18n: no cross-kind copy is left in the lab (items, hats, head/body pickers)', () => {
  const dead = Object.keys(STR.en).filter((k) => /^(build\.(tab|item|col|eye|face)\.|claim\.hat|dx\.spec\.held|dx\.part\.held)/.test(k));
  assert.deepEqual(dead, []);
});
