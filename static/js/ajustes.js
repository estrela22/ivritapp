/* Ajustes de interface: menu único de atalhos e economia de bateria.
 * Carrega por último; só mexe no que já existe na página. */
(function () {
  'use strict';

  /* Menu de ajustes: junta Transliteração, Velocidade, Voz, Efeitos e Música em um só botão. */
  function setupMenu() {
    var hd = document.querySelector('.hd');
    if (!hd || document.getElementById('cfg')) return;
    var btn = document.createElement('button');
    btn.id = 'cfg'; btn.className = 'pf cg'; btn.type = 'button';
    btn.setAttribute('aria-label', 'Ajustes rápidos'); btn.setAttribute('aria-expanded', 'false');
    btn.textContent = '⚙';
    var pop = document.createElement('div');
    pop.id = 'cfgp'; pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', 'Ajustes rápidos');
    hd.querySelectorAll(':scope > .trb').forEach(function (b) { pop.appendChild(b); });
    hd.appendChild(btn); hd.appendChild(pop);
    function open(v) { hd.classList.toggle('cfg-open', v); btn.setAttribute('aria-expanded', v ? 'true' : 'false'); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); open(!hd.classList.contains('cfg-open')); });
    document.addEventListener('click', function (e) { if (!pop.contains(e.target)) open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });
  }

  /* Fundo animado: desliga com bateria baixa (menos de 20% e sem carregar). */
  function setupEco() {
    if (!navigator.getBattery) return;
    navigator.getBattery().then(function (b) {
      function upd() { document.documentElement.classList.toggle('eco', b.level < 0.2 && !b.charging); }
      b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd); upd();
    }).catch(function () {});
  }

  setupMenu();
  setupEco();
})();
