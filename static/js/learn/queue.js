/* Fila de revisão intercalada: mistura cartas difíceis, médias e novas em vez de
 * mostrar tudo de um tipo em seguida. */
(function (root) {
  var LRN = root.LRN;

  /** Classifica uma carta (objeto de S.box). */
  function kind(c) {
    if (c.r === 0) return 'fresh';                       // ainda não foi revista com sucesso
    if ((c.l || 0) >= 2 || c.e < 2.2) return 'weak';     // erra muito
    return 'steady';
  }

  /**
   * ids: cartas vencidas; box: S.box; opts.limit: máximo; opts.rng: aleatório.
   * Padrão: difícil, estável, nova, estável, difícil, nova... (listas vazias são puladas).
   */
  function build(ids, box, opts) {
    opts = opts || {};
    var rng = opts.rng || LRN.rng;
    var g = { weak: [], steady: [], fresh: [] };
    ids.forEach(function (id) { if (box[id]) g[kind(box[id])].push(id); });
    Object.keys(g).forEach(function (k) { g[k] = LRN.shuffle(g[k], rng); });
    var order = ['weak', 'steady', 'fresh', 'steady'], out = [], guard = 0;
    while ((g.weak.length || g.steady.length || g.fresh.length) && guard++ < 100000) {
      for (var i = 0; i < order.length; i++) {
        var list = g[order[i]];
        if (list.length) out.push(list.shift());
      }
    }
    return typeof opts.limit === 'number' ? out.slice(0, Math.max(0, opts.limit)) : out;
  }

  LRN.queue = { build: build, kind: kind, forced: null };
})(typeof window !== 'undefined' ? window : globalThis);
