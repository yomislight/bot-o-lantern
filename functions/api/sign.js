// POST /api/sign  { serial, code }  →  { check }
// code = build code (bots.js encode). check = first 8 base32 chars of HMAC-SHA-256(SIGN_SECRET, canonical(serial, recipe)).
// The secret never leaves the server: set it with `wrangler pages secret put SIGN_SECRET` (local dev: .dev.vars).
import { decode, parseSerial, signCheck } from '../../public/bots.js';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  if (!env.SIGN_SECRET) return json({ ok: false, error: 'not_configured' }, 503);
  let data;
  try {
    const text = await request.text();
    if (text.length > 200) return json({ ok: false, error: 'too_large' }, 413);
    data = JSON.parse(text);
  } catch { return json({ ok: false, error: 'bad_request' }, 400); }

  const serial = parseSerial(data?.serial);
  const recipe = typeof data?.code === 'string' ? decode(data.code) : null;
  if (serial === null || !recipe) return json({ ok: false, error: 'bad_input' }, 400);
  try {
    return json({ ok: true, check: await signCheck(env.SIGN_SECRET, serial, recipe) });
  } catch (e) {
    console.error('sign failed', e);
    return json({ ok: false, error: 'server' }, 500);
  }
}

export const onRequest = () => json({ ok: false, error: 'method_not_allowed' }, 405);
