# SurveyFlow — Backend Django

API REST qui persiste les sondages, les réponses et expose des
endpoints de statistiques + exports CSV / Excel / Google Sheets.

## Démarrage local

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # Windows (PowerShell)
# source .venv/bin/activate   # macOS/Linux

pip install -r requirements.txt
copy .env.example .env        # cp sur Linux/mac
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 8000
```

L'API est dispo sur `http://127.0.0.1:8000/api/`.
L'admin Django sur `http://127.0.0.1:8000/admin/`.

## Endpoints principaux

| Méthode | URL | Rôle |
|---|---|---|
| `GET` | `/api/surveys/` | Liste publique paginée (filtrable `?theme=`, `?search=`) |
| `POST` | `/api/surveys/` | Créer un sondage (payload complet avec `questions[]` + `author`) |
| `GET` | `/api/surveys/<uuid>/` | Détail complet |
| `PATCH` | `/api/surveys/<uuid>/` | Mise à jour partielle |
| `DELETE` | `/api/surveys/<uuid>/` | Supprimer |
| `GET` | `/api/surveys/by-short/<short_id>/` | Récup par short id (lien public `/s/<short>`) |
| `GET` | `/api/surveys/<uuid>/responses/` | Liste des réponses |
| `POST` | `/api/surveys/<uuid>/responses/` | Soumettre une réponse |
| `GET` | `/api/surveys/<uuid>/stats/` | Stats agrégées (pour la modale) |
| `GET` | `/api/surveys/<uuid>/export/csv/` | Export CSV |
| `GET` | `/api/surveys/<uuid>/export/xlsx/` | Export Excel (3 onglets) |
| `GET` | `/api/surveys/<uuid>/export/sheets/` | Guide Google Sheets (JSON) |
| `POST` | `/api/profiles/` | Upsert auteur (id + name + email) |

### Exemple de payload POST /api/surveys/
```json
{
  "title": "Satisfaction vol EAMAC",
  "description": "5 questions, 2 minutes",
  "theme": "rose",
  "status": "published",
  "is_public": true,
  "author": { "id": "uuid-client", "name": "Steevi", "email": "" },
  "questions": [
    { "order": 0, "type": "TEXT", "label": "Prénom", "required": true },
    { "order": 1, "type": "RATING", "label": "Note globale", "required": true },
    { "order": 2, "type": "SINGLE", "label": "Vol", "required": true, "options": ["A320", "ATR72"] }
  ]
}
```

### Structure de réponse de `/stats/`
```jsonc
{
  "summary": {
    "total_responses": 42,
    "completion_rate": 87.5,
    "avg_answers_per_response": 4.8,
    "trend_pct_7d": 12.3
  },
  "submissions_by_day": [{ "date": "2026-04-18", "count": 5 }, ...],
  "questions": [
    { "id": "...", "type": "SINGLE",
      "data": { "kind": "categorical", "entries": [{ "label": "A320", "count": 22 }] }
    },
    { "id": "...", "type": "RATING",
      "data": { "kind": "rating", "avg": 4.2, "distribution": [...] }
    }
  ]
}
```

## Configuration

Variables d'env (dans `.env`) :
- `DEBUG` — `True` pour dev
- `SECRET_KEY` — long random string en prod
- `ALLOWED_HOSTS` — liste CSV
- `CORS_ALLOWED_ORIGINS` — origines frontend autorisées
- `DATABASE_URL` — optionnel, Postgres URL (SQLite par défaut)

## Déploiement

### Render / Railway / Fly.io
1. Push ce dossier `backend/` comme root d'un service web Python.
2. Build command : `pip install -r requirements.txt && python manage.py migrate && python manage.py collectstatic --noinput`
3. Start command : `gunicorn backend.wsgi --bind 0.0.0.0:$PORT`
4. Définir les variables d'env (`SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`).

### Connexion depuis le frontend Netlify
Dans le frontend, ouvrez `js/api.js` et modifiez la constante
`API_BASE` ou créez un fichier `window.SF_CONFIG = { apiBase: '…' }`
inséré avant les scripts de page.
