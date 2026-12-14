/* Conta Google e sincronização do progresso (servidor: Cloudflare Worker + D1). */
window.ACC = { cfg: null, user: null, at: '', err: '', applying: false, confirmDel: false, gsi: false };
(function () {
  var timer;
  function api(path, opt) {
    opt = opt || {};
    return fetch(path, {
      method: opt.method || 'GET', credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: opt.body === undefined ? undefined : JSON.stringify(opt.body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.__status = r.status; return j; }); });
  }
  function rerender() { try { if (typeof R === 'function') R(); } catch (e) {} }
  function hhmm() { return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function applyServer(res, motivo) {
    var o = JSON.parse(res.data);
    if (!o || typeof o !== 'object') return;
    ACC.applying = true;
    try {
      Object.keys(S).forEach(function (k) { delete S[k]; });
      Object.assign(S, o);
      S._u = res.clientUpdated || S._u || 0;
      fixS(); sv();
    } finally { ACC.applying = false; }
    window.msg = motivo || 'Progresso carregado da sua conta.';
    ACC.at = hhmm(); SV.db = true; SV.dbAt = ACC.at;
  }

  async function push() {
    if (!ACC.user || !Object.keys(S.box).length) return;
    var r = await api('/api/progress?profile=' + encodeURIComponent(PID), { method: 'PUT', body: { data: JSON.stringify(S), clientUpdated: S._u || Date.now() } });
    if (r.__status === 200) { ACC.at = hhmm(); SV.db = true; SV.dbAt = ACC.at; ACC.err = ''; }
    else if (r.__status === 409 && r.data) { applyServer(r, 'Seu progresso foi atualizado com a versão mais recente da conta.'); rerender(); }
    else if (r.__status === 401) { ACC.user = null; rerender(); }
    else { ACC.err = 'Não foi possível sincronizar agora.'; }
  }

  async function pull(force) {
    var r = await api('/api/progress?profile=' + encodeURIComponent(PID));
    if (r.__status === 401) { ACC.user = null; return; }
    var localVazio = !Object.keys(S.box).length && !S.name;
    if (r.data) {
      if (force || localVazio || (r.clientUpdated || 0) > (S._u || 0)) applyServer(r);
      else await push();
    } else await push();
  }

  window.accSync = function () {
    clearTimeout(timer);
    if (!ACC.user) return;
    timer = setTimeout(function () { push().catch(function () {}); }, 3000);
  };

  window.accLogin = async function (resp) {
    ACC.err = '';
    var r = await api('/api/auth/google', { method: 'POST', body: { credential: resp.credential } });
    if (r.user) { ACC.user = r.user; try { await pull(); } catch (e) {} }
    else ACC.err = r.error || 'Não foi possível entrar.';
    rerender();
  };

  window.accLogout = async function () {
    await api('/api/logout', { method: 'POST' });
    try { google.accounts.id.disableAutoSelect(); } catch (e) {}
    ACC.user = null; ACC.confirmDel = false; rerender();
  };

  window.accDelete = async function () {
    if (!ACC.confirmDel) { ACC.confirmDel = true; rerender(); return; }
    var r = await api('/api/account', { method: 'DELETE' });
    ACC.confirmDel = false;
    if (r.ok) { ACC.user = null; window.msg = 'Conta excluída. O progresso deste aparelho continua aqui.'; }
    else ACC.err = 'Não foi possível excluir agora.';
    rerender();
  };

  window.accRestore = async function () {
    if (!ACC.user) { window.msg = 'Entre com sua conta Google para restaurar da nuvem.'; return rerender(); }
    if (!window.rc) { window.rc = 1; window.msg = 'Toque de novo para confirmar: isso substitui o progresso deste aparelho pelo da sua conta.'; return rerender(); }
    window.rc = 0;
    try { await pull(true); } catch (e) { window.msg = 'Não foi possível restaurar agora.'; }
    rerender();
  };

  window.accView = function (welcome) {
    if (!ACC.cfg || !ACC.cfg.googleClientId) return '';
    var u = ACC.user;
    if (u) {
      if (welcome) return '';
      var pic = u.picture ? '<img src="' + esc(u.picture) + '" alt="" referrerpolicy="no-referrer" style="width:44px;height:44px;border-radius:50%;flex:none">' : '';
      return '<h2>Conta Google</h2><div class="card"><div style="display:flex;gap:12px;align-items:center">' + pic +
        '<div style="min-width:0"><b>' + esc(u.name || 'Conta Google') + '</b><div class="mut" style="overflow-wrap:anywhere">' + esc(u.email || '') + '</div></div></div>' +
        '<p class="mut" style="margin:10px 0">' + (ACC.at ? 'Progresso sincronizado às ' + ACC.at + '.' : 'Seu progresso é salvo na conta automaticamente.') + (ACC.err ? ' ' + esc(ACC.err) : '') + '</p>' +
        '<div class="two"><button class="btn alt" style="margin:0" onclick="accLogout()">Sair</button>' +
        '<button class="btn alt" style="margin:0" onclick="accDelete()">' + (ACC.confirmDel ? 'Confirmar exclusão' : 'Excluir conta') + '</button></div>' +
        (ACC.confirmDel ? '<p class="mut" style="margin-top:8px">Isso apaga sua conta e o progresso salvo na nuvem. Toque de novo para confirmar.</p>' : '') + '</div>';
    }
    return (welcome ? '' : '<h2>Conta Google</h2>') + '<div class="card"><b>Salve seu progresso na nuvem</b>' +
      '<p class="mut" style="margin:6px 0 10px">Entre com o Google para continuar de onde parou em qualquer aparelho. A conta é criada no primeiro acesso.</p>' +
      '<div id="gbtn" style="min-height:44px"></div>' + (ACC.err ? '<p class="mut">' + esc(ACC.err) + '</p>' : '') + '</div>';
  };

  function mountButton() {
    var el = document.getElementById('gbtn');
    if (!el || el.firstChild || !ACC.gsi || !window.google || !google.accounts) return;
    try { google.accounts.id.renderButton(el, { type: 'standard', theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale: 'pt-BR', width: 260 }); } catch (e) {}
  }

  function loadGsi() {
    if (ACC.user || document.getElementById('gsi-script')) return;
    var s = document.createElement('script');
    s.id = 'gsi-script'; s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = function () {
      try {
        google.accounts.id.initialize({ client_id: ACC.cfg.googleClientId, callback: window.accLogin, auto_select: false, cancel_on_tap_outside: true });
        ACC.gsi = true; mountButton();
      } catch (e) {}
    };
    document.head.appendChild(s);
  }

  async function init() {
    try {
      ACC.cfg = await api('/api/config');
      if (!ACC.cfg.googleClientId) return;
      var me = await api('/api/me');
      ACC.user = me.user || null;
      if (ACC.user) { try { await pull(); } catch (e) {} }
      else loadGsi();
      rerender();
    } catch (e) {}
  }

  new MutationObserver(mountButton).observe(document.body, { childList: true, subtree: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
