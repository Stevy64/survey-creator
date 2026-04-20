/* ============================================
   explore.js — Public gallery with search/filter + stats modal
   ============================================ */
(function () {
  'use strict';

  const SF = window.SF || {};

  const state = {
    search: '',
    theme: '',
    page: 1,
    loading: false,
    totalPages: 1,
  };

  function esc(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function fmtDate(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });
    } catch (e) { return ''; }
  }

  function renderCard(s) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ld-card';
    btn.setAttribute('data-id', s.id);
    btn.setAttribute('aria-label', `Voir les statistiques de ${s.title || 'sondage'}`);
    btn.innerHTML = `
      <span class="ld-card__theme" data-theme="${esc(s.theme || 'indigo')}"></span>
      <h3 class="ld-card__title">${esc(s.title || 'Sans titre')}</h3>
      <p class="ld-card__author">
        ${s.author && s.author.name ? 'Par ' + esc(s.author.name) : 'Anonyme'} · ${fmtDate(s.createdAt)}
      </p>
      <div class="ld-card__meta">
        <span>${s.responseCount || 0} rép.</span>
        <span>·</span>
        <span>${s.questions ? s.questions.length : '—'} questions</span>
      </div>
    `;
    btn.addEventListener('click', () => {
      if (window.SF && window.SF.statsModal) {
        window.SF.statsModal.open({
          id: s.id,
          title: s.title,
          author: s.author,
          createdAt: s.createdAt,
          theme: s.theme,
        });
      }
    });
    return btn;
  }

  function renderEmpty(host) {
    host.innerHTML = `
      <div class="ex-empty">
        <h3>Aucun sondage trouvé</h3>
        <p>Modifiez votre recherche ou créez le premier.</p>
        <a class="btn btn--primary" href="/create.html">
          <i data-lucide="sparkles"></i>
          Créer un sondage
        </a>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
  }

  function renderPagination(data) {
    const host = document.getElementById('exPagination');
    host.innerHTML = '';
    if (!data || data.count <= 20) return;

    const hasPrev = !!data.previous;
    const hasNext = !!data.next;
    const totalPages = Math.ceil(data.count / 20);
    state.totalPages = totalPages;

    const prev = document.createElement('button');
    prev.innerHTML = '<i data-lucide="arrow-left"></i> Précédent';
    prev.disabled = !hasPrev;
    prev.addEventListener('click', () => { state.page--; load(); });

    const info = document.createElement('span');
    info.className = 'ex-page-info';
    info.textContent = `Page ${state.page} / ${totalPages}`;

    const next = document.createElement('button');
    next.innerHTML = 'Suivant <i data-lucide="arrow-right"></i>';
    next.disabled = !hasNext;
    next.addEventListener('click', () => { state.page++; load(); });

    host.appendChild(prev);
    host.appendChild(info);
    host.appendChild(next);
    if (window.lucide) window.lucide.createIcons();
  }

  async function load() {
    if (state.loading) return;
    state.loading = true;
    const host = document.getElementById('exGrid');
    host.innerHTML = '<div class="ld-cards__placeholder">Chargement…</div>';

    try {
      const ok = await SF.api.ping();
      if (!ok) throw new Error('offline');

      const data = await SF.api.listPublicSurveys({
        search: state.search,
        theme: state.theme,
        page: state.page,
      });

      if (!data.results.length) {
        renderEmpty(host);
      } else {
        host.innerHTML = '';
        data.results.forEach((s) => host.appendChild(renderCard(s)));
      }
      renderPagination(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      console.error(e);
      host.innerHTML = `
        <div class="ex-empty">
          <h3>Backend indisponible</h3>
          <p>Le serveur Django n'est pas accessible. Démarrez-le pour voir les sondages publics.</p>
          <p><code>cd backend &amp;&amp; .venv\\Scripts\\python manage.py runserver</code></p>
        </div>
      `;
    } finally {
      state.loading = false;
    }
  }

  function debounce(fn, delay) {
    let t = 0;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), delay);
    };
  }

  function wireUI() {
    const search = document.getElementById('searchInput');
    if (search) {
      search.addEventListener('input', debounce((e) => {
        state.search = e.target.value.trim();
        state.page = 1;
        load();
      }, 300));
    }
    document.querySelectorAll('.ex-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.ex-chip').forEach((c) => c.classList.remove('is-active'));
        chip.classList.add('is-active');
        state.theme = chip.getAttribute('data-theme') || '';
        state.page = 1;
        load();
      });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) window.lucide.createIcons();
    wireUI();
    load();

    // Open specific survey's stats if ?id= is present
    const params = new URLSearchParams(location.search);
    const openId = params.get('id');
    if (openId && SF.api) {
      SF.api.getSurvey(openId).then((s) => {
        SF.statsModal.open({ id: s.id, title: s.title, author: s.author, createdAt: s.createdAt });
      }).catch(() => {});
    }
  });
})();
