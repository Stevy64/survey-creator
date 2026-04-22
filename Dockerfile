# SurveyFlow — Django + site statique (FRONTEND_ROOT=/app)
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    DJANGO_SETTINGS_MODULE=backend.settings \
    FRONTEND_ROOT=/app

WORKDIR /app

COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh

COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt gunicorn

COPY . /app/

WORKDIR /app/backend

ARG BUILD_SECRET_KEY=collectstatic-build-only-not-for-prod
ENV SECRET_KEY=${BUILD_SECRET_KEY} \
    DEBUG=False \
    ALLOWED_HOSTS=localhost,127.0.0.1

RUN python manage.py collectstatic --noinput || true

EXPOSE 8000

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["gunicorn", "backend.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "2", "--threads", "2", "--timeout", "120"]
