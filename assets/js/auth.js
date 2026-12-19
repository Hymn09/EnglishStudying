/* Verba 账号引导：必须在 core.js 之前加载。
   同步确认登录状态并把服务器上的学习进度放进本账号专属的 localStorage，
   这样 core.js 读到的就是当前用户自己的进度；之后每次保存都会同步回服务器。 */
(function () {
  'use strict';

  function syncGet(path) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', path, false);
      xhr.setRequestHeader('X-Verba-Auth', '1');
      xhr.send();
      var data = null;
      try { data = JSON.parse(xhr.responseText); } catch (e) {}
      return { status: xhr.status, data: data };
    } catch (e) {
      return { status: 0, data: null };
    }
  }

  var meRes = syncGet('/api/auth/me');
  if (meRes.status === 401) {
    location.replace('/login?next=' + encodeURIComponent(location.pathname + location.hash));
    return;
  }
  if (meRes.status !== 200 || !meRes.data || !meRes.data.username) {
    // 纯静态托管（GitHub Pages / 本地文件）没有账号后端：保持原来的无账号模式
    document.addEventListener('DOMContentLoaded', function () {
      var card = document.getElementById('userCard');
      if (card) card.style.display = 'none';
      // 设置页是动态渲染的，用样式统一隐藏账号卡片
      var style = document.createElement('style');
      style.textContent = '[data-auth-card]{display:none!important}';
      document.head.appendChild(style);
    });
    return;
  }
  var me = meRes.data;

  var username = me.username;
  var storeKey = 'verba.state.v1.' + encodeURIComponent(username.toLowerCase());
  var metaKey = 'verba.state.meta.v1.' + encodeURIComponent(username.toLowerCase());
  window.__VERBA_USER__ = { username: username, storeKey: storeKey };

  function readMeta() {
    try { return JSON.parse(localStorage.getItem(metaKey) || '{}'); } catch (e) { return {}; }
  }
  function writeMeta(syncedAt) {
    try { localStorage.setItem(metaKey, JSON.stringify({ syncedAt: syncedAt })); } catch (e) {}
  }

  /* 旧版本（无账号）的本地进度：由第一个登录的账号认领，之后不再共享给其他账号 */
  try {
    var legacy = localStorage.getItem('verba.state.v1');
    if (legacy && !localStorage.getItem(storeKey)) {
      localStorage.setItem(storeKey, legacy);
      localStorage.setItem('verba.state.v1.legacy-backup', legacy);
      localStorage.removeItem('verba.state.v1');
    }
  } catch (e) {}

  var pendingPush = false;
  var server = syncGet('/api/state').data;
  try {
    var local = localStorage.getItem(storeKey);
    var syncedAt = readMeta().syncedAt || 0;
    if (server && server.state && server.updated_at > syncedAt) {
      localStorage.setItem(storeKey, JSON.stringify(server.state));
      writeMeta(server.updated_at);
    } else if (local) {
      pendingPush = true; // 本地较新或服务器还没有，稍后推送上去
    }
  } catch (e) {}

  var pushTimer = null;
  var lastJson = null;
  function pushNow() {
    if (!lastJson) return Promise.resolve(false);
    var json = lastJson;
    return fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Verba-Auth': '1' },
      body: json,
      keepalive: json.length < 60000
    }).then(function (r) {
      if (!r.ok) return false;
      return r.json().then(function (data) {
        if (data && data.updated_at) writeMeta(data.updated_at);
        if (lastJson === json) lastJson = null;
        return true;
      });
    }).catch(function () { return false; });
  }

  window.__VERBA_SYNC_STATE__ = function (json) {
    lastJson = json;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, 800);
  };

  if (pendingPush) {
    try {
      var raw = localStorage.getItem(storeKey);
      if (raw) window.__VERBA_SYNC_STATE__(raw);
    } catch (e) {}
  }

  function flushAnd(path, body) {
    var V = window.__VERBA__;
    if (V && V.flush) V.flush();
    return pushNow().then(function () {
      return fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Verba-Auth': '1' },
        body: JSON.stringify(body || {})
      });
    });
  }

  window.__VERBA_AUTH__ = {
    username: username,
    logout: function () {
      flushAnd('/api/auth/logout').then(function () { location.replace('/login'); });
    },
    changePassword: function () {
      var current = prompt('请输入当前密码');
      if (current == null) return;
      var next = prompt('请输入新密码（至少 8 位）');
      if (next == null) return;
      if (next.length < 8) { alert('新密码至少需要 8 位'); return; }
      var again = prompt('请再次输入新密码');
      if (again == null) return;
      if (next !== again) { alert('两次输入的新密码不一致'); return; }
      flushAnd('/api/auth/change-password', { current: current, new: next })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (data) {
            alert(r.ok ? '密码已修改，其他设备上的登录已失效。' : (data.error || '修改失败，请稍后再试'));
          });
        })
        .catch(function () { alert('连不上服务器，请稍后再试'); });
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-auth-username]').forEach(function (el) {
      el.textContent = username;
    });
    document.body.addEventListener('click', function (ev) {
      var btn = ev.target.closest && ev.target.closest('[data-auth-action]');
      if (!btn) return;
      var action = btn.getAttribute('data-auth-action');
      if (action === 'logout') window.__VERBA_AUTH__.logout();
      if (action === 'change-password') window.__VERBA_AUTH__.changePassword();
    });
  });
})();
