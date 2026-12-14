/**
 * Lembrete diário por Web Push (sem conteúdo na mensagem: o service worker mostra o texto).
 * Chaves VAPID: veja scripts/vapid.mjs.
 */
const enc = new TextEncoder();

const b64u = {
  enc(bytes) {
    let s = "";
    for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  dec(str) {
    str = str.replace(/-/g, "+").replace(/_/g, "/");
    str += "=".repeat((4 - (str.length % 4)) % 4);
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },
};

export const pushReady = (env) => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

/** JWT ES256 que o serviço de push (Google, Apple, Mozilla) exige para aceitar o envio. */
export async function vapidJwt(env, audience, nowSec = Math.floor(Date.now() / 1000)) {
  const point = b64u.dec(env.VAPID_PUBLIC_KEY); // 65 bytes: 0x04 | x | y
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", d: env.VAPID_PRIVATE_KEY, x: b64u.enc(point.slice(1, 33)), y: b64u.enc(point.slice(33, 65)) },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]
  );
  const head = b64u.enc(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u.enc(enc.encode(JSON.stringify({ aud: audience, exp: nowSec + 12 * 3600, sub: env.VAPID_SUBJECT || "mailto:contato@example.com" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${body}`));
  return `${head}.${body}.${b64u.enc(sig)}`;
}

/** Envia o aviso. Devolve "ok", "gone" (assinatura morta: apagar) ou "error". */
export async function sendPush(env, endpoint) {
  const jwt = await vapidJwt(env, new URL(endpoint).origin);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { TTL: "21600", Urgency: "normal", Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC_KEY}`, "Content-Length": "0" },
  });
  if (res.status === 404 || res.status === 410) return "gone";
  return res.ok ? "ok" : "error";
}

export const validEndpoint = (env, endpoint) => {
  try {
    const u = new URL(endpoint);
    return endpoint.length <= 600 && (u.protocol === "https:" || (env.ALLOW_INSECURE_PUSH === "1" && u.hostname === "127.0.0.1"));
  } catch {
    return false;
  }
};

/** Roda de hora em hora: avisa quem está no horário escolhido e ainda não estudou hoje. */
export async function runReminders(env, nowMs = Date.now()) {
  if (!pushReady(env)) return { sent: 0, skipped: 0, removed: 0 };
  const { results } = await env.DB.prepare(
    `SELECT s.endpoint, s.user_id, s.hour, s.tz, s.last_sent, p.data
       FROM push_subs s LEFT JOIN progress p ON p.user_id = s.user_id AND p.profile = 'p1'`
  ).all();
  let sent = 0, skipped = 0, removed = 0;
  for (const row of results) {
    const local = new Date(nowMs - row.tz * 60000); // tz = minutos como em Date.getTimezoneOffset()
    const day = local.toISOString().slice(0, 10);
    if (local.getUTCHours() !== row.hour || row.last_sent === day) { skipped++; continue; }
    let studied = false;
    try { const done = JSON.parse(row.data || "{}").done || {}; studied = Array.isArray(done[day]) && done[day].length > 0; } catch {}
    if (studied) {
      await env.DB.prepare("UPDATE push_subs SET last_sent = ? WHERE endpoint = ?").bind(day, row.endpoint).run();
      skipped++; continue;
    }
    let r = "error";
    try { r = await sendPush(env, row.endpoint); } catch {}
    if (r === "gone") { await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(row.endpoint).run(); removed++; }
    else if (r === "ok") { await env.DB.prepare("UPDATE push_subs SET last_sent = ? WHERE endpoint = ?").bind(day, row.endpoint).run(); sent++; }
  }
  return { sent, skipped, removed };
}
