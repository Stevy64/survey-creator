/* ============================================
   export.js — CSV / XLSX / Google Sheets
   Exposed as window.SF.exportX
   ============================================ */
(function () {
  'use strict';

  const SF = (window.SF = window.SF || {});
  const utils = SF.utils;

  function buildRows(survey, responses) {
    const headers = [
      'ID répondant',
      'Date soumission',
      ...survey.questions.map((q) => q.label || `Question ${q.id.slice(0, 6)}`),
    ];
    const rows = responses.map((r) => [
      r.respondentId,
      new Date(r.submittedAt).toLocaleString('fr-FR'),
      ...survey.questions.map((q) => {
        const val = r.answers ? r.answers[q.id] : '';
        if (Array.isArray(val)) return val.join(' | ');
        return val == null ? '' : String(val);
      }),
    ]);
    return { headers, rows };
  }

  function filenameFor(survey, ext) {
    const base = utils.slugify(survey.title || 'sondage', 40) || 'sondage';
    const date = new Date().toISOString().slice(0, 10);
    return `${base}_reponses_${date}.${ext}`;
  }

  /* ---------- CSV ---------- */
  function exportCSV(survey, responses) {
    const { headers, rows } = buildRows(survey, responses);
    const authorName = (survey.author && survey.author.name) || 'Anonyme';
    const metaLines = [
      `# Sondage: ${survey.title || ''}`,
      `# Auteur: ${authorName}`,
      `# Créé le: ${new Date(survey.createdAt).toLocaleString('fr-FR')}`,
      `# Nombre de réponses: ${responses.length}`,
      '',
    ];
    const csv = [
      ...metaLines,
      ...[headers, ...rows].map((row) =>
        row.map((cell) => `"${String(cell == null ? '' : cell).replace(/"/g, '""')}"`).join(',')
      ),
    ].join('\r\n');
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' });
    downloadBlob(blob, filenameFor(survey, 'csv'));
    utils.showToast('CSV téléchargé');
  }

  /* ---------- XLSX (SheetJS) ---------- */
  async function exportExcel(survey, responses) {
    if (!window.XLSX) {
      try {
        await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
      } catch (e) {
        utils.showToast('Échec du chargement SheetJS, export CSV utilisé', 'error');
        return exportCSV(survey, responses);
      }
    }

    const { headers, rows } = buildRows(survey, responses);
    const data = [headers, ...rows];
    const ws = XLSX.utils.aoa_to_sheet(data);

    ws['!cols'] = headers.map((h) => ({ wch: Math.max(String(h).length + 2, 16) }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Réponses');

    // Summary sheet
    const totalResp = responses.length;
    const authorName = (survey.author && survey.author.name) || 'Anonyme';
    const authorEmail = (survey.author && survey.author.email) || '';
    const summary = [
      ['Sondage', survey.title || ''],
      ['Auteur', authorName],
      ['Email auteur', authorEmail],
      ['Description', survey.description || ''],
      ['Créé le', new Date(survey.createdAt).toLocaleString('fr-FR')],
      ['Nombre de questions', survey.questions.length],
      ['Nombre de réponses', totalResp],
      ['Statut', survey.status || 'active'],
    ];
    const wsSummary = XLSX.utils.aoa_to_sheet(summary);
    wsSummary['!cols'] = [{ wch: 24 }, { wch: 48 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Résumé');

    XLSX.writeFile(wb, filenameFor(survey, 'xlsx'));
    utils.showToast('Excel téléchargé');
  }

  /* ---------- Google Sheets guide ---------- */
  function openGoogleSheets(survey, responses) {
    exportCSV(survey, responses);
    utils.showModal({
      title: 'Importer dans Google Sheets',
      content: `
        <ol style="padding-left:20px;line-height:1.8;">
          <li>Le fichier CSV vient d’être téléchargé.</li>
          <li>Ouvrez <strong>sheets.google.com</strong>.</li>
          <li>Créez une feuille vierge, puis <em>Fichier → Importer</em>.</li>
          <li>Onglet <em>Importer</em>, glissez le CSV, puis sélectionnez <strong>Remplacer la feuille</strong>.</li>
          <li>Choisissez <em>Détecter automatiquement</em> comme séparateur.</li>
        </ol>
      `,
      cta: 'Ouvrir Google Sheets',
      ctaAction: () => window.open('https://sheets.google.com/create', '_blank', 'noopener'),
      cancelLabel: 'Fermer',
    });
  }

  /* ---------- Print / PDF ---------- */
  function printDashboard() {
    window.print();
  }

  /* ---------- Helpers ---------- */
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  SF.exportX = {
    exportCSV,
    exportExcel,
    openGoogleSheets,
    printDashboard,
  };
})();
