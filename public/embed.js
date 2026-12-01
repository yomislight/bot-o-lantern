// embed.html?c=<build code> or ?s=<serial>: the live bot only. No controls, no lever, eyes follow the cursor.
import { applyLang } from './i18n.js?v=13';
import { createWorkshop } from './workshop.js?v=13';
import { resolveBot } from './bots.js?v=4';

applyLang();
const q = new URLSearchParams(location.search);
const { recipe } = resolveBot({ s: q.get('s'), c: q.get('c'), n: q.get('n') });
try {
  const ws = await createWorkshop(document.querySelector('#stage'), { embed: true, theme: 'lab' });
  ws.setRecipe(recipe, { animate: false });
  ws.wakeNow();
} catch (err) {
  console.error(err);
}
