// Xallakanm QR redirect: hamagardy.com/xallaknm/<code>  (e.g. /xallaknm/jokercaffe)
//
// Cloudflare Pages Function port of api/q.js (previously a Vercel Edge
// Function reached via a vercel.json rewrite). The phone is sent to the
// App Store / Google Play at once; the scan is logged to Supabase in the
// background via waitUntil, so it never slows the redirect.
//
// Differences from the Vercel version:
//   - entry point is onRequest(context), not default export handler(req, ctx)
//   - the code comes from params.code (file is [code].js), not ?code=
//   - country comes from the cf-ipcountry header, not x-vercel-ip-country
//   - secrets come from context.env, not process.env

const APP_STORE = 'https://apps.apple.com/app/id6755054379';
const PLAY = 'https://play.google.com/store/apps/details?id=com.hamaagardy.xallakanm';
const SB_URL = 'https://zgsrewwdghgbvhsblwzc.supabase.co';
// Public (publishable) key, the same one inside the app. It can only call log_qr_scan.
const SB_KEY_FALLBACK = 'sb_publishable_WxtJNZHyk46QAhQm3n5qDA_Ru7joFio';

// These were served as /410.html on Vercel and must not be treated as QR codes.
const BLOCKED = new Set(['data', 'data.html', 'data-standalone.html']);

export function onRequest(context) {
  const { request, params, env, waitUntil } = context;

  const raw = String(params.code || '');
  if (BLOCKED.has(raw.toLowerCase())) {
    return Response.redirect(new URL('/410.html', request.url).toString(), 301);
  }

  const code =
    raw.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'direct';
  const ua = request.headers.get('user-agent') || '';
  const platform = /iphone|ipad|ipod/i.test(ua)
    ? 'ios'
    : /android/i.test(ua)
      ? 'android'
      : 'other';

  const key = (env && env.SUPABASE_PUBLISHABLE_KEY) || SB_KEY_FALLBACK;
  const log = fetch(SB_URL + '/rest/v1/rpc/log_qr_scan', {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_code: code,
      p_platform: platform,
      p_country: request.headers.get('cf-ipcountry'),
    }),
  }).catch(() => {});
  if (typeof waitUntil === 'function') waitUntil(log);

  const noStore = { 'Cache-Control': 'no-store' };

  if (platform === 'ios') {
    return new Response(null, {
      status: 302,
      headers: { ...noStore, Location: APP_STORE + '?ct=' + code },
    });
  }
  if (platform === 'android') {
    const ref = encodeURIComponent('utm_source=qr&utm_campaign=' + code);
    return new Response(null, {
      status: 302,
      headers: { ...noStore, Location: PLAY + '&referrer=' + ref },
    });
  }

  // Computer / unknown phone: a tiny page with both store buttons.
  const html =
    '<!doctype html><html lang="ckb" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Xallakanm</title>' +
    '<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font-family:system-ui,sans-serif;background:#f5f5f5;color:#1a1a1a}' +
    'h1{color:#8B5E3C;margin:0 0 8px}a{display:block;width:240px;text-align:center;padding:14px;border-radius:14px;background:#1a1a1a;color:#fff;text-decoration:none;font-weight:700}</style></head>' +
    '<body><h1>خاڵەکانم</h1><a href="' +
    APP_STORE +
    '?ct=' +
    code +
    '">App Store</a><a href="' +
    PLAY +
    '">Google Play</a></body></html>';
  return new Response(html, {
    status: 200,
    headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8' },
  });
}
