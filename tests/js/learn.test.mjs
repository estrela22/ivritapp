// Testes dos módulos puros de static/js/learn (rodam com: node --test tests/js)
import { test } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../static/js/learn");
const ctx = vm.createContext({ console });
for (const f of ["core", "sentences", "queue", "modes", "stats"]) vm.runInContext(fs.readFileSync(path.join(dir, f + ".js"), "utf8"), ctx);
const LRN = vm.runInContext("LRN", ctx);
const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

test("norm tira pontos e pontuação", () => {
  assert.equal(LRN.norm("שָׁלוֹם, מַה שְׁלוֹמְךָ?"), "שלום מה שלומך");
  assert.equal(LRN.unfinal("שלום"), "שלומ");
});

test("shuffle mantém os elementos e não altera a entrada", () => {
  const a = [1, 2, 3, 4, 5], b = LRN.shuffle(a, seeded(3));
  assert.equal([...b].sort().join(","), "1,2,3,4,5");
  assert.deepEqual(a, [1, 2, 3, 4, 5]);
});

test("frases: acha a mais curta, com prefixo, e ignora quando não há", () => {
  const db = LRN.sentences.build([
    { h: "אני אוהב את הבית הגדול שלנו מאוד", p: "Eu amo a nossa casa grande." },
    { h: "הבית יפה.", p: "A casa é bonita." },
    { h: "שלום, מה שלומך?", p: "Olá, como vai?", t: "shalom" },
  ]);
  const s = LRN.sentences.find(db, "בית");
  assert.equal(s.p, "A casa é bonita.");
  assert.equal(LRN.sentences.find(db, "שלום").t, "shalom");
  assert.equal(LRN.sentences.find(db, "מים"), null);
  assert.equal(LRN.sentences.find(db, "ב"), null); // palavra de 1 letra não casa por prefixo
});

test("frases: texto com várias frases só entra se as contagens baterem", () => {
  const ok = LRN.sentences.build([{ h: "אני גר בעיר. יש לי בית.", p: "Moro na cidade. Tenho uma casa." }]);
  assert.equal(ok.list.length, 2);
  const bad = LRN.sentences.build([{ h: "אני גר בעיר. יש לי בית.", p: "Moro na cidade e tenho uma casa." }]);
  assert.equal(bad.list.length, 0);
});

test("frases: lacuna troca só a palavra certa e guarda a pontuação", () => {
  const db = LRN.sentences.build([{ h: "הבית יפה.", p: "A casa é bonita." }]);
  const s = db.list[0];
  assert.equal(LRN.sentences.blank(s, "בית"), "ה____ יפה.");
  assert.equal(LRN.sentences.blank(s, "יפה"), "הבית ____.");
  assert.equal(LRN.sentences.blank(s, "מים"), null);
});

test("fila: intercala difíceis, estáveis e novas e respeita o limite", () => {
  const box = {};
  const mk = (id, c) => (box[id] = { e: 2.5, iv: 5, r: 3, l: 0, ...c });
  [1, 2, 3].forEach((i) => mk(i, { l: 3 }));      // difíceis
  [4, 5, 6].forEach((i) => mk(i, {}));            // estáveis
  [7, 8, 9].forEach((i) => mk(i, { r: 0, iv: 0 })); // novas
  const q = LRN.queue.build([1, 2, 3, 4, 5, 6, 7, 8, 9], box, { rng: seeded(7) });
  assert.equal(q.length, 9);
  assert.equal(new Set(q).size, 9);
  const kinds = q.map((id) => LRN.queue.kind(box[id]));
  assert.deepEqual(Array.from(kinds.slice(0, 4)), ["weak", "steady", "fresh", "steady"]);
  assert.notDeepEqual(Array.from(kinds.slice(0, 3)), ["fresh", "fresh", "fresh"]);
  assert.equal(LRN.queue.build([1, 2, 3, 4, 5, 6, 7, 8, 9], box, { limit: 4 }).length, 4);
  assert.equal(LRN.queue.build([], box).length, 0);
  assert.equal(LRN.queue.build([99], box).length, 0); // id sem carta é ignorado
});

