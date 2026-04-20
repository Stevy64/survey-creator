from rest_framework.routers import DefaultRouter

from .views import ProfileViewSet, SurveyViewSet

router = DefaultRouter()
router.register(r'surveys', SurveyViewSet, basename='survey')
router.register(r'profiles', ProfileViewSet, basename='profile')

urlpatterns = router.urls
