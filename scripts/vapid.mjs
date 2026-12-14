// Gera as chaves do lembrete (VAPID). Rode uma vez: node scripts/vapid.mjs
import { generateKeyPairSync } from "node:crypto";

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const pub = publicKey.export({ format: "jwk" });
const priv = privateKey.export({ format: "jwk" });
const b64u = (b) => Buffer.from(b).toString("base64url");
const point = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, "base64url"), Buffer.from(pub.y, "base64url")]);

console.log("VAPID_PUBLIC_KEY  (variável, pode ficar no wrangler.jsonc):");
console.log(b64u(point));
console.log("\nVAPID_PRIVATE_KEY (SEGREDO, só no painel do Cloudflare ou 'wrangler secret put'):");
console.log(priv.d);
