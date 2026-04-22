# Déployer SurveyFlow sur PythonAnywhere (site + API en un seul service)

Un seul site web sert **l’interface** (`/`, `/create.html`, …) et **l’API**
(`/api/…`). Clonez le **dépôt entier** (racine avec `index.html` **et** le
dossier `backend/`).

## 1. Cloner et installer

Dans une console **Bash** sur PythonAnywhere :

```bash
cd ~
git clone https://github.com/VOTRE_ORG/Form_Creator.git
cd Form_Creator/backend
mkvirtualenv --python=/usr/bin/python3.12 surveyflow
workon surveyflow
pip install -r requirements.txt
```

## 2. Fichier `.env`

Créez `~/Form_Creator/backend/.env` :

```env
DEBUG=False
SECRET_KEY=une-longue-chaine-aleatoire
ALLOWED_HOSTS=votrecompte.pythonanywhere.com
```

- **ALLOWED_HOSTS** : le nom d’hôte exact de votre site (sans `https://`).

**CORS** : si tout est servi sur le même domaine, vous n’avez en général
**pas** besoin de `CORS_ALLOWED_ORIGINS`. Ajoutez-le seulement si le
navigateur appelle l’API depuis une autre origine.

**Fichiers statiques du site** : par défaut, Django lit le dossier **parent**
de `backend/` (donc `~/Form_Creator/`). Si votre arborescence est différente,
définissez un chemin absolu :

```env
FRONTEND_ROOT=/home/votrecompte/Form_Creator
```

## 3. Base de données et fichiers statiques (admin)

```bash
workon surveyflow
cd ~/Form_Creator/backend
python manage.py migrate
python manage.py collectstatic --noinput
python manage.py createsuperuser
```

## 4. Onglet Web

1. **Add a new web app** → **Manual configuration** → même version Python que le venv.
2. **Virtualenv** : par ex. `/home/votrecompte/.virtualenvs/surveyflow`
3. **WSGI** : remplacez le contenu du fichier par celui de
   [`deploy/pythonanywhere_wsgi.py`](deploy/pythonanywhere_wsgi.py), en
   mettant **`PROJECT_HOME`** sur  
   `/home/votrecompte/Form_Creator/backend`  
   (dossier qui contient `manage.py`). Le `os.chdir(PROJECT_HOME)` permet de
   charger le `.env` à côté de `manage.py`.
4. **Reload**

## 5. Vérifications

- `https://votrecompte.pythonanywhere.com/` → landing SurveyFlow  
- `https://votrecompte.pythonanywhere.com/api/health/` → JSON `ok`  
- `https://votrecompte.pythonanywhere.com/admin/` → admin Django  

Aucune configuration **`js/site-config.js`** n’est nécessaire : l’API est sur
le **même origine** (`/api`).

## 6. Limites du compte gratuit

Premier chargement parfois lent après inactivité ; SQLite convient à un
volume modéré.

## Dépannage

| Problème | Piste |
|----------|--------|
| 404 sur `/` | Vérifier que `FRONTEND_ROOT` pointe vers le dossier qui contient `index.html`, ou laisser la valeur par défaut (parent de `backend/`). |
| 500 au démarrage | Logs Web ; `SECRET_KEY`, `ALLOWED_HOSTS`, `DEBUG=False`. |
| Admin sans CSS | Relancer `collectstatic --noinput`. |
