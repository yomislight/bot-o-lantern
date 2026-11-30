// verify.html?s=<serial>&b=<build code>&c=<check code>: asks /api/verify and shows the result. Never throws.
import { t, applyLang } from './i18n.js?v=12';

const q = new URLSearchParams(location.search);
const input = { s: q.get('s') || '', b: q.get('b') || '', c: (q.get('c') || '').toUpperCase() };
const result = document.querySelector('#result');
let state = 'checking'; // checking | ok | bad | off

function render() {
  result.textContent = t('verify.' + state);
  result.dataset.state = state;
  const facts = document.querySelector('#facts');
  facts.replaceChildren();
  [['verify.serial', input.s], ['verify.build', input.b], ['verify.code', input.c]].forEach(([k, v]) => {
    const wrap = document.createElement('div');
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = t(k); dd.textContent = v.slice(0, 40) || t('verify.none');
    wrap.append(dt, dd); facts.append(wrap);
  });
}

async function run() {
  if (!input.s || !input.c) { state = 'bad'; return; }
  if (!/^https?:$/.test(location.protocol)) { state = 'off'; return; }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  try {
    const url = '/api/verify?' + new URLSearchParams({ s: input.s, b: input.b, c: input.c });
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) { state = 'off'; return; }
    const j = await r.json();
    state = j && j.ok === true ? 'ok' : 'bad';
  } catch { state = 'off'; } finally { clearTimeout(timer); }
}

document.addEventListener('langchange', render);
applyLang();
await run();
render();
