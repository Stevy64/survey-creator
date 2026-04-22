/* ============================================
   landing.js — Initialize landing page metrics + recent surveys
   ============================================ */
(function () {
  'use strict';

  const SF = window.SF || {};

  function esc(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function fmtDate(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) { return ''; }
  }

  function renderCard(s) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ld-card';
    b.setAttribute('data-id', s.id);
    b.innerHTML = `
      <span class="ld-card__theme" data-theme="${esc(s.theme || 'indigo')}" aria-hidden="true"></span>
      <h3 class="ld-card__title">${esc(s.title || 'Sans titre')}</h3>
      <p class="ld-card__author">${s.author && s.author.name ? 'Par ' + esc(s.author.name) : 'Anonyme'} · ${fmtDate(s.createdAt)}</p>
      <div class="ld-card__meta">
        <span>${s.responseCount || 0} rép.</span>
        <span>·</span>
        <span>${s.questions ? s.questions.length : '—'} questions</span>
      </div>
    `;
    b.addEventListener('click', () => {
      if (window.SF && window.SF.statsModal) {
        window.SF.statsModal.open({
          id: s.id,
          title: s.title,
          author: s.author,
          createdAt: s.createdAt,
        });
      } else {
        window.location.href = `/survey.html?id=${encodeURIComponent(s.shortId || s.id)}`;
      }
    });
    return b;
  }

  async function loadRecent() {
    const host = document.getElementById('recentList');
    if (!host) return;

    try {
      const ok = await SF.api.ping();
      if (!ok) throw new Error('offline');

      const { results, count } = await SF.api.listPublicSurveys({ page: 1 });

      // Metric update
      const elSurveys = document.getElementById('metricSurveys');
      if (elSurveys) elSurveys.textContent = count ?? results.length;
      const elResponses = document.getElementById('metricResponses');
      if (elResponses) {
        const total = results.reduce((acc, s) => acc + (s.responseCount || 0), 0);
        elResponses.textContent = total || '0';
      }

      host.innerHTML = '';
      if (!results.length) {
        host.innerHTML = '<div class="ld-cards__placeholder">Pas encore de sondage public. Soyez le premier !</div>';
        return;
      }
      results.slice(0, 8).forEach((s) => host.appendChild(renderCard(s)));
    } catch (e) {
      console.warn('Landing load failed (offline fallback):', e);
      host.innerHTML = '<div class="ld-cards__placeholder">Backend indisponible. Lancez le serveur Django pour voir les sondages publics.</div>';
    }
  }

  // Lazy-load stats-modal only when clicking a card that triggers it
  function ensureStatsModal() {
    if (window.SF && window.SF.statsModal) return Promise.resolve();
    return new Promise((resolve) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/css/stats-modal.css';
      document.head.appendChild(css);
      const js = document.createElement('script');
      js.src = '/js/stats-modal.js';
      js.onload = () => resolve();
      document.body.appendChild(js);
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
    ensureStatsModal().then(loadRecent);
  });
})();
