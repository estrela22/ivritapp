/**
 * Worker do Hebraico passo a passo (Cloudflare Workers + D1).
 *
 * - Entrar com Google: o navegador manda o token (ID token) do Google; aqui ele é
 *   verificado (assinatura, emissor, público, validade) e a conta é criada no 1º acesso.
 * - Sessão: cookie assinado (HMAC), HttpOnly, 30 dias.
 * - Progresso do estudante: um JSON por perfil, guardado no banco D1.
 * Qualquer outra rota é servida pelos arquivos estáticos (pasta static/).
 */

import { pushReady, validEndpoint, runReminders } from "./push.js";

const COOKIE = "ivr_session";
const SESSION_DAYS = 30;
const MAX_PROGRESS_BYTES = 900_000; // limite de linha do D1 é 2 MB
const GOOGLE_JWKS = "https://www.googleapis.com/oauth2/v3/certs";
const enc = new TextEncoder();

/* ---------- utilidades ---------- */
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

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const fail = (status, error) => json({ error }, status);

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/* ---------- sessão (cookie assinado) ---------- */
async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function signSession(env, uid) {
  const payload = b64u.enc(enc.encode(JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 })));
  const sig = b64u.enc(await crypto.subtle.sign("HMAC", await hmacKey(env.SESSION_SECRET), enc.encode(payload)));
  return `${payload}.${sig}`;
}

async function readSession(env, req) {
  const raw = parseCookies(req)[COOKIE];
  if (!raw || !env.SESSION_SECRET) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const good = b64u.enc(await crypto.subtle.sign("HMAC", await hmacKey(env.SESSION_SECRET), enc.encode(payload)));
  if (!timingSafeEqual(good, sig)) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(b64u.dec(payload)));
    if (!data.uid || data.exp < Date.now() / 1000) return null;
    return data;
  } catch {
    return null;
  }
}

function cookieHeader(value, maxAge, req) {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

/* ---------- Google: verificação do ID token ---------- */
let jwksCache = { at: 0, keys: null, url: "" };

async function googleKeys(env) {
  const url = env.GOOGLE_JWKS_URL || GOOGLE_JWKS;
  if (jwksCache.keys && jwksCache.url === url && Date.now() - jwksCache.at < 3600_000) return jwksCache.keys;
  const res = await fetch(url);
  if (!res.ok) throw new Error("jwks");
  const { keys } = await res.json();
  jwksCache = { at: Date.now(), keys, url };
  return keys;
}

async function verifyGoogleToken(env, token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) throw new Error("formato");
  const header = JSON.parse(new TextDecoder().decode(b64u.dec(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64u.dec(parts[1])));
  if (header.alg !== "RS256") throw new Error("algoritmo");
  const jwk = (await googleKeys(env)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("chave");
  const key = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const ok = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", key, b64u.dec(parts[2]), enc.encode(`${parts[0]}.${parts[1]}`)
  );
  if (!ok) throw new Error("assinatura");
  if (!["https://accounts.google.com", "accounts.google.com"].includes(claims.iss)) throw new Error("emissor");
  if (claims.aud !== env.GOOGLE_CLIENT_ID) throw new Error("público");
  if (!claims.exp || claims.exp < Date.now() / 1000) throw new Error("expirado");
  if (!claims.sub) throw new Error("sem sub");
  if (claims.email && claims.email_verified === false) throw new Error("e-mail não verificado");
  return claims;
}

/* ---------- banco (D1) ---------- */
let schemaReady = false;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, google_sub TEXT NOT NULL UNIQUE, email TEXT, name TEXT, picture TEXT, created_at INTEGER NOT NULL, last_login INTEGER NOT NULL)"
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS progress (user_id INTEGER NOT NULL, profile TEXT NOT NULL, data TEXT NOT NULL, client_updated INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, profile), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)"
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, user_id INTEGER NOT NULL, hour INTEGER NOT NULL, tz INTEGER NOT NULL, last_sent TEXT, created_at INTEGER NOT NULL, FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)"
    ),
  ]);
  schemaReady = true;
}

const ready = (env) => !!(env.DB && env.GOOGLE_CLIENT_ID && env.SESSION_SECRET);

/* ---------- rotas ---------- */
async function currentUser(env, req) {
  const s = await readSession(env, req);
  if (!s) return null;
  return env.DB.prepare("SELECT id, name, email, picture FROM users WHERE id = ?").bind(s.uid).first();
}

function sameOrigin(req) {
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin;
}

