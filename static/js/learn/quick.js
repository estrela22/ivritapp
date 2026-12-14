/* Sessão rápida de 5 minutos: poucas cartas (intercaladas) e, se couber, 2 palavras novas. */
(function (root) {
  var LRN = root.LRN, st = null;
  var MAX_CARDS = 8, MAX_NEW = 2;

  function plan() {
    var due = LRN.queue.build(dueList(), S.box, { limit: MAX_CARDS });
    var room = Math.max(0, Math.min(MAX_NEW, MAX_CARDS + MAX_NEW - due.length));
    var fresh = room ? todayWords().filter(function (w) { return !S.box[w.i]; }).slice(0, room) : [];
    return { due: due, fresh: fresh };
  }

  function card() {
    var p = plan(), n = p.due.length + p.fresh.length;
    if (!n) return '';
    return '<div class="card lrn-quick"><div class="lrn-quick-t"><b>Só 5 minutos</b><span class="mut">' + n + (n === 1 ? ' carta' : ' cartas') + ' misturadas' +
      (p.fresh.length ? ', com ' + p.fresh.length + (p.fresh.length === 1 ? ' palavra nova' : ' palavras novas') : '') + '</span></div>' +
      '<button class="btn" onclick="LRN.quick.start()">Começar</button></div>';
  }

  function start() {
    var p = plan();
    p.fresh.forEach(function (w) { S.box[w.i] = newBox(); });
    var ids = p.due.slice();
    p.fresh.forEach(function (w, k) { ids.splice(Math.min(ids.length, 2 + k * 3), 0, w.i); }); // novas entram no meio
    if (!ids.length) return;
    st = { total: ids.length, ok: 0, done: 0, t0: Date.now(), over: false };
    sv();
    LRN.queue.forced = ids;
    go('rev');
  }

  function onGrade(g) { if (!st || st.over) return; st.done++; if (g >= 2) st.ok++; }
  function active() { return !!st && !st.over; }
  function finished() { return !!st && st.over; }

  /** Chamado pela tela de revisão quando a fila acaba. */
  function finish() {
    if (!st || st.over) return;
    st.over = true; st.min = Math.max(1, Math.round((Date.now() - st.t0) / 60000));
    mark('revisao'); S.xp = (S.xp || 0) + 15; sv();
  }

  function bar() {
    var pct = st.total ? Math.round(st.done / st.total * 100) : 0;
    return '<div class="lrn-quickbar"><div class="row"><b>Sessão de 5 minutos</b><span class="mut">' + Math.min(st.done + 1, st.total) + ' de ' + st.total + '</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
  }

  function doneView() {
    return '<h2>Pronto!</h2><div class="card c"><div class="huge">' + st.ok + '/' + st.total + '</div><p>Você acertou ' + st.ok + ' de ' + st.total + ' em cerca de ' + st.min + (st.min === 1 ? ' minuto.' : ' minutos.') + '</p><p class="mut">+15 pontos. Voltar amanhã mantém a sequência.</p></div>' +
      '<button class="btn" onclick="LRN.quick.close();go(\'hoje\')">Voltar ao início</button>';
  }
  function close() { st = null; }

  /** Quando a fila esvazia, a revisão chama isto. */
  function check() { if (active() && Q && !Q.length) finish(); }

  LRN.quick = { card: card, start: start, onGrade: onGrade, active: active, finished: finished, bar: bar, doneView: doneView, close: close, check: check };
})(window);
