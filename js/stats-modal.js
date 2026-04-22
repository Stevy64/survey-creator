/* ============================================
   stats-modal.js — Modale riche de stats d'un sondage.
   Utilisable depuis explore.html (et d'autres pages).
   Dépendance : Chart.js (via CDN), window.SF.api.
   ============================================ */
(function () {
  'use strict';

  const SF = (window.SF = window.SF || {});

  // Warm palette coherent with the app (ink + terra + honey)
  const PALETTE = ['#1A1411', '#7A6644', '#C9A661', '#4D4238', '#A78C5A', '#DDD0B4', '#8A7F6E', '#5A4A38'];

  let activeModal = null;
  let activeCharts = [];

  function esc(s) {
    if (s == null) return '';
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString('fr-FR', {
        day: '2-digit', month: 'short', year: 'numeric',
      });
    } catch (e) { return iso; }
  }

  function closeModal() {
    if (!activeModal) return;
    activeCharts.forEach((c) => { try { c.destroy(); } catch (e) {} });
    activeCharts = [];
    activeModal.classList.remove('is-open');
    setTimeout(() => {
      if (activeModal && activeModal.parentNode) activeModal.parentNode.removeChild(activeModal);
      activeModal = null;
    }, 200);
    document.body.classList.remove('modal-open');
  }

  function ensureChartJs() {
    return new Promise((resolve, reject) => {
      if (window.Chart) return resolve();
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js';
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Chart.js failed to load'));
      document.head.appendChild(s);
    });
  }

  function buildBarChart(ctx, labels, data, horizontal = false) {
    return new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: labels.map((_, i) => PALETTE[i % PALETTE.length]),
          borderRadius: 6,
          maxBarThickness: 42,
        }],
      },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1A1411',
            padding: 10,
            bodyFont: { family: 'Plus Jakarta Sans', weight: '500' },
          },
        },
        scales: {
          x: {
            ticks: { color: '#4D4238', font: { size: 11 } },
            grid: { color: 'rgba(74,56,36,.08)' },
          },
          y: {
            beginAtZero: true,
            ticks: { color: '#4D4238', font: { size: 11 }, stepSize: 1 },
            grid: { color: 'rgba(74,56,36,.08)' },
          },
        },
      },
    });
  }

  function buildDoughnut(ctx, labels, data) {
    return new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: labels.map((_, i) => PALETTE[i % PALETTE.length]),
          borderColor: '#fff',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#1A1411',
              font: { family: 'Plus Jakarta Sans', size: 12, weight: '500' },
              boxWidth: 12,
              padding: 12,
            },
          },
          tooltip: { backgroundColor: '#1A1411', padding: 10 },
        },
      },
    });
  }

  function buildLineChart(ctx, labels, data) {
    return new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data,
          borderColor: '#1A1411',
          backgroundColor: 'rgba(201,166,97,.18)',
          tension: 0.35,
          fill: true,
          pointBackgroundColor: '#1A1411',
          pointRadius: 3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            ticks: { color: '#4D4238', font: { size: 10 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: '#4D4238', font: { size: 11 }, stepSize: 1 },
            grid: { color: 'rgba(74,56,36,.08)' },
          },
        },
      },
    });
  }

  function renderSkeleton(survey) {
    const wrap = document.createElement('div');
    wrap.className = 'sm';
    wrap.innerHTML = `
      <div class="sm__backdrop" data-close></div>
      <div class="sm__panel" role="dialog" aria-modal="true" aria-labelledby="sm-title">
        <header class="sm__header">
          <div class="sm__header-info">
            <span class="sm__badge">Résultats</span>
            <h2 class="sm__title" id="sm-title">${esc(survey.title)}</h2>
            <p class="sm__author">${survey.author && survey.author.name ? `Par ${esc(survey.author.name)}` : 'Anonyme'} · ${fmtDate(survey.createdAt)}</p>
          </div>
          <button type="button" class="sm__close" aria-label="Fermer" data-close>
            <i data-lucide="x"></i>
          </button>
        </header>

        <div class="sm__body">
          <div class="sm__loading"><div class="sm__spinner"></div><span>Chargement des statistiques…</span></div>
        </div>
      </div>
    `;
    return wrap;
  }

  function renderSummaryCards(s) {
    return `
      <div class="sm-grid-stats">
        <div class="sm-stat">
          <div class="sm-stat__label">Réponses totales</div>
          <div class="sm-stat__value">${s.total_responses}</div>
          ${s.trend_pct_7d != null ? `<div class="sm-stat__delta ${s.trend_pct_7d >= 0 ? 'up' : 'down'}">${s.trend_pct_7d >= 0 ? '▲' : '▼'} ${Math.abs(s.trend_pct_7d)}% 7j</div>` : ''}
        </div>
        <div class="sm-stat">
          <div class="sm-stat__label">Taux complétion</div>
          <div class="sm-stat__value">${s.completion_rate == null ? '—' : s.completion_rate + '%'}</div>
        </div>
        <div class="sm-stat">
          <div class="sm-stat__label">Questions</div>
          <div class="sm-stat__value">${s.question_count}</div>
        </div>
        <div class="sm-stat">
          <div class="sm-stat__label">Moy. réponses</div>
          <div class="sm-stat__value">${s.avg_answers_per_response}</div>
        </div>
      </div>
    `;
  }

  function renderTimelineCard(submissionsByDay) {
    const days = submissionsByDay.slice(-30); // last 30 days
    if (!days.length) return '';
    return `
      <section class="sm-card">
        <header class="sm-card__head">
          <h3 class="sm-card__title">Soumissions dans le temps</h3>
          <span class="sm-card__sub">${days.length} jour(s) actifs</span>
        </header>
        <div class="sm-chart-wrap sm-chart-wrap--line"><canvas id="smChartTimeline"></canvas></div>
      </section>
    `;
  }

  function renderQuestionCard(q, idx) {
    const d = q.data || {};
    const kind = d.kind;
    const id = `smQ${idx}`;

    let body = '';
    if (kind === 'categorical' || kind === 'multi') {
      const entries = d.entries || [];
      if (!entries.length) {
        body = '<p class="sm-empty">Aucune donnée pour l\'instant.</p>';
      } else {
        body = `<div class="sm-chart-wrap"><canvas id="${id}-bar"></canvas></div>
                <div class="sm-chart-wrap sm-chart-wrap--doughnut"><canvas id="${id}-donut"></canvas></div>`;
      }
    } else if (kind === 'scale') {
      body = `
        <div class="sm-metrics">
          <div class="sm-metric"><span class="sm-metric__label">Moyenne</span><span class="sm-metric__value">${d.avg ?? '—'}</span></div>
          <div class="sm-metric"><span class="sm-metric__label">Médiane</span><span class="sm-metric__value">${d.median ?? '—'}</span></div>
          <div class="sm-metric"><span class="sm-metric__label">Échelle</span><span class="sm-metric__value">${d.min}–${d.max}</span></div>
        </div>
        <div class="sm-chart-wrap"><canvas id="${id}-bar"></canvas></div>
      `;
    } else if (kind === 'rating') {
      const stars = '★★★★★'.slice(0, Math.round(d.avg || 0));
      body = `
        <div class="sm-metrics">
          <div class="sm-metric"><span class="sm-metric__label">Moyenne</span><span class="sm-metric__value">${d.avg ?? '—'} <span class="sm-stars">${stars}</span></span></div>
        </div>
        <div class="sm-chart-wrap"><canvas id="${id}-bar"></canvas></div>
      `;
    } else if (kind === 'text') {
      const samples = (d.sample || []).slice(0, 5);
      body = `
        <div class="sm-metrics">
          <div class="sm-metric"><span class="sm-metric__label">Long. moy.</span><span class="sm-metric__value">${d.avg_length} car.</span></div>
          <div class="sm-metric"><span class="sm-metric__label">Max</span><span class="sm-metric__value">${d.max_length}</span></div>
        </div>
        <ul class="sm-samples">
          ${samples.length
            ? samples.map((t) => `<li>${esc(t)}</li>`).join('')
            : '<li class="sm-empty">Aucune réponse texte.</li>'}
        </ul>
      `;
    }

    return `
      <section class="sm-card" data-q-idx="${idx}">
        <header class="sm-card__head">
          <span class="sm-q-num">Q${idx + 1}</span>
          <h3 class="sm-card__title">${esc(q.label)}</h3>
          <span class="sm-card__sub">${q.response_count} rép. · type ${q.type.toLowerCase()}</span>
        </header>
        ${body}
      </section>
    `;
  }

  function renderExportBar(surveyId, shortId) {
    const csv = SF.api.exportUrl(surveyId, 'csv');
    const xlsx = SF.api.exportUrl(surveyId, 'xlsx');
    const publicKey = encodeURIComponent(shortId || surveyId);
    const surveyHref = `/survey.html?id=${publicKey}`;
    return `
      <footer class="sm-export">
        <div class="sm-export__label">Exporter les réponses</div>
        <div class="sm-export__actions">
          <a class="btn btn--secondary sm-export__btn" href="${csv}" download>
            <i data-lucide="file-text"></i><span>CSV</span>
          </a>
          <a class="btn btn--secondary sm-export__btn" href="${xlsx}" download>
            <i data-lucide="file-spreadsheet"></i><span>Excel</span>
          </a>
          <button class="btn btn--secondary sm-export__btn" data-sheets="${surveyId}">
            <i data-lucide="sheet"></i><span>Google Sheets</span>
          </button>
          <a class="btn btn--primary sm-export__btn" href="${surveyHref}" target="_blank" rel="noopener">
            <i data-lucide="external-link"></i><span>Ouvrir le sondage</span>
          </a>
        </div>
      </footer>
    `;
  }

  async function showSheetsInfo(surveyId) {
    try {
      const guide = await SF.api.getSheetsGuide(surveyId);
      alert(
        'Import dans Google Sheets\n\n' +
        guide.description +
        '\n\n1) Ouvrez un nouveau classeur Google Sheets\n' +
        '2) Collez ceci en A1 (remplacez {base_url} par l\'URL publique de l\'API) :\n\n' +
        guide.importdata_formula +
        '\n\nOu importez directement le CSV via Fichier → Importer.'
      );
    } catch (e) {
      alert('Impossible de charger les infos Google Sheets.');
    }
  }

  function wireDismiss(root) {
    root.addEventListener('click', (e) => {
      const t = e.target.closest('[data-close]');
      if (t) closeModal();
    });
    document.addEventListener('keydown', onKey);
  }

  function onKey(e) {
    if (e.key === 'Escape') closeModal();
  }

  async function renderFullStats(stats, root) {
    const body = root.querySelector('.sm__body');
    if (!body) return;

    body.innerHTML = `
      ${renderSummaryCards(stats.summary)}
      ${renderTimelineCard(stats.submissions_by_day)}
      <div class="sm-questions">
        ${stats.questions.map((q, i) => renderQuestionCard(q, i)).join('')}
      </div>
      ${renderExportBar(stats.survey_id, stats.short_id)}
    `;

    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();

    // Wire sheets button
    const sheetsBtn = body.querySelector('[data-sheets]');
    if (sheetsBtn) {
      sheetsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        showSheetsInfo(sheetsBtn.getAttribute('data-sheets'));
      });
    }

    // Draw charts (after DOM mounted)
    await ensureChartJs();
    activeCharts = [];

    // Timeline
    const tlCanvas = body.querySelector('#smChartTimeline');
    if (tlCanvas && stats.submissions_by_day.length) {
      const last = stats.submissions_by_day.slice(-30);
      const labels = last.map((d) => new Date(d.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }));
      const data = last.map((d) => d.count);
      activeCharts.push(buildLineChart(tlCanvas.getContext('2d'), labels, data));
    }

    // Per-question charts
    stats.questions.forEach((q, idx) => {
      const d = q.data || {};
      const barEl = body.querySelector(`#smQ${idx}-bar`);
      const donutEl = body.querySelector(`#smQ${idx}-donut`);

      if ((d.kind === 'categorical' || d.kind === 'multi') && d.entries && d.entries.length) {
        const labels = d.entries.map((e) => e.label);
        const data = d.entries.map((e) => e.count);
        if (barEl) activeCharts.push(buildBarChart(barEl.getContext('2d'), labels, data, labels.length > 5));
        if (donutEl) activeCharts.push(buildDoughnut(donutEl.getContext('2d'), labels, data));
      } else if (d.kind === 'scale' && d.distribution) {
        const labels = d.distribution.map((x) => String(x.value));
        const data = d.distribution.map((x) => x.count);
        if (barEl) activeCharts.push(buildBarChart(barEl.getContext('2d'), labels, data));
      } else if (d.kind === 'rating' && d.distribution) {
        const labels = d.distribution.map((x) => `${x.stars}★`);
        const data = d.distribution.map((x) => x.count);
        if (barEl) activeCharts.push(buildBarChart(barEl.getContext('2d'), labels, data));
      }
    });
  }

  async function open(survey) {
    // survey: minimal {id, title, author, createdAt}
    if (activeModal) closeModal();

    activeModal = renderSkeleton(survey);
    document.body.appendChild(activeModal);
    document.body.classList.add('modal-open');
    requestAnimationFrame(() => activeModal.classList.add('is-open'));
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
    wireDismiss(activeModal);

    try {
      const stats = await SF.api.getStats(survey.id);
      if (!activeModal) return;
      await renderFullStats(stats, activeModal);
    } catch (err) {
      console.error(err);
      const body = activeModal && activeModal.querySelector('.sm__body');
      if (body) {
        body.innerHTML = `
          <div class="sm-error">
            <i data-lucide="alert-circle"></i>
            <h3>Impossible de charger les statistiques</h3>
            <p>${esc(err.message || 'Erreur inconnue')}</p>
            <button class="btn btn--secondary" data-close>Fermer</button>
          </div>
        `;
        if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
      }
    }
  }

  SF.statsModal = {
    open,
    close: closeModal,
  };
})();
