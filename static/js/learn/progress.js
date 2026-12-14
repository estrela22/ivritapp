/* Painel "Seu domínio" na aba Baralho. Números vêm de stats.js. */
(function (root) {
  var LRN = root.LRN, esc = LRN.esc;

  function view() {
    var r = LRN.stats.compute(S, learnedList(), today);
    if (!r.total) return '';
    var pct = function (n) { return r.total ? (n / r.total * 100).toFixed(1) : 0; };
    var trend = r.trend == null ? '' : r.trend > 0 ? ' <span class="lrn-up">↑ ' + r.trend + ' pontos</span>' : r.trend < 0 ? ' <span class="lrn-down">↓ ' + Math.abs(r.trend) + ' pontos</span>' : ' <span class="mut">igual à semana passada</span>';
    var goal = r.nextMilestone
      ? '<div class="lrn-goal"><div class="row"><span>Próxima meta</span><b>' + r.mastered + ' de ' + r.nextMilestone + ' dominadas</b></div><div class="bar"><i style="width:' + Math.min(100, r.mastered / r.nextMilestone * 100) + '%"></i></div></div>' : '';
    var weak = r.weak.length
      ? '<h3>Palavras que mais travam</h3><div class="lrn-weak">' + r.weak.map(function (w) {
        return '<div class="lrn-weakrow"><span class="he">' + esc(w.h) + '</span><span class="mut">' + esc(w.p) + '</span><button class="ic" onclick="say(\'' + esc(w.h) + '\')" aria-label="Ouvir">🔊</button></div>';
      }).join('') + '</div><button class="btn alt" onclick="LRN.review.startList([' + r.weak.map(function (w) { return w.i; }).join(',') + '])">Treinar estas ' + r.weak.length + '</button>'
      : '<p class="mut">Nenhuma palavra travando agora.</p>';
    return '<h2>Seu domínio</h2><div class="card lrn-mastery">' +
      '<div class="lrn-seg" role="img" aria-label="' + r.mastered + ' dominadas, ' + r.learning + ' em estudo, ' + r.fresh + ' novas"><i class="m" style="width:' + pct(r.mastered) + '%"></i><i class="l" style="width:' + pct(r.learning) + '%"></i><i class="f" style="width:' + pct(r.fresh) + '%"></i></div>' +
      '<div class="lrn-legend"><span><i class="m"></i><b>' + r.mastered + '</b> dominadas</span><span><i class="l"></i><b>' + r.learning + '</b> em estudo</span><span><i class="f"></i><b>' + r.fresh + '</b> novas</span></div>' +
      '<p class="mut">Dominada: a próxima revisão fica 21 dias ou mais longe.</p>' +
      (r.week.n ? '<div class="row"><span>Acertos nos últimos 7 dias</span><b>' + r.week.pct + '%</b></div><p class="mut" style="margin:2px 0 8px">' + r.week.n + ' revisões' + trend + '</p>' : '') +
      goal + '</div>' + weak;
  }

  LRN.progress = { view: view };
})(window);
