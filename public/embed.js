// embed.html?c=<build code> or ?s=<serial>: the live bot only. No controls, no lever, eyes follow the cursor.
import { applyLang } from './i18n.js?v=24';
import { createWorkshop } from './workshop.js?v=34';
import { resolveBot } from './bots.js?v=9';

applyLang();
const q = new URLSearchParams(location.search);
const { recipe } = resolveBot({ s: q.get('s'), c: q.get('c'), n: q.get('n') });
try {
  const ws = await createWorkshop(document.querySelector('#stage'), { embed: true, theme: 'lab', kinds: [recipe.kind] }); // one kind only (R22.10.1)
  ws.setRecipe(recipe, { animate: false });
  ws.wakeNow();
  // R28.2. The canvas keeps the last frame of the load warm-up (a purple Ghost Vision pass over every shell, seen from the default
  // camera: an arc across the top and no bot) until a frame is drawn, and the camera still holds the bare bot's fit until the loop has
  // eased it. companion.js draws its own first frame; so does this page: now, after layout has settled, on resize and when the tab
  // becomes visible. snap = take the worn-fit camera at once, so the whole bot and what it wears sit centred with a small margin.
  const redraw = () => { ws.renderNow(true); ws.poke(); };
  redraw();
  requestAnimationFrame(redraw);
  setTimeout(redraw, 250);
  setTimeout(redraw, 1000);
  document.addEventListener('visibilitychange', redraw);
  addEventListener('resize', redraw);
} catch (err) {
  console.error(err);
}
