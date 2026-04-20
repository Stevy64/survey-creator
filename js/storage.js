/* ============================================
   storage.js — LocalStorage CRUD for surveys & responses
   Exposed as window.SF.storage
   ============================================ */
(function () {
  'use strict';

  const SF = (window.SF = window.SF || {});
  const KEY_SURVEYS = 'sf_surveys';
  const KEY_DRAFT = 'sf_draft';
  const KEY_LAST_SEEN = 'sf_last_seen';     // {surveyId: ISO date}
  const KEY_PROFILE = 'sf_profile';          // {authorId, name, email}
  const KEY_RESPONSES = (id) => `sf_responses_${id}`;

  const QUESTION_TYPES = ['TEXT', 'TEXTAREA', 'SINGLE', 'MULTIPLE', 'SCALE', 'RATING', 'SELECT'];

  const THEMES = ['indigo', 'rose', 'emerald', 'amber', 'sky'];

  function read(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      console.warn('storage.read error', key, e);
      return fallback;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('storage.write error', key, e);
    }
  }

  /* ---------- Surveys ---------- */
  function getSurveys() {
    return read(KEY_SURVEYS, []);
  }
  function getSurvey(id) {
    if (!id) return null;
    return getSurveys().find((s) => s.id === id) || null;
  }
  function saveSurvey(survey) {
    if (!survey || !survey.id) throw new Error('Invalid survey');
    const surveys = getSurveys();
    const idx = surveys.findIndex((s) => s.id === survey.id);
    survey.updatedAt = new Date().toISOString();
    if (idx >= 0) {
      surveys[idx] = { ...surveys[idx], ...survey };
    } else {
      surveys.unshift(survey);
    }
    write(KEY_SURVEYS, surveys);
    return survey;
  }
  function deleteSurvey(id) {
    const surveys = getSurveys().filter((s) => s.id !== id);
    write(KEY_SURVEYS, surveys);
    localStorage.removeItem(KEY_RESPONSES(id));
    const seen = getLastSeen();
    delete seen[id];
    write(KEY_LAST_SEEN, seen);
  }

  function createBlankSurvey() {
    const id = SF.utils.shortId();
    const profile = getProfile();
    return {
      id,
      title: '',
      description: '',
      theme: 'indigo',
      closingMessage: 'Merci d’avoir pris le temps de répondre à ce sondage !',
      questions: [],
      status: 'draft',
      author: {
        id: profile.authorId,
        name: profile.name || '',
        email: profile.email || '',
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      responseCount: 0,
    };
  }

  function createBlankQuestion(type = 'TEXT') {
    const q = {
      id: SF.utils.generateUUID(),
      type,
      label: '',
      placeholder: '',
      required: true,
    };
    if (type === 'SINGLE' || type === 'MULTIPLE' || type === 'SELECT') {
      q.options = ['Option 1', 'Option 2'];
    }
    if (type === 'SCALE') {
      q.scaleMin = 1;
      q.scaleMax = 5;
      q.scaleMinLabel = '';
      q.scaleMaxLabel = '';
    }
    return q;
  }

  /* ---------- Draft ---------- */
  function getDraft() {
    return read(KEY_DRAFT, null);
  }
  function saveDraft(survey) {
    write(KEY_DRAFT, { ...survey, savedAt: new Date().toISOString() });
  }
  function clearDraft() {
    localStorage.removeItem(KEY_DRAFT);
  }

  /* ---------- Responses (local) ---------- */
  function getResponses(surveyId) {
    return read(KEY_RESPONSES(surveyId), []);
  }
  function saveResponse(response) {
    if (!response || !response.surveyId) return;
    const list = getResponses(response.surveyId);
    list.push(response);
    write(KEY_RESPONSES(response.surveyId), list);

    // Update response count on survey
    const survey = getSurvey(response.surveyId);
    if (survey) {
      survey.responseCount = list.length;
      saveSurvey(survey);
    }
  }
  function clearResponses(surveyId) {
    localStorage.removeItem(KEY_RESPONSES(surveyId));
    const survey = getSurvey(surveyId);
    if (survey) {
      survey.responseCount = 0;
      saveSurvey(survey);
    }
  }

  /* ---------- Profile (author) ---------- */
  function getProfile() {
    const p = read(KEY_PROFILE, null);
    if (p && p.authorId) return p;
    // Create persistent author id on first call
    const fresh = {
      authorId: (SF.utils && SF.utils.generateUUID) ? SF.utils.generateUUID() : String(Date.now()),
      name: '',
      email: '',
      createdAt: new Date().toISOString(),
    };
    write(KEY_PROFILE, fresh);
    return fresh;
  }
  function saveProfile(patch) {
    const cur = getProfile();
    const next = { ...cur, ...patch, authorId: cur.authorId };
    write(KEY_PROFILE, next);
    return next;
  }
  function hasProfileName() {
    const p = getProfile();
    return !!(p && p.name && p.name.trim());
  }

  /* ---------- Last-seen (for "new answers" badges) ---------- */
  function getLastSeen() {
    return read(KEY_LAST_SEEN, {});
  }
  function markSeen(surveyId) {
    const seen = getLastSeen();
    seen[surveyId] = new Date().toISOString();
    write(KEY_LAST_SEEN, seen);
  }
  function countNewResponses(surveyId) {
    const seen = getLastSeen()[surveyId];
    if (!seen) return getResponses(surveyId).length;
    const seenDate = new Date(seen).getTime();
    return getResponses(surveyId).filter((r) => new Date(r.submittedAt).getTime() > seenDate).length;
  }

  /* ---------- Export API ---------- */
  SF.storage = {
    QUESTION_TYPES,
    THEMES,
    getSurveys,
    getSurvey,
    saveSurvey,
    deleteSurvey,
    createBlankSurvey,
    createBlankQuestion,
    getDraft,
    saveDraft,
    clearDraft,
    getResponses,
    saveResponse,
    clearResponses,
    getLastSeen,
    markSeen,
    countNewResponses,
    getProfile,
    saveProfile,
    hasProfileName,
  };
})();
