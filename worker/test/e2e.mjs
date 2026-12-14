// Teste de ponta a ponta: sobe o Worker local (wrangler dev) com um "Google" falso
// (servidor de chaves JWKS próprio) e exercita login, progresso e exclusão da conta.
import { spawn } from "node:child_process";
import { generateKeyPairSync, createSign, createVerify } from "node:crypto";
import http from "node:http";
import assert from "node:assert/strict";

const PORT = 8787, JWKS_PORT = 8788, CLIENT = "test-client.apps.googleusercontent.com";
const BASE = `http://127.0.0.1:${PORT}`;
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const b64u = (b) => Buffer.from(b).toString("base64url");

function token(over = {}, kid = "k1") {
  const h = b64u(JSON.stringify({ alg: "RS256", kid, typ: "JWT" }));
  const p = b64u(JSON.stringify({
    iss: "https://accounts.google.com", aud: CLIENT, sub: "sub-123", email: "ana@example.com",
    email_verified: true, name: "Ana", picture: "https://x/y.png", exp: Math.floor(Date.now() / 1000) + 3600, ...over,
  }));
  const s = createSign("RSA-SHA256").update(`${h}.${p}`).sign(privateKey);
  return `${h}.${p}.${b64u(s)}`;
}

// Lembrete: chaves VAPID de teste e um "serviço de push" falso que guarda o que recebe.
const vapid = generateKeyPairSync("ec", { namedCurve: "P-256" });
const vj = vapid.publicKey.export({ format: "jwk" });
const VAPID_PUB = Buffer.concat([Buffer.from([4]), Buffer.from(vj.x, "base64url"), Buffer.from(vj.y, "base64url")]).toString("base64url");
const VAPID_PRIV = vapid.privateKey.export({ format: "jwk" }).d;
const PUSH_PORT = 8789, pushes = [];
const pushSrv = http.createServer((req, res) => { pushes.push({ url: req.url, auth: req.headers.authorization, ttl: req.headers.ttl }); res.statusCode = req.url.includes("morto") ? 410 : 201; res.end(); }).listen(PUSH_PORT);

const jwks = http.createServer((_, res) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ keys: [jwk] })); }).listen(JWKS_PORT);
const dev = spawn("npx", ["wrangler", "dev", "--local", "--port", String(PORT), "--persist-to", "/tmp/ivrit-e2e-state",
  "--var", `GOOGLE_CLIENT_ID:${CLIENT}`, "--var", "SESSION_SECRET:segredo-de-teste-com-bastante-entropia",
  "--var", `GOOGLE_JWKS_URL:http://127.0.0.1:${JWKS_PORT}/certs`,
  "--var", `VAPID_PUBLIC_KEY:${VAPID_PUB}`, "--var", `VAPID_PRIVATE_KEY:${VAPID_PRIV}`, "--var", "ALLOW_INSECURE_PUSH:1", "--test-scheduled"], { stdio: ["ignore", "pipe", "pipe"] });
let log = ""; dev.stdout.on("data", (d) => (log += d)); dev.stderr.on("data", (d) => (log += d));

async function waitUp() {
  for (let i = 0; i < 90; i++) {
    try { if ((await fetch(`${BASE}/api/config`)).ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("Worker não subiu:\n" + log.slice(-2000));
}

let cookie = "";
const api = async (path, { method = "GET", body, headers = {}, auth = true } = {}) => {
  const r = await fetch(BASE + path, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "content-type": "application/json", ...(auth && cookie ? { cookie } : {}), ...headers },
  });
  const sc = r.headers.get("set-cookie");
  if (sc) cookie = sc.split(";")[0].endsWith("=") ? "" : sc.split(";")[0];
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j, headers: r.headers };
};

let failed = 0;
const t = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.log("FAIL", name, "\n   ", e.message); } };