async function handleApi(req, env) {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;

  if (path === "/api/config" && method === "GET") {
    return json({
      googleClientId: ready(env) ? env.GOOGLE_CLIENT_ID : null,
      vapidPublicKey: ready(env) && pushReady(env) ? env.VAPID_PUBLIC_KEY : null,
    });
  }
  if (!ready(env)) return fail(503, "Conta Google ainda não configurada.");
  await ensureSchema(env.DB);

  if (method !== "GET" && !sameOrigin(req)) return fail(403, "Origem não permitida.");

  if (path === "/api/me" && method === "GET") {
    const u = await currentUser(env, req);
    return json({ user: u ? { name: u.name, email: u.email, picture: u.picture } : null });
  }

  if (path === "/api/auth/google" && method === "POST") {
    let body;
    try { body = await req.json(); } catch { return fail(400, "Pedido inválido."); }
    let claims;
    try { claims = await verifyGoogleToken(env, body.credential); }
    catch { return fail(401, "Não foi possível validar o login do Google."); }
    const now = Math.floor(Date.now() / 1000);
    // Cria a conta no primeiro acesso; nos seguintes, atualiza nome, foto e último login.
    await env.DB.prepare(
      `INSERT INTO users (google_sub, email, name, picture, created_at, last_login) VALUES (?1, ?2, ?3, ?4, ?5, ?5)
       ON CONFLICT(google_sub) DO UPDATE SET email = ?2, name = ?3, picture = ?4, last_login = ?5`
    ).bind(claims.sub, claims.email || null, claims.name || null, claims.picture || null, now).run();
    const user = await env.DB.prepare("SELECT id, name, email, picture FROM users WHERE google_sub = ?").bind(claims.sub).first();
    const token = await signSession(env, user.id);
    return json({ user: { name: user.name, email: user.email, picture: user.picture } }, 200, {
      "set-cookie": cookieHeader(token, SESSION_DAYS * 86400, req),
    });
  }

  if (path === "/api/logout" && method === "POST") {
    return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0, req) });
  }

  const user = await currentUser(env, req);
  if (!user) return fail(401, "Entre com sua conta Google.");

  if (path === "/api/progress") {
    const profile = url.searchParams.get("profile") || "p1";
    if (!/^p\d{1,3}$/.test(profile)) return fail(400, "Perfil inválido.");

    if (method === "GET") {
      const row = await env.DB.prepare("SELECT data, client_updated, updated_at FROM progress WHERE user_id = ? AND profile = ?")
        .bind(user.id, profile).first();
      if (!row) return json({ data: null });
      return json({ data: row.data, clientUpdated: row.client_updated, updatedAt: row.updated_at });
    }

    if (method === "PUT") {
      const text = await req.text();
      if (text.length > MAX_PROGRESS_BYTES * 1.1) return fail(413, "Progresso grande demais.");
      let body;
      try { body = JSON.parse(text); } catch { return fail(400, "Pedido inválido."); }
      if (!body || typeof body.data !== "string" || body.data.length > MAX_PROGRESS_BYTES) return fail(400, "Dados inválidos.");
      try { JSON.parse(body.data); } catch { return fail(400, "Dados inválidos."); }
      const clientUpdated = Number.isFinite(body.clientUpdated) ? Math.floor(body.clientUpdated) : 0;
      const now = Math.floor(Date.now() / 1000);
      // Só grava se este aparelho for mais novo que o que já está salvo.
      const res = await env.DB.prepare(
        `INSERT INTO progress (user_id, profile, data, client_updated, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(user_id, profile) DO UPDATE SET data = ?3, client_updated = ?4, updated_at = ?5
         WHERE excluded.client_updated >= progress.client_updated`
      ).bind(user.id, profile, body.data, clientUpdated, now).run();
      if (res.meta && res.meta.changes === 0) {
        const row = await env.DB.prepare("SELECT data, client_updated, updated_at FROM progress WHERE user_id = ? AND profile = ?")
          .bind(user.id, profile).first();
        return json({ conflict: true, data: row.data, clientUpdated: row.client_updated, updatedAt: row.updated_at }, 409);
      }
      return json({ ok: true, updatedAt: now });
    }
    return fail(405, "Método não permitido.");
  }

  if (path === "/api/push/subscribe" && method === "POST") {
    if (!pushReady(env)) return fail(503, "Lembretes ainda não configurados.");
    let b;
    try { b = await req.json(); } catch { return fail(400, "Pedido inválido."); }
    const hour = Number(b.hour), tz = Number(b.tz);
    if (!validEndpoint(env, b.endpoint) || !Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(tz) || Math.abs(tz) > 14 * 60) return fail(400, "Dados inválidos.");
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ?").bind(user.id).first();
    if (count.n >= 10) return fail(400, "Muitos aparelhos com lembrete.");
    await env.DB.prepare(
      `INSERT INTO push_subs (endpoint, user_id, hour, tz, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(endpoint) DO UPDATE SET user_id = ?2, hour = ?3, tz = ?4`
    ).bind(b.endpoint, user.id, hour, tz, Math.floor(Date.now() / 1000)).run();
    return json({ ok: true });
  }

  if (path === "/api/push/unsubscribe" && method === "POST") {
    let b;
    try { b = await req.json(); } catch { return fail(400, "Pedido inválido."); }
    await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?").bind(String(b.endpoint || ""), user.id).run();
    return json({ ok: true });
  }

  if (path === "/api/account" && method === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM push_subs WHERE user_id = ?").bind(user.id),
      env.DB.prepare("DELETE FROM progress WHERE user_id = ?").bind(user.id),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(user.id),
    ]);
    return json({ ok: true }, 200, { "set-cookie": cookieHeader("", 0, req) });
  }

  return fail(404, "Rota não encontrada.");
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(req, env);
      } catch (e) {
        return fail(500, "Erro interno.");
      }
    }
    return env.ASSETS.fetch(req);
  },

  // Roda de hora em hora (cron em wrangler.jsonc): lembretes diários.
  async scheduled(_event, env, ctx) {
    if (!env.DB) return;
    await ensureSchema(env.DB);
    ctx.waitUntil(runReminders(env));
  },
};
