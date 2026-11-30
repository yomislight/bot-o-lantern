// Bot-o-Lantern claim outputs: avatar PNG, cover card PNG, share/embed/verify URLs, check code fetch, clipboard.
// No three.js here. The 3D snapshot comes from workshop.js (`ws.snapshot(size)` returns a canvas).
import { encode, isCheckCode, validSerial } from './bots.js?v=2';

const FONT = '"Archivo","Noto Sans TC",system-ui,sans-serif';
const TIER_COLOR = { common: '#f2ece0', rare: '#7d3cff', legendary: '#ff7a1a' };

// ---------- URLs (hash and query only, the server sees nothing except the check API) ----------
const pageUrl = (file) => { const u = new URL(file, location.href); u.search = ''; u.hash = ''; return u; };

export function shareUrl(recipe, serial) {
  const u = pageUrl('build.html');
  u.hash = 'c=' + encode(recipe) + (validSerial(serial) ? '&n=' + serial : '');
  return u.href;
}
export function embedSrc(recipe) {
  const u = pageUrl('embed.html');
  u.search = 'c=' + encode(recipe);
  return u.href;
}
export const embedSnippet = (recipe) => `<iframe src="${embedSrc(recipe)}" width="320" height="400" loading="lazy" title="Bot-o-Lantern"></iframe>`;
export function verifyUrl(recipe, serial, check) {
  const u = pageUrl('verify.html');
  u.search = `s=${serial}&b=${encode(recipe)}&c=${check}`;
  return u.href;
}

// ---------- check code: asked from the server, omitted when the API is not reachable ----------
const checkCache = new Map();
export function fetchCheck(serial, recipe, ms = 4000) {
  if (!validSerial(serial) || !/^https?:$/.test(location.protocol) || navigator.onLine === false) return Promise.resolve(null);
  const code = encode(recipe), key = serial + ':' + code;
  if (!checkCache.has(key)) {
    checkCache.set(key, (async () => {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), ms);
      try {
        const r = await fetch('/api/sign', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ serial, code }), signal: ctl.signal, cache: 'no-store' });
        if (!r.ok) return null;
        const j = await r.json();
        return isCheckCode(j?.check) ? j.check : null;
      } catch { return null; } finally { clearTimeout(timer); }
    })().then((v) => { if (v === null) checkCache.delete(key); return v; }));
  }
  return checkCache.get(key);
}

// ---------- files ----------
const toBlob = (cv) => new Promise((res) => { try { cv.toBlob((b) => res(b), 'image/png'); } catch { res(null); } });

// Saves a canvas as PNG. If export fails, opens it in a new tab. Returns 'saved' | 'tab' | 'failed'.
export async function savePng(cv, filename) {
  const blob = await toBlob(cv);
  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'saved';
  }
  try { const w = window.open(cv.toDataURL('image/png'), '_blank', 'noopener'); return w ? 'tab' : 'failed'; } catch { return 'failed'; }
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

// ---------- cover card: 1200 x 630 ----------
function wrapLines(ctx, text, maxW, maxLines) {
  const words = text.includes(' ') ? text.split(' ') : [...text];
  const join = text.includes(' ') ? ' ' : '';
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + join + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] += '…'; }
  return lines;
}
const pill = (ctx, x, y, text, { fg, bg, stroke, h = 44, pad = 20 }) => {
  const w = ctx.measureText(text).width + pad * 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2);
  if (bg) { ctx.fillStyle = bg; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.fillText(text, x + pad, y + h / 2 + 1);
  return w;
};

// info = { avatar: canvas, serialText, name, tagline, tierLabel, tier, traits: [[label, value]], check: string|null, checkLabel }
export async function drawCover(info) {
  try { await Promise.all([document.fonts.load(`700 56px ${FONT}`), document.fonts.load(`400 26px ${FONT}`)]); } catch { /* fonts fall back */ }
  const W = 1200, H = 630;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const bg = c.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1a0f2a'); bg.addColorStop(0.6, '#120a1c'); bg.addColorStop(1, '#0a0612');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const glow = c.createRadialGradient(300, 330, 20, 300, 330, 380);
  glow.addColorStop(0, 'rgba(125,60,255,.38)'); glow.addColorStop(1, 'rgba(125,60,255,0)');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  const warm = c.createRadialGradient(300, 600, 10, 300, 600, 260);
  warm.addColorStop(0, 'rgba(255,122,26,.32)'); warm.addColorStop(1, 'rgba(255,122,26,0)');
  c.fillStyle = warm; c.fillRect(0, 0, W, H);

  const S = 560;
  c.drawImage(info.avatar, 40, (H - S) / 2 + 10, S, S);

  const x = 640, maxW = W - x - 56;
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#ff7a1a'; c.font = `600 22px ${FONT}`;
  c.fillText(info.serialText.toUpperCase(), x, 84);
  c.fillStyle = '#f4e3b0'; c.font = `700 62px ${FONT}`;
  const nameLines = wrapLines(c, info.name, maxW, 2);
  nameLines.forEach((l, i) => c.fillText(l, x, 160 + i * 70));
  let y = 160 + (nameLines.length - 1) * 70 + 52;
  c.fillStyle = 'rgba(242,236,224,.78)'; c.font = `400 28px ${FONT}`;
  const tagLines = wrapLines(c, info.tagline, maxW, 2);
  tagLines.forEach((l, i) => c.fillText(l, x, y + i * 38));
  y += (tagLines.length - 1) * 38 + 34;

  c.font = `600 20px ${FONT}`;
  const tc = TIER_COLOR[info.tier] || TIER_COLOR.common;
  pill(c, x, y, info.tierLabel, { fg: info.tier === 'common' ? '#120a1c' : '#fff', bg: tc, h: 40 });
  y += 70;

  c.font = `500 20px ${FONT}`;
  let cx = x, cy = y;
  for (const [k, v] of info.traits) {
    const text = `${k} ${v}`;
    const w = c.measureText(text).width + 36;
    if (cx + w > W - 48) { cx = x; cy += 52; }
    pill(c, cx, cy, text, { fg: '#f2ece0', stroke: 'rgba(242,236,224,.28)', h: 40, pad: 18 });
    cx += w + 10;
  }

  c.textBaseline = 'alphabetic';
  c.font = `600 18px ${FONT}`; c.fillStyle = 'rgba(242,236,224,.5)';
  c.fillText('BOT-O-LANTERN', x, H - 44);
  if (info.check) {
    c.textAlign = 'right';
    c.fillText(`${info.checkLabel}  ${info.check}`, W - 48, H - 44);
    c.textAlign = 'left';
  }
  return cv;
}
