/* ============================================
   app.js — Home page logic (surveys list)
   ============================================ */
(function () {
  'use strict';

  const { storage, utils } = window.SF;

  document.addEventListener('DOMContentLoaded', () => {
    if (window.lucide) lucide.createIcons();
    renderProfileChip();
    renderList();

    document.getElementById('copyWorkspaceUrl')?.addEventListener('click', async () => {
      const u = `${window.location.origin}${window.location.pathname}`;
      await utils.copyToClipboard(u);
      utils.showToast('Lien copié — enregistrez-le dans vos favoris sur cet appareil.');
    });
  });

  function serverSurveyId(survey) {
    if (survey.backendId) return survey.backendId;
    const id = survey.id;
    if (typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return id;
    return null;
  }

  function exportRowHtml(survey) {
    const sid = serverSurveyId(survey);
    if (!sid || !window.SF || !window.SF.api) return '';
    const root = (window.SF.api.API_BASE || `${window.location.origin}/api`).replace(/\/$/, '');
    const csv = `${root}/surveys/${sid}/export/csv/`;
    const xlsx = `${root}/surveys/${sid}/export/xlsx/`;
    return `
        <div class="survey-card__exports">
          <span class="survey-card__exports-label">Exports serveur (analyse &amp; traitement)</span>
          <a href="${csv}" download target="_blank" rel="noopener">CSV</a>
          <a href="${xlsx}" download target="_blank" rel="noopener">Excel</a>
        </div>
      `;
  }

  function renderProfileChip() {
    const chip = document.getElementById('profileChip');
    if (!chip) return;
    const profile = storage.getProfile();
    const hasName = !!(profile.name && profile.name.trim());
    const initials = hasName
      ? profile.name.trim().split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase()
      : '';

    if (hasName) {
      chip.className = 'profile-chip';
      chip.innerHTML = `
        <span class="profile-chip__avatar">${utils.escapeHtml(initials)}</span>
        <div class="profile-chip__body">
          <div class="profile-chip__label">Connecté en tant que</div>
          <div class="profile-chip__name">${utils.escapeHtml(profile.name)}</div>
        </div>
        <span class="profile-chip__action"><i data-lucide="pencil"></i></span>
      `;
    } else {
      chip.className = 'profile-chip';
      chip.innerHTML = `
        <span class="profile-chip__avatar profile-chip__avatar--empty"><i data-lucide="user" style="width:18px;height:18px;"></i></span>
        <div class="profile-chip__body">
          <div class="profile-chip__label">Bienvenue</div>
          <div class="profile-chip__cta">Ajouter mon nom d'auteur</div>
        </div>
        <span class="profile-chip__action"><i data-lucide="arrow-right"></i></span>
      `;
    }
    if (window.lucide) lucide.createIcons();

    chip.onclick = async () => {
      const result = await utils.promptAuthor({
        title: hasName ? 'Modifier mon profil' : 'Qui êtes-vous ?',
        description: 'Votre nom apparaîtra sur les sondages que vous créez et dans les exports.',
      });
      if (result) {
        utils.showToast('Profil enregistré');
        renderProfileChip();
        renderList();
      }
    };
  }

  function renderList() {
    const container = document.getElementById('surveysList');
    const surveys = storage.getSurveys();

    if (!surveys.length) {
      container.innerHTML = emptyStateHtml();
      if (window.lucide) lucide.createIcons();
      return;
    }

    container.innerHTML = surveys.map(cardHtml).join('');
    if (window.lucide) lucide.createIcons();

    // Attach events
    container.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', handleAction);
    });
  }

  function emptyStateHtml() {
    return `
      <div class="empty-state card">
        <div class="empty-state__icon"><i data-lucide="clipboard-list"></i></div>
        <div class="empty-state__title">Aucun sondage pour le moment</div>
        <div class="empty-state__text">Créez votre premier sondage et partagez-le en quelques secondes.</div>
        <a href="/create.html" class="btn btn--primary mt-2">
          <i data-lucide="plus"></i> Créer un sondage
        </a>
      </div>
    `;
  }

  function cardHtml(survey) {
    const title = utils.escapeHtml(survey.title || 'Sondage sans titre');
    const qCount = survey.questions ? survey.questions.length : 0;
    const respCount = survey.responseCount || storage.getResponses(survey.id).length;
    const newCount = storage.countNewResponses(survey.id);
    const createdAt = utils.timeAgo(survey.createdAt);
    const authorName = survey.author && survey.author.name ? survey.author.name : 'Anonyme';
    const statusBadge = survey.status === 'draft'
      ? '<span class="badge badge--warning badge--dot">Brouillon</span>'
      : survey.status === 'closed'
      ? '<span class="badge badge--neutral badge--dot">Fermé</span>'
      : '<span class="badge badge--success badge--dot">Actif</span>';

    return `
      <article class="survey-card" data-id="${survey.id}">
        <div class="survey-card__header">
          <h3 class="survey-card__title">${title}</h3>
          ${statusBadge}
        </div>
        <div class="survey-card__meta">
          <span class="survey-card__meta-item"><i data-lucide="user"></i> ${utils.escapeHtml(authorName)}</span>
          <span class="survey-card__meta-item"><i data-lucide="help-circle"></i> ${qCount} question${qCount > 1 ? 's' : ''}</span>
          <span class="survey-card__meta-item"><i data-lucide="users"></i> ${respCount} réponse${respCount > 1 ? 's' : ''}${newCount > 0 ? ` <span class="new-badge">${newCount}</span>` : ''}</span>
          <span class="survey-card__meta-item"><i data-lucide="clock"></i> ${createdAt}</span>
        </div>
        <div class="survey-card__actions">
          <button class="btn btn--secondary" data-action="share" data-id="${survey.id}">
            <i data-lucide="share-2"></i> Partager
          </button>
          <button class="btn btn--secondary" data-action="dashboard" data-id="${survey.id}">
            <i data-lucide="bar-chart-3"></i> Résultats
          </button>
          <button class="btn btn--ghost" data-action="more" data-id="${survey.id}" aria-label="Plus d'options">
            <i data-lucide="more-vertical"></i>
          </button>
        </div>
        ${exportRowHtml(survey)}
      </article>
    `;
  }

  async function handleAction(e) {
    const btn = e.currentTarget;
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const survey = storage.getSurvey(id);
    if (!survey) return;

    if (action === 'share') {
      const url = utils.getSurveyPublicUrl(survey);
      await utils.shareUrl(url, survey.title);
    } else if (action === 'dashboard') {
      window.location.href = `/dashboard.html?id=${id}`;
    } else if (action === 'more') {
      openMoreSheet(survey);
    }
  }

  function openMoreSheet(survey) {
    const modal = utils.showModal({
      title: survey.title || 'Options',
      content: `
        <div class="flex flex-col gap-2">
          <button class="btn btn--secondary" data-opt="edit"><i data-lucide="edit-3"></i> Modifier</button>
          <button class="btn btn--secondary" data-opt="copy-link"><i data-lucide="link"></i> Copier le lien</button>
          <button class="btn btn--secondary" data-opt="qr"><i data-lucide="qr-code"></i> QR Code</button>
          <button class="btn btn--secondary" data-opt="toggle-status">
            <i data-lucide="${survey.status === 'closed' ? 'play-circle' : 'pause-circle'}"></i>
            ${survey.status === 'closed' ? 'Réactiver' : 'Fermer le sondage'}
          </button>
          <button class="btn btn--danger" data-opt="delete"><i data-lucide="trash-2"></i> Supprimer</button>
        </div>
      `,
    });

    if (window.lucide) lucide.createIcons();

    modal.element.querySelectorAll('[data-opt]').forEach((b) => {
      b.addEventListener('click', async () => {
        const opt = b.dataset.opt;
        modal.close();
        const url = utils.getSurveyPublicUrl(survey);

        if (opt === 'edit') {
          window.location.href = `/create.html?id=${survey.id}`;
        } else if (opt === 'copy-link') {
          await utils.copyToClipboard(url);
        } else if (opt === 'qr') {
          showQrSheet(survey);
        } else if (opt === 'toggle-status') {
          survey.status = survey.status === 'closed' ? 'active' : 'closed';
          storage.saveSurvey(survey);
          utils.showToast(survey.status === 'closed' ? 'Sondage fermé' : 'Sondage réactivé');
          renderList();
        } else if (opt === 'delete') {
          const ok = await utils.confirmModal({
            title: 'Supprimer ce sondage ?',
            content: '<p class="text-muted">Toutes les réponses locales seront également supprimées. Cette action est irréversible.</p>',
            confirmLabel: 'Supprimer',
            danger: true,
          });
          if (ok) {
            storage.deleteSurvey(survey.id);
            utils.showToast('Sondage supprimé');
            renderList();
          }
        }
      });
    });
  }

  function showQrSheet(survey) {
    const url = utils.getSurveyPublicUrl(survey);
    utils.showModal({
      title: 'Partager par QR Code',
      content: `
        <div class="qr-display">
          <img src="${utils.getQRCodeUrl(url, 280)}" alt="QR Code du sondage" />
          <div class="url-display">${utils.escapeHtml(url)}</div>
        </div>
      `,
      cta: 'Copier le lien',
      ctaAction: () => utils.copyToClipboard(url),
      cancelLabel: 'Fermer',
    });
  }
})();
