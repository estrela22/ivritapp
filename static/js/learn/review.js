/* Tela de Revisão: escolhe o modo de cada carta (modes.js), monta a fila (queue.js)
 * e mostra frases (sentences.js). Estado do app usado: S, Q, sh, G, grade, say, R, dueList. */
(function (root) {
  var LRN = root.LRN, esc = LRN.esc;
  var st = { q: null, id: null, mode: 'he', tiles: [], ans: [], res: null, spoken: null };
  var sdb = { key: '', db: null };

  /* ---------- frases ---------- */
  function sentenceDb() {
    var key = (S.txt || []).length + ':' + LT.length;
    if (sdb.key === key) return sdb.db;
    var src = [];
    D.forEach(function (d) { d.l.forEach(function (l) { if (l[1] && l[3]) src.push({ h: l[1], t: l[2], p: l[3] }); }); });
    AT().forEach(function (t) { if (t.h && t.p) src.push({ h: t.h, p: t.p }); });
    sdb = { key: key, db: LRN.sentences.build(src) };
    return sdb.db;
  }
  function sentenceFor(w) {
    var own = S.exs && S.exs[w.i];
    if (own && own.h) return { h: own.h, p: own.p || '', t: '', own: true };
    return LRN.sentences.find(sentenceDb(), w.h);
  }

  /* ---------- estado da carta atual ---------- */
  function reset() { st.id = null; st.spoken = null; }

  function enter(w) {
    st.q = Q; st.id = w.i;
    var sen = sentenceFor(w);
    st.mode = LRN.modes.pick({ dir: S.dir, card: S.box[w.i], word: w, hasSentence: !!sen, day: dayN });
    st.sen = sen;
    st.tiles = st.mode === 'build' ? LRN.modes.tiles(w) : [];
    st.ans = []; st.res = null;
  }

  function speakOnce(text) {
    if (st.spoken === st.id) return;
    st.spoken = st.id;
    setTimeout(function () { say(text); }, 150);
  }

  /* ---------- ações (chamadas pelos botões) ---------- */
  function setMode(v) { S.dir = v; sv(); reset(); R(); }
  function tap(i) {
    if (st.res !== null || st.tiles[i].u) return;
    var w = G(Q[0]);
    st.tiles[i].u = true; st.ans.push(i);
    if (st.ans.length === w.h.length) {
      var typed = st.ans.map(function (k) { return st.tiles[k].c; }).join('');
      st.res = LRN.modes.checkBuild(typed, w) ? 'ok' : 'wrong';
      sh = true;
    }
    R();
  }
  function undo() { if (st.res !== null) return; var i = st.ans.pop(); if (i !== undefined) st.tiles[i].u = false; R(); }
  function giveUp() { st.res = 'skip'; sh = true; R(); }
  function reveal() { sh = true; R(); if (S.ar) say(G(Q[0]).h); }
  function saveSentence(i) {
    var h = document.getElementById('lrn-sh').value.trim(), p = document.getElementById('lrn-sp').value.trim();
    if (!h) return;
    (S.exs = S.exs || {})[i] = { h: h, p: p };
    sv(); st.sen = null; reset(); st.id = i; st.sen = sentenceFor(G(i)); R();
  }
  function startList(ids) { LRN.queue.forced = ids; go('rev'); }

  /* ---------- fila ---------- */
  function takeQueue() {
    if (LRN.queue.forced) { var f = LRN.queue.forced; LRN.queue.forced = null; return f; }
    var left = Math.max(0, capR() - ((S.log[today] || {}).n || 0));
    return LRN.queue.build(dueList(), S.box, { limit: left });
  }

  /* ---------- telas ---------- */
  function modeBar() {
    var cur = S.dir || 'auto';
    return '<div class="lrn-modes" role="group" aria-label="Modo da revisão">' + LRN.modes.LIST.map(function (m) {
      return '<button class="lrn-chip' + (cur === m[0] ? ' on' : '') + '" onclick="LRN.review.setMode(\'' + m[0] + '\')">' + m[1] + '</button>';
    }).join('') + '</div>';
  }

  function front(w) {
    var h = esc(w.h);
    switch (st.mode) {
      case 'pt':
        return '<div class="lrn-prompt">' + esc(w.p) + '</div><div class="mut">Como se diz em hebraico?</div>';
      case 'audio':
        speakOnce(w.h);
        return '<button class="btn lrn-play" onclick="say(\'' + h + '\')">🔊 Ouvir de novo</button><div class="mut">Só o som: o que significa?</div>';
      case 'build':
        return '<div class="lrn-prompt">' + esc(w.p) + '</div><button class="ic" onclick="say(\'' + h + '\')" aria-label="Ouvir">🔊</button>' +
          '<div class="he lrn-built" aria-live="polite">' + (esc(st.ans.map(function (k) { return st.tiles[k].c; }).join('')) || '&nbsp;') + '</div>';
      case 'cloze':
        return '<div class="he lrn-sentence">' + esc(LRN.sentences.blank(st.sen, w.h) || st.sen.h) + '</div><div class="mut">' + esc(st.sen.p) + '</div><div class="mut">Qual palavra falta?</div>';
      default:
        return '<div class="he huge">' + h + '</div><button class="ic" onclick="say(\'' + h + '\')" aria-label="Ouvir">🔊</button>';
    }
  }

  function answer(w) {
    var banner = st.res === 'ok' ? '<div class="lrn-flag ok">Acertou</div>' : st.res === 'wrong' ? '<div class="lrn-flag no">Quase. A palavra é:</div>' : '';
    return banner + '<div class="he huge">' + esc(w.h) + '</div>' +
      '<button class="ic" onclick="say(\'' + esc(w.h) + '\')" aria-label="Ouvir">🔊</button>' +
      (w.t ? '<div class="mut tr">' + esc(w.t) + '</div>' : '') +
      '<div class="lrn-mean">' + esc(w.p) + '</div>';
  }

  function sentenceBox(w) {
    var s = st.sen, form = '';
    if (s) {
      form = '<div class="card lrn-sen"><div class="mut">' + (s.own ? 'Sua frase' : 'Em uma frase') + '</div>' +
        '<div class="he lrn-sentence">' + esc(s.h) + '</div><div class="mut">' + esc(s.p) + '</div>' +
        '<button class="ic" onclick="say(\'' + esc(s.h.replace(/'/g, '')) + '\')" aria-label="Ouvir a frase">🔊</button></div>';
    }
    return form + '<details class="lrn-own"><summary>' + (s && s.own ? 'Trocar minha frase' : 'Escrever minha frase com esta palavra') + '</summary>' +
      '<input id="lrn-sh" class="in he" dir="rtl" placeholder="Frase em hebraico"><input id="lrn-sp" class="in" placeholder="Tradução (opcional)">' +
      '<button class="btn alt" onclick="LRN.review.saveSentence(' + w.i + ')">Salvar frase</button></details>';
  }

  function tiles() {
    var done = st.res !== null;
    return '<div class="wt">' + st.tiles.map(function (t) {
      return '<button class="opt he wtile" ' + (t.u || done ? 'disabled' : '') + ' onclick="LRN.review.tap(' + t.i + ')">' + esc(t.c) + '</button>';
    }).join('') + '</div>' + (done ? '' : '<div class="two"><button class="btn alt" onclick="LRN.review.undo()">Desfazer</button><button class="btn alt" onclick="LRN.review.giveUp()">Não sei</button></div>');
  }

  function empty() {
    if (LRN.quick.finished()) return LRN.quick.doneView();
    var pend = dueList().length;
    return '<h2>Revisão</h2><div class="card c">' + (pend
      ? '<p>Limite diário de revisões atingido.</p><p class="mut">' + pend + ' cartas ficam para amanhã. Você pode aumentar o limite no Perfil.</p>'
      : '<p>Nada para revisar agora.</p><p class="mut">Adicione as palavras de hoje na aba Hoje. Cada acerto espaça a próxima revisão.</p>') + '</div>';
  }

  function view() {
    if (!Q) Q = takeQueue();
    if (!Q.length) return empty();
    var w = G(Q[0]), c = S.box[w.i];
    if (st.q !== Q || st.id !== w.i) enter(w);
    var fresh = Q.filter(function (i) { return S.box[i].r === 0; }).length, rest = Q.length - fresh;
    var sug = st.res ? LRN.modes.suggestGrade(st.res) : -1;
    var head = LRN.quick.active() ? LRN.quick.bar() : '<p class="kb mut">Atalhos: espaço mostra a resposta, 1 a 4 avalia, P ouve.</p>' + modeBar();
    return '<h2>Revisão</h2>' + head +
      '<div class="stat"><div><b>' + fresh + '</b><span class="mut">novas</span></div><div><b>' + rest + '</b><span class="mut">a revisar</span></div></div>' +
      '<div class="card c lrn-card lrn-' + st.mode + '">' + (sh ? answer(w) : front(w)) + '</div>' +
      (!sh && st.mode === 'build' ? tiles() : '') +
      (sh ? (st.mode === 'build' ? tiles() : '') + exb(w) + sentenceBox(w) +
        '<div class="g4">' + ['Errei', 'Difícil', 'Bom', 'Fácil'].map(function (t, g) {
          return '<button class="btn ' + (g ? '' : 'alt') + (g === sug ? ' lrn-sug' : '') + '" onclick="grade(' + g + ')">' + t + '<br><small>' + lbl(c, g) + '</small></button>';
        }).join('') + '</div>'
        : (st.mode === 'build' ? '' : '<button class="btn" onclick="LRN.review.reveal()">' + (st.mode === 'audio' ? 'Mostrar a palavra' : st.mode === 'cloze' ? 'Mostrar a palavra' : 'Mostrar resposta') + '</button>'));
  }

  LRN.review = { view: view, setMode: setMode, tap: tap, undo: undo, giveUp: giveUp, reveal: reveal, saveSentence: saveSentence, startList: startList, reset: reset, sentenceFor: sentenceFor };
})(window);

/* Ponto de ligação com app1.js: chamado no fim de grade(). */
LRN.afterGrade = function (g) {
  LRN.quick.onGrade(g);
  LRN.review.reset();
  LRN.quick.check();
};
