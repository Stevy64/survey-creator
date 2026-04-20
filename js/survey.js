/* ============================================
   survey.js — Public survey form (respondent view)
   ============================================ */
(function () {
  'use strict';

  const { storage, utils } = window.SF;

  let survey = null;
  let answers = {};
  let currentIndex = -1; // -1 = intro page

  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    boot();
  });

  async function boot() {
    // 1) Try load from URL hash (encoded survey)
    const hash = window.location.hash;
    if (hash && hash.includes('d=')) {
      const encoded = hash.replace(/^#/, '').split('=').slice(1).join('=');
      const decoded = utils.decodeSurveyFromUrl(encoded);
      if (decoded && decoded.id) {
        survey = decoded;
      }
    }

    // 2) Fallback: look up by id in local storage (same device / creator preview)
    if (!survey) {
      const id = utils.getQueryParam('id');
      if (id) {
        const local = storage.getSurvey(id);
        if (local) survey = local;
      }
    }

    // 3) Final fallback: fetch from backend by UUID or short id
    if (!survey) {
      const id = utils.getQueryParam('id');
      if (id && window.SF && window.SF.api) {
        try {
          const remote = await window.SF.api.getSurvey(id);
          if (remote) {
            survey = remote;
            // keep backend UUID so response submit hits the right endpoint
            survey.backendId = remote.id;
          }
        } catch (e) {
          console.warn('Backend lookup failed:', e);
        }
      }
    }

    if (!survey) {
      show('errorState');
      if (window.lucide) lucide.createIcons();
      return;
    }

    // Ensure survey has a status (encoded surveys default to active)
    const status = survey.status || 'active';
    if (status === 'closed') {
      show('closedState');
      if (window.lucide) lucide.createIcons();
      return;
    }

    // Apply theme
    document.getElementById('surveyApp').setAttribute('data-theme', survey.theme || 'indigo');
    document.title = `${survey.title || 'Sondage'} — SurveyFlow`;

    // Render
    show('formContent');
    document.getElementById('sTitle').textContent = survey.title || 'Sondage';
    document.getElementById('sDesc').textContent = survey.description || '';

    // Author byline
    const authorName = survey.author && survey.author.name ? survey.author.name : '';
    if (authorName) {
      document.getElementById('sAuthor').hidden = false;
      document.getElementById('sAuthorName').textContent = authorName;
      const initials = authorName.trim().split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();
      document.getElementById('sAuthorAvatar').textContent = initials || '?';
    }
    renderSlides();
    currentIndex = survey.description ? -1 : 0; // if no description, start at first question

    goTo(currentIndex, /*back*/ false, /*init*/ true);
    bindNav();
  }

  function show(id) {
    ['loader', 'errorState', 'closedState', 'formContent', 'thanks'].forEach((x) => {
      document.getElementById(x)?.classList.add('hidden');
    });
    document.getElementById(id)?.classList.remove('hidden');
  }

  /* ---------- Render slides ---------- */
  function renderSlides() {
    const container = document.getElementById('slides');
    container.innerHTML = (survey.questions || []).map((q, i) => slideHtml(q, i)).join('');
    if (window.lucide) lucide.createIcons();
    bindAnswerInputs();
  }

  function slideHtml(q, i) {
    return `
      <div class="sf-slide" data-qidx="${i}" data-qid="${q.id}">
        <span class="sf-q-num">Question ${i + 1} sur ${survey.questions.length}</span>
        <h2 class="sf-q-label">
          ${utils.escapeHtml(q.label || '')}${q.required ? '<span class="req">*</span>' : ''}
        </h2>
        ${q.placeholder && (q.type === 'TEXT' || q.type === 'TEXTAREA') ? '' : ''}
        ${renderInput(q)}
        <div class="sf-q-error hidden" id="err-${q.id}"></div>
      </div>
    `;
  }

  function renderInput(q) {
    switch (q.type) {
      case 'TEXT':
        return `<input type="text" class="sf-input" data-qid="${q.id}" placeholder="${utils.escapeHtml(q.placeholder || 'Votre réponse…')}" />`;
      case 'TEXTAREA':
        return `<textarea class="sf-textarea" data-qid="${q.id}" placeholder="${utils.escapeHtml(q.placeholder || 'Votre réponse…')}"></textarea>`;
      case 'SINGLE':
        return `
          <div class="sf-options" role="radiogroup" aria-label="${utils.escapeHtml(q.label)}">
            ${(q.options || []).map((opt, idx) => `
              <button type="button" class="sf-option" role="radio" aria-checked="false"
                      data-qid="${q.id}" data-val="${utils.escapeHtml(opt)}">
                <span class="sf-option__indicator sf-option__indicator--circle">
                  <i data-lucide="check"></i>
                </span>
                <span class="sf-option__text">${utils.escapeHtml(opt)}</span>
              </button>
            `).join('')}
          </div>`;
      case 'MULTIPLE':
        return `
          <div class="sf-options" role="group" aria-label="${utils.escapeHtml(q.label)}">
            ${(q.options || []).map((opt, idx) => `
              <button type="button" class="sf-option" role="checkbox" aria-checked="false"
                      data-qid="${q.id}" data-val="${utils.escapeHtml(opt)}" data-multi="1">
                <span class="sf-option__indicator sf-option__indicator--square">
                  <i data-lucide="check"></i>
                </span>
                <span class="sf-option__text">${utils.escapeHtml(opt)}</span>
              </button>
            `).join('')}
          </div>`;
      case 'SCALE': {
        const min = q.scaleMin ?? 1;
        const max = q.scaleMax ?? 5;
        const wideClass = max > 5 ? 'sf-scale--10' : '';
        let btns = '';
        for (let v = min; v <= max; v++) {
          btns += `<button type="button" class="sf-scale__btn" data-qid="${q.id}" data-val="${v}">${v}</button>`;
        }
        const legend = (q.scaleMinLabel || q.scaleMaxLabel) ? `
          <div class="sf-scale-legend">
            <span>${utils.escapeHtml(q.scaleMinLabel || '')}</span>
            <span>${utils.escapeHtml(q.scaleMaxLabel || '')}</span>
          </div>` : '';
        return `<div class="sf-scale ${wideClass}">${btns}</div>${legend}`;
      }
      case 'RATING':
        return `
          <div class="sf-rating" data-qid="${q.id}" data-value="0" aria-label="Notation par étoiles">
            ${[1, 2, 3, 4, 5].map((n) => `
              <button type="button" class="sf-star" data-qid="${q.id}" data-val="${n}" aria-label="${n} étoile${n > 1 ? 's' : ''}">
                <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                </svg>
              </button>
            `).join('')}
          </div>`;
      case 'SELECT':
        return `
          <select class="sf-select" data-qid="${q.id}">
            <option value="">-- Choisir --</option>
            ${(q.options || []).map((opt) => `
              <option value="${utils.escapeHtml(opt)}">${utils.escapeHtml(opt)}</option>
            `).join('')}
          </select>`;
      default:
        return '';
    }
  }

  function bindAnswerInputs() {
    // TEXT / TEXTAREA
    document.querySelectorAll('.sf-input, .sf-textarea').forEach((el) => {
      el.addEventListener('input', (e) => {
        answers[el.dataset.qid] = e.target.value;
      });
    });

    // SINGLE (radio)
    document.querySelectorAll('.sf-option[role="radio"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        const val = btn.dataset.val;
        document.querySelectorAll(`.sf-option[role="radio"][data-qid="${qid}"]`).forEach((x) => {
          x.classList.remove('selected');
          x.setAttribute('aria-checked', 'false');
        });
        btn.classList.add('selected');
        btn.setAttribute('aria-checked', 'true');
        answers[qid] = val;
      });
    });

    // MULTIPLE (checkbox)
    document.querySelectorAll('.sf-option[data-multi="1"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        const val = btn.dataset.val;
        const on = !btn.classList.contains('selected');
        btn.classList.toggle('selected', on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
        const current = Array.isArray(answers[qid]) ? answers[qid] : [];
        if (on) {
          if (!current.includes(val)) current.push(val);
        } else {
          const i = current.indexOf(val);
          if (i >= 0) current.splice(i, 1);
        }
        answers[qid] = current;
      });
    });

    // SCALE
    document.querySelectorAll('.sf-scale__btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        const val = parseInt(btn.dataset.val, 10);
        document.querySelectorAll(`.sf-scale__btn[data-qid="${qid}"]`).forEach((x) => x.classList.remove('selected'));
        btn.classList.add('selected');
        answers[qid] = val;
      });
    });

    // RATING
    document.querySelectorAll('.sf-star').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        const val = parseInt(btn.dataset.val, 10);
        const container = btn.parentElement;
        container.setAttribute('data-value', String(val));
        answers[qid] = val;
      });
    });

    // SELECT
    document.querySelectorAll('.sf-select').forEach((el) => {
      el.addEventListener('change', (e) => {
        answers[el.dataset.qid] = e.target.value;
      });
    });
  }

  /* ---------- Navigation ---------- */
  function bindNav() {
    document.getElementById('prevBtn').addEventListener('click', () => {
      if (currentIndex > 0) goTo(currentIndex - 1, /*back*/ true);
      else if (currentIndex === 0 && survey.description) goTo(-1, true);
    });
    document.getElementById('nextBtn').addEventListener('click', () => {
      if (currentIndex === -1) {
        goTo(0, false);
        return;
      }
      const q = survey.questions[currentIndex];
      if (!validateCurrent(q)) return;
      if (currentIndex < survey.questions.length - 1) {
        goTo(currentIndex + 1, false);
      } else {
        submit();
      }
    });
  }

  function goTo(index, back, init) {
    currentIndex = index;
    const slides = document.querySelectorAll('.sf-slide');
    const intro = document.getElementById('intro');

    // Hide intro when moving to a question
    if (index === -1) {
      intro.classList.remove('hidden');
      slides.forEach((s) => s.classList.remove('active', 'slide-back'));
    } else {
      intro.classList.add('hidden');
      slides.forEach((s) => s.classList.remove('active', 'slide-back'));
      const cur = slides[index];
      if (cur) {
        cur.classList.add('active');
        if (back) cur.classList.add('slide-back');
      }
    }

    updateProgress();
    updateNavLabels();

    // Focus management
    if (!init && index >= 0) {
      const cur = slides[index];
      const firstInput = cur?.querySelector('.sf-input, .sf-textarea, .sf-option, .sf-scale__btn, .sf-star, .sf-select');
      if (firstInput && firstInput.tagName === 'INPUT') firstInput.focus();
    }
    window.scrollTo({ top: 0, behavior: init ? 'auto' : 'smooth' });
  }

  function updateProgress() {
    const total = survey.questions.length;
    const viewed = currentIndex < 0 ? 0 : (currentIndex + 1);
    const pct = total === 0 ? 0 : Math.round((viewed / total) * 100);
    document.getElementById('progressFill').style.width = `${pct}%`;
    document.getElementById('progressLabel').textContent =
      currentIndex < 0 ? 'Introduction' : `Question ${viewed} / ${total}`;
    document.getElementById('progressPct').textContent = `${pct} %`;
  }

  function updateNavLabels() {
    const prev = document.getElementById('prevBtn');
    const next = document.getElementById('nextBtn');
    const total = survey.questions.length;

    prev.disabled = currentIndex <= -1 || (currentIndex === 0 && !survey.description);
    prev.style.visibility = prev.disabled ? 'hidden' : 'visible';

    if (currentIndex === -1) {
      next.innerHTML = 'Commencer <i data-lucide="arrow-right"></i>';
    } else if (currentIndex >= total - 1) {
      next.innerHTML = '<i data-lucide="send"></i> Envoyer mes réponses';
    } else {
      next.innerHTML = 'Suivant <i data-lucide="arrow-right"></i>';
    }
    if (window.lucide) lucide.createIcons();
  }

  /* ---------- Validation ---------- */
  function validateCurrent(q) {
    const err = document.getElementById(`err-${q.id}`);
    err.classList.add('hidden');
    if (!q.required) return true;
    const v = answers[q.id];
    const empty = v == null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      err.innerHTML = '<i data-lucide="alert-circle"></i> Cette question est obligatoire.';
      err.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
      return false;
    }
    return true;
  }

  function isUUID(s) {
    return typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  }

  /* ---------- Submit ---------- */
  async function submit() {
    const submitBtn = document.getElementById('nextBtn');
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:2px;"></span> Envoi…';

    const respondentId = utils.generateUUID();
    const response = {
      id: utils.generateUUID(),
      surveyId: survey.id,
      respondentId,
      submittedAt: new Date().toISOString(),
      answers: { ...answers },
    };

    // Build readable answers string (for Netlify dashboard)
    const readable = survey.questions.map((q) => {
      const v = answers[q.id];
      const val = Array.isArray(v) ? v.join(' | ') : (v == null ? '' : String(v));
      return `Q: ${q.label}\nA: ${val}`;
    }).join('\n\n');

    const form = new URLSearchParams();
    form.append('form-name', 'survey-responses');
    form.append('survey_id', survey.id);
    form.append('survey_title', survey.title || '');
    form.append('author_name', (survey.author && survey.author.name) || '');
    form.append('submitted_at', response.submittedAt);
    form.append('respondent_id', respondentId);
    form.append('answers_json', JSON.stringify(answers));
    form.append('answers_readable', readable);
    form.append('bot-field', '');

    let netlifyOk = false;
    try {
      const res = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      netlifyOk = res.ok;
    } catch (e) {
      console.warn('Netlify submit failed', e);
    }

    // Also POST to the Django backend if the survey has a backend UUID
    // (i.e. it was published with the API up). Failure is non-blocking.
    const backendId = survey.backendId || (isUUID(survey.id) ? survey.id : null);
    if (backendId && window.SF && window.SF.api) {
      try {
        await window.SF.api.submitResponse(backendId, answers, { respondentKey: respondentId });
      } catch (e) {
        console.warn('Backend submit failed (kept local):', e);
      }
    }

    // Always save locally for creator's dashboard
    try {
      if (storage.getSurvey(survey.id)) {
        storage.saveResponse(response);
      } else {
        // Respondent device: store under a generic pending key for possible sync
        const pending = JSON.parse(localStorage.getItem('sf_pending_responses') || '[]');
        pending.push(response);
        localStorage.setItem('sf_pending_responses', JSON.stringify(pending));
      }
    } catch (e) {}

    // Show thanks
    show('thanks');
    document.getElementById('thanksMsg').textContent =
      survey.closingMessage || 'Votre réponse a bien été enregistrée.';
    if (window.lucide) lucide.createIcons();

    if (!netlifyOk) {
      // Non-blocking: response was saved locally; on Netlify it should succeed
      console.warn('Submission may not have reached Netlify (dev/local). Response saved locally.');
    }
  }
})();
