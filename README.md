# SurveyFlow

Application **Django** qui sert d’un seul bloc le site (HTML, CSS, JS) et l’API REST sous **`/api/`**. En production, vous clonez **tout le dépôt** : la racine doit contenir `index.html` **et** le dossier `backend/`.

---

## Avant de déployer

| Variable | Obligatoire | Rôle |
|----------|-------------|------|
| `SECRET_KEY` | Oui | Chaîne longue et aléatoire |
| `DEBUG` | Oui | `False` en production |
| `ALLOWED_HOSTS` | Oui | Nom de domaine du site (sans `https://`, plusieurs valeurs séparées par des virgules) |
| `FRONTEND_ROOT` | Souvent non | Chemin absolu vers la racine du clone (là où se trouve `index.html`). Par défaut : dossier **parent** de `backend/`. |
| `CSRF_TRUSTED_ORIGINS` | Si HTTPS | Ex. `https://sondages.example.com` |
| `DATABASE_URL` | Optionnel | PostgreSQL ; sans cela, SQLite dans `backend/` |
| `CORS_ALLOWED_ORIGINS` | Rare | Uniquement si le front est sur un **autre** domaine que l’API |

Fichier d’exemple : [`backend/.env.example`](backend/.env.example).

Sur chaque serveur, après configuration du `.env` :

```bash
cd backend
pip install -r requirements.txt
python manage.py migrate
python manage.py collectstatic --noinput
```

Créez un compte admin si besoin : `python manage.py createsuperuser`.

---

## Déploiement sur PythonAnywhere

Résumé :

1. Cloner le dépôt sous votre compte (ex. `~/Form_Creator`).
2. Créer un environnement virtuel Python **3.12** (ou la version supportée par le projet), activer le venv, puis `pip install -r Form_Creator/backend/requirements.txt`.
3. Créer `Form_Creator/backend/.env` avec `DEBUG=False`, `SECRET_KEY`, `ALLOWED_HOSTS=votrecompte.pythonanywhere.com` (et `FRONTEND_ROOT` si l’arborescence n’est pas celle par défaut).
4. Lancer `migrate`, `collectstatic`, éventuellement `createsuperuser` depuis le dossier `backend/`.
5. **Web** : application manuelle, indiquer le chemin du venv, remplacer le fichier WSGI par le script du dépôt en pointant **`PROJECT_HOME`** vers le dossier qui contient `manage.py`, puis **Reload**.

Guide pas à pas (chemins, WSGI, dépannage) : **[`backend/PYTHONANYWHERE.md`](backend/PYTHONANYWHERE.md)**.

Contrôles : `https://…/` (accueil), `https://…/api/health/`, `https://…/admin/`.

---

## Déploiement sur un VPS (Linux)

Principe : **Gunicorn** exécute Django ; **Nginx** (ou Caddy) fait le HTTPS et reverse-proxy vers Gunicorn.

1. **Système** : installer `git`, Python 3.12+, éventuellement PostgreSQL.
2. **Clone** : placer le dépôt (ex. `/var/www/surveyflow`), même arborescence que sur PythonAnywhere (racine avec `index.html` + `backend/`).
3. **Venv** : dans `backend/`, créer le venv, `pip install -r requirements.txt`, copier `.env` depuis `.env.example` et renseigner les variables.
4. **Django** : `migrate`, `collectstatic --noinput`, `createsuperuser` si besoin.
5. **Gunicorn** (exemple de commande, à adapter aux chemins réels) :

   ```bash
   cd /var/www/surveyflow/backend
   /var/www/surveyflow/backend/.venv/bin/gunicorn backend.wsgi:application --bind 127.0.0.1:8001 --workers 3
   ```

   En production, lancez cette commande via **systemd** ou un superviseur pour redémarrage automatique.

6. **Nginx** : `server_name` votre domaine ; `location /` en `proxy_pass` vers `http://127.0.0.1:8001` ; en-têtes `Host`, `X-Forwarded-For`, `X-Forwarded-Proto` ; certificat **Let’s Encrypt** (certbot).

7. **Sécurité** : `DEBUG=False`, pare-feu ouvert sur 80/443 uniquement, pas d’exposition directe de Gunicorn sur Internet si Nginx est devant.

Référence API et détails backend : **[`backend/README.md`](backend/README.md)**.

---

## Docker (démarrage rapide)

À la racine du dépôt :

```bash
make up
```

Puis **http://localhost:8000/**. Logs : `make logs`. Arrêt : `make down`.

Sans volume dédié, la base SQLite vit **dans** l’image. Pour la conserver, montez un volume sur le fichier SQLite ou utilisez PostgreSQL via `DATABASE_URL`.

---

## Développement local

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

Ouvrir **http://127.0.0.1:8000/**. L’API est sur le même hôte : **`/api/`** (aucune retouche de `site-config.js` nécessaire si tout est sur la même origine).

---

## Liens utiles dans le dépôt

| Fichier | Contenu |
|---------|---------|
| [`backend/README.md`](backend/README.md) | Endpoints API, exemples de payloads |
| [`backend/PYTHONANYWHERE.md`](backend/PYTHONANYWHERE.md) | Déploiement PythonAnywhere détaillé |
| [`Makefile`](Makefile) | Cibles Docker (`build`, `up`, `logs`, …) |

Partage public des sondages : **`/survey.html?id=…`** · tableau de bord local des réponses : **`/dashboard.html?id=…`** · espace personnel (brouillons, exports serveur) : **`/my.html`**.

---

## Licence

MIT