try {
  await waitUp();
  await t("config traz o client id", async () => assert.equal((await api("/api/config")).body.googleClientId, CLIENT));
  await t("página inicial é servida", async () => { const r = await fetch(BASE + "/"); assert.equal(r.status, 200); assert.match(await r.text(), /Hebraico/); });
  await t("sem login, /api/me é nulo", async () => assert.equal((await api("/api/me")).body.user, null));
  await t("progresso exige login", async () => assert.equal((await api("/api/progress")).status, 401));
  await t("token inválido é recusado", async () => assert.equal((await api("/api/auth/google", { method: "POST", body: { credential: "abc.def.ghi" } })).status, 401));
  await t("público (aud) errado é recusado", async () => assert.equal((await api("/api/auth/google", { method: "POST", body: { credential: token({ aud: "outro" }) } })).status, 401));
  await t("token expirado é recusado", async () => assert.equal((await api("/api/auth/google", { method: "POST", body: { credential: token({ exp: 1 }) } })).status, 401));
  await t("chave desconhecida é recusada", async () => assert.equal((await api("/api/auth/google", { method: "POST", body: { credential: token({}, "zzz") } })).status, 401));
  await t("origem de outro site é recusada", async () => assert.equal((await api("/api/auth/google", { method: "POST", body: { credential: token() }, headers: { origin: "https://malicioso.example" } })).status, 403));
  await t("login cria a conta e abre a sessão", async () => {
    const r = await api("/api/auth/google", { method: "POST", body: { credential: token() } });
    assert.equal(r.status, 200); assert.equal(r.body.user.email, "ana@example.com");
    assert.match(r.headers.get("set-cookie"), /HttpOnly/); assert.match(r.headers.get("set-cookie"), /SameSite=Lax/);
    assert.equal((await api("/api/me")).body.user.name, "Ana");
  });
  await t("cookie adulterado não vale", async () => {
    const bad = cookie.slice(0, -3) + "AAA";
    assert.equal((await api("/api/me", { headers: { cookie: bad }, auth: false })).body.user, null);
  });
  await t("sem progresso salvo ainda", async () => assert.equal((await api("/api/progress?profile=p1")).body.data, null));
  const dados = JSON.stringify({ name: "Ana", box: { 1: { b: 1 } } });
  await t("salvar progresso", async () => assert.equal((await api("/api/progress?profile=p1", { method: "PUT", body: { data: dados, clientUpdated: 1000 } })).status, 200));
  await t("ler progresso", async () => { const r = await api("/api/progress?profile=p1"); assert.equal(r.body.data, dados); assert.equal(r.body.clientUpdated, 1000); });
  await t("aparelho desatualizado leva 409 com os dados do servidor", async () => {
    const r = await api("/api/progress?profile=p1", { method: "PUT", body: { data: JSON.stringify({ velho: 1 }), clientUpdated: 500 } });
    assert.equal(r.status, 409); assert.equal(r.body.data, dados);
  });
  await t("aparelho mais novo sobrescreve", async () => {
    const novo = JSON.stringify({ name: "Ana", box: { 2: { b: 2 } } });
    assert.equal((await api("/api/progress?profile=p1", { method: "PUT", body: { data: novo, clientUpdated: 2000 } })).status, 200);
    assert.equal((await api("/api/progress?profile=p1")).body.data, novo);
  });
  await t("perfis são separados", async () => {
    await api("/api/progress?profile=p2", { method: "PUT", body: { data: "{}", clientUpdated: 1 } });
    assert.notEqual((await api("/api/progress?profile=p2")).body.data, (await api("/api/progress?profile=p1")).body.data);
  });
  await t("perfil e dados inválidos são recusados", async () => {
    assert.equal((await api("/api/progress?profile=../x")).status, 400);
    assert.equal((await api("/api/progress?profile=p1", { method: "PUT", body: { data: "não é json", clientUpdated: 3 } })).status, 400);
  });
  await t("entrar de novo não duplica a conta e mantém o progresso", async () => {
    const velho = cookie; cookie = "";
    assert.equal((await api("/api/auth/google", { method: "POST", body: { credential: token({ name: "Ana Maria" }) } })).status, 200);
    assert.equal((await api("/api/me")).body.user.name, "Ana Maria");
    assert.ok((await api("/api/progress?profile=p1")).body.data);
  });
  await t("sair encerra a sessão", async () => { await api("/api/logout", { method: "POST" }); assert.equal((await api("/api/me")).body.user, null); });
  await t("excluir conta apaga tudo", async () => {
    await api("/api/auth/google", { method: "POST", body: { credential: token() } });
    assert.equal((await api("/api/account", { method: "DELETE" })).status, 200);
    assert.equal((await api("/api/me")).body.user, null);
    await api("/api/auth/google", { method: "POST", body: { credential: token() } });
    assert.equal((await api("/api/progress?profile=p1")).body.data, null);
  });

  /* ---------- lembrete diário ---------- */
  const hourNow = () => new Date().getUTCHours();
  const runCron = () => fetch(`${BASE}/cdn-cgi/handler/scheduled`).then((r) => r.text());
  const ep = (n) => `http://127.0.0.1:${PUSH_PORT}/push/${n}`;
  await t("config traz a chave pública do lembrete", async () => assert.equal((await api("/api/config")).body.vapidPublicKey, VAPID_PUB));
  await t("lembrete exige login", async () => { cookie = ""; assert.equal((await api("/api/push/subscribe", { method: "POST", body: { endpoint: ep("a"), hour: 20, tz: 180 } })).status, 401); });
  await api("/api/auth/google", { method: "POST", body: { credential: token() } });
  await t("lembrete recusa endereço e dados inválidos", async () => {
    for (const body of [{ endpoint: "http://evil.example/x", hour: 20, tz: 0 }, { endpoint: ep("a"), hour: 25, tz: 0 }, { endpoint: ep("a"), hour: 20, tz: 99999 }, { endpoint: "lixo", hour: 20, tz: 0 }])
      assert.equal((await api("/api/push/subscribe", { method: "POST", body })).status, 400);
  });
  await t("sem progresso de hoje, o cron envia o aviso com VAPID válido", async () => {
    assert.equal((await api("/api/push/subscribe", { method: "POST", body: { endpoint: ep("ana"), hour: hourNow(), tz: 0 } })).status, 200);
    pushes.length = 0; await runCron();
    assert.equal(pushes.length, 1);
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(pushes[0].auth); assert.ok(m, "cabeçalho Authorization");
    assert.equal(m[2], VAPID_PUB);
    const [h, p, sig] = m[1].split(".");
    assert.equal(JSON.parse(Buffer.from(h, "base64url")).alg, "ES256");
    const claims = JSON.parse(Buffer.from(p, "base64url"));
    assert.equal(claims.aud, `http://127.0.0.1:${PUSH_PORT}`);
    assert.ok(claims.exp > Date.now() / 1000);
    const ok = createVerify("SHA256").update(`${h}.${p}`).verify({ key: vapid.publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url"));
    assert.ok(ok, "assinatura do JWT");
  });
  await t("no mesmo dia não envia de novo", async () => { pushes.length = 0; await runCron(); assert.equal(pushes.length, 0); });
  await t("quem já estudou hoje não é avisado", async () => {
    const hoje = new Date().toISOString().slice(0, 10);
    await api("/api/progress?profile=p1", { method: "PUT", body: { data: JSON.stringify({ done: { [hoje]: ["revisao"] } }), clientUpdated: 9e12 } });
    await api("/api/push/subscribe", { method: "POST", body: { endpoint: ep("estudou"), hour: hourNow(), tz: 0 } });
    pushes.length = 0; await runCron();
    assert.equal(pushes.filter((p) => p.url.includes("estudou")).length, 0);
  });
  await t("horário diferente não envia", async () => {
    await api("/api/push/subscribe", { method: "POST", body: { endpoint: ep("outra-hora"), hour: (hourNow() + 5) % 24, tz: 0 } });
    pushes.length = 0; await runCron(); assert.equal(pushes.filter((p) => p.url.includes("outra-hora")).length, 0);
  });
  await t("assinatura morta (410) é apagada", async () => {
    await api("/api/progress?profile=p1", { method: "PUT", body: { data: "{}", clientUpdated: 9e12 + 1 } });
    await api("/api/push/subscribe", { method: "POST", body: { endpoint: ep("morto"), hour: hourNow(), tz: 0 } });
    pushes.length = 0; await runCron();
    assert.equal(pushes.filter((p) => p.url.includes("morto")).length, 1);
    pushes.length = 0; await runCron();
    assert.equal(pushes.filter((p) => p.url.includes("morto")).length, 0, "não tenta de novo");
  });
  await t("desativar apaga a assinatura", async () => {
    assert.equal((await api("/api/push/unsubscribe", { method: "POST", body: { endpoint: ep("ana") } })).status, 200);
  });
  await t("excluir conta apaga os lembretes", async () => {
    await api("/api/push/subscribe", { method: "POST", body: { endpoint: ep("final"), hour: hourNow(), tz: 0 } });
    assert.equal((await api("/api/account", { method: "DELETE" })).status, 200);
    pushes.length = 0; await runCron(); assert.equal(pushes.length, 0);
  });
} finally {
  dev.kill("SIGTERM"); jwks.close(); pushSrv.close();
}
console.log(failed ? `\n${failed} teste(s) falharam` : "\nTodos os testes passaram");
process.exit(failed ? 1 : 0);
