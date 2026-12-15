# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

"""ADR-0050: Benutzername und Passwort aus der .env gelten bei jedem Start."""
import pytest
from fastapi.testclient import TestClient

from filmlog.config import get_settings
from filmlog.main import create_app
from tests.conftest import PASSWORD, USERNAME


def _restart(monkeypatch, password, username=USERNAME):
    if password is None:
        monkeypatch.delenv("FILMLOG_ADMIN_PASSWORD", raising=False)
    else:
        monkeypatch.setenv("FILMLOG_ADMIN_PASSWORD", password)
    if username is None:
        monkeypatch.delenv("FILMLOG_ADMIN_USERNAME", raising=False)
    else:
        monkeypatch.setenv("FILMLOG_ADMIN_USERNAME", username)
    get_settings.cache_clear()
    return TestClient(create_app())


def test_new_env_password_applies_on_restart(client, monkeypatch):
    token = client.post("/api/v2/tokens", json={"name": "exif"}).json()["token"]
    with _restart(monkeypatch, "anderes-pw-123") as c:
        assert client.get("/auth/me").status_code == 401  # alte Sitzung beendet
        assert c.post("/auth/login", json={"username": USERNAME, "password": PASSWORD}).status_code == 401
        r = c.post("/auth/login", json={"username": USERNAME, "password": "anderes-pw-123"})  # gitleaks:allow
        assert r.status_code == 200
        # API-Tokens überleben den Passwortwechsel.
        assert c.get("/api/v2/catalog", headers={"Authorization": f"Bearer {token}"}).status_code == 200


def test_new_env_username_applies_on_restart(client, monkeypatch):
    token = client.post("/api/v2/tokens", json={"name": "exif"}).json()["token"]
    with _restart(monkeypatch, PASSWORD, username="neuer-name") as c:
        assert client.get("/auth/me").status_code == 401  # alte Sitzung beendet
        assert c.post("/auth/login", json={"username": USERNAME, "password": PASSWORD}).status_code == 401
        assert c.post("/auth/login", json={"username": "neuer-name", "password": PASSWORD}).status_code == 200
        # API-Tokens überleben den Namenswechsel.
        assert c.get("/api/v2/catalog", headers={"Authorization": f"Bearer {token}"}).status_code == 200


def test_unchanged_credentials_keep_sessions(client, monkeypatch):
    with _restart(monkeypatch, PASSWORD):
        assert client.get("/auth/me").status_code == 200


@pytest.mark.parametrize("password", [None, "", "bitte-aendern", "change-me", "kurz"])
def test_login_blocked_without_usable_password(client, monkeypatch, password):
    with _restart(monkeypatch, password) as c:
        r = c.post("/auth/login", json={"username": USERNAME, "password": PASSWORD})
        assert r.status_code == 503
        assert "FILMLOG_ADMIN_PASSWORD" in r.json()["error"]
    # Die Datenbank bleibt dabei unverändert; mit gültigem Passwort geht es normal weiter.
    with _restart(monkeypatch, PASSWORD) as c:
        assert c.post("/auth/login", json={"username": USERNAME, "password": PASSWORD}).status_code == 200


@pytest.mark.parametrize("username", [None, "", "  ", "bitte-aendern", "change-me", "x" * 101])
def test_login_blocked_without_usable_username(client, monkeypatch, username):
    with _restart(monkeypatch, PASSWORD, username=username) as c:
        r = c.post("/auth/login", json={"username": USERNAME, "password": PASSWORD})
        assert r.status_code == 503
        assert "FILMLOG_ADMIN_USERNAME" in r.json()["error"]
    # Die Datenbank bleibt dabei unverändert; mit gültigem Namen geht es normal weiter.
    with _restart(monkeypatch, PASSWORD) as c:
        assert c.post("/auth/login", json={"username": USERNAME, "password": PASSWORD}).status_code == 200
