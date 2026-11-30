// Bot-o-Lantern speech: pure helpers (no DOM, no imports, no Math.random) so node tests can load it.
// The lines live in i18n.js under `speech.<category>.<1..12>` (zh and en). build.js renders the bubble with textContent.

export const CATS = ['encourage', 'comfort', 'remind', 'joke'];
export const LINES = 12; // lines per category and language
export const speechKey = (cat, i) => `speech.${cat}.${i}`;

// Context of a click: how the bot feels beats everything else, then whether it is awake, then a fixed rotation.
//   emotion  the emotion state before the click ('sad' gets comfort, 'sleepy' a reminder to rest, 'startled' a joke)
//   awake    false before the lever has been pulled: remind the visitor of it
//   clicks   how many clicks so far (drives the rotation, so the same bot does not repeat one category)
const ROTATION = ['encourage', 'joke', 'remind', 'encourage', 'joke', 'comfort'];
export function contextFor({ emotion = 'idle', awake = false, clicks = 0 } = {}) {
  if (emotion === 'sad') return 'comfort';
  if (emotion === 'sleepy') return 'remind';
  if (emotion === 'startled') return 'joke';
  if (!awake) return 'remind';
  const n = Number.isInteger(clicks) && clicks >= 0 ? clicks : 0;
  return ROTATION[n % ROTATION.length];
}

// 1..LINES, never equal to `last` (so one click never repeats the line before it). `rnd` returns [0, 1).
export function pickIndex(rnd, last = 0) {
  const r = Number(rnd());
  const i = 1 + Math.min(LINES - 1, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * LINES)));
  return i === last ? (i % LINES) + 1 : i;
}
