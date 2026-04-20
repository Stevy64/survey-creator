"""
Models for the SurveyFlow survey platform.

A Survey has multiple Questions and a list of Responses.
Answers are stored in a JSONField on each Response for simplicity
(one row per submission).
"""
import secrets
import string
import uuid

from django.db import models
from django.utils import timezone


QUESTION_TYPES = [
    ('TEXT', 'Texte court'),
    ('TEXTAREA', 'Texte long'),
    ('SINGLE', 'Choix unique'),
    ('MULTIPLE', 'Choix multiple'),
    ('SCALE', 'Échelle'),
    ('RATING', 'Note étoiles'),
    ('SELECT', 'Menu déroulant'),
]

THEMES = [
    ('indigo', 'Ink chaud'),
    ('rose', 'Terre chaude'),
    ('emerald', 'Olive doux'),
    ('amber', 'Doré sable'),
    ('sky', 'Ardoise tiède'),
]

STATUS = [
    ('draft', 'Brouillon'),
    ('published', 'Publié'),
    ('closed', 'Fermé'),
]


def _gen_short_id(length=8):
    """Short URL-safe id (avoids ambiguous 0/O/1/l)."""
    alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789abcdefghjkmnpqrstuvwxyz'
    return ''.join(secrets.choice(alphabet) for _ in range(length))


class Profile(models.Model):
    """Light author identity — no login, just a client-generated UUID."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=120)
    email = models.EmailField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Auteur'
        verbose_name_plural = 'Auteurs'

    def __str__(self):
        return self.name or f'Profile({self.id})'


class Survey(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    short_id = models.CharField(max_length=12, unique=True, db_index=True, default=_gen_short_id)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')
    closing_message = models.TextField(
        blank=True,
        default='Merci d’avoir pris le temps de répondre à ce sondage !',
    )
    theme = models.CharField(max_length=20, choices=THEMES, default='indigo')
    status = models.CharField(max_length=20, choices=STATUS, default='published')
    is_public = models.BooleanField(
        default=True,
        help_text='Si actif, apparaît dans la galerie publique /explore.',
    )
    author = models.ForeignKey(
        Profile,
        related_name='surveys',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Sondage'
        verbose_name_plural = 'Sondages'

    def __str__(self):
        return f'{self.title} ({self.short_id})'


class Question(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    survey = models.ForeignKey(Survey, related_name='questions', on_delete=models.CASCADE)
    order = models.PositiveIntegerField(default=0)
    type = models.CharField(max_length=20, choices=QUESTION_TYPES)
    label = models.CharField(max_length=500)
    help_text = models.CharField(max_length=500, blank=True, default='')
    placeholder = models.CharField(max_length=200, blank=True, default='')
    required = models.BooleanField(default=True)
    scale_min = models.IntegerField(null=True, blank=True)
    scale_max = models.IntegerField(null=True, blank=True)
    scale_min_label = models.CharField(max_length=80, blank=True, default='')
    scale_max_label = models.CharField(max_length=80, blank=True, default='')
    options = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ['order']
        verbose_name = 'Question'
        verbose_name_plural = 'Questions'

    def __str__(self):
        return f'{self.type} — {self.label[:40]}'


class Response(models.Model):
    """One survey submission. Answers keyed by question UUID."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    survey = models.ForeignKey(Survey, related_name='responses', on_delete=models.CASCADE)
    submitted_at = models.DateTimeField(default=timezone.now, db_index=True)
    respondent_key = models.CharField(max_length=64, blank=True, default='')
    user_agent = models.CharField(max_length=300, blank=True, default='')
    answers = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-submitted_at']
        verbose_name = 'Réponse'
        verbose_name_plural = 'Réponses'

    def __str__(self):
        return f'Response {self.id} @ {self.submitted_at:%Y-%m-%d %H:%M}'
