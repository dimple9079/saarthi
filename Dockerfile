FROM node:20-bookworm-slim AS frontend-build
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.13-slim AS app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    SAARTHI_FRONTEND_DIST=../frontend/dist

RUN apt-get update \
    && apt-get install -y --no-install-recommends liblouis-bin liblouis-data librsvg2-bin \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 saarthi

WORKDIR /app/backend
COPY backend/requirements.txt /tmp/requirements.txt
RUN python -m pip install --no-cache-dir -r /tmp/requirements.txt
COPY --chown=10001:10001 backend/ /app/backend/
COPY --from=frontend-build --chown=10001:10001 /build/frontend/dist/ /app/frontend/dist/
COPY --chown=10001:10001 scripts/docker-entrypoint.sh /usr/local/bin/saarthi-entrypoint
RUN chmod 0555 /usr/local/bin/saarthi-entrypoint

USER 10001:10001
EXPOSE 8000
ENTRYPOINT ["/usr/local/bin/saarthi-entrypoint"]
