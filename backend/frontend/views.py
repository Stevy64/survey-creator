"""
Sert le site statique (HTML, CSS, JS, manifest, SW, assets) depuis FRONTEND_ROOT.

Par défaut FRONTEND_ROOT = répertoire parent de `backend/` (racine du dépôt
SurveyFlow), ce qui permet un seul déploiement : Django + fichiers front au même niveau.
"""
import mimetypes
from pathlib import Path

from django.conf import settings
from django.http import FileResponse, Http404, HttpResponseNotAllowed


def serve_frontend(request, path=''):
    if request.method != 'GET':
        resp = HttpResponseNotAllowed(['GET'])
        resp['Allow'] = 'GET'
        return resp

    root = Path(settings.FRONTEND_ROOT).resolve()
    if not root.is_dir():
        raise Http404('FRONTEND_ROOT introuvable')

    rel = (path or '').strip('/')
    if not rel:
        rel = 'index.html'

    candidate = (root / rel).resolve()
    try:
        candidate.relative_to(root)
    except ValueError:
        raise Http404()

    if not candidate.is_file():
        raise Http404()

    content_type, _enc = mimetypes.guess_type(str(candidate))
    if content_type is None:
        content_type = 'application/octet-stream'

    fh = candidate.open('rb')
    resp = FileResponse(fh, content_type=content_type)

    # SW doit pouvoir s’enregistrer sur tout le site
    if rel == 'sw.js':
        resp['Service-Worker-Allowed'] = '/'
        resp['Cache-Control'] = 'no-cache'

    if rel.endswith('.html'):
        resp['Cache-Control'] = 'no-cache, must-revalidate'
    elif rel.startswith(('css/', 'js/', 'assets/')):
        resp['Cache-Control'] = 'public, max-age=86400'

    return resp
