/* Lembrete diário por notificação. Precisa de conta Google (o servidor guarda o horário)
 * e do app com permissão de notificações. O servidor só avisa se a pessoa ainda não estudou hoje. */
(function (root) {
  var LRN = root.LRN, esc = LRN.esc;
  var ui = { busy: false, err: "", perm: null };

  function supported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function key() { return ACC && ACC.cfg && ACC.cfg.vapidPublicKey; }
  function state() { return S.rm || { on: 0, hour: 20 }; }

  function b64ToBytes(b64) {
    var pad = '='.repeat((4 - b64.length % 4) % 4), raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function post(path, body) {
    return fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.__status = r.status; return j; }); });
  }

  function send(sub) {
    return post('/api/push/subscribe', { endpoint: sub.endpoint, hour: state().hour, tz: new Date().getTimezoneOffset() });
  }

  function rerender() { try { R_(); } catch (e) {} }
  function R_() { window.R(); }

  async function enable() {
    ui.err = ''; ui.busy = true; rerender();
    try {
      var perm = await Notification.requestPermission();
      ui.perm = perm;
      if (perm !== 'granted') { ui.err = 'As notificações estão bloqueadas neste navegador. Libere nas configurações do site.'; return; }
      var reg = await navigator.serviceWorker.ready;
      var sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key()) });
      var r = await send(sub);
      if (r.__status !== 200) { ui.err = r.error || 'Não foi possível ativar agora.'; return; }
      S.rm = { on: 1, hour: state().hour }; sv();
    } catch (e) { ui.err = 'Este aparelho não permite lembretes aqui.'; }
    finally { ui.busy = false; rerender(); }
  }

  async function disable() {
    ui.busy = true; rerender();
    try {
      var reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
      if (sub) { await post('/api/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    } catch (e) {}
    S.rm = { on: 0, hour: state().hour }; sv(); ui.busy = false; rerender();
  }

  async function setHour(h) {
    S.rm = { on: state().on, hour: +h }; sv();
    if (!state().on) return rerender();
    try { var reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await send(sub); } catch (e) {}
    rerender();
  }

  /** Mantém o fuso em dia (horário de verão, viagem) sem a pessoa fazer nada. */
  async function refresh() {
    if (!supported() || !state().on || !(ACC && ACC.user)) return;
    try { var reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) await send(sub); } catch (e) {}
  }

  function view() {
    if (!ACC || !ACC.cfg || !key()) return '';
    var s = state(), body;
    if (!supported()) body = '<p class="mut">Este navegador não permite lembretes. No iPhone, instale o app na tela inicial primeiro.</p>';
    else if (!ACC.user) body = '<p class="mut">Entre com sua conta Google para receber um lembrete no horário que escolher.</p>';
    else {
      var hours = ''; for (var h = 6; h <= 23; h++) hours += '<option value="' + h + '"' + (h === s.hour ? ' selected' : '') + '>' + (h < 10 ? '0' : '') + h + ':00</option>';
      body = '<p class="mut" style="margin:0 0 10px">Uma notificação por dia, só se você ainda não tiver estudado.</p>' +
        '<div class="row"><label for="lrn-hour">Horário</label><select id="lrn-hour" class="in" style="width:auto" onchange="LRN.reminders.setHour(this.value)">' + hours + '</select></div>' +
        '<button class="btn ' + (s.on ? 'alt' : '') + '" ' + (ui.busy ? 'disabled' : '') + ' onclick="LRN.reminders.' + (s.on ? 'disable' : 'enable') + '()">' + (s.on ? 'Desativar lembrete' : 'Ativar lembrete') + '</button>' +
        (ui.err ? '<p class="mut">' + esc(ui.err) + '</p>' : '');
    }
    return '<h2>Lembrete diário</h2><div class="card">' + body + '</div>';
  }

  /* Notificação aberta: o link do aviso leva a #rapido, que começa a sessão de 5 minutos. */
  function openFromHash() {
    if (location.hash === '#rapido' && S.name) { history.replaceState(null, '', location.pathname); LRN.quick.start(); }
  }
  window.addEventListener('hashchange', openFromHash);
  window.addEventListener('load', function () { setTimeout(function () { openFromHash(); refresh(); }, 1200); });

  LRN.reminders = { view: view, enable: enable, disable: disable, setHour: setHour, refresh: refresh };
})(window);
