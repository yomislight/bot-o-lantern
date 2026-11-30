// GET /api/verify?s=<serial>&b=<build code>&c=<check code>  →  { ok }
// Recomputes the HMAC (see sign.js). b is optional: without it the recipe comes from the serial's own traits.
import { recipeForVerify, signCheck, sameCheck, isCheckCode } from '../../public/bots.js';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequestGet({ request, env }) {
  if (!env.SIGN_SECRET) return json({ ok: false, error: 'not_configured' }, 503);
  try {
    const q = new URL(request.url).searchParams;
    const c = (q.get('c') || '').toUpperCase();
    const input = isCheckCode(c) ? recipeForVerify(q.get('s'), q.get('b')) : null;
    if (!input) return json({ ok: false });
    const want = await signCheck(env.SIGN_SECRET, input.serial, input.recipe);
    return json({ ok: sameCheck(want, c) });
  } catch (e) {
    console.error('verify failed', e);
    return json({ ok: false, error: 'server' }, 500);
  }
}

export const onRequest = () => json({ ok: false, error: 'method_not_allowed' }, 405);
