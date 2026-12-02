// Bot-o-Lantern claim outputs: avatar PNG, cover card PNG, share/embed/verify URLs, check code fetch, clipboard.
// No three.js here. The 3D snapshot comes from workshop.js (`ws.snapshot(size)` returns a canvas).
import { encode, isCheckCode, validSerial } from './bots.js?v=9';

const FONT = '"Archivo","Noto Sans TC",system-ui,sans-serif';
const MONO = 'ui-monospace,"SF Mono",Menlo,Consolas,monospace';
const INK = '#1E1630', MUTE = '#6B5E80', LINE = 'rgba(30,22,48,.12)';
const TIER_COLOR = { common: '#6B5E80', rare: '#7B4FE0', legendary: '#FF7A1A' };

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

// ---------- chat preview avatar (R20.1): a head-and-shoulders crop of the avatar snapshot on the stage colour ----------
// `src` is the canvas ws.snapshot(size) returns (the one the avatar PNG uses). 2D canvas only; the circle is CSS border-radius.
export function drawChatAvatar(src, targets, stage) {
  if (!src || !src.width) return;
  const n = src.width, side = n * 0.64, sx = (n - side) / 2, sy = n * 0.02;
  for (const cv of targets) {
    const c = cv.getContext('2d');
    if (!c) continue;
    c.clearRect(0, 0, cv.width, cv.height);
    c.fillStyle = stage || '#E3D4F7';
    c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(src, sx, sy, side, side, 0, 0, cv.width, cv.height);
  }
}

// ---------- cover card: 1200 x 630, the pastel specimen look ----------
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

// Lays chips out in rows of at most maxW. Each chip is { text, w }. When more than maxLines rows are needed, the last visible
// chip is replaced by "+N" (N = chips that did not fit, that chip included).
function layoutChips(ctx, texts, maxW, maxLines, h, gap, font) {
  const list = (Array.isArray(texts) ? texts : []).filter((s) => typeof s === 'string' && s);
  if (!list.length) return [];
  ctx.font = font;
  const mk = (s) => ({ text: s, w: Math.ceil(ctx.measureText(s).width) + 28 });
  const lines = [[]];
  let used = 0, shown = 0;
  for (const raw of list) {
    let s = raw, ch = mk(s);
    if (ch.w > maxW) { while (s.length > 1 && ch.w > maxW) { s = s.slice(0, -1); ch = mk(s + '…'); } }
    let line = lines[lines.length - 1];
    if (line.length && used + gap + ch.w > maxW) {
      if (lines.length === maxLines) break;
      lines.push([]); line = lines[lines.length - 1]; used = 0;
    }
    used += (line.length ? gap : 0) + ch.w;
    line.push(ch); shown++;
  }
  const left = list.length - shown;
  if (left > 0) {
    const last = lines[lines.length - 1];
    last.pop(); // make room for the "+N" chip, which counts the removed chip too
    const more = mk(`+${left + 1}`);
    let w = last.reduce((a, c) => a + c.w + gap, 0);
    while (last.length && w + more.w > maxW) { w -= last.pop().w + gap; }
    last.push(more);
  }
  return lines.filter((l) => l.length);
}

