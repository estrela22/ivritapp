/* Números do painel de domínio. Tudo calculado a partir do estado salvo (S). */
(function (root) {
  var LRN = root.LRN;

  function addDays(day, n) { return new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10); }

  function window7(log, from, n) {
    var tot = 0, ok = 0;
    for (var i = 0; i < n; i++) { var d = log[addDays(from, -i)]; if (d) { tot += d.n; ok += d.ok; } }
    return { n: tot, ok: ok, pct: tot ? Math.round(ok / tot * 100) : null };
  }

  /**
   * S: estado; words: palavras aprendidas [{i,h,t,p}]; today: AAAA-MM-DD.
   * Fases: nova (<3 dias entre revisões), em estudo (3 a 20), dominada (21+).
   */
  function compute(S, words, today) {
    var box = S.box || {}, log = S.log || {};
    var fresh = 0, learning = 0, mastered = 0;
    words.forEach(function (w) {
      var c = box[w.i]; if (!c) return;
      if (c.iv >= 21) mastered++; else if (c.iv >= 3) learning++; else fresh++;
    });
    var weak = words.filter(function (w) {
      var c = box[w.i]; return c && ((c.l || 0) >= 2 || c.e < 2.2);
    }).sort(function (a, b) {
      var ca = box[a.i], cb = box[b.i];
      return ((cb.l || 0) - (ca.l || 0)) || (ca.e - cb.e);
    }).slice(0, 8);
    var thisWeek = window7(log, today, 7), lastWeek = window7(log, addDays(today, -7), 7);
    var trend = (thisWeek.pct != null && lastWeek.pct != null) ? thisWeek.pct - lastWeek.pct : null;
    var milestones = [10, 25, 50, 100, 250, 500, 1000, 2000, 3000];
    var next = milestones.filter(function (m) { return m > mastered; })[0] || null;
    return {
      total: fresh + learning + mastered, fresh: fresh, learning: learning, mastered: mastered,
      weak: weak, week: thisWeek, trend: trend, nextMilestone: next
    };
  }

  LRN.stats = { compute: compute, addDays: addDays };
})(typeof window !== 'undefined' ? window : globalThis);
