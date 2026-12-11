# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

"""ADR-0036: FILMLOG_ADMIN_PASSWORD ist die einzige Quelle des Passworts und gilt bei jedem Start."""
import pytest
from fastapi.testclient import TestClient

from filmlog.config import get_settings
from filmlog.main import create_app
from tests.conftest import PASSWORD


def _restart(monkeypatch, password):
    if password is None:
        monkeypatch.delenv("FILMLOG_ADMIN_PASSWORD", raising=False)
    else:
        monkeypatch.setenv("FILMLOG_ADMIN_PASSWORD", password)
    get_settings.cache_clear()
    return TestClient(create_app())


def test_new_env_password_applies_on_restart(client, monkeypatch):
    token = client.post("/api/v2/tokens", json={"name": "exif"}).json()["token"]
    with _restart(monkeypatch, "anderes-pw-123") as c:
        assert client.get("/auth/me").status_code == 401  # alte Sitzung beendet
        assert c.post("/auth/login", json={"password": PASSWORD}).status_code == 401
        assert c.post("/auth/login", json={"password": "anderes-pw-123"}).status_code == 200  # gitleaks:allow
        # API-Tokens überleben den Passwortwechsel.
        assert c.get("/api/v2/catalog", headers={"Authorization": f"Bearer {token}"}).status_code == 200


def test_unchanged_password_keeps_sessions(client, monkeypatch):
    with _restart(monkeypatch, PASSWORD):
        assert client.get("/auth/me").status_code == 200


@pytest.mark.parametrize("password", [None, "", "bitte-aendern", "change-me", "kurz"])
def test_login_blocked_without_usable_password(client, monkeypatch, password):
    with _restart(monkeypatch, password) as c:
        r = c.post("/auth/login", json={"password": PASSWORD})
        assert r.status_code == 503
        assert "FILMLOG_ADMIN_PASSWORD" in r.json()["error"]
    # Die Datenbank bleibt dabei unverändert; mit gültigem Passwort geht es normal weiter.
    with _restart(monkeypatch, PASSWORD) as c:
        assert c.post("/auth/login", json={"password": PASSWORD}).status_code == 200