// info = { avatar: canvas, stage: '#hex', serialText, name, tagline, tierLabel, tier, chips: [string], traits: [[label, value]], check: string|null, checkLabel }
// `chips` is the costume name, or the worn item names. `traits` is the short list of rows (character, eyes, finish, mood).
export async function drawCover(info) {
  try { await Promise.all([document.fonts.load(`700 56px ${FONT}`), document.fonts.load(`400 26px ${FONT}`)]); } catch { /* fonts fall back */ }
  const W = 1200, H = 630;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#F4EFF8'; c.fillRect(0, 0, W, H);
  // stage panel on the left, soft vertical gradient like the lab backdrop
  const px = 24, py = 24, pw = 560, ph = H - 48;
  const stage = info.stage || '#E3D4F7';
  const g = c.createLinearGradient(0, py, 0, py + ph);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, stage); g.addColorStop(1, stage);
  c.beginPath(); c.roundRect(px, py, pw, ph, 10); c.fillStyle = g; c.fill();
  c.save(); c.beginPath(); c.roundRect(px, py, pw, ph, 10); c.clip();
  const sh = c.createRadialGradient(px + pw / 2, py + ph - 70, 10, px + pw / 2, py + ph - 70, 170);
  sh.addColorStop(0, 'rgba(30,22,48,.22)'); sh.addColorStop(1, 'rgba(30,22,48,0)');
  c.save(); c.translate(0, py + ph - 70); c.scale(1, 0.22); c.translate(0, -(py + ph - 70)); c.fillStyle = sh; c.fillRect(px, py, pw, ph * 5); c.restore();
  const S = 520;
  c.drawImage(info.avatar, px + (pw - S) / 2, py + (ph - S) / 2 + 6, S, S);
  c.restore();
  c.strokeStyle = LINE; c.lineWidth = 1; c.beginPath(); c.roundRect(px + 0.5, py + 0.5, pw - 1, ph - 1, 10); c.stroke();

  const x = 624, maxW = W - x - 48;
  c.textBaseline = 'alphabetic';
  c.fillStyle = MUTE; c.font = `500 20px ${MONO}`;
  const tag = `${info.serialText} · ${info.tierLabel}`.toUpperCase();
  c.fillText(tag, x, 76);
  c.fillStyle = TIER_COLOR[info.tier] || TIER_COLOR.common;
  c.fillRect(x, 92, 40, 3);
  c.fillStyle = INK; c.font = `700 62px ${FONT}`;
  const nameLines = wrapLines(c, info.name, maxW, 2);
  nameLines.forEach((l, i) => c.fillText(l, x, 168 + i * 70));
  let y = 168 + (nameLines.length - 1) * 70 + 48;
  c.fillStyle = MUTE; c.font = `400 27px ${FONT}`;
  const tagLines = wrapLines(c, info.tagline, maxW, 2);
  tagLines.forEach((l, i) => c.fillText(l, x, y + i * 36));
  y += (tagLines.length - 1) * 36 + 36;

  // outfit chips: the costume name, or one chip per worn item (at most two lines, the rest becomes "+N")
  const chipH = 32, chipGap = 8, chipFont = `500 17px ${FONT}`;
  const chipLines = layoutChips(c, info.chips, maxW, 2, chipH, chipGap, chipFont);
  if (chipLines.length) {
    chipLines.forEach((line, li) => {
      let cx = x;
      const cy = y - 6 + li * (chipH + chipGap);
      line.forEach((ch) => {
        c.beginPath(); c.roundRect(cx, cy, ch.w, chipH, chipH / 2);
        c.fillStyle = info.stage || '#E3D4F7'; c.fill();
        c.strokeStyle = LINE; c.stroke();
        c.fillStyle = INK; c.font = chipFont; c.fillText(ch.text, cx + 14, cy + 22);
        cx += ch.w + chipGap;
      });
    });
    y += chipLines.length * (chipH + chipGap) + 4;
  }

  // trait rows on a white card with hairlines
  const rh = 40, fit = Math.max(1, Math.floor((H - 70 - (y - 12) - 16) / rh));
  const rows = (info.traits || []).slice(0, Math.min(4, fit));
  const cardH = rows.length * rh + 16;
  c.beginPath(); c.roundRect(x - 16, y - 12, maxW + 32, cardH, 10); c.fillStyle = '#fff'; c.fill();
  c.strokeStyle = LINE; c.stroke();
  rows.forEach(([k, v], i) => {
    const ry = y + 8 + i * rh;
    if (i) { c.strokeStyle = LINE; c.beginPath(); c.moveTo(x, ry - 12); c.lineTo(x + maxW, ry - 12); c.stroke(); }
    c.fillStyle = MUTE; c.font = `500 15px ${MONO}`; c.fillText(String(k).toUpperCase(), x, ry + 14);
    c.fillStyle = INK; c.font = `500 20px ${FONT}`; c.textAlign = 'right'; c.fillText(String(v), x + maxW, ry + 15); c.textAlign = 'left';
  });

  c.font = `600 16px ${MONO}`; c.fillStyle = MUTE;
  c.fillText('BOT-O-LANTERN', x, H - 36);
  if (info.check) {
    c.textAlign = 'right';
    c.fillText(`${info.checkLabel}  ${info.check}`.toUpperCase(), W - 48, H - 36);
    c.textAlign = 'left';
  }
  return cv;
}
