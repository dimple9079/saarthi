#!/bin/sh
set -eu

echo "Applying SAARTHI database migrations..."
alembic upgrade head

echo "Seeding the isolated local prototype database..."
python -m app.seed.run

echo "Starting SAARTHI..."
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers 1 --proxy-headers --forwarded-allow-ips="*"
