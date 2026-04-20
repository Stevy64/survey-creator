# SurveyFlow

PWA mobile-first pour créer, partager et analyser des sondages.
Frontend **HTML/CSS/Vanilla JS** (déployable Netlify) + backend **Django REST**
pour la persistance publique, les statistiques riches et les exports.

## Stack

### Frontend
- **HTML5 + CSS3 + Vanilla JS** (ES2022, aucun framework)
- **Chart.js** (CDN) pour les graphiques
- **Lucide Icons** (CDN)
- **PWA** : manifest + service worker (cache offline)
- **localStorage** pour les sondages créés localement (offline fallback)

### Backend
- **Django 5 + Django REST Framework** pour l'API persistante
- **SQLite** (dev) / **PostgreSQL** (prod)
- **openpyxl** pour l'export Excel 3-onglets
- **django-cors-headers** pour l'accès depuis Netlify
- **whitenoise + gunicorn** pour le déploiement

## Structure

```
.
├── index.html          Landing page (accueil)
├── explore.html        Galerie publique + modale de stats
├── my.html             Mes sondages (créés sur cet appareil)
├── create.html         Builder de sondage
├── survey.html         Formulaire public (respondent)
├── dashboard.html      Tableau de bord des réponses (créateur)
├── manifest.json       PWA manifest
├── sw.js               Service Worker (cache)
├── netlify.toml        Config Netlify (redirects, headers)
├── css/                Feuilles de style
│   ├── base.css
│   ├── components.css
│   ├── survey-builder.css
│   ├── survey-form.css
│   ├── dashboard.css
│   ├── landing.css     Landing page
│   ├── explore.css     Galerie publique
│   └── stats-modal.css Modale de stats
├── js/                 Modules JS
│   ├── app.js          Logique "Mes sondages"
│   ├── builder.js      Constructeur de sondage (+ sync API)
│   ├── survey.js       Soumission publique (+ POST API)
│   ├── dashboard.js    Dashboard + charts
│   ├── storage.js      CRUD localStorage
│   ├── export.js       CSV / XLSX / Google Sheets (local)
│   ├── utils.js        Helpers (UUID, toast, QR, modale, share…)
│   ├── api.js          Client REST vers Django
│   ├── landing.js      Chargement landing (metrics, recents)
│   ├── explore.js      Galerie publique + pagination
│   └── stats-modal.js  Modale riche (bâtons, croissants, exports)
├── backend/            Projet Django (API REST)
│   ├── manage.py
│   ├── requirements.txt
│   ├── README.md
│   ├── backend/        Settings + urls racine
│   └── surveys/        App principale (modèles, views, stats, exports)
└── assets/
    ├── icon-192.png
    └── icon-512.png
```

## URLs courtes (Netlify redirects)

- `/s/:id` → `survey.html?id=:id` (formulaire public)
- `/d/:id` → `dashboard.html?id=:id` (tableau de bord)
- `/explore` → `explore.html` (galerie publique)
- `/my` → `my.html` (mes sondages locaux)

## Backend Django (nouveau)

Le frontend fonctionne en autonome (localStorage + Netlify Forms), mais un
backend Django ajoute la **persistance partagée** : galerie publique de
tous les sondages, **modale de statistiques riches** (bâtons, croissants,
tendances, taux de complétion), **exports CSV / Excel / Google Sheets**
depuis n'importe quel navigateur.

### Démarrage en 3 commandes

```bash
cd backend
python -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

L'API tourne sur `http://127.0.0.1:8000/api/`. Voir
[`backend/README.md`](backend/README.md) pour la liste complète des
endpoints, le payload des POSTs, le format de réponse du endpoint
`/stats/` et les instructions de déploiement (Render, Railway, Fly).

### Connecter le frontend

Le client JS (`js/api.js`) détecte automatiquement l'API locale en
développement. En production, ajoutez dans votre page HTML une balise
meta **avant** les scripts :

```html
<meta name="sf-api-base" content="https://votre-backend.onrender.com/api" />
```

ou définissez `window.SF_CONFIG = { apiBase: '...' };` avant le chargement
des scripts. Si l'API est indisponible, l'app continue de fonctionner en
mode local (localStorage + Netlify Forms).

## Modale de statistiques (nouveauté)

Cliquez sur n'importe quel sondage dans `/explore` pour ouvrir une modale
riche :

- **4 KPIs** : réponses totales, taux de complétion, moyenne, tendance 7j
- **Sparkline** des soumissions sur 30 jours
- **Par question** :
  - `SINGLE` / `SELECT` → bâtons + anneau
  - `MULTIPLE` → bâtons + anneau + total des sélections
  - `SCALE` → distribution + moyenne + médiane
  - `RATING` → distribution étoiles + moyenne visuelle
  - `TEXT` / `TEXTAREA` → échantillons + métriques de longueur
