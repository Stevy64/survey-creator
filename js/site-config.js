/* SurveyFlow — surcharge optionnelle de l’URL de l’API
 *
 * Déploiement **Django unique** (recommandé) : rien à faire — api.js utilise
 * automatiquement `${location.origin}/api`.
 *
 * N’utilisez ce fichier que si le HTML est servi sur un **autre domaine**
 * que l’API Django, par exemple :
 *   window.SF_CONFIG = { apiBase: 'https://api.exemple.com/api' };
 */
(function () {
  window.SF_CONFIG = window.SF_CONFIG || {};
})();
