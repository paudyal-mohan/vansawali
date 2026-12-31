/**
 * Paudel Vansawali — Push Worker (Cloudflare)
 *
 * Endpoints:
 *   POST /register   { token, platform }  -> app बाट FCM token दर्ता
 *   POST /send       { title, body, type?, noticeId? }  (header: X-Admin-Secret)
 *                    -> KV मा भएका सबै tokens लाई FCM HTTP v1 बाट पठाउने
 *   GET  /health     -> { ok: true }
 *
 * Required bindings/secrets:
 *   KV namespace: TOKENS
 *   Secret: ADMIN_SECRET
 *   Secret: FCM_SERVICE_ACCOUNT_JSON  (Firebase service account JSON string)
 */

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, x-admin-secret',
  'access-control-max-age': '86400',
};

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

async function getAccessToken(serviceAccount) {
  const sa = typeof serviceAccount === 'string'
    ? JSON.parse(serviceAccount)
    : serviceAccount;
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claim = {
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  };
  const enc = (obj) => btoa(JSON.stringify(obj)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const unsigned = enc(header) + '.' + enc(claim);
  const keyPem = sa.private_key.replace(/\\n/g, '\n');
  const der = Uint8Array.from(atob(keyPem.replace(/-----(BEGIN PRIVATE KEY|END PRIVATE KEY)-----/g, '').replace(/\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const jwt = unsigned + '.' + sigB64;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error('FCM token failed: ' + JSON.stringify(data).slice(0, 200));
  }
  return { token: data.access_token, projectId: sa.project_id };
}

async function sendToToken(accessToken, projectId, fcmToken, title, body, data) {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        token: fcmToken,
        notification: { title, body },
        data: Object.fromEntries(
          Object.entries(data || {}).map(([k, v]) => [k, String(v)]),
        ),
        android: {
          priority: 'high',
          notification: { channel_id: 'paudel_general' },
        },
      },
    }),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, text };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/health' && request.method === 'GET') {
      return json({ ok: true, service: 'paudel-push' });
    }

    if (path === '/register' && request.method === 'POST') {
      let payload;
      try {
        payload = await request.json();
      } catch (_) {
        return json({ ok: false, error: 'invalid json' }, 400);
      }
      const token = String(payload.token || '').trim();
      if (!token) return json({ ok: false, error: 'token required' }, 400);
      const record = {
        token,
        platform: String(payload.platform || 'android'),
        updatedAt: new Date().toISOString(),
      };
      await env.TOKENS.put('token:' + token, JSON.stringify(record));
      return json({ ok: true });
    }

    if (path === '/send' && request.method === 'POST') {
      const expected = env.ADMIN_SECRET || '';
      const provided = request.headers.get('X-Admin-Secret') || '';
      if (!expected || provided !== expected) {
        return json({ ok: false, error: 'unauthorized' }, 401);
      }
      let payload;
      try {
        payload = await request.json();
      } catch (_) {
        return json({ ok: false, error: 'invalid json' }, 400);
      }
      const title = String(payload.title || 'पौडेल वंशावली').trim();
      const body = String(payload.body || '').trim();
      if (!body) return json({ ok: false, error: 'body required' }, 400);
      const data = {
        type: String(payload.type || 'news'),
        noticeId: String(payload.noticeId || ''),
      };

      let accessToken;
      let projectId;
      try {
        const saRaw = env.FCM_SERVICE_ACCOUNT_JSON || '';
        if (!saRaw) return json({ ok: false, error: 'FCM not configured' }, 503);
        const auth = await getAccessToken(saRaw);
        accessToken = auth.token;
        projectId = auth.projectId;
      } catch (e) {
        return json({ ok: false, error: String(e).slice(0, 300) }, 502);
      }

      const list = await env.TOKENS.list({ prefix: 'token:' });
      let sent = 0;
      let failed = 0;
      const stale = [];
      for (const key of list.keys) {
        const raw = await env.TOKENS.get(key.name);
        if (!raw) continue;
        let record;
        try {
          record = JSON.parse(raw);
        } catch (_) {
          continue;
        }
        const token = record.token || key.name.slice('token:'.length);
        if (!token) continue;
        const result = await sendToToken(accessToken, projectId, token, title, body, data);
        if (result.ok) {
          sent++;
        } else {
          failed++;
          if (/UNREGISTERED|INVALID_ARGUMENT/i.test(result.text)) stale.push(key.name);
        }
      }
      for (const k of stale) {
        try { await env.TOKENS.delete(k); } catch (_) {}
      }
      return json({ ok: true, sent, failed, removedStale: stale.length });
    }

    return json({ ok: false, error: 'not found' }, 404);
  },
};
