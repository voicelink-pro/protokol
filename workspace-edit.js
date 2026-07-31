(function () {
  'use strict';

  var cfg = window.VOICELINK_WORKSPACE || {};
  var workspaceId = new URLSearchParams(location.search).get('id') || cfg.defaultWorkspaceId || 'default';
  var localKey = 'voicelink-workspace-' + workspaceId;

  var saveBtn = document.getElementById('saveBtn');
  var statusDot = document.getElementById('statusDot');
  var statusText = document.getElementById('statusText');
  var statusMeta = document.getElementById('statusMeta');
  var toastRoot = null;

  var db = null;
  var cloudEnabled = false;
  var isApplyingRemote = false;
  var isDirty = false;
  var lastSavedSnapshot = null;

  // ─── Checklisty ───
  document.querySelectorAll('.checklist li').forEach(function (li) {
    li.addEventListener('click', function (e) {
      if (e.target.classList.contains('checklist-inline-field')) return;
      li.classList.toggle('checked');
      markDirty();
    });
  });

  document.querySelectorAll('.checklist-inline-field').forEach(function (input) {
    input.addEventListener('click', function (e) { e.stopPropagation(); });
    input.addEventListener('input', markDirty);
  });

  document.querySelectorAll('[contenteditable="true"]').forEach(function (el) {
    el.addEventListener('input', markDirty);
  });

  // ─── Toast (styl shadcn) ───
  function ensureToastRoot() {
    if (toastRoot) return toastRoot;
    toastRoot = document.createElement('div');
    toastRoot.className = 'vl-toast-host';
    toastRoot.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastRoot);
    return toastRoot;
  }

  function showToast(message, variant) {
    var host = ensureToastRoot();
    var toast = document.createElement('div');
    toast.className = 'vl-toast' + (variant === 'error' ? ' vl-toast-error' : '');

    var icon = variant === 'error'
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 6L9 17l-5-5"/></svg>';

    toast.innerHTML =
      '<div class="vl-toast-icon">' + icon + '</div>' +
      '<div class="vl-toast-body">' +
        '<p class="vl-toast-title">' + (variant === 'error' ? 'Błąd zapisu' : 'Zapisano') + '</p>' +
        '<p class="vl-toast-desc">' + message + '</p>' +
      '</div>';

    host.appendChild(toast);
    requestAnimationFrame(function () { toast.classList.add('vl-toast-visible'); });

    setTimeout(function () {
      toast.classList.remove('vl-toast-visible');
      setTimeout(function () { toast.remove(); }, 300);
    }, 3200);
  }

  // ─── Serializacja ───
  function serializeForm() {
    var fields = {};
    document.querySelectorAll('[data-field-id]').forEach(function (el) {
      fields[el.dataset.fieldId] = el.innerHTML;
    });

    var checks = {};
    document.querySelectorAll('[data-check-id]').forEach(function (el) {
      checks[el.dataset.checkId] = el.classList.contains('checked');
    });

    var inlineFields = {};
    document.querySelectorAll('.checklist-inline-field').forEach(function (el, i) {
      inlineFields['inline-' + i] = el.value;
    });

    return {
      fields: fields,
      checks: checks,
      inlineFields: inlineFields,
      workspaceId: workspaceId,
      savedAt: new Date().toISOString()
    };
  }

  function applyForm(data) {
    if (!data) return;
    isApplyingRemote = true;

    if (data.fields) {
      Object.keys(data.fields).forEach(function (id) {
        var el = document.querySelector('[data-field-id="' + id + '"]');
        if (el) el.innerHTML = data.fields[id];
      });
    }

    if (data.checks) {
      Object.keys(data.checks).forEach(function (id) {
        var el = document.querySelector('[data-check-id="' + id + '"]');
        if (el) el.classList.toggle('checked', !!data.checks[id]);
      });
    }

    if (data.inlineFields) {
      var inputs = document.querySelectorAll('.checklist-inline-field');
      Object.keys(data.inlineFields).forEach(function (key) {
        var idx = parseInt(key.replace('inline-', ''), 10);
        if (inputs[idx]) inputs[idx].value = data.inlineFields[key];
      });
    }

    isApplyingRemote = false;
  }

  function saveLocal(data) {
    var json = JSON.stringify(data);
    localStorage.setItem(localKey, json);
    localStorage.setItem(localKey + '-backup', json);
  }

  function loadLocal() {
    try {
      var raw = localStorage.getItem(localKey) || localStorage.getItem(localKey + '-backup');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function setStatus(state, text, meta) {
    if (statusDot) statusDot.className = 'status-dot ' + state;
    if (statusText) statusText.textContent = text;
    if (statusMeta) statusMeta.textContent = meta || '';
  }

  function markDirty() {
    if (isApplyingRemote) return;
    isDirty = true;
    setStatus('pending', 'Niezapisane zmiany', 'Kliknij „Zapisz”');
    saveLocal(serializeForm());
  }

  function isFirebaseConfigured() {
    var fc = cfg.firebaseConfig || {};
    return !!(fc.projectId && fc.apiKey && fc.projectId !== 'TWOJ_PROJEKT');
  }

  async function saveToCloud() {
    var data = serializeForm();
    saveLocal(data);
    lastSavedSnapshot = JSON.stringify(data);

    if (cloudEnabled && db) {
      setStatus('pending', 'Zapisywanie…', '');
      try {
        var firestore = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
        var docRef = firestore.doc(db, 'workspaces', workspaceId);
        await firestore.setDoc(docRef, {
          data: data,
          updatedAt: firestore.serverTimestamp(),
          clientUpdatedAt: data.savedAt
        }, { merge: true });

        var historyRef = firestore.collection(db, 'workspaces', workspaceId, 'history');
        await firestore.addDoc(historyRef, {
          data: data,
          savedAt: firestore.serverTimestamp(),
          clientUpdatedAt: data.savedAt
        });

        isDirty = false;
        setStatus('synced', 'Zapisano w chmurze', formatTime(data.savedAt));
        showToast('Zmiany zsynchronizowane w chmurze.');
        return;
      } catch (err) {
        console.error(err);
        setStatus('error', 'Błąd chmury', err.message);
        showToast('Zapis lokalny OK, chmura niedostępna.', 'error');
        isDirty = false;
        return;
      }
    }

    isDirty = false;
    setStatus('synced', 'Zapisano', formatTime(data.savedAt));
    showToast('Twoje zmiany zostały zapisane.');
  }

  function formatTime(iso) {
    try {
      return new Date(iso).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
    } catch (e) {
      return '';
    }
  }

  async function loadSaved() {
    if (isFirebaseConfigured()) {
      try {
        var firebaseApp = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js');
        var firestore = await import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js');
        var app = firebaseApp.initializeApp(cfg.firebaseConfig);
        db = firestore.getFirestore(app);
        cloudEnabled = true;

        var snap = await firestore.getDoc(firestore.doc(db, 'workspaces', workspaceId));
        if (snap.exists() && snap.data().data) {
          applyForm(snap.data().data);
          saveLocal(snap.data().data);
          lastSavedSnapshot = JSON.stringify(snap.data().data);
          setStatus('synced', 'Wczytano z chmury', formatTime(snap.data().clientUpdatedAt));
          return;
        }
      } catch (e) {
        console.warn('Firebase niedostępny, używam localStorage:', e);
      }
    }

    var local = loadLocal();
    if (local) {
      applyForm(local);
      lastSavedSnapshot = JSON.stringify(local);
      setStatus('synced', 'Wczytano zapis', formatTime(local.savedAt));
    } else {
      setStatus('synced', 'Gotowy', workspaceId);
    }
  }

  // ─── Init ───
  if (saveBtn) {
    saveBtn.addEventListener('click', async function () {
      saveBtn.disabled = true;
      await saveToCloud();
      saveBtn.disabled = false;
    });
  }

  window.addEventListener('beforeunload', function (e) {
    if (isDirty) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  loadSaved();
})();
