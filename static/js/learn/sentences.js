/* Frases para as palavras: usa só textos que já existem no app (diálogos, leituras e
 * textos do estudante) e as frases que o próprio estudante escreveu (S.exs). */
(function (root) {
  var LRN = root.LRN;
  var PREFIX = 'והבלמכש';
  var MAX_TOKENS = 12;

  function tokens(h) { var n = LRN.norm(h); return n ? n.split(' ') : []; }

  /** Divide hebraico e português em frases; só devolve pares quando os dois lados batem. */
  function pairUp(h, p) {
    var split = function (t) { return String(t).split(/(?<=[.!?])\s+/).map(function (x) { return x.trim(); }).filter(Boolean); };
    var a = split(h), b = split(p);
    if (a.length === b.length) return a.map(function (x, i) { return { h: x, p: b[i] }; });
    return [];
  }

  /** sources: [{h, p, t?}]. Cada fonte pode ter várias frases; as que não batem são ignoradas. */
  function build(sources) {
    var list = [], index = Object.create(null);
    sources.forEach(function (src) {
      var items = /[.!?]\s+\S/.test(src.h) ? pairUp(src.h, src.p) : [{ h: src.h, p: src.p }];
      items.forEach(function (it) {
        var tk = tokens(it.h);
        if (!tk.length || tk.length > MAX_TOKENS || !it.p) return;
        var id = list.length;
        list.push({ h: it.h, p: it.p, t: src.t || '', tokens: tk, norm: tk.join(' ') });
        tk.forEach(function (t) {
          (index[t] = index[t] || []).push(id);
          if (t.length >= 4 && PREFIX.indexOf(t[0]) >= 0) (index[t.slice(1)] = index[t.slice(1)] || []).push(id);
        });
      });
    });
    return { list: list, index: index };
  }

  /** Melhor frase (a mais curta) com a palavra; null se não houver. */
  function find(db, word) {
    var w = LRN.norm(word);
    if (!w) return null;
    var ids;
    if (w.indexOf(' ') >= 0) {
      ids = []; db.list.forEach(function (s, i) { if ((' ' + s.norm + ' ').indexOf(' ' + w + ' ') >= 0) ids.push(i); });
    } else ids = db.index[w] || [];
    var best = null;
    ids.forEach(function (i) { var s = db.list[i]; if (!best || s.tokens.length < best.tokens.length) best = s; });
    return best;
  }

  /** Troca a palavra por ____ na frase original (mantém pontos e pontuação do resto). */
  function blank(sentence, word) {
    var w = LRN.norm(word), done = false;
    var out = sentence.h.split(/(\s+)/).map(function (piece) {
      if (done || !piece.trim()) return piece;
      var t = LRN.norm(piece);
      var hit = t === w || (w.indexOf(' ') < 0 && t.length === w.length + 1 && PREFIX.indexOf(t[0]) >= 0 && t.slice(1) === w);
      if (!hit) return piece;
      done = true;
      var keep = t.length > w.length ? t[0] : '';
      return keep + '____' + (/[.,!?]$/.test(piece) ? piece.slice(-1) : '');
    }).join('');
    return done ? out : null;
  }

  LRN.sentences = { build: build, find: find, blank: blank, pairUp: pairUp };
})(typeof window !== 'undefined' ? window : globalThis);
