// Función serverless de Vercel: avisos push de TaskCTRL.
//
// El servidor NO conoce las tareas: cada dispositivo le sube solo las horas a las que toca avisar.
// A esas horas manda un push vacío y es el service worker del propio móvil el que lee sus tareas
// (guardadas en el dispositivo) y compone la notificación. Por eso no hace falta cifrar contenido:
// solo la firma VAPID (ES256), que se hace con WebCrypto.
//
//   GET  /api/push                      -> { configured }  (comprobación)
//   GET  /api/push?run                  -> envía los avisos pendientes (lo llama un cron cada 5 min; no hace
//                                          nada si la pasada anterior empezó hace menos de 55 s)
//   POST /api/push { action: 'key' }    -> { publicKey }  (clave VAPID pública)
//   POST /api/push { action: 'subscribe', device, sub }    -> { ok }
//   POST /api/push { action: 'schedule', device, times }   -> { ok, count }  (sustituye las horas)
//   POST /api/push { action: 'test', device }              -> { ok }  (aviso inmediato)
//   POST /api/push { action: 'unsubscribe', device }       -> { ok }
//
// `device` es un identificador aleatorio de 32 caracteres hex creado en el dispositivo.
// Almacenamiento: Upstash Redis (integración de Vercel), vía su API REST. Todas las claves empiezan
// por «tsk:», así que puede compartir base de datos con UnderCTRL («fin:») y PayCTRL («nom:»).
// Las claves VAPID se crean solas la primera vez y se guardan en «tsk:vapid».

const { configured, redis, sha256hex, clientIp, webcrypto: crypto } = require('./_guard.js');

const DEVICE = /^[a-f0-9]{32}$/;
const MAX_TIMES = 500;
const MAX_AHEAD_MS = 15 * 864e5;
const PUSH_TTL_S = 30 * 60; // si el móvil está apagado más de media hora, ese aviso ya no llega
const PUSH_TIMEOUT_MS = 5000;
const RUN_GAP_S = 55;          // separación mínima entre dos pasadas de ?run
const MAX_NEW_DEVICES = 20;    // dispositivos nuevos por IP y hora

// Servicios de avisos de los navegadores (Chrome y Android, Safari, Firefox, Edge). Solo se envía a
// ellos: si no, cualquiera podría usar este servidor para llamar a otras direcciones.
const PUSH_HOSTS = ['fcm.googleapis.com'];
const PUSH_DOMAINS = ['.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com'];
function validEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2000) return false;
  let u;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
  return PUSH_HOSTS.includes(u.hostname) || PUSH_DOMAINS.some((d) => u.hostname.endsWith(d));
}

// Guarda la suscripción. Renovar la de un dispositivo ya conocido no cuenta para el límite.
const SUBSCRIBE_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 0 then
  if tonumber(redis.call('GET', KEYS[3]) or '0') >= tonumber(ARGV[3]) then return 0 end
  if redis.call('INCR', KEYS[3]) == 1 then redis.call('EXPIRE', KEYS[3], 3600) end
end
redis.call('SET', KEYS[1], ARGV[2])
redis.call('SADD', KEYS[2], ARGV[1])
return 1`;

// ---------- VAPID (RFC 8292) con WebCrypto ----------

const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const utf8 = (s) => new TextEncoder().encode(s);

let vapidCache;
async function vapidKeys() {
  if (vapidCache) return vapidCache;
  let raw = await redis('GET', 'tsk:vapid');
  if (!raw) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    await redis('SET', 'tsk:vapid', JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }), 'NX');
    raw = await redis('GET', 'tsk:vapid'); // por si otra llamada la creó a la vez
  }
  const jwk = JSON.parse(raw);
  const key = await crypto.subtle.importKey('jwk', { ...jwk, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const pub = new Uint8Array(65);
  pub[0] = 4;
  pub.set(unb64u(jwk.x), 1);
  pub.set(unb64u(jwk.y), 33);
  vapidCache = { key, publicKey: b64u(pub) };
  return vapidCache;
}

async function vapidHeader(endpoint, subject) {
  const { key, publicKey } = await vapidKeys();
  const head = b64u(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  // WebCrypto devuelve la firma ECDSA ya en formato r||s (64 bytes), que es el que pide JWT
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${publicKey}`;
}

