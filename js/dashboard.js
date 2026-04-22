/* ============================================
   dashboard.js — Results & charts (dashboard.html)
   ============================================ */
(function () {
  'use strict';

  const { storage, utils, exportX } = window.SF;

  const PALETTE = ['#1A1411', '#7A6644', '#C9A661', '#58603F', '#4A5E6D', '#987D54', '#D3C29E', '#8A7F6E', '#2D2721', '#EFD89A'];
  const TEXT_PAGE_SIZE = 10;
  const textPages = {};
  let survey = null;
  let responses = [];

  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    boot();
  });

  function boot() {
    const id = utils.getQueryParam('id');
    if (!id) return showError();
    survey = storage.getSurvey(id);
    if (!survey) return showError();

    responses = storage.getResponses(id);
    storage.markSeen(id);

    document.getElementById('dashMain').classList.remove('hidden');
    const bottomResults = document.getElementById('bottomNavResults');
    if (bottomResults) bottomResults.href = '/dashboard.html?id=' + encodeURIComponent(id);

    document.getElementById('dashTitle').textContent = survey.title || 'Sondage';
    const authorName = (survey.author && survey.author.name) ? survey.author.name : 'Anonyme';
    document.getElementById('dashCreated').innerHTML =
      `<i data-lucide="user" class="icon-sm" style="width:14px;height:14px;vertical-align:-2px;"></i> ${utils.escapeHtml(authorName)} <span style="color:var(--border-strong);">•</span> Créé ${utils.timeAgo(survey.createdAt)}`;
    const statusEl = document.getElementById('dashStatus');
    if (survey.status === 'draft') { statusEl.className = 'badge badge--warning badge--dot'; statusEl.textContent = 'Brouillon'; }
    else if (survey.status === 'closed') { statusEl.className = 'badge badge--neutral badge--dot'; statusEl.textContent = 'Fermé'; }

    renderStats();
    renderResults();
    bindActions();

    if (!responses.length) {
      document.getElementById('noResponses').classList.remove('hidden');
      document.getElementById('resultsList').classList.add('hidden');
    }
  }

  function showError() {
    document.getElementById('errorState').classList.remove('hidden');
    document.getElementById('dashMain').classList.add('hidden');
    if (window.lucide) lucide.createIcons();
  }

  /* ---------- Stats ---------- */
  function renderStats() {
    const total = responses.length;
    // Average "completion" — always 100% if submitted (all required answered)
    const completionRate = total === 0 ? 0 : 100;
    // Compute average rating across RATING/SCALE questions
    let ratingSum = 0, ratingN = 0;
    survey.questions.forEach((q) => {
      if (q.type === 'RATING' || q.type === 'SCALE') {
        responses.forEach((r) => {
          const v = parseFloat(r.answers?.[q.id]);
          if (!isNaN(v)) { ratingSum += v; ratingN += 1; }
        });
      }
    });
    const avgRating = ratingN ? (ratingSum / ratingN).toFixed(1) : '—';

    const grid = document.getElementById('statGrid');
    grid.innerHTML = `
      <div class="stat"><div class="stat__value">${total}</div><div class="stat__label">Réponses</div></div>
      <div class="stat"><div class="stat__value">${completionRate}%</div><div class="stat__label">Complétion</div></div>
      <div class="stat"><div class="stat__value">${avgRating}</div><div class="stat__label">Note moy.</div></div>
    `;
  }

  /* ---------- Results per question ---------- */
  function renderResults() {
    const list = document.getElementById('resultsList');
    if (!survey.questions.length) {
      list.innerHTML = '<div class="empty-state"><p>Aucune question configurée.</p></div>';
      return;
    }
    list.innerHTML = survey.questions.map((q, i) => qrCardHtml(q, i)).join('');
    if (window.lucide) lucide.createIcons();

    // Render charts after DOM is ready
    requestAnimationFrame(() => {
      survey.questions.forEach((q, i) => {
        const values = responses.map((r) => r.answers?.[q.id]).filter((v) => v != null && v !== '');
        const canvas = document.getElementById(`chart-${q.id}`);
        if (canvas && window.Chart) drawChart(canvas, q, values);
        if (q.type === 'TEXT' || q.type === 'TEXTAREA') renderTextAnswers(q, 0);
      });
    });
  }

  function qrCardHtml(q, i) {
    const totalVals = responses.filter((r) => {
      const v = r.answers?.[q.id];
      return v != null && v !== '' && !(Array.isArray(v) && v.length === 0);
    }).length;
    return `
      <div class="qr-card" data-qid="${q.id}">
        <div class="qr-card__label">Q${i + 1}. ${utils.escapeHtml(q.label || '')}</div>
        <div class="qr-card__meta">${totalVals} réponse${totalVals > 1 ? 's' : ''} • ${typeLabel(q.type)}</div>
        ${(q.type === 'TEXT' || q.type === 'TEXTAREA')
          ? `<div class="text-answers" id="texts-${q.id}"></div><div class="pagination" id="pg-${q.id}"></div>`
          : `<div class="qr-card__chart ${q.type === 'SINGLE' || q.type === 'MULTIPLE' ? 'qr-card__chart--donut' : ''}"><canvas id="chart-${q.id}"></canvas></div>`
        }
        ${(q.type === 'SCALE' || q.type === 'RATING') ? renderScaleStats(q) : ''}
      </div>
    `;
  }

  function renderScaleStats(q) {
    const vals = responses.map((r) => parseFloat(r.answers?.[q.id])).filter((v) => !isNaN(v));
    if (!vals.length) return '<div class="qr-stats"><span class="text-muted">Pas encore de réponses</span></div>';
    const avg = (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2);
    const max = q.type === 'SCALE' ? (q.scaleMax || 5) : 5;
    return `<div class="qr-stats">
      <div>Moyenne : <strong>${avg}</strong><span class="text-muted"> / ${max}</span></div>
      <div>${vals.length} réponse${vals.length > 1 ? 's' : ''}</div>
    </div>`;
  }

  function typeLabel(type) {
    return {
      TEXT: 'Réponse courte', TEXTAREA: 'Réponse longue',
      SINGLE: 'Choix unique', MULTIPLE: 'Choix multiple',
      SCALE: 'Échelle', RATING: 'Notation étoiles', SELECT: 'Menu déroulant'
    }[type] || type;
  }

  /* ---------- Charts ---------- */
  function drawChart(canvas, q, values) {
    const ctx = canvas.getContext('2d');
    const isDark = matchMedia('(prefers-color-scheme: dark)').matches;
    const textColor = isDark ? '#D4C9B6' : '#4D4238';
    const gridColor = isDark ? 'rgba(246,239,225,.08)' : 'rgba(74,56,36,.08)';

    Chart.defaults.font.family = 'Plus Jakarta Sans, sans-serif';
    Chart.defaults.color = textColor;

    if (q.type === 'SINGLE' || q.type === 'SELECT') {
      const counts = countOccurrences(values);
      new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: Object.keys(counts),
          datasets: [{ data: Object.values(counts), backgroundColor: PALETTE, borderWidth: 0, hoverOffset: 8 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: { position: 'bottom', labels: { padding: 12, usePointStyle: true, pointStyle: 'circle' } },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                  const pct = total ? ((ctx.parsed / total) * 100).toFixed(1) : 0;
                  return `${ctx.label}: ${ctx.parsed} (${pct}%)`;
                }
              }
            }
          }
        }
      });
    } else if (q.type === 'MULTIPLE') {
      // Flatten arrays
      const flat = values.flatMap((v) => Array.isArray(v) ? v : [v]);
      const counts = countOccurrences(flat);
      new Chart(ctx, {
        type: 'doughnut',
        data: {
          labels: Object.keys(counts),
          datasets: [{ data: Object.values(counts), backgroundColor: PALETTE, borderWidth: 0, hoverOffset: 8 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          cutout: '62%',
          plugins: {
            legend: { position: 'bottom', labels: { padding: 12, usePointStyle: true, pointStyle: 'circle' } },
          }
        }
      });
    } else if (q.type === 'SCALE') {
      const min = q.scaleMin || 1;
      const max = q.scaleMax || 5;
      const labels = [];
      const counts = [];
      for (let i = min; i <= max; i++) {
        labels.push(String(i));
        counts.push(values.filter((v) => parseFloat(v) === i).length);
      }
      new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{ label: 'Réponses', data: counts, backgroundColor: '#1A1411', borderRadius: 6, maxBarThickness: 48 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          indexAxis: 'y',
          scales: {
            x: { beginAtZero: true, grid: { color: gridColor }, ticks: { precision: 0 } },
            y: { grid: { display: false } }
          },
          plugins: { legend: { display: false } }
        }
      });
    } else if (q.type === 'RATING') {
      const labels = ['1★', '2★', '3★', '4★', '5★'];
      const counts = [1, 2, 3, 4, 5].map((n) => values.filter((v) => parseFloat(v) === n).length);
      new Chart(ctx, {
        type: 'bar',
        data: {
          labels,
          datasets: [{ label: 'Réponses', data: counts, backgroundColor: '#C9A661', borderRadius: 6, maxBarThickness: 48 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          scales: {
            y: { beginAtZero: true, grid: { color: gridColor }, ticks: { precision: 0 } },
            x: { grid: { display: false } }
          },
          plugins: { legend: { display: false } }
        }
      });
    }
  }

  function countOccurrences(arr) {
    const map = {};
    arr.forEach((v) => { const k = String(v); map[k] = (map[k] || 0) + 1; });
    return map;
  }

  /* ---------- Text answers (paginated) ---------- */
  function renderTextAnswers(q, page) {
    textPages[q.id] = page;
    const answers = responses
      .map((r) => ({ v: r.answers?.[q.id], date: r.submittedAt }))
      .filter((x) => x.v != null && x.v !== '');
    const totalPages = Math.max(1, Math.ceil(answers.length / TEXT_PAGE_SIZE));
    const start = page * TEXT_PAGE_SIZE;
    const pageItems = answers.slice(start, start + TEXT_PAGE_SIZE);
    const container = document.getElementById(`texts-${q.id}`);
    if (!container) return;

    if (!answers.length) {
      container.innerHTML = '<p class="text-muted body-sm" style="text-align:center;padding:var(--space-4);">Pas encore de réponses</p>';
      document.getElementById(`pg-${q.id}`).innerHTML = '';
      return;
    }

    container.innerHTML = pageItems.map((it) => `
      <div class="text-answer">
        ${utils.escapeHtml(String(it.v))}
        <span class="text-answer__date">${utils.formatDateTime(it.date)}</span>
      </div>
    `).join('');

    const pg = document.getElementById(`pg-${q.id}`);
    pg.innerHTML = `
      <button aria-label="Page précédente" ${page === 0 ? 'disabled' : ''}><i data-lucide="chevron-left"></i></button>
      <span>Page ${page + 1} / ${totalPages}</span>
      <button aria-label="Page suivante" ${page >= totalPages - 1 ? 'disabled' : ''}><i data-lucide="chevron-right"></i></button>
    `;
    if (window.lucide) lucide.createIcons();
    pg.querySelectorAll('button').forEach((b, i) => {
      b.addEventListener('click', () => {
        if (i === 0 && page > 0) renderTextAnswers(q, page - 1);
        if (i === 1 && page < totalPages - 1) renderTextAnswers(q, page + 1);
      });
    });
  }

  /* ---------- Actions ---------- */
  function bindActions() {
    document.getElementById('btnShare').addEventListener('click', async () => {
      await utils.shareUrl(utils.getSurveyPublicUrl(survey), survey.title);
    });
    document.getElementById('btnCopy').addEventListener('click', async () => {
      await utils.copyToClipboard(utils.getSurveyPublicUrl(survey));
    });
    document.getElementById('btnQR').addEventListener('click', () => {
      const url = utils.getSurveyPublicUrl(survey);
      utils.showModal({
        title: 'QR Code',
        content: `
          <div class="qr-display">
            <img src="${utils.getQRCodeUrl(url, 280)}" alt="QR Code" />
            <div class="url-display">${utils.escapeHtml(url)}</div>
          </div>`,
        cta: 'Copier le lien',
        ctaAction: () => utils.copyToClipboard(url),
      });
    });

    document.getElementById('exportCSV').addEventListener('click', () => {
      if (!responses.length) return utils.showToast('Aucune réponse à exporter', 'error');
      exportX.exportCSV(survey, responses);
    });
    document.getElementById('exportXLSX').addEventListener('click', () => {
      if (!responses.length) return utils.showToast('Aucune réponse à exporter', 'error');
      exportX.exportExcel(survey, responses);
    });
    document.getElementById('exportGS').addEventListener('click', () => {
      if (!responses.length) return utils.showToast('Aucune réponse à exporter', 'error');
      exportX.openGoogleSheets(survey, responses);
    });

    document.getElementById('exportMenuBtn').addEventListener('click', () => {
      const modal = utils.showModal({
        title: 'Exporter les réponses',
        content: `
          <div class="flex flex-col gap-2">
            <button class="btn btn--secondary" data-e="csv"><i data-lucide="file-text"></i> CSV</button>
            <button class="btn btn--secondary" data-e="xlsx"><i data-lucide="file-spreadsheet"></i> Excel (.xlsx)</button>
            <button class="btn btn--secondary" data-e="gs"><i data-lucide="cloud"></i> Google Sheets (guide)</button>
            <button class="btn btn--secondary" data-e="print"><i data-lucide="printer"></i> Imprimer / PDF</button>
          </div>
        `,
      });
      if (window.lucide) lucide.createIcons();
      modal.element.querySelectorAll('[data-e]').forEach((b) => {
        b.addEventListener('click', () => {
          const e = b.dataset.e;
          modal.close();
          if (!responses.length && e !== 'print') return utils.showToast('Aucune réponse à exporter', 'error');
          if (e === 'csv') exportX.exportCSV(survey, responses);
          if (e === 'xlsx') exportX.exportExcel(survey, responses);
          if (e === 'gs') exportX.openGoogleSheets(survey, responses);
          if (e === 'print') exportX.printDashboard();
        });
      });
    });
  }
})();
