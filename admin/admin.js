  (() => {
    'use strict';
    try {
      if (window.top !== window.self) {
        window.top.location = window.self.location;
      }
    } catch (e) {
      document.documentElement.hidden = true;
    }
    function blockDevtoolsShortcuts(e) {
      const key = String(e.key || '').toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (key === 'f12' ||
          (mod && !e.altKey && !e.shiftKey && key === 'u') ||
          (mod && e.shiftKey && (key === 'i' || key === 'j' || key === 'c')) ||
          (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c'))) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    document.addEventListener('keydown', blockDevtoolsShortcuts, true);
    const $ = (id) => document.getElementById(id);

    const FS_PROJECT = 'rastrear-empresas-sem-si-7cb23';
    const FS_API_KEY = 'AIzaSyAhYOo-VePAC0BvBu_Q4Rnfp9PFaOc9JNY';
    const FS_COLLECTION = 'access_keys';
    const FS_ADMIN_COLLECTION = 'admin_keys';
    const FS_DOCS = 'https://firestore.googleapis.com/v1/projects/' + FS_PROJECT + '/databases/(default)/documents';
    const FS_DOC_ROOT = 'projects/' + FS_PROJECT + '/databases/(default)/documents';
    const ADMIN_EMAIL = 'admtelinha@gmail.com';
    const ADMIN_UID = 'CX7zFF1mq8TOU5q6ElKffbJgQhf1';
    const SESSION_KEY = 're_admin_session_v2';
    const LEGACY_SESSION_KEY = 're_admin_session_v1';
    const IDB_NAME = 're_admin_guard_v1';
    const IDB_STORE = 'keys';
    const IDB_KEY_ID = 'session-wrap-key';
    const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    const te = new TextEncoder();
    const td = new TextDecoder();

    const b64u = (bytes) => {
      const b = new Uint8Array(bytes);
      let bin = '';
      for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    const b64uToBytes = (s) => {
      s = String(s).replace(/-/g, '+').replace(/_/g, '/');
      const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
      const bin = atob(s + pad);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    };
    const bytesToHex = (bytes) => {
      const b = new Uint8Array(bytes);
      let s = '';
      for (let i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, '0');
      return s;
    };
    async function sha256Bytes(text) {
      return new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(text)));
    }
    function showMsg(el, text, type) {
      el.textContent = text || '';
      el.className = 'msg' + (type ? ' ' + type : '');
    }
    let toastTimer = null;
    function toast(text) {
      const el = $('toast');
      el.textContent = text;
      el.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
    }

    let adminMk = null;
    let idToken = null;
    let refreshToken = null;
    let keysCache = [];
    let loadingKeys = false;
    let actionInFlight = false;
    let pollTimer = null;

    // ---- Sessão salva (cifrada com chave não exportável no IndexedDB) ----
    function openAdminDb() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error('IndexedDB indisponível.')); return; }
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Falha ao abrir armazenamento seguro.'));
      });
    }
    function idbGet(db, key) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error('Falha ao ler armazenamento seguro.'));
      });
    }
    function idbPut(db, key, val) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Falha ao gravar armazenamento seguro.'));
      });
    }
    function idbDelete(db, key) {
      return new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Falha ao limpar armazenamento seguro.'));
      });
    }
    function isAesWrapKey(key) {
      return !!(key && key.type === 'secret' && key.algorithm && key.algorithm.name === 'AES-GCM');
    }
    async function getOrCreateWrapKey() {
      const db = await openAdminDb();
      try {
        let key = await idbGet(db, IDB_KEY_ID);
        if (isAesWrapKey(key)) return key;
        key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        await idbPut(db, IDB_KEY_ID, key);
        return key;
      } finally {
        db.close();
      }
    }
    async function getWrapKey() {
      try {
        const db = await openAdminDb();
        try {
          const key = await idbGet(db, IDB_KEY_ID);
          return isAesWrapKey(key) ? key : null;
        } finally {
          db.close();
        }
      } catch (e) {
        return null;
      }
    }
    async function deleteWrapKey() {
      try {
        const db = await openAdminDb();
        try { await idbDelete(db, IDB_KEY_ID); } finally { db.close(); }
      } catch (e) {}
    }
    async function saveAdminSession() {
      if (!adminMk || !refreshToken) return;
      try {
        const wrapKey = await getOrCreateWrapKey();
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const payload = te.encode(JSON.stringify({ v: 2, refreshToken, mk: b64u(adminMk) }));
        const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrapKey, payload));
        localStorage.setItem(SESSION_KEY, JSON.stringify({ v: 2, iv: b64u(iv), ct: b64u(ct) }));
        try { localStorage.removeItem(LEGACY_SESSION_KEY); } catch (e) {}
      } catch (e) {
        // Se o armazenamento seguro não estiver disponível, não salva em texto puro.
        try { localStorage.removeItem(SESSION_KEY); } catch (e2) {}
      }
    }
    function clearAdminSession() {
      try { localStorage.removeItem(SESSION_KEY); localStorage.removeItem(LEGACY_SESSION_KEY); } catch (e) {}
      deleteWrapKey();
    }
    async function loadAdminSession() {
      try { localStorage.removeItem(LEGACY_SESSION_KEY); } catch (e) {}
      let raw = null;
      try { raw = localStorage.getItem(SESSION_KEY); } catch (e) { return null; }
      if (!raw) return null;
      try {
        const blob = JSON.parse(raw);
        if (!blob || !blob.iv || !blob.ct) throw new Error('bad');
        const wrapKey = await getWrapKey();
        if (!wrapKey) throw new Error('missing key');
        const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64uToBytes(blob.iv) }, wrapKey, b64uToBytes(blob.ct));
        const data = JSON.parse(td.decode(pt));
        if (!data || !data.refreshToken || !data.mk) throw new Error('bad payload');
        const mk = b64uToBytes(data.mk);
        if (mk.length !== 32) throw new Error('bad mk');
        return { mk, refreshToken: data.refreshToken };
      } catch (e) {
        try { localStorage.removeItem(SESSION_KEY); } catch (e2) {}
        return null;
      }
    }
    async function refreshAdminToken(rt) {
      const token = rt || refreshToken;
      if (!token) throw new Error('Sessão expirada. Entre novamente.');
      const res = await fetch('https://securetoken.googleapis.com/v1/token?key=' + FS_API_KEY, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(token)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.id_token || !data.refresh_token || data.user_id !== ADMIN_UID) {
        const err = new Error('Sessão expirada. Entre novamente.');
        err.sessionInvalid = true;
        throw err;
      }
      idToken = data.id_token;
      refreshToken = data.refresh_token;
      await saveAdminSession();
      return idToken;
    }
    async function adminFetch(url, options) {
      options = options || {};
      const run = () => {
        const headers = Object.assign({}, options.headers || {}, { Authorization: 'Bearer ' + idToken });
        return fetch(url, Object.assign({}, options, { headers }));
      };
      let res = await run();
      if ((res.status === 401 || res.status === 403) && refreshToken) {
        try {
          await refreshAdminToken();
          res = await run();
        } catch (e) { /* tratado abaixo */ }
      }
      if (res.status === 401 || res.status === 403) throw new Error('Sessão expirada. Entre novamente.');
      return res;
    }

    // ---- Login ----
    async function decryptAdminMaster(password) {
      const res = await fetch('/data/admin-config.json', { cache: 'no-store' });
      if (!res.ok) throw new Error('Configuração de administrador não encontrada.');
      const cfg = await res.json();
      const baseKey = await crypto.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
      const kek = await crypto.subtle.deriveKey({
        name: 'PBKDF2',
        salt: b64uToBytes(cfg.kdf.salt),
        iterations: cfg.kdf.iterations,
        hash: cfg.kdf.hash || 'SHA-256'
      }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      let mkBuf;
      try {
        mkBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64uToBytes(cfg.iv) }, kek, b64uToBytes(cfg.ct));
      } catch (e) {
        throw new Error('Senha de administrador inválida.');
      }
      const mk = new Uint8Array(mkBuf);
      if (mk.length !== 32) throw new Error('Configuração de administrador inválida.');
      return mk;
    }
    async function signInAdmin(password) {
      const res = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + FS_API_KEY, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: ADMIN_EMAIL, password, returnSecureToken: true })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.idToken || !data.refreshToken || data.localId !== ADMIN_UID) {
        throw new Error('Senha de administrador inválida.');
      }
      return data;
    }

    $('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pass = $('adminPass').value.trim();
      if (!pass) {
        showMsg($('loginMsg'), 'Informe a senha de administrador.', 'error');
        return;
      }
      const btn = $('loginBtn');
      btn.disabled = true;
      btn.textContent = 'Verificando...';
      showMsg($('loginMsg'), 'Verificando senha...');
      try {
        const mk = await decryptAdminMaster(pass);
        const auth = await signInAdmin(pass);
        adminMk = mk;
        idToken = auth.idToken;
        refreshToken = auth.refreshToken;
        await saveAdminSession();
        $('adminPass').value = '';
        showMsg($('loginMsg'), '');
        $('loginView').hidden = true;
        $('panelView').hidden = false;
        await refreshKeys(false);
        startPolling();
      } catch (err) {
        showMsg($('loginMsg'), err && err.message ? err.message : 'Não foi possível entrar.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Entrar no painel';
      }
    });

    function logout(message) {
      adminMk = null;
      idToken = null;
      refreshToken = null;
      keysCache = [];
      actionInFlight = false;
      clearAdminSession();
      stopPolling();
      $('keyList').innerHTML = '';
      $('panelView').hidden = true;
      $('loginView').hidden = false;
      $('adminPass').value = '';
      showMsg($('loginMsg'), message || '', message ? 'error' : '');
    }
    $('logoutBtn').addEventListener('click', () => logout(''));

    // ---- Firestore ----
    function docResource(collection, id) {
      return FS_DOC_ROOT + '/' + collection + '/' + id;
    }
    async function listCollection(collection) {
      const docs = [];
      let pageToken = null;
      do {
        const url = FS_DOCS + '/' + collection + '?pageSize=300&key=' + FS_API_KEY +
          (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
        const res = await adminFetch(url);
        if (!res.ok) throw new Error('Falha ao carregar chaves (' + res.status + ').');
        const j = await res.json();
        (j.documents || []).forEach((d) => docs.push(d));
        pageToken = j.nextPageToken || null;
      } while (pageToken);
      return docs;
    }
    async function encryptAdminKey(key) {
      const mkKey = await crypto.subtle.importKey('raw', adminMk, { name: 'AES-GCM' }, false, ['encrypt']);
      const keyIv = crypto.getRandomValues(new Uint8Array(12));
      const keyEnc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: keyIv }, mkKey, te.encode(key)));
      return { keyEnc: b64u(keyEnc), keyIv: b64u(keyIv) };
    }
    async function decryptAdminKey(keyEnc, keyIv) {
      const mkKey = await crypto.subtle.importKey('raw', adminMk, { name: 'AES-GCM' }, false, ['decrypt']);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64uToBytes(keyIv) }, mkKey, b64uToBytes(keyEnc));
      return td.decode(pt);
    }
    async function fetchKeys() {
      const [accessDocs, adminDocs] = await Promise.all([listCollection(FS_COLLECTION), listCollection(FS_ADMIN_COLLECTION)]);
      const metaById = new Map();
      adminDocs.forEach((d) => {
        const f = d.fields || {};
        const id = d.name.split('/').pop();
        metaById.set(id, {
          name: f.name && f.name.stringValue || 'Sem nome',
          keyEnc: f.keyEnc && f.keyEnc.stringValue || '',
          keyIv: f.keyIv && f.keyIv.stringValue || ''
        });
      });
      const rows = [];
      for (const d of accessDocs) {
        const f = d.fields || {};
        const id = d.name.split('/').pop();
        const meta = metaById.get(id);
        let name = meta ? meta.name : 'Sem nome';
        let key = '';
        if (meta && meta.keyEnc && meta.keyIv) {
          try {
            key = await decryptAdminKey(meta.keyEnc, meta.keyIv);
          } catch (e) {
            key = '';
          }
        }
        if (!key) {
          // Compatibilidade de leitura com documentos legados, caso existam.
          if (f.key && f.key.stringValue) key = f.key.stringValue;
          if (f.name && f.name.stringValue) name = f.name.stringValue;
        }
        rows.push({
          id,
          name,
          key,
          enabled: !(f.enabled && f.enabled.booleanValue === false),
          loggedIn: !!(f.loggedIn && f.loggedIn.booleanValue === true),
          createdAt: f.createdAt ? Number(f.createdAt.integerValue || 0) : 0,
          activatedAt: f.activatedAt ? Number(f.activatedAt.integerValue || 0) : 0,
          lastLoginAt: f.lastLoginAt ? Number(f.lastLoginAt.integerValue || 0) : 0
        });
      }
      return rows.sort((a, b) => b.createdAt - a.createdAt);
    }

    function copyText(text, button) {
      const markCopied = (ok) => {
        if (!ok) {
          toast('Não foi possível copiar. Selecione a chave manualmente.');
          return;
        }
        button.classList.add('copied');
        button.innerHTML = checkIcon();
        toast('Chave copiada.');
        setTimeout(() => {
          button.classList.remove('copied');
          button.innerHTML = copyIcon();
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => markCopied(true)).catch(() => {
          try {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.className = 'copy-fallback';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            markCopied(ok);
          } catch (e) { markCopied(false); }
        });
      } else {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.className = 'copy-fallback';
          document.body.appendChild(ta);
          ta.select();
          const ok = document.execCommand('copy');
          document.body.removeChild(ta);
          markCopied(ok);
        } catch (e) { markCopied(false); }
      }
    }
    function copyIcon() {
      return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    }
    function checkIcon() {
      return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    function pauseIcon() {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>';
    }
    function playIcon() {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>';
    }
    function trashIcon() {
      return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 12a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2l1-12M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }

    function handleActionError(err, btn, fallback) {
      const msg = err && err.message ? err.message : fallback;
      if (/Sessão expirada/.test(msg)) { logout(msg); return; }
      showMsg($('panelMsg'), msg, 'error');
      if (btn && btn.isConnected) btn.disabled = false;
    }

    async function setKeyEnabled(k, enabled, btn) {
      if (actionInFlight) return;
      actionInFlight = true;
      btn.disabled = true;
      try {
        const res = await adminFetch(FS_DOCS + '/' + FS_COLLECTION + '/' + encodeURIComponent(k.id) + '?key=' + FS_API_KEY + '&updateMask.fieldPaths=enabled', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ fields: { enabled: { booleanValue: enabled } } })
        });
        if (!res.ok) throw new Error('Falha ao ' + (enabled ? 'retomar' : 'pausar') + ' chave (' + res.status + ').');
        showMsg($('panelMsg'), '');
        await refreshKeys(true);
        toast(enabled ? 'Chave retomada.' : 'Chave pausada.');
      } catch (err) {
        handleActionError(err, btn, 'Falha ao atualizar chave.');
      } finally {
        actionInFlight = false;
      }
    }

    async function deleteKey(k, btn) {
      if (actionInFlight) return;
      const ok = window.confirm('Excluir a chave de "' + k.name + '"? A pessoa perderá o acesso imediatamente e essa ação não pode ser desfeita.');
      if (!ok) return;
      actionInFlight = true;
      btn.disabled = true;
      try {
        const body = { writes: [
          { delete: docResource(FS_COLLECTION, k.id) },
          { delete: docResource(FS_ADMIN_COLLECTION, k.id) }
        ] };
        const res = await adminFetch(FS_DOCS + ':commit?key=' + FS_API_KEY, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body)
        });
        if (!res.ok) throw new Error('Falha ao excluir chave (' + res.status + ').');
        showMsg($('panelMsg'), '');
        await refreshKeys(true);
        toast('Chave excluída.');
      } catch (err) {
        handleActionError(err, btn, 'Falha ao excluir chave.');
      } finally {
        actionInFlight = false;
      }
    }

    function renderKeys() {
      const list = $('keyList');
      const empty = $('emptyMsg');
      $('keyCount').textContent = keysCache.length ? '(' + keysCache.length + ')' : '';
      if (!keysCache.length) {
        list.innerHTML = '';
        empty.hidden = false;
        return;
      }
      empty.hidden = true;
      list.innerHTML = '';
      keysCache.forEach((k) => {
        const row = document.createElement('div');
        row.className = 'key-row';

        const nameField = document.createElement('div');
        nameField.className = 'row-field';
        const nameLbl = document.createElement('span');
        nameLbl.className = 'mobile-label';
        nameLbl.textContent = 'Nome';
        const nameVal = document.createElement('div');
        nameVal.className = 'name-val';
        nameVal.textContent = k.name;
        nameField.appendChild(nameLbl);
        nameField.appendChild(nameVal);

        const keyField = document.createElement('div');
        keyField.className = 'row-field';
        const keyLbl = document.createElement('span');
        keyLbl.className = 'mobile-label';
        keyLbl.textContent = 'Chave';
        const keyVal = document.createElement('div');
        keyVal.className = 'key-val';
        const code = document.createElement('code');
        code.textContent = k.key;
        code.title = k.key;
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'copy-square';
        copyBtn.title = 'Copiar chave';
        copyBtn.setAttribute('aria-label', 'Copiar chave de ' + k.name);
        copyBtn.innerHTML = copyIcon();
        copyBtn.addEventListener('click', () => copyText(k.key, copyBtn));
        keyVal.appendChild(code);
        keyVal.appendChild(copyBtn);
        keyField.appendChild(keyLbl);
        keyField.appendChild(keyVal);

        const statusField = document.createElement('div');
        statusField.className = 'row-field';
        const statusLbl = document.createElement('span');
        statusLbl.className = 'mobile-label';
        statusLbl.textContent = 'Status';
        const pill = document.createElement('span');
        const statusClass = !k.enabled ? 'pausada' : (k.loggedIn ? 'ativada' : 'desativada');
        const statusText = !k.enabled ? 'Pausada' : (k.loggedIn ? 'Ativada' : 'Desativada');
        pill.className = 'pill ' + statusClass;
        pill.textContent = statusText;
        if (!k.enabled) {
          pill.title = 'Chave pausada pelo administrador — acesso bloqueado';
        } else if (k.loggedIn && k.lastLoginAt) {
          pill.title = 'Último login: ' + new Date(k.lastLoginAt).toLocaleString('pt-BR');
        } else {
          pill.title = 'Ainda não utilizada';
        }
        statusField.appendChild(statusLbl);
        statusField.appendChild(pill);

        const actionsField = document.createElement('div');
        actionsField.className = 'row-field';
        const actionsLbl = document.createElement('span');
        actionsLbl.className = 'mobile-label';
        actionsLbl.textContent = 'Ações';
        const actionsRow = document.createElement('div');
        actionsRow.className = 'row-actions';

        const pauseBtn = document.createElement('button');
        pauseBtn.type = 'button';
        pauseBtn.className = 'act-btn ' + (k.enabled ? 'pause' : 'resume');
        pauseBtn.title = k.enabled ? 'Pausar chave (bloquear acesso)' : 'Retomar chave (liberar acesso)';
        pauseBtn.setAttribute('aria-label', (k.enabled ? 'Pausar' : 'Retomar') + ' chave de ' + k.name);
        pauseBtn.innerHTML = (k.enabled ? pauseIcon() : playIcon()) + '<span>' + (k.enabled ? 'Pausar' : 'Retomar') + '</span>';
        pauseBtn.addEventListener('click', () => setKeyEnabled(k, !k.enabled, pauseBtn));

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'act-btn danger';
        deleteBtn.title = 'Excluir chave';
        deleteBtn.setAttribute('aria-label', 'Excluir chave de ' + k.name);
        deleteBtn.innerHTML = trashIcon() + '<span>Excluir</span>';
        deleteBtn.addEventListener('click', () => deleteKey(k, deleteBtn));

        actionsRow.appendChild(pauseBtn);
        actionsRow.appendChild(deleteBtn);
        actionsField.appendChild(actionsLbl);
        actionsField.appendChild(actionsRow);

        row.appendChild(nameField);
        row.appendChild(keyField);
        row.appendChild(statusField);
        row.appendChild(actionsField);
        list.appendChild(row);
      });
    }

    async function refreshKeys(silent) {
      if (!idToken || loadingKeys) return;
      loadingKeys = true;
      try {
        keysCache = await fetchKeys();
        renderKeys();
        if (!silent) showMsg($('panelMsg'), '');
      } catch (err) {
        if (/Sessão expirada/.test(err.message || '')) {
          logout('Sessão expirada. Entre novamente.');
        } else if (!silent) {
          showMsg($('panelMsg'), err && err.message ? err.message : 'Falha ao carregar chaves.', 'error');
        }
      } finally {
        loadingKeys = false;
      }
    }
    $('refreshBtn').addEventListener('click', () => refreshKeys(false));

    function startPolling() {
      stopPolling();
      pollTimer = setInterval(() => {
        if (!document.hidden && !actionInFlight) refreshKeys(true);
      }, 4000);
    }
    function stopPolling() {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && idToken && !actionInFlight) refreshKeys(true);
    });

    // ---- Criar chave ----
    function generateKey() {
      const bytes = crypto.getRandomValues(new Uint8Array(20));
      let out = 'BR-';
      for (let i = 0; i < 20; i++) out += KEY_ALPHABET[bytes[i] & 31];
      return out;
    }

    async function createKey(name) {
      const key = generateKey();
      const hashBytes = await sha256Bytes(key);
      const hash = bytesToHex(hashBytes);
      const aesKey = await crypto.subtle.importKey('raw', hashBytes, { name: 'AES-GCM' }, false, ['encrypt']);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, adminMk));
      const { keyEnc, keyIv } = await encryptAdminKey(key);
      const now = String(Date.now());
      const body = { writes: [
        {
          update: {
            name: docResource(FS_COLLECTION, hash),
            fields: {
              wrapped: { stringValue: b64u(ct) },
              iv: { stringValue: b64u(iv) },
              enabled: { booleanValue: true },
              loggedIn: { booleanValue: false },
              createdAt: { integerValue: now }
            }
          },
          currentDocument: { exists: false }
        },
        {
          update: {
            name: docResource(FS_ADMIN_COLLECTION, hash),
            fields: {
              name: { stringValue: name },
              keyEnc: { stringValue: keyEnc },
              keyIv: { stringValue: keyIv },
              createdAt: { integerValue: now }
            }
          },
          currentDocument: { exists: false }
        }
      ] };
      const res = await adminFetch(FS_DOCS + ':commit?key=' + FS_API_KEY, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      if (!res.ok) throw new Error('Falha ao criar chave (' + res.status + ').');
      return key;
    }

    $('createForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!adminMk || !idToken) return;
      const name = $('newName').value.trim();
      if (!name) {
        showMsg($('panelMsg'), 'Informe um nome para a chave.', 'error');
        return;
      }
      const btn = $('createBtn');
      btn.disabled = true;
      btn.textContent = 'Criando...';
      showMsg($('panelMsg'), '');
      try {
        const key = await createKey(name);
        $('newName').value = '';
        await refreshKeys(true);
        showMsg($('panelMsg'), 'Chave criada para "' + name + '": ' + key, 'ok');
        toast('Chave criada.');
      } catch (err) {
        showMsg($('panelMsg'), err && err.message ? err.message : 'Falha ao criar chave.', 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Criar chave';
      }
    });

    // ---- Retomar sessão salva ao abrir o painel ----
    async function restoreAdminSession() {
      const saved = await loadAdminSession();
      if (!saved) return false;
      const btn = $('loginBtn');
      btn.disabled = true;
      btn.textContent = 'Entrando...';
      showMsg($('loginMsg'), 'Retomando sessão salva...');
      try {
        adminMk = saved.mk;
        refreshToken = saved.refreshToken;
        await refreshAdminToken(saved.refreshToken);
        showMsg($('loginMsg'), '');
        $('loginView').hidden = true;
        $('panelView').hidden = false;
        await refreshKeys(false);
        startPolling();
        return true;
      } catch (err) {
        adminMk = null;
        idToken = null;
        refreshToken = null;
        if (err && err.sessionInvalid) {
          clearAdminSession();
          showMsg($('loginMsg'), 'Sua sessão salva expirou. Entre com a senha novamente.', 'error');
        } else {
          showMsg($('loginMsg'), 'Não foi possível retomar a sessão salva agora. Verifique a conexão ou entre com a senha.', 'error');
        }
        return false;
      } finally {
        btn.disabled = false;
        btn.textContent = 'Entrar no painel';
      }
    }
    restoreAdminSession();
  })();
  
