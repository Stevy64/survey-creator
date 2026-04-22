/* ============================================
   utils.js — Helpers (UUID, toast, modal, share, QR, date)
   Exposed as window.SF.utils
   ============================================ */
(function () {
  'use strict';

  const SF = (window.SF = window.SF || {});

  /* ---------- UUID v4 ---------- */
  function generateUUID() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    // RFC4122-compliant fallback
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /* Short, URL-friendly id for surveys (8 chars) */
  function shortId() {
    return Math.random().toString(36).slice(2, 6) + Date.now().toString(36).slice(-4);
  }

  /* ---------- Dates ---------- */
  function formatDate(iso) {
    try {
      return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(new Date(iso));
    } catch (e) {
      return '';
    }
  }
  function formatDateTime(iso) {
    try {
      return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
    } catch (e) {
      return '';
    }
  }
  function timeAgo(iso) {
    const diff = Date.now() - new Date(iso).getTime();
    const s = Math.floor(diff / 1000);
    if (s < 60) return "à l'instant";
    const m = Math.floor(s / 60);
    if (m < 60) return `il y a ${m} min`;
    const h = Math.floor(m / 60);
    if (h < 24) return `il y a ${h}h`;
    const d = Math.floor(h / 24);
    if (d < 7) return `il y a ${d}j`;
    return formatDate(iso);
  }

  /* ---------- Share ---------- */
  async function shareUrl(url, title) {
    try {
      if (navigator.share) {
        await navigator.share({ title: title || 'Sondage', url });
        return true;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Lien copié dans le presse-papiers');
      return true;
    } catch (e) {
      // Fallback: prompt
      window.prompt('Copiez le lien :', url);
      return false;
    }
  }

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copié !');
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast('Copié !'); } catch {}
      document.body.removeChild(ta);
    }
  }

  /* ---------- QR Code ---------- */
  function getQRCodeUrl(text, size = 240) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=10&data=${encodeURIComponent(text)}`;
  }

  /* ---------- Toast ---------- */
  function ensureToastContainer() {
    let el = document.querySelector('.toast-container');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast-container';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast(message, type = 'success') {
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    const iconName = type === 'success' ? 'check-circle-2' : type === 'error' ? 'alert-circle' : 'info';
    toast.innerHTML = `<i data-lucide="${iconName}"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    if (window.lucide) lucide.createIcons();
    setTimeout(() => toast.remove(), 3100);
  }

  /* ---------- Modal / Bottom Sheet ---------- */
  function showModal({ title, content, cta, ctaAction, onClose, cancelLabel = 'Fermer' }) {
    const backdrop = document.createElement('div');
    backdrop.className = 'bottom-sheet-backdrop';
    const sheet = document.createElement('div');
    sheet.className = 'bottom-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');

    sheet.innerHTML = `
      <div class="bottom-sheet__handle" aria-hidden="true"></div>
      ${title ? `<div class="bottom-sheet__title">${escapeHtml(title)}</div>` : ''}
      <div class="bottom-sheet__content">${content || ''}</div>
      <div class="flex gap-3 mt-6">
        <button class="btn btn--secondary btn--block" data-action="close">${escapeHtml(cancelLabel)}</button>
        ${cta ? `<button class="btn btn--primary btn--block" data-action="cta">${escapeHtml(cta)}</button>` : ''}
      </div>
    `;

    const close = () => {
      backdrop.remove();
      sheet.remove();
      document.body.style.overflow = '';
      if (onClose) onClose();
    };

    backdrop.addEventListener('click', close);
    sheet.querySelector('[data-action="close"]').addEventListener('click', close);
    if (cta) {
      sheet.querySelector('[data-action="cta"]').addEventListener('click', () => {
        if (ctaAction) ctaAction();
        close();
      });
    }

    document.body.appendChild(backdrop);
    document.body.appendChild(sheet);
    document.body.style.overflow = 'hidden';
    if (window.lucide) lucide.createIcons();

    // Focus trap
    const focusable = sheet.querySelector('button');
    if (focusable) focusable.focus();

    // Swipe down to close on handle
    let startY = null;
    sheet.addEventListener('touchstart', (e) => { startY = e.touches[0].clientY; }, { passive: true });
    sheet.addEventListener('touchmove', (e) => {
      if (startY === null || sheet.scrollTop > 0) return;
      const delta = e.touches[0].clientY - startY;
      if (delta > 80) { close(); startY = null; }
    }, { passive: true });

    return { close, element: sheet };
  }

  /* Confirm dialog */
  function confirmModal({ title, content, danger = false, confirmLabel = 'Confirmer' }) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'bottom-sheet-backdrop';
      const sheet = document.createElement('div');
      sheet.className = 'bottom-sheet';
      sheet.setAttribute('role', 'alertdialog');
      sheet.innerHTML = `
        <div class="bottom-sheet__handle" aria-hidden="true"></div>
        <div class="bottom-sheet__title">${escapeHtml(title)}</div>
        <div class="bottom-sheet__content">${content || ''}</div>
        <div class="flex gap-3 mt-6">
          <button class="btn btn--secondary btn--block" data-a="cancel">Annuler</button>
          <button class="btn ${danger ? 'btn--danger' : 'btn--primary'} btn--block" data-a="confirm">${escapeHtml(confirmLabel)}</button>
        </div>
      `;
      const close = (result) => {
        backdrop.remove();
        sheet.remove();
        document.body.style.overflow = '';
        resolve(result);
      };
      backdrop.addEventListener('click', () => close(false));
      sheet.querySelector('[data-a="cancel"]').addEventListener('click', () => close(false));
      sheet.querySelector('[data-a="confirm"]').addEventListener('click', () => close(true));
      document.body.appendChild(backdrop);
      document.body.appendChild(sheet);
      document.body.style.overflow = 'hidden';
    });
  }

  /* ---------- HTML escape ---------- */
  function escapeHtml(str) {
    if (str == null) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* ---------- Debounce ---------- */
  function debounce(fn, delay = 300) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  /* ---------- Query string ---------- */
  function getQueryParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  /* ---------- Author prompt ---------- */
  // Returns Promise<{authorId, name, email} | null> (null = cancelled)
  function promptAuthor({ title = 'Qui êtes-vous ?', description = 'Votre nom apparaîtra sur vos sondages et dans les exports.' } = {}) {
    const storage = window.SF && window.SF.storage;
    const current = storage ? storage.getProfile() : { name: '', email: '' };
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'bottom-sheet-backdrop';
      const sheet = document.createElement('div');
      sheet.className = 'bottom-sheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.innerHTML = `
        <div class="bottom-sheet__handle" aria-hidden="true"></div>
        <div class="bottom-sheet__title">${escapeHtml(title)}</div>
        <div class="bottom-sheet__content">
          <p class="text-muted" style="margin-bottom:var(--space-4);font-size:14px;">${escapeHtml(description)}</p>
          <div class="field">
            <label class="field__label" for="pf-name">Nom ou pseudo <span class="required" style="color:var(--danger);">*</span></label>
            <input id="pf-name" class="input" type="text" maxlength="60" placeholder="Ex. Capitaine Martin" value="${escapeHtml(current.name || '')}" autocomplete="name" />
          </div>
          <div class="field">
            <label class="field__label" for="pf-email">Email (optionnel)</label>
            <input id="pf-email" class="input" type="email" maxlength="120" placeholder="nom@exemple.com" value="${escapeHtml(current.email || '')}" autocomplete="email" />
            <div class="field__help">Jamais partagé publiquement. Utile pour les exports.</div>
          </div>
          <div class="flex gap-3 mt-6">
            <button class="btn btn--secondary btn--block" data-a="cancel">Annuler</button>
            <button class="btn btn--primary btn--block" data-a="save">Enregistrer</button>
          </div>
        </div>
      `;
      const close = (result) => {
        backdrop.remove();
        sheet.remove();
        document.body.style.overflow = '';
        resolve(result);
      };
      backdrop.addEventListener('click', () => close(null));
      sheet.querySelector('[data-a="cancel"]').addEventListener('click', () => close(null));
      sheet.querySelector('[data-a="save"]').addEventListener('click', () => {
        const name = sheet.querySelector('#pf-name').value.trim();
        const email = sheet.querySelector('#pf-email').value.trim();
        if (!name) {
          sheet.querySelector('#pf-name').focus();
          sheet.querySelector('#pf-name').classList.add('input--error');
          return;
        }
        const saved = storage ? storage.saveProfile({ name, email }) : { authorId: current.authorId, name, email };
        close(saved);
      });
      document.body.appendChild(backdrop);
      document.body.appendChild(sheet);
      document.body.style.overflow = 'hidden';
      setTimeout(() => sheet.querySelector('#pf-name')?.focus(), 100);
    });
  }

  async function ensureAuthor(options) {
    const storage = window.SF && window.SF.storage;
    if (storage && storage.hasProfileName()) return storage.getProfile();
    return promptAuthor(options);
  }

  /* ---------- Slugify ---------- */
  function slugify(str, maxLen = 40) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, maxLen);
  }

  /* ---------- Public URL helper ---------- */
  // URL-safe base64
  function toBase64Url(str) {
    try {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      bytes.forEach((b) => (bin += String.fromCharCode(b)));
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) {
      return '';
    }
  }
  function fromBase64Url(s) {
    try {
      let b64 = s.replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    } catch (e) {
      return null;
    }
  }

  // Encode full survey in URL hash (doesn't hit server; supports large payloads)
  function encodeSurveyForUrl(survey) {
    if (!survey) return '';
    const compact = {
      id: survey.id,
      title: survey.title,
      description: survey.description,
      theme: survey.theme,
      closingMessage: survey.closingMessage,
      author: survey.author
        ? { id: survey.author.id, name: survey.author.name || '' }
        : undefined,
      createdAt: survey.createdAt,
      questions: (survey.questions || []).map((q) => {
        const o = { id: q.id, type: q.type, label: q.label, required: !!q.required };
        if (q.placeholder) o.p = q.placeholder;
        if (q.options) o.opts = q.options;
        if (q.scaleMin != null) o.sMin = q.scaleMin;
        if (q.scaleMax != null) o.sMax = q.scaleMax;
        if (q.scaleMinLabel) o.sMinL = q.scaleMinLabel;
        if (q.scaleMaxLabel) o.sMaxL = q.scaleMaxLabel;
        return o;
      }),
    };
    return toBase64Url(JSON.stringify(compact));
  }

  function decodeSurveyFromUrl(encoded) {
    if (!encoded) return null;
    const json = fromBase64Url(encoded);
    if (!json) return null;
    try {
      const s = JSON.parse(json);
      s.questions = (s.questions || []).map((q) => ({
        id: q.id,
        type: q.type,
        label: q.label,
        required: !!q.required,
        placeholder: q.p || '',
        options: q.opts || undefined,
        scaleMin: q.sMin,
        scaleMax: q.sMax,
        scaleMinLabel: q.sMinL || '',
        scaleMaxLabel: q.sMaxL || '',
      }));
      return s;
    } catch (e) {
      return null;
    }
  }

  /**
   * URL publique du sondage — toujours `survey.html?id=…` pour que le lien
   * fonctionne sur tout hébergeur (fichiers statiques ou Django).
   */
  function getSurveyPublicUrl(surveyOrId) {
    const base = window.location.origin;
    const surveyUrl = (id, hash) => {
      const q = `${base}/survey.html?id=${encodeURIComponent(id)}`;
      return hash ? `${q}#${hash}` : q;
    };
    if (typeof surveyOrId === 'string') return surveyUrl(surveyOrId);
    const s = surveyOrId;
    if (s.shortId && s.shortId !== s.id) return surveyUrl(s.shortId);
    const encoded = encodeSurveyForUrl(s);
    return surveyUrl(s.id, `d=${encoded}`);
  }
  function getDashboardUrl(surveyId) {
    const base = window.location.origin;
    return `${base}/dashboard.html?id=${encodeURIComponent(surveyId)}`;
  }

  /* ---------- Export ---------- */
  SF.utils = {
    generateUUID,
    shortId,
    formatDate,
    formatDateTime,
    timeAgo,
    shareUrl,
    copyToClipboard,
    getQRCodeUrl,
    showToast,
    showModal,
    confirmModal,
    escapeHtml,
    debounce,
    getQueryParam,
    promptAuthor,
    ensureAuthor,
    slugify,
    getSurveyPublicUrl,
    getDashboardUrl,
    encodeSurveyForUrl,
    decodeSurveyFromUrl,
    toBase64Url,
    fromBase64Url,
  };
})();
