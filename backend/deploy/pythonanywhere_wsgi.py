# =============================================================================
# SurveyFlow — WSGI pour PythonAnywhere
#
# Copiez le contenu de ce fichier dans : Web → Code → WSGI configuration file
# (remplacez tout le contenu par défaut), puis adaptez PROJECT_HOME et
# rechargez le site (Reload).
#
# Le répertoire de travail est fixé sur le dossier backend/ pour que
# python-decouple trouve le fichier .env à côté de manage.py.
# =============================================================================
import os
import sys

# --- À adapter : chemin absolu vers le dossier qui contient manage.py ---
# Le site HTML (index.html, css/, js/) doit se trouver dans le dossier PARENT
# (ex. ~/Form_Creator/) — voir FRONTEND_ROOT dans .env / settings.
PROJECT_HOME = '/home/VOTRE_UTILISATEUR/Form_Creator/backend'

if PROJECT_HOME not in sys.path:
    sys.path.insert(0, PROJECT_HOME)

os.chdir(PROJECT_HOME)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')

from django.core.wsgi import get_wsgi_application
application = get_wsgi_application()
