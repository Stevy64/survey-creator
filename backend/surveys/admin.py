from django.contrib import admin

from .models import Profile, Question, Response, Survey


class QuestionInline(admin.TabularInline):
    model = Question
    extra = 0
    fields = ('order', 'type', 'label', 'required')
    show_change_link = True


@admin.register(Survey)
class SurveyAdmin(admin.ModelAdmin):
    list_display = ('title', 'short_id', 'author', 'status', 'theme', 'is_public', 'created_at')
    list_filter = ('status', 'theme', 'is_public', 'created_at')
    search_fields = ('title', 'short_id', 'author__name')
    readonly_fields = ('id', 'short_id', 'created_at', 'updated_at')
    inlines = [QuestionInline]
    date_hierarchy = 'created_at'


@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ('label', 'type', 'survey', 'order', 'required')
    list_filter = ('type', 'required')
    search_fields = ('label', 'survey__title')


@admin.register(Response)
class ResponseAdmin(admin.ModelAdmin):
    list_display = ('id', 'survey', 'submitted_at', 'respondent_key')
    list_filter = ('survey', 'submitted_at')
    readonly_fields = ('id', 'submitted_at', 'user_agent', 'answers')
    search_fields = ('survey__title', 'respondent_key')
    date_hierarchy = 'submitted_at'


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ('name', 'email', 'id', 'created_at')
    search_fields = ('name', 'email')
    readonly_fields = ('id', 'created_at')
