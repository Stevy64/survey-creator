"""DRF views for the Survey platform."""
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response as DrfResponse

from . import exports
from .models import Profile, Response, Survey
from .serializers import (
    ProfileSerializer,
    ResponseSerializer,
    SurveyDetailSerializer,
    SurveyListSerializer,
)
from .stats import build_stats


class SurveyViewSet(viewsets.ModelViewSet):
    """
    /api/surveys/                  — GET list, POST create
    /api/surveys/<id>/             — GET / PUT / PATCH / DELETE
    /api/surveys/by-short/<short>/ — GET by short_id (public sharing)
    /api/surveys/<id>/responses/   — GET list + POST submit
    /api/surveys/<id>/stats/       — GET aggregated stats
    /api/surveys/<id>/export/csv/  — CSV download
    /api/surveys/<id>/export/xlsx/ — Excel download
    /api/surveys/<id>/export/sheets/ — Google Sheets guide
    """
    queryset = Survey.objects.all().select_related('author').prefetch_related('questions')
    lookup_field = 'id'
    filterset_fields = ['status', 'theme', 'is_public', 'author']
    search_fields = ['title', 'description', 'author__name']
    ordering_fields = ['created_at', 'updated_at', 'title']
    ordering = ['-created_at']

    def get_queryset(self):
        qs = super().get_queryset().annotate(response_count=Count('responses'))

        # Public listing filter: only list is_public surveys unless ?all=1
        if self.action == 'list' and self.request.query_params.get('all') != '1':
            author_id = self.request.query_params.get('author')
            if author_id:
                qs = qs.filter(Q(is_public=True) | Q(author_id=author_id))
            else:
                qs = qs.filter(is_public=True, status='published')
        return qs

    def get_serializer_class(self):
        if self.action == 'list':
            return SurveyListSerializer
        return SurveyDetailSerializer

    @action(detail=False, methods=['get'], url_path=r'by-short/(?P<short_id>[^/.]+)')
    def by_short(self, request, short_id=None):
        survey = get_object_or_404(
            Survey.objects.select_related('author').prefetch_related('questions'),
            short_id=short_id,
        )
        return DrfResponse(SurveyDetailSerializer(survey).data)

    @action(detail=True, methods=['get'])
    def stats(self, request, id=None):
        survey = self.get_object()
        return DrfResponse(build_stats(survey))

    @action(detail=True, methods=['get', 'post'], url_path='responses')
    def responses(self, request, id=None):
        survey = self.get_object()

        if request.method == 'POST':
            data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)
            data['survey'] = survey.id
            ua = request.META.get('HTTP_USER_AGENT', '')[:300]
            serializer = ResponseSerializer(data=data)
            serializer.is_valid(raise_exception=True)
            instance = Response.objects.create(
                survey=survey,
                respondent_key=data.get('respondent_key', '')[:64],
                user_agent=ua,
                answers=data.get('answers') or {},
            )
            return DrfResponse(ResponseSerializer(instance).data, status=status.HTTP_201_CREATED)

        qs = survey.responses.all()
        page = self.paginate_queryset(qs)
        ser = ResponseSerializer(page or qs, many=True)
        return self.get_paginated_response(ser.data) if page is not None else DrfResponse(ser.data)

    @action(detail=True, methods=['get'], url_path='export/csv')
    def export_csv(self, request, id=None):
        return exports.build_csv_response(self.get_object())

    @action(detail=True, methods=['get'], url_path='export/xlsx')
    def export_xlsx(self, request, id=None):
        return exports.build_xlsx_response(self.get_object())

    @action(detail=True, methods=['get'], url_path='export/sheets')
    def export_sheets(self, request, id=None):
        return DrfResponse(exports.google_sheets_guide(self.get_object()))


class ProfileViewSet(viewsets.ModelViewSet):
    """
    /api/profiles/         — POST (upsert author identity)
    /api/profiles/<uuid>/  — GET / PATCH / DELETE
    """
    queryset = Profile.objects.all()
    serializer_class = ProfileSerializer
    lookup_field = 'id'

    def create(self, request, *args, **kwargs):
        """Upsert — if client passes an existing id, we update instead of error."""
        data = request.data
        author_id = data.get('id')
        if author_id:
            try:
                profile = Profile.objects.get(id=author_id)
                serializer = self.get_serializer(profile, data=data, partial=True)
                serializer.is_valid(raise_exception=True)
                serializer.save()
                return DrfResponse(serializer.data)
            except Profile.DoesNotExist:
                pass
        return super().create(request, *args, **kwargs)
