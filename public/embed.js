// embed.html?c=<build code> or ?s=<serial>: the live bot only. No controls, no lever, eyes follow the cursor.
import { applyLang } from './i18n.js?v=9';
import { createWorkshop } from './workshop.js?v=6';
import { resolveBot } from './bots.js?v=2';

applyLang();
const q = new URLSearchParams(location.search);
const { recipe } = resolveBot({ s: q.get('s'), c: q.get('c'), n: q.get('n') });
try {
  const ws = await createWorkshop(document.querySelector('#stage'), { embed: true });
  ws.setRecipe(recipe, { animate: false });
  ws.wakeNow();
} catch (err) {
  console.error(err);
}