test("modos: automático fica mais difícil com a maturidade", () => {
  const w = { i: 2, h: "בית", t: "bayit", p: "casa" };
  const pick = (card, extra = {}) => LRN.modes.pick({ dir: "auto", card, word: w, hasSentence: false, day: 0, ...extra });
  assert.equal(pick({ iv: 0, r: 0 }), "he");
  assert.equal(pick({ iv: 1, r: 1 }), "he");
  assert.equal(pick({ iv: 4, r: 2 }), "audio");
  assert.equal(pick({ iv: 4, r: 2 }, { hasSentence: true }), "cloze");
  assert.equal(pick({ iv: 10, r: 3 }), "build");         // id par e palavra curta
  assert.equal(pick({ iv: 30, r: 5 }), "audio");
  const longW = { i: 3, h: "משפחתי", t: "", p: "" };
  assert.equal(LRN.modes.pick({ dir: "auto", card: { iv: 10, r: 3 }, word: longW }), "pt");
});

test("modos: escolha manual cai para um modo possível", () => {
  const phrase = { i: 1, h: "בוקר טוב", t: "", p: "bom dia" };
  assert.equal(LRN.modes.pick({ dir: "build", card: { iv: 5, r: 2 }, word: phrase }), "pt");
  assert.equal(LRN.modes.pick({ dir: "cloze", card: { iv: 5, r: 2 }, word: phrase, hasSentence: false }), "pt");
  assert.equal(LRN.modes.pick({ dir: "audio", card: { iv: 5, r: 2 }, word: phrase }), "audio");
});

test("modos: misto só usa modos disponíveis e varia", () => {
  const seen = new Set();
  for (let i = 0; i < 20; i++) seen.add(LRN.modes.pick({ dir: "mix", card: { iv: 5, r: 2 }, word: { i, h: "בית", t: "", p: "" }, hasSentence: false }));
  assert.ok(!seen.has("cloze"));
  assert.ok(seen.size >= 3);
});

test("montar palavra: letras certas + distratoras, e conferência ignora letra final", () => {
  const w = { i: 1, h: "שלום" };
  const t = LRN.modes.tiles(w, seeded(5));
  assert.equal(t.length, 6);
  const letters = "שלום".split("");
  letters.forEach((c) => assert.ok(t.some((x) => x.c === c)));
  assert.ok(LRN.modes.checkBuild("שלום", w));
  assert.ok(LRN.modes.checkBuild("שלומ", w));
  assert.ok(!LRN.modes.checkBuild("שומל", w));
  assert.equal(LRN.modes.suggestGrade("ok"), 2);
  assert.equal(LRN.modes.suggestGrade("wrong"), 0);
});

test("estatísticas: fases, palavras difíceis, tendência e próxima meta", () => {
  const words = [1, 2, 3, 4, 5].map((i) => ({ i, h: "x" + i, t: "", p: "" }));
  const S = {
    box: { 1: { iv: 30, e: 2.5, l: 0 }, 2: { iv: 8, e: 2.5, l: 0 }, 3: { iv: 1, e: 2.0, l: 4 }, 4: { iv: 0, e: 1.5, l: 1 }, 5: { iv: 25, e: 2.8 } },
    log: { "2026-12-14": { n: 10, ok: 9 }, "2026-12-10": { n: 10, ok: 8 }, "2026-12-05": { n: 10, ok: 6 } },
  };
  const r = LRN.stats.compute(S, words, "2026-12-14");
  assert.equal(r.total, 5);
  assert.equal(r.mastered, 2);
  assert.equal(r.learning, 1);
  assert.equal(r.fresh, 2);
  assert.equal(r.weak.map((w) => w.i).join(","), "3,4");
  assert.equal(r.week.pct, 85);
  assert.equal(r.trend, 25);
  assert.equal(r.nextMilestone, 10);
  assert.equal(LRN.stats.compute({}, [], "2026-12-14").trend, null);
});
