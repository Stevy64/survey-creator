/* ============================================
   api.js — Thin REST client for the Django backend.
   Exposes window.SF.api with a simple promise-based interface.
   Graceful fallback : si l'API est indisponible, les méthodes
   lisent depuis localStorage via SF.storage.
   ============================================ */
(function () {
  'use strict';

  const SF = (window.SF = window.SF || {});

  // --- Resolve API base ---
  // 1. window.SF_CONFIG.apiBase  (runtime override)
  // 2. <meta name="sf-api-base" content="...">  (per-page override)
  // 3. localhost default
  function resolveApiBase() {
    if (window.SF_CONFIG && window.SF_CONFIG.apiBase) return window.SF_CONFIG.apiBase;
    const meta = document.querySelector('meta[name="sf-api-base"]');
    if (meta && meta.content) return meta.content;
    const host = location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || host === '') {
      return 'http://127.0.0.1:8000/api';
    }
    // Same-origin /api (si deployé derrière un proxy)
    return `${location.origin}/api`;
  }

  const API_BASE = resolveApiBase();
  let apiAvailable = null; // null=unknown, true/false once tested

  async function ping() {
    try {
      const res = await fetch(`${API_BASE}/health/`, {
        method: 'GET',
        cache: 'no-store',
      });
      apiAvailable = res.ok;
    } catch (e) {
      apiAvailable = false;
    }
    return apiAvailable;
  }

  async function request(path, options = {}) {
    const url = `${API_BASE}${path}`;
    const opts = {
      method: options.method || 'GET',
      headers: {
        'Accept': 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    };
    const res = await fetch(url, opts);
    if (!res.ok) {
      let msg;
      try {
        msg = await res.json();
      } catch (e) {
        msg = await res.text();
      }
      const err = new Error(`API ${res.status} ${res.statusText}`);
      err.status = res.status;
      err.body = msg;
      throw err;
    }
    const ct = res.headers.get('Content-Type') || '';
    if (ct.includes('application/json')) return res.json();
    return res;
  }

  /* ---------- Mapping client <-> backend ---------- */

  function toBackendSurvey(local) {
    return {
      id: isUUID(local.id) ? local.id : undefined,
      title: local.title || '',
      description: local.description || '',
      closing_message: local.closingMessage || '',
      theme: local.theme || 'indigo',
      status: local.status || 'published',
      is_public: local.isPublic !== false,
      author: local.author ? {
        id: local.author.id,
        name: local.author.name || '',
        email: local.author.email || '',
      } : null,
      questions: (local.questions || []).map((q, i) => ({
        id: isUUID(q.id) ? q.id : undefined,
        order: i,
        type: q.type,
        label: q.label || '',
        help_text: q.helpText || '',
        placeholder: q.placeholder || '',
        required: !!q.required,
        scale_min: q.scaleMin ?? null,
        scale_max: q.scaleMax ?? null,
        scale_min_label: q.scaleMinLabel || '',
        scale_max_label: q.scaleMaxLabel || '',
        options: q.options || [],
      })),
    };
  }

  function fromBackendSurvey(remote) {
    return {
      id: remote.id,
      shortId: remote.short_id,
      title: remote.title,
      description: remote.description,
      closingMessage: remote.closing_message,
      theme: remote.theme,
      status: remote.status,
      isPublic: remote.is_public,
      author: remote.author ? {
        id: remote.author.id || remote.author_id,
        name: remote.author.name || remote.author_name || '',
        email: remote.author.email || '',
      } : null,
      questions: (remote.questions || []).map((q) => ({
        id: q.id,
        type: q.type,
        label: q.label,
        helpText: q.help_text,
        placeholder: q.placeholder,
        required: q.required,
        scaleMin: q.scale_min,
        scaleMax: q.scale_max,
        scaleMinLabel: q.scale_min_label,
        scaleMaxLabel: q.scale_max_label,
        options: q.options || [],
      })),
      createdAt: remote.created_at,
      updatedAt: remote.updated_at,
      responseCount: remote.response_count ?? 0,
    };
  }

  function isUUID(s) {
    return typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  }

  /* ---------- Public API methods ---------- */

  async function listPublicSurveys({ search = '', theme = '', page = 1 } = {}) {
    const qs = new URLSearchParams();
    if (search) qs.set('search', search);
    if (theme) qs.set('theme', theme);
    if (page > 1) qs.set('page', page);
    const data = await request(`/surveys/?${qs.toString()}`);
    return {
      count: data.count,
      next: data.next,
      previous: data.previous,
      results: data.results.map(fromBackendSurvey),
    };
  }

  async function getSurvey(idOrShort) {
    if (!idOrShort) throw new Error('id required');
    const path = isUUID(idOrShort) ? `/surveys/${idOrShort}/` : `/surveys/by-short/${idOrShort}/`;
    return fromBackendSurvey(await request(path));
  }

  async function createSurvey(localSurvey) {
    const payload = toBackendSurvey(localSurvey);
    return fromBackendSurvey(await request('/surveys/', { method: 'POST', body: payload }));
  }

  async function updateSurvey(id, localSurvey) {
    const payload = toBackendSurvey(localSurvey);
    return fromBackendSurvey(await request(`/surveys/${id}/`, { method: 'PUT', body: payload }));
  }

  async function deleteSurvey(id) {
    return request(`/surveys/${id}/`, { method: 'DELETE' });
  }

  async function saveSurvey(localSurvey) {
    // Upsert: create if no UUID, else update
    if (isUUID(localSurvey.id)) {
      try {
        return await updateSurvey(localSurvey.id, localSurvey);
      } catch (e) {
        if (e.status === 404) return await createSurvey(localSurvey);
        throw e;
      }
    }
    return await createSurvey(localSurvey);
  }

  async function submitResponse(surveyId, answers, extra = {}) {
    return request(`/surveys/${surveyId}/responses/`, {
      method: 'POST',
      body: {
        answers,
        respondent_key: extra.respondentKey || '',
      },
    });
  }

  async function listResponses(surveyId) {
    const data = await request(`/surveys/${surveyId}/responses/`);
    return data.results || data;
  }

  async function getStats(surveyId) {
    return request(`/surveys/${surveyId}/stats/`);
  }

  function exportUrl(surveyId, format) {
    return `${API_BASE}/surveys/${surveyId}/export/${format}/`;
  }

  async function getSheetsGuide(surveyId) {
    return request(`/surveys/${surveyId}/export/sheets/`);
  }

  async function upsertProfile(profile) {
    return request('/profiles/', {
      method: 'POST',
      body: {
        id: profile.authorId || profile.id,
        name: profile.name || '',
        email: profile.email || '',
      },
    });
  }

  /* ---------- Export ---------- */
  SF.api = {
    API_BASE,
    ping,
    isAvailable: () => apiAvailable === true,
    listPublicSurveys,
    getSurvey,
    createSurvey,
    updateSurvey,
    saveSurvey,
    deleteSurvey,
    submitResponse,
    listResponses,
    getStats,
    exportUrl,
    getSheetsGuide,
    upsertProfile,
    toBackendSurvey,
    fromBackendSurvey,
  };

  // Auto-ping in background so pages can check availability
  ping();
})();
