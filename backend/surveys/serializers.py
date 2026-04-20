"""REST serializers for the Survey API."""
from rest_framework import serializers

from .models import Profile, Question, Response, Survey


class ProfileSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)

    class Meta:
        model = Profile
        fields = ['id', 'name', 'email', 'created_at']
        read_only_fields = ['created_at']


class QuestionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)

    class Meta:
        model = Question
        fields = [
            'id', 'order', 'type', 'label', 'help_text', 'placeholder',
            'required', 'scale_min', 'scale_max',
            'scale_min_label', 'scale_max_label', 'options',
        ]


class SurveyListSerializer(serializers.ModelSerializer):
    """Light serializer used for the public gallery listing."""
    author_name = serializers.CharField(source='author.name', read_only=True, default='')
    author_id = serializers.UUIDField(source='author.id', read_only=True, default=None)
    question_count = serializers.IntegerField(source='questions.count', read_only=True)
    response_count = serializers.SerializerMethodField()

    def get_response_count(self, obj):
        return getattr(obj, 'response_count', None) or obj.responses.count()

    class Meta:
        model = Survey
        fields = [
            'id', 'short_id', 'title', 'description', 'theme', 'status',
            'is_public', 'author_id', 'author_name',
            'question_count', 'response_count',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'short_id', 'created_at', 'updated_at']


class SurveyDetailSerializer(serializers.ModelSerializer):
    """Complete serializer with nested questions + author."""
    questions = QuestionSerializer(many=True)
    author = ProfileSerializer(required=False, allow_null=True)
    response_count = serializers.SerializerMethodField()

    def get_response_count(self, obj):
        return getattr(obj, 'response_count', None) or obj.responses.count()

    class Meta:
        model = Survey
        fields = [
            'id', 'short_id', 'title', 'description', 'closing_message',
            'theme', 'status', 'is_public', 'author',
            'questions', 'response_count',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'short_id', 'created_at', 'updated_at']

    def _upsert_author(self, author_data):
        if not author_data:
            return None
        author_id = author_data.get('id')
        name = (author_data.get('name') or '').strip()
        email = author_data.get('email') or None
        if not author_id and not name:
            return None
        defaults = {'name': name, 'email': email}
        if author_id:
            profile, _ = Profile.objects.update_or_create(id=author_id, defaults=defaults)
        else:
            profile = Profile.objects.create(**defaults)
        return profile

    def create(self, validated_data):
        author_data = validated_data.pop('author', None)
        questions_data = validated_data.pop('questions', [])
        author = self._upsert_author(author_data)
        survey = Survey.objects.create(author=author, **validated_data)
        for idx, q in enumerate(questions_data):
            Question.objects.create(survey=survey, order=q.get('order', idx), **{
                k: v for k, v in q.items() if k != 'order'
            })
        return survey

    def update(self, instance, validated_data):
        author_data = validated_data.pop('author', None)
        questions_data = validated_data.pop('questions', None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if author_data is not None:
            author = self._upsert_author(author_data)
            instance.author = author

        instance.save()

        if questions_data is not None:
            instance.questions.all().delete()
            for idx, q in enumerate(questions_data):
                Question.objects.create(survey=instance, order=q.get('order', idx), **{
                    k: v for k, v in q.items() if k != 'order'
                })

        return instance


class ResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Response
        fields = ['id', 'survey', 'submitted_at', 'respondent_key', 'user_agent', 'answers']
        read_only_fields = ['id', 'submitted_at', 'survey']