// Push sin contenido: el service worker decide qué mostrar. Devuelve el código HTTP del servicio push.
async function sendPush(sub, subject) {
  if (!validEndpoint(sub.endpoint)) return 410; // guardada antes de la lista de servicios: se olvida
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(sub.endpoint, subject), TTL: String(PUSH_TTL_S), Urgency: 'high', 'Content-Length': '0' },
    redirect: 'manual',
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  });
  return res.status;
}

async function forget(device) {
  await redis('DEL', `tsk:dev:${device}`, `tsk:p:${device}`);
  await redis('SREM', 'tsk:devs', device);
}

// Envía un push a cada dispositivo con alguna hora de aviso ya cumplida y borra esas horas
async function runDue(subject) {
  // Una sola pasada a la vez y no más de una por minuto (atómico: dos llamadas seguidas no envían dos veces)
  if (!(await redis('SET', 'tsk:runlock', '1', 'NX', 'EX', RUN_GAP_S))) return { skipped: true };
  const now = Date.now();
  const devices = (await redis('SMEMBERS', 'tsk:devs')) || [];
  let sent = 0;
  let gone = 0;
  for (const device of devices) {
    const due = await redis('ZRANGEBYSCORE', `tsk:p:${device}`, '-inf', now, 'LIMIT', 0, 1);
    if (!due || !due.length) continue;
    await redis('ZREMRANGEBYSCORE', `tsk:p:${device}`, '-inf', now);
    const raw = await redis('GET', `tsk:dev:${device}`);
    if (!raw) { await forget(device); continue; }
    try {
      const status = await sendPush(JSON.parse(raw), subject);
      if (status === 404 || status === 410) { await forget(device); gone++; } else if (status < 300) sent++;
    } catch (_) { /* el servicio push no responde: se reintentará en el próximo aviso */ }
  }
  return { sent, gone };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const subject = `https://${req.headers.host || 'taskctrl.vercel.app'}`;
  if (!configured) {
    return res.status(req.method === 'GET' ? 200 : 503).json({ configured: false, error: 'not-configured' });
  }
  try {
    return await handle(req, res, subject);
  } catch (err) {
    console.error(err);
    return res.status(502).json({ error: 'storage' });
  }
};

async function handle(req, res, subject) {
  if (req.method === 'GET') {
    const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    if ('run' in q) return res.status(200).json({ ok: true, ...(await runDue(subject)) });
    await redis('GET', 'tsk:runlock'); // comprueba que la base de datos responde
    return res.status(200).json({ configured: true });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });

  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const { action, device } = body;
  if (action === 'key') return res.status(200).json({ publicKey: (await vapidKeys()).publicKey });
  if (!DEVICE.test(device || '')) return res.status(400).json({ error: 'bad-request' });

  if (action === 'subscribe') {
    const sub = body.sub || {};
    if (!validEndpoint(sub.endpoint) || JSON.stringify(sub).length > 4000) return res.status(400).json({ error: 'bad-sub' });
    const saved = Number(await redis('EVAL', SUBSCRIBE_SCRIPT, 3, `tsk:dev:${device}`, 'tsk:devs', `tsk:newdev:${await sha256hex(clientIp(req))}`,
      device, JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys || {} }), MAX_NEW_DEVICES));
    if (!saved) return res.status(429).json({ error: 'too-many' });
    return res.status(200).json({ ok: true });
  }
  if (action === 'schedule') {
    const now = Date.now();
    const times = Array.isArray(body.times) ? body.times : [];
    const ok = [...new Set(times.filter((t) => Number.isFinite(t) && t > now - 3600e3 && t < now + MAX_AHEAD_MS))].slice(0, MAX_TIMES);
    if (!(await redis('EXISTS', `tsk:dev:${device}`))) return res.status(404).json({ error: 'no-device' });
    await redis('DEL', `tsk:p:${device}`);
    if (ok.length) await redis('ZADD', `tsk:p:${device}`, ...ok.flatMap((t) => [t, String(t)]));
    return res.status(200).json({ ok: true, count: ok.length });
  }
  if (action === 'test') {
    const raw = await redis('GET', `tsk:dev:${device}`);
    if (!raw) return res.status(404).json({ error: 'no-device' });
    const status = await sendPush(JSON.parse(raw), subject);
    if (status === 404 || status === 410) { await forget(device); return res.status(410).json({ error: 'gone' }); }
    return res.status(status < 300 ? 200 : 502).json({ ok: status < 300, status });
  }
  if (action === 'unsubscribe') {
    await forget(device);
    return res.status(200).json({ ok: true });
  }
  return res.status(400).json({ error: 'bad-action' });
}
