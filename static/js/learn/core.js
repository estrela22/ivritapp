/* Aprendizado: utilidades compartilhadas.
 * Todos os módulos de static/js/learn/ ficam no objeto global LRN.
 * Partes "puras" (sem DOM, sem estado do app) recebem tudo por parâmetro e têm testes em tests/js. */
(function (root) {
  var LRN = root.LRN || (root.LRN = {});

  var NIQQUD = /[֑-ׇ]/g;
  var PUNCT = /[.,!?;:"'()־׳״–—]/g;

  /** Hebraico sem pontos e sem pontuação, em minúsculas "neutras". */
  LRN.norm = function (h) {
    return String(h == null ? '' : h).replace(NIQQUD, '').replace(PUNCT, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
  };

  /** Troca letras finais pelas normais, para comparar escrita. */
  LRN.unfinal = function (h) {
    return String(h).replace(/ך/g, 'כ').replace(/ם/g, 'מ').replace(/ן/g, 'נ').replace(/ף/g, 'פ').replace(/ץ/g, 'צ');
  };

  LRN.esc = function (t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  LRN.rng = Math.random;

  /** Embaralha uma cópia (Fisher-Yates). */
  LRN.shuffle = function (arr, rng) {
    rng = rng || LRN.rng;
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  /** Data local AAAA-MM-DD de um timestamp. */
  LRN.dayOf = function (ms, tzOffsetMin) {
    return new Date(ms - (tzOffsetMin || 0) * 60000).toISOString().slice(0, 10);
  };
})(typeof window !== 'undefined' ? window : globalThis);
