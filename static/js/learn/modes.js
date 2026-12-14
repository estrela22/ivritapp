/* Como cada carta da revisão é mostrada (o "modo").
 *  he     hebraico -> português       pt     português -> hebraico
 *  audio  só o som, sem ler           build  montar a palavra com as letras
 *  cloze  frase com a palavra faltando */
(function (root) {
  var LRN = root.LRN;

  var LIST = [
    ['auto', 'Automático'], ['he', 'Hebraico → PT'], ['pt', 'PT → hebraico'],
    ['audio', 'Só áudio'], ['build', 'Montar'], ['cloze', 'Frase'], ['mix', 'Misto']
  ];

  /** Palavras curtas e sem espaço servem para montar com letras. */
  function canBuild(word) { return !/ /.test(word.h) && word.h.length >= 2 && word.h.length <= 7; }

  var ALL = ['he', 'pt', 'audio', 'build', 'cloze'];

  /**
   * ctx: { dir, card (S.box[i]), word, hasSentence, day }
   * Automático: quanto mais firme a carta, mais difícil o modo.
   */
  function pick(ctx) {
    var dir = ctx.dir || 'auto', w = ctx.word, c = ctx.card || { iv: 0, r: 0 };
    var cb = canBuild(w);
    var ok = function (m) { return m === 'he' || m === 'pt' || m === 'audio' || (m === 'build' && cb) || (m === 'cloze' && ctx.hasSentence); };
    if (dir === 'mix') {
      var avail = ALL.filter(ok);
      return avail[(w.i + (ctx.day || 0)) % avail.length];
    }
    if (dir !== 'auto') return ok(dir) ? dir : (dir === 'cloze' || dir === 'build' ? 'pt' : 'he');
    var iv = c.iv || 0;
    if (c.r === 0 || iv < 3) return 'he';
    if (iv < 7) return ctx.hasSentence ? 'cloze' : 'audio';
    if (iv < 21) return cb && w.i % 2 === 0 ? 'build' : 'pt';
    var m = w.i % 2 === 0 ? 'audio' : (cb ? 'build' : 'pt');
    return ok(m) ? m : 'pt';
  }

  /** Letras para montar: as da palavra + até 2 distratoras. Devolve [{i,c,u}]. */
  function tiles(word, rng) {
    rng = rng || LRN.rng;
    var letters = word.h.split(''), pool = 'אבגדהוזחטיכלמנסעפצקרשת'.split('').filter(function (c) { return word.h.indexOf(c) < 0; });
    var extra = LRN.shuffle(pool, rng).slice(0, 2);
    return LRN.shuffle(letters.concat(extra), rng).map(function (c, i) { return { c: c, i: i, u: false }; });
  }

  /** Confere a montagem (ignora diferença entre letra final e normal). */
  function checkBuild(answer, word) { return LRN.unfinal(answer) === LRN.unfinal(word.h); }

  /** Nota sugerida depois da tentativa: acertou = Bom (2), errou ou não sabia = Errei (0). */
  function suggestGrade(result) { return result === 'ok' ? 2 : 0; }

  LRN.modes = { LIST: LIST, pick: pick, canBuild: canBuild, tiles: tiles, checkBuild: checkBuild, suggestGrade: suggestGrade };
})(typeof window !== 'undefined' ? window : globalThis);
