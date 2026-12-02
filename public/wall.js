// Bot-o-Lantern bot wall (R23, design §23): 35 summon serials, five per weekday kind, as lazy images that open the lab.
// A plain 2D section: no WebGL, no workshop.js, no render loop. It imports only bots.js and i18n.js, so it still works when WebGL fails.
// Tile images are public/img/wall/<serial>.webp, rendered by tools/wall/render.html. A missing image hides itself and the tile keeps its stage colour.
import { t, getLang } from './i18n.js?v=23';
import { KINDS, STAGE, wallSerials, traits, tierOf, costumeOf, wornItems, localName, tonightKind, pad4 } from './bots.js?v=9';

const root = document.getElementById('wallCols');
const shuffleBtn = document.getElementById('wallShuffle');
const narrowQ = matchMedia('(max-width: 760px)');
const reducedQ = matchMedia('(prefers-reduced-motion: reduce)');
const split = (k) => t(k).split('|');

// The wall, grouped by kind. Each column keeps its own display order (the default is ascending; Shuffle changes it, reload resets it).
const order = KINDS.map(() => []);
for (const s of wallSerials()) order[traits(s).kind].push(s);

// One <li> per serial, built once and re-appended when the order or the layout changes (so no image is ever requested twice).
const tiles = new Map(); // serial -> { li, update }
function makeTile(s) {
  const rec = traits(s), kind = KINDS[rec.kind], tier = tierOf(rec, s); // a wall tile is a summon, so a gold or holo tile is legendary
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'tile'; a.href = `build.html#s=${s}`; a.dataset.tier = tier;
  a.style.setProperty('--stage', STAGE[rec.kind]);
  const img = document.createElement('img');
  img.width = 320; img.height = 320; img.loading = 'lazy'; img.decoding = 'async';
  img.addEventListener('error', () => { img.hidden = true; }); // no image yet: the stage colour stays
  img.src = `img/wall/${s}.webp`;
  const serial = document.createElement('span'); serial.className = 't-serial'; serial.textContent = '#' + pad4(s);
  const dot = document.createElement('i'); dot.className = 't-dot'; dot.setAttribute('aria-hidden', 'true');
  const info = document.createElement('span'); info.className = 't-info'; info.setAttribute('aria-hidden', 'true');
  const nameEl = document.createElement('b'), costEl = document.createElement('em');
  info.append(nameEl, costEl);
  a.append(img, serial, dot, info);
  li.append(a);
  const update = () => { // everything that depends on the language
    const name = localName(rec, { pre: split('name.pre.' + kind), suf: split('name.suf.' + kind), tag: [], sep: getLang() === 'en' ? ' ' : '' }).name;
    const id = costumeOf(rec);
    const costume = id ? t(`costume.${kind}.${id}`) : t(wornItems(rec).length ? 'wall.mix' : 'wall.bare');
    img.alt = name;
    nameEl.textContent = name; costEl.textContent = costume;
    a.setAttribute('aria-label', t('wall.open').replace('{name}', name).replace('{costume}', costume).replace('{serial}', pad4(s)).replace('{tier}', t('claim.tier.' + tier)));
  };
  update();
  return { li, update };
}
const tileOf = (s) => { let x = tiles.get(s); if (!x) { x = makeTile(s); tiles.set(s, x); } return x; };

function column(k, tonight) {
  const kind = KINDS[k];
  const col = document.createElement('div');
  col.className = 'wcol'; col.dataset.kind = kind; col.setAttribute('role', 'group');
  if (k === tonight) col.dataset.tonight = '1';
  col.setAttribute('aria-label', t('wall.col').replace('{day}', t('wall.dayl.' + k)).replace('{kind}', t('build.kind.' + kind)));
  const h = document.createElement('h3'); h.className = 'wcol-h';
  const wd = document.createElement('span'); wd.className = 'wd'; wd.textContent = t('wall.day.' + k);
  const wn = document.createElement('span'); wn.className = 'wn'; wn.textContent = t('kind.nick.' + kind); // the cute name (R24.4)
  const wk = document.createElement('span'); wk.className = 'wk'; wk.textContent = t('build.kind.' + kind);
  h.append(wd, wn, wk);
  if (k === tonight) { const b = document.createElement('b'); b.className = 'wtn'; b.textContent = t('wall.tonight'); h.append(b); }
  const ul = document.createElement('ul'); ul.className = 'wtiles';
  order[k].forEach((s) => ul.append(tileOf(s).li));
  col.append(h, ul);
  return col;
}

// Desktop: Monday to Sunday. Narrow: tonight first, then the following nights wrapping round, so keyboard order matches what is seen.
function render() {
  if (!root) return;
  const tonight = tonightKind();
  const seq = KINDS.map((_, i) => (narrowQ.matches ? (tonight + i) % KINDS.length : i));
  root.replaceChildren(...seq.map((k) => column(k, tonight)));
}

function shuffle() {
  for (const list of order) {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } // display order only
  }
  render();
  if (!root || reducedQ.matches) return;
  root.classList.remove('shuf'); void root.offsetWidth; root.classList.add('shuf'); // a short opacity settle (landing.css), none under reduced motion
}

if (root) {
  render();
  shuffleBtn?.addEventListener('click', shuffle);
  narrowQ.addEventListener('change', render);
  document.addEventListener('langchange', () => { tiles.forEach((x) => x.update()); render(); });
}
