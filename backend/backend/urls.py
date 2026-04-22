"""SurveyFlow — root URL routing."""
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path

from frontend.views import serve_frontend


def health(_request):
    return JsonResponse({'status': 'ok', 'service': 'surveyflow-api'})


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('surveys.urls')),
    path('api/health/', health, name='health'),
    path('health/', health),
    # Site statique (HTML/CSS/JS) — doit rester en dernier
    path('', serve_frontend, {'path': ''}),
    path('<path:path>', serve_frontend),
]
