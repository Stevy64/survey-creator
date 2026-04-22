# SurveyFlow — Docker Compose (démarrage rapide)
# Prérequis : Docker + plugin Compose v2 (`docker compose`)

.PHONY: help build up down restart logs shell migrate createsuperuser clean

help:
	@echo "SurveyFlow — cibles disponibles :"
	@echo "  make build             Construire l'image"
	@echo "  make up                build + démarrer en arrière-plan"
	@echo "  make logs              Suivre les logs (Ctrl+C pour quitter)"
	@echo "  make down              Arrêter"
	@echo "  make restart           redémarrer sans rebuild"
	@echo "  make shell             Shell sh dans le conteneur"
	@echo "  make migrate           Migrations Django"
	@echo "  make createsuperuser   Admin Django (interactif)"
	@echo "  make clean             Arrêt + suppression image locale"

build:
	docker compose build

up: build
	docker compose up -d
	@echo ""
	@echo "→ Application : http://localhost:8000/"
	@echo "→ Logs          : make logs"

down:
	docker compose down

restart: down
	docker compose up -d

logs:
	docker compose logs -f web

shell:
	docker compose exec web sh

migrate:
	docker compose exec web python manage.py migrate --noinput

createsuperuser:
	docker compose exec web python manage.py createsuperuser

clean:
	docker compose down --rmi local 2>/dev/null || true
