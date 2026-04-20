/* ============================================
   builder.js — Survey builder (create.html)
   ============================================ */
(function () {
  'use strict';

  const { storage, utils } = window.SF;

  const TYPE_META = {
    TEXT:     { label: 'Réponse courte', desc: 'Ligne de texte (nom, email…)', icon: 'type' },
    TEXTAREA: { label: 'Réponse longue', desc: 'Paragraphe libre', icon: 'align-left' },
    SINGLE:   { label: 'Choix unique', desc: 'Sélectionner une seule option', icon: 'circle-dot' },
    MULTIPLE: { label: 'Choix multiple', desc: 'Cocher plusieurs options', icon: 'check-square' },
    SCALE:    { label: 'Échelle (Likert)', desc: 'Notation numérique 1→5 ou 1→10', icon: 'bar-chart-2' },
    RATING:   { label: 'Notation étoiles', desc: '1 à 5 étoiles', icon: 'star' },
    SELECT:   { label: 'Menu déroulant', desc: 'Liste déroulante', icon: 'chevron-down' },
  };

  let survey = null;
  let isDirty = false;
  let autosaveTimer = null;

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    loadSurvey();
    bindUI();
    renderAll();
    setInterval(autosave, 30000);
    window.addEventListener('beforeunload', (e) => {
      if (isDirty) {
        storage.saveDraft(survey);
      }
    });
  });

  function loadSurvey() {
    const editId = utils.getQueryParam('id');
    if (editId) {
      const existing = storage.getSurvey(editId);
      if (existing) {
        survey = JSON.parse(JSON.stringify(existing));
        document.getElementById('pageTitle').textContent = 'Modifier le sondage';
        return;
      }
    }
    // Try restore draft
    const draft = storage.getDraft();
    if (draft && !editId) {
      survey = draft;
      utils.showToast('Brouillon restauré', 'info');
      return;
    }
    survey = storage.createBlankSurvey();
  }

  function bindUI() {
    // Inputs
    document.getElementById('surveyTitle').addEventListener('input', (e) => {
      survey.title = e.target.value;
      markDirty();
    });
    document.getElementById('surveyDesc').addEventListener('input', (e) => {
      survey.description = e.target.value;
      markDirty();
    });
    document.getElementById('surveyClosing').addEventListener('input', (e) => {
      survey.closingMessage = e.target.value;
      markDirty();
    });

    // Author fields (also update profile so next survey is pre-filled)
    document.getElementById('authorName').addEventListener('input', (e) => {
      survey.author = survey.author || { id: storage.getProfile().authorId };
      survey.author.name = e.target.value;
      storage.saveProfile({ name: e.target.value });
      markDirty();
    });
    document.getElementById('authorEmail').addEventListener('input', (e) => {
      survey.author = survey.author || { id: storage.getProfile().authorId };
      survey.author.email = e.target.value;
      storage.saveProfile({ email: e.target.value });
      markDirty();
    });

    // Theme swatches
    document.querySelectorAll('[data-theme]').forEach((s) => {
      s.addEventListener('click', () => {
        survey.theme = s.dataset.theme;
        document.querySelectorAll('[data-theme]').forEach((x) => x.classList.remove('active'));
        s.classList.add('active');
        markDirty();
      });
    });

    // Add question
    document.getElementById('addQuestionBtn').addEventListener('click', openTypeSheet);

    // Publish
    document.getElementById('publishBtn').addEventListener('click', publish);
  }

  function markDirty() {
    isDirty = true;
    setSavedState(false);
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosave, 1500);
  }

  function autosave() {
    if (!isDirty) return;
    storage.saveDraft(survey);
    isDirty = false;
    setSavedState(true);
  }

  function setSavedState(saved) {
    const badge = document.querySelector('.autosave');
    const label = document.getElementById('autosaveLabel');
    if (!badge || !label) return;
    if (saved) {
      badge.classList.add('autosave--saved');
      badge.classList.remove('autosave--pending');
      label.textContent = 'Sauvegardé';
    } else {
      badge.classList.remove('autosave--saved');
      badge.classList.add('autosave--pending');
      label.textContent = 'Modification…';
    }
  }

  /* ---------- Render ---------- */
  function renderAll() {
    document.getElementById('surveyTitle').value = survey.title || '';
    document.getElementById('surveyDesc').value = survey.description || '';
    document.getElementById('surveyClosing').value = survey.closingMessage || '';

    // Pre-fill author fields from survey or profile
    const profile = storage.getProfile();
    if (!survey.author) survey.author = { id: profile.authorId, name: profile.name || '', email: profile.email || '' };
    if (!survey.author.name && profile.name) survey.author.name = profile.name;
    if (!survey.author.email && profile.email) survey.author.email = profile.email;
    document.getElementById('authorName').value = survey.author.name || '';
    document.getElementById('authorEmail').value = survey.author.email || '';

    document.querySelectorAll('[data-theme]').forEach((s) => {
      s.classList.toggle('active', s.dataset.theme === survey.theme);
    });
    renderQuestions();
  }

  function renderQuestions() {
    const list = document.getElementById('questionsList');
    if (!survey.questions.length) {
      list.innerHTML = '';
      return;
    }
    list.innerHTML = survey.questions.map((q, i) => qCardHtml(q, i)).join('');
    if (window.lucide) lucide.createIcons();
    bindQuestionEvents();
    attachDragAndDrop();
  }

  function qCardHtml(q, i) {
    const meta = TYPE_META[q.type];
    return `
      <div class="q-card" data-qid="${q.id}" draggable="true">
        <div class="q-card__header">
          <div class="q-card__handle" aria-hidden="true"><i data-lucide="grip-vertical"></i></div>
          <div class="q-card__index">${i + 1}.</div>
          <button type="button" class="q-card__type-picker" data-act="change-type" data-qid="${q.id}">
            <i data-lucide="${meta.icon}"></i>
            <span>${utils.escapeHtml(meta.label)}</span>
          </button>
          <label class="q-card__required ${q.required ? 'on' : ''}" data-qid="${q.id}">
            <input type="checkbox" ${q.required ? 'checked' : ''} data-act="toggle-required" />
            <span>Requis</span>
          </label>
        </div>
        <div class="q-card__body">
          <div class="field">
            <label class="field__label">Question</label>
            <input type="text" class="input" data-act="edit-label" data-qid="${q.id}"
                   value="${utils.escapeHtml(q.label)}" placeholder="Tapez votre question…" />
          </div>
          ${q.type === 'TEXT' || q.type === 'TEXTAREA' ? `
          <div class="field">
            <label class="field__label">Placeholder (optionnel)</label>
            <input type="text" class="input" data-act="edit-placeholder" data-qid="${q.id}"
                   value="${utils.escapeHtml(q.placeholder || '')}" placeholder="Ex. Votre réponse…" />
          </div>` : ''}
          ${(q.type === 'SINGLE' || q.type === 'MULTIPLE' || q.type === 'SELECT') ? renderOptions(q) : ''}
          ${q.type === 'SCALE' ? renderScaleControls(q) : ''}
        </div>
        <div class="q-card__footer">
          <button type="button" class="btn btn--ghost" data-act="duplicate" data-qid="${q.id}">
            <i data-lucide="copy"></i> Dupliquer
          </button>
          <button type="button" class="btn btn--ghost" data-act="delete" data-qid="${q.id}" style="color:var(--danger);">
            <i data-lucide="trash-2"></i> Supprimer
          </button>
        </div>
      </div>
    `;
  }

  function renderOptions(q) {
    const opts = q.options || [];
    const dotClass = q.type === 'MULTIPLE' ? 'option-dot option-dot--square' : 'option-dot';
    return `
      <div class="field">
        <label class="field__label">Options</label>
        <div class="q-card__options" data-qid="${q.id}">
          ${opts.map((opt, idx) => `
            <div class="option-row" data-idx="${idx}">
              <span class="${dotClass}" aria-hidden="true"></span>
              <input type="text" class="input" data-act="edit-option" data-qid="${q.id}" data-idx="${idx}"
                     value="${utils.escapeHtml(opt)}" placeholder="Option ${idx + 1}" />
              <button type="button" class="btn--icon" data-act="remove-option" data-qid="${q.id}" data-idx="${idx}" aria-label="Supprimer l'option">
                <i data-lucide="x"></i>
              </button>
            </div>
          `).join('')}
        </div>
        <button type="button" class="add-option" data-act="add-option" data-qid="${q.id}">
          <i data-lucide="plus"></i> Ajouter une option
        </button>
      </div>
    `;
  }

  function renderScaleControls(q) {
    return `
      <div class="scale-controls">
        <div class="field">
          <label class="field__label">Valeur max</label>
          <select class="select" data-act="edit-scale-max" data-qid="${q.id}">
            <option value="5" ${q.scaleMax === 5 ? 'selected' : ''}>Échelle 1 → 5</option>
            <option value="10" ${q.scaleMax === 10 ? 'selected' : ''}>Échelle 1 → 10</option>
          </select>
        </div>
        <div class="field">
          <label class="field__label">Label min</label>
          <input type="text" class="input" data-act="edit-scale-min-label" data-qid="${q.id}"
                 value="${utils.escapeHtml(q.scaleMinLabel || '')}" placeholder="Pas du tout" />
        </div>
        <div class="field">
          <label class="field__label">Label max</label>
          <input type="text" class="input" data-act="edit-scale-max-label" data-qid="${q.id}"
                 value="${utils.escapeHtml(q.scaleMaxLabel || '')}" placeholder="Tout à fait" />
        </div>
      </div>
    `;
  }

  /* ---------- Question events ---------- */
  function bindQuestionEvents() {
    document.querySelectorAll('[data-act]').forEach((el) => {
      const act = el.dataset.act;
      const qid = el.dataset.qid;

      if (act === 'edit-label') {
        el.addEventListener('input', (e) => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) { q.label = e.target.value; markDirty(); }
        });
      } else if (act === 'edit-placeholder') {
        el.addEventListener('input', (e) => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) { q.placeholder = e.target.value; markDirty(); }
        });
      } else if (act === 'toggle-required') {
        el.addEventListener('change', (e) => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) {
            q.required = e.target.checked;
            const wrap = el.closest('.q-card__required');
            if (wrap) wrap.classList.toggle('on', q.required);
            markDirty();
          }
        });
      } else if (act === 'edit-option') {
        el.addEventListener('input', (e) => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) {
            const idx = parseInt(el.dataset.idx, 10);
            q.options[idx] = e.target.value;
            markDirty();
          }
        });
      } else if (act === 'remove-option') {
        el.addEventListener('click', () => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q && q.options.length > 1) {
            const idx = parseInt(el.dataset.idx, 10);
            q.options.splice(idx, 1);
            markDirty();
            renderQuestions();
          } else {
            utils.showToast('Au moins 1 option requise', 'error');
          }
        });
      } else if (act === 'add-option') {
        el.addEventListener('click', () => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) {
            q.options.push(`Option ${q.options.length + 1}`);
            markDirty();
            renderQuestions();
          }
        });
      } else if (act === 'change-type') {
        el.addEventListener('click', () => openTypeSheet(qid));
      } else if (act === 'duplicate') {
        el.addEventListener('click', () => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) {
            const clone = JSON.parse(JSON.stringify(q));
            clone.id = utils.generateUUID();
            const idx = survey.questions.indexOf(q);
            survey.questions.splice(idx + 1, 0, clone);
            markDirty();
            renderQuestions();
          }
        });
      } else if (act === 'delete') {
        el.addEventListener('click', async () => {
          const ok = await utils.confirmModal({
            title: 'Supprimer cette question ?',
            content: '<p class="text-muted">Cette action est irréversible.</p>',
            confirmLabel: 'Supprimer',
            danger: true,
          });
          if (ok) {
            survey.questions = survey.questions.filter((x) => x.id !== qid);
            markDirty();
            renderQuestions();
          }
        });
      } else if (act === 'edit-scale-max') {
        el.addEventListener('change', (e) => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) { q.scaleMax = parseInt(e.target.value, 10); markDirty(); }
        });
      } else if (act === 'edit-scale-min-label') {
        el.addEventListener('input', (e) => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) { q.scaleMinLabel = e.target.value; markDirty(); }
        });
      } else if (act === 'edit-scale-max-label') {
        el.addEventListener('input', (e) => {
          const q = survey.questions.find((x) => x.id === qid);
          if (q) { q.scaleMaxLabel = e.target.value; markDirty(); }
        });
      }
    });
  }

  /* ---------- Type picker sheet ---------- */
  function openTypeSheet(existingQid) {
    const content = `
      <div class="type-list">
        ${Object.entries(TYPE_META).map(([type, m]) => `
          <button type="button" class="type-option" data-type="${type}">
            <span class="type-option__icon"><i data-lucide="${m.icon}"></i></span>
            <span class="type-option__info">
              <div class="type-option__title">${utils.escapeHtml(m.label)}</div>
              <div class="type-option__desc">${utils.escapeHtml(m.desc)}</div>
            </span>
            <i data-lucide="chevron-right" style="color:var(--text-tertiary);"></i>
          </button>
        `).join('')}
      </div>
    `;
    const modal = utils.showModal({
      title: typeof existingQid === 'string' ? 'Changer le type' : 'Type de question',
      content,
      cancelLabel: 'Annuler',
    });
    if (window.lucide) lucide.createIcons();
    modal.element.querySelectorAll('[data-type]').forEach((b) => {
      b.addEventListener('click', () => {
        const type = b.dataset.type;
        if (typeof existingQid === 'string') {
          const q = survey.questions.find((x) => x.id === existingQid);
          if (q) {
            q.type = type;
            // Ensure type-specific fields exist
            if ((type === 'SINGLE' || type === 'MULTIPLE' || type === 'SELECT') && !q.options) q.options = ['Option 1', 'Option 2'];
            if (type === 'SCALE' && !q.scaleMax) { q.scaleMin = 1; q.scaleMax = 5; }
          }
        } else {
          survey.questions.push(storage.createBlankQuestion(type));
        }
        markDirty();
        modal.close();
        renderQuestions();
        // Scroll to last question
        setTimeout(() => {
          const last = document.querySelectorAll('.q-card');
          if (last.length) last[last.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
      });
    });
  }

  /* ---------- Drag & Drop ---------- */
  function attachDragAndDrop() {
    const cards = document.querySelectorAll('.q-card');
    let dragging = null;

    cards.forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        dragging = card;
        card.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', card.dataset.qid); } catch {}
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        document.querySelectorAll('.q-card').forEach((c) => c.classList.remove('drop-target'));
        dragging = null;
        // Recompute order from DOM
        const newOrder = [...document.querySelectorAll('.q-card')].map((c) => c.dataset.qid);
        survey.questions.sort((a, b) => newOrder.indexOf(a.id) - newOrder.indexOf(b.id));
        markDirty();
        renderQuestions();
      });
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!dragging || dragging === card) return;
        const rect = card.getBoundingClientRect();
        const after = (e.clientY - rect.top) > rect.height / 2;
        card.classList.add('drop-target');
        if (after) {
          card.parentNode.insertBefore(dragging, card.nextSibling);
        } else {
          card.parentNode.insertBefore(dragging, card);
        }
      });
      card.addEventListener('dragleave', () => card.classList.remove('drop-target'));
    });
  }

  /* ---------- Validation & Publish ---------- */
  function validate() {
    let valid = true;
    const errTitle = document.getElementById('errTitle');
    const errAuthor = document.getElementById('errAuthor');
    const errQuestions = document.getElementById('errQuestions');
    errTitle.classList.add('hidden');
    errAuthor.classList.add('hidden');
    errQuestions.classList.add('hidden');

    if (!survey.title || survey.title.trim().length < 3) {
      errTitle.innerHTML = '<i data-lucide="alert-circle"></i> Donnez un titre d\'au moins 3 caractères.';
      errTitle.classList.remove('hidden');
      valid = false;
    }
    if (!survey.author || !survey.author.name || survey.author.name.trim().length < 2) {
      errAuthor.innerHTML = '<i data-lucide="alert-circle"></i> Indiquez l\'auteur du sondage (minimum 2 caractères).';
      errAuthor.classList.remove('hidden');
      valid = false;
    }
    if (!survey.questions.length) {
      errQuestions.innerHTML = '<i data-lucide="alert-circle"></i> Ajoutez au moins une question.';
      errQuestions.classList.remove('hidden');
      valid = false;
    } else {
      for (const q of survey.questions) {
        if (!q.label || !q.label.trim()) {
          errQuestions.innerHTML = '<i data-lucide="alert-circle"></i> Chaque question doit avoir un libellé.';
          errQuestions.classList.remove('hidden');
          valid = false;
          break;
        }
        if ((q.type === 'SINGLE' || q.type === 'MULTIPLE' || q.type === 'SELECT')) {
          const filled = (q.options || []).filter((o) => o && o.trim());
          if (filled.length < 2) {
            errQuestions.innerHTML = `<i data-lucide="alert-circle"></i> La question « ${utils.escapeHtml(q.label)} » doit avoir au moins 2 options.`;
            errQuestions.classList.remove('hidden');
            valid = false;
            break;
          }
        }
      }
    }
    if (window.lucide) lucide.createIcons();
    return valid;
  }

  async function publish() {
    if (!validate()) {
      const firstErr = document.querySelector('.field__error:not(.hidden)');
      if (firstErr) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      utils.showToast('Corrigez les erreurs avant de publier', 'error');
      return;
    }
    survey.status = 'active';
    survey.updatedAt = new Date().toISOString();

    // Best-effort API sync: POST to Django backend so it appears in /explore
    if (window.SF && window.SF.api) {
      try {
        const remote = await window.SF.api.saveSurvey({
          ...survey,
          status: 'published',
          isPublic: true,
        });
        if (remote && remote.shortId) {
          survey.backendId = remote.id;
          survey.shortId = remote.shortId;
        }
      } catch (e) {
        console.warn('API sync failed (fallback to local only):', e);
      }
    }

    storage.saveSurvey(survey);
    storage.clearDraft();
    isDirty = false;

    const url = utils.getSurveyPublicUrl(survey);
    utils.showModal({
      title: 'Sondage publié !',
      content: `
        <p class="text-muted" style="margin-bottom:var(--space-4);">Partagez ce lien pour recueillir des réponses :</p>
        <div class="url-display" style="padding:var(--space-3);background:var(--surface-3);border-radius:var(--radius-md);font-family:ui-monospace,monospace;font-size:12px;word-break:break-all;text-align:center;color:var(--text-secondary);margin-bottom:var(--space-4);">${utils.escapeHtml(url)}</div>
        <div class="qr-display" style="display:flex;justify-content:center;margin-bottom:var(--space-3);">
          <img src="${utils.getQRCodeUrl(url, 220)}" alt="QR Code" style="width:200px;height:200px;border-radius:var(--radius-md);border:1px solid var(--border-subtle);background:#fff;padding:var(--space-3);" />
        </div>
      `,
      cta: 'Partager maintenant',
      ctaAction: () => utils.shareUrl(url, survey.title),
      cancelLabel: 'Retour à l\'accueil',
      onClose: () => { window.location.href = '/index.html'; },
    });
  }
})();
