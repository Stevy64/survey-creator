"""SurveyFlow — root URL routing."""
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path


def health(_request):
    return JsonResponse({'status': 'ok', 'service': 'surveyflow-api'})


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('surveys.urls')),
    path('api/health/', health, name='health'),
    path('health/', health),
]
