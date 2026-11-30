// Desktop companion: pure helpers (no DOM, no imports, no clock reads) so node tests can load it.
// The page logic lives in companion.js; build.js only needs companionUrl().

export const COMPANION_W = 260;
export const COMPANION_H = 300;
export const POPUP_FEATURES = 'popup,width=280,height=320';
export const IDLE_MS = 60000; // no pointer or key input for this long: the bot dozes
export const NIGHT_GLOW = 1.6; // eye glow multiplier at local night

// Local night is 22:00 to 05:59.
export const isNight = (hour) => hour >= 22 || hour < 6;

// companion.html?b=<build code>, resolved against `base` (the page that opens it).
export function companionUrl(code, base) {
  const u = new URL('companion.html', base);
  u.searchParams.set('b', code);
  return u.href;
}

// Seconds as m:ss.
export const fmtClock = (s) => {
  const n = Math.max(0, Math.floor(Number(s) || 0));
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
};

// One pomodoro cycle on caller-supplied timestamps (ms): focus, then break, then off.
//   tick(now) returns 'focus-end' (celebrate and encourage), 'break-end' (remind) or null.
// Timestamps instead of counters, so a throttled or sleeping timer cannot drift.
export function createPomodoro({ focus = 25 * 60, rest = 5 * 60 } = {}) {
  let phase = 'off', end = 0;
  return {
    get phase() { return phase; },
    start(now) { phase = 'focus'; end = now + focus * 1000; },
    stop() { phase = 'off'; end = 0; },
    remaining(now) { return phase === 'off' ? 0 : Math.max(0, Math.ceil((end - now) / 1000)); },
    tick(now) {
      if (phase === 'focus' && now >= end) { phase = 'break'; end = now + rest * 1000; return 'focus-end'; }
      if (phase === 'break' && now >= end) { phase = 'off'; end = 0; return 'break-end'; }
      return null;
    },
  };
}
