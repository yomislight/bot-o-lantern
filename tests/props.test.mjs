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
  const rec = { kind: 2, palette: 4, eye: 13, finish: 2, accessory: 3, mood: 1 };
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
