import pytest

from app.config import get_settings
from conftest import HDR, REVIEWER


def test_reviewer_cannot_self_claim_independent_teacher(client):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    topic = client.get("/api/review/topics").json()[0]
    response = client.post(
        "/api/review/records",
        json={
            "topic_id": topic["topic_id"],
            "reviewer_type": "independent_teacher",
            "verdict": "approved",
            "checks": ["ncert_alignment"],
        },
    )
    assert response.status_code == 201
    assert response.json()["reviewer_type"] == "build_team"
    summary = next(
        item for item in client.get("/api/review/topics").json()
        if item["topic_id"] == topic["topic_id"]
    )
    assert summary["independently_approved"] is False


def test_allowlisted_reviewer_identity_is_assigned_server_side(client, monkeypatch):
    assert client.post("/api/auth/login", json=REVIEWER, headers=HDR).status_code == 200
    monkeypatch.setenv("SAARTHI_INDEPENDENT_REVIEWER_EMAILS", " demo.reviewer@saarthi.app ")
    get_settings.cache_clear()
    try:
        topic = client.get("/api/review/topics").json()[0]
        response = client.post(
            "/api/review/records",
            json={
                "topic_id": topic["topic_id"],
                "reviewer_type": "independent_teacher",
                "verdict": "approved",
                "checks": ["ncert_alignment"],
            },
        )
        assert response.status_code == 201, response.text
        assert response.json()["reviewer_type"] == "independent_teacher"
    finally:
        get_settings.cache_clear()