- **Barre d'export** : CSV, Excel (3 onglets), Google Sheets (formule
  IMPORTDATA), ouvrir le sondage public

## Déploiement

### Frontend (Netlify)
Drag & drop du dossier racine, ou push sur un repo Git connecté.
Aucun build. Les redirects de `netlify.toml` gèrent les URLs courtes.

### Backend (Render / Railway / Fly.io)
Point le service web Python vers le dossier `backend/`. Build :
`pip install -r requirements.txt && python manage.py migrate &&
python manage.py collectstatic --noinput`. Start :
`gunicorn backend.wsgi --bind 0.0.0.0:$PORT`. Définir les variables
d'environnement (`SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS`,
`CORS_ALLOWED_ORIGINS`, `DATABASE_URL`).

## Identité de l'auteur

Chaque utilisateur dispose d'un **profil local** (nom + email optionnel)
stocké dans le localStorage et associé à un `authorId` stable (UUID).
Le profil pré-remplit automatiquement chaque nouveau sondage.

- **Nom** : visible sur la carte du sondage, en haut du formulaire public,
  dans le dashboard et dans les exports (CSV / XLSX).
- **Email** : jamais partagé avec les répondants, inclus uniquement dans
  les exports locaux.

L'auteur (id + nom) voyage également dans l'URL partagée (hash encodé),
donc n'importe quel répondant voit à qui le sondage appartient.

## Palette de couleurs

Identité visuelle **Blanc · Warm ink · Accents beige chauds** — sobre,
épurée, pensée pour limiter la charge cognitive. Le fond est **blanc
pur** ; les tonalités chaudes (vanille, sable, terre) réchauffent
l'ensemble via bordures, hovers et accents subtils. Le CTA et le texte
utilisent un **ink chaud** (et non un noir froid) pour cohérence.

| Rôle | Couleur | HEX |
|------|---------|-----|
| Warm ink (CTA, texte) | Encre chaude | `#1A1411` |
| Surface carte / fond | Blanc pur | `#FFFFFF` |
| Surface muted (hover) | Wash beige chaud | `#F7F0E1` |
| Vanille (bordure subtile) | Vanille chaude | `#F0E7D4` |
| Beige (bordure strong) | Beige chaud | `#DDD0B4` |
| Terre chaude (accent) | Brun chaud | `#7A6644` |
| Doré sable (accent) | Honey | `#C9A661` |
| Texte secondaire | Brun profond | `#4D4238` |
| Texte tertiaire | Tan chaud | `#8A7F6E` |

### Typographie
- **Plus Jakarta Sans** — poids **300 / 400 / 500** (aucun 700/800).
  Les titres utilisent weight 500 (medium) plutôt que bold pour donner
  une impression de légèreté.
- **Instrument Serif** — affichages display (home, intro sondage,
  remerciements, dashboard).
- Tailles réduites et `line-height` généreux (1.6) pour aérer la lecture.

5 thèmes de sondage publics, tous chauds et discrets : **warm ink /
terre chaude / olive doux / doré sable / ardoise tiède**.

## Netlify Forms

Un seul formulaire générique `survey-responses` est pré-déclaré dans
`index.html` (caché) afin que Netlify le détecte au déploiement.
Chaque soumission envoie les champs :

- `survey_id`, `survey_title`, `author_name`
- `submitted_at`, `respondent_id`
- `answers_json` (JSON brut)
- `answers_readable` (version lisible, idéale pour e-mails de notification)

Consultez les réponses dans **Netlify → Forms → survey-responses**.

## Partage

Quand l'utilisateur partage un sondage, l'URL publique encode la définition
complète du sondage dans le *hash* (`#d=<base64>`). Cela permet au formulaire
de fonctionner sans backend même si le répondant n'a jamais ouvert l'app.
Le hash reste local au navigateur (non transmis au serveur).

## Compatibilité

- iOS Safari 15+
- Android Chrome 90+
- Desktop Chrome / Firefox / Safari modernes
- Mode sombre automatique via `prefers-color-scheme`
- Respecte `prefers-reduced-motion`

## Développement local

Aucun build, aucune installation. Ouvrez `index.html` derrière un serveur
HTTP local (nécessaire pour le service worker et les soumissions) :

```powershell
# Python 3
python -m http.server 8080

# Node
npx serve .
```

Puis ouvrez http://localhost:8080

> ⚠️ Les soumissions Netlify Forms ne fonctionnent qu'une fois déployées
> (le POST vers `/` est intercepté par Netlify). En local, les réponses
> sont quand-même sauvegardées en localStorage pour visualiser le dashboard.

## Licence

MIT
