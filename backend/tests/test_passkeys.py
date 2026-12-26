# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

"""ADR-0052: Passkeys zusätzlich zum Passwort, geprüft mit einem Software-Authenticator."""
import hashlib
import json
import secrets
import sqlite3
import struct

import cbor2
import pytest
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from webauthn.helpers import bytes_to_base64url as b64

from filmlog import passkeys
from filmlog.config import get_settings
from filmlog.main import create_app
from filmlog.migrate import upgrade
from tests.conftest import PASSWORD

ORIGIN = "https://filmlog.example.org"
HOST = "filmlog.example.org"
UP, UV, AT = 0x01, 0x04, 0x40


class Device:
    """Was Face ID bzw. der Passwortmanager tut: Schlüssel erzeugen und die Anfrage signieren."""

    def __init__(self):
        self.key = ec.generate_private_key(ec.SECP256R1())
        self.id = secrets.token_bytes(32)
        self.count = 0

    def _client_data(self, kind, options, origin):
        return json.dumps({"type": kind, "challenge": options["challenge"], "origin": origin}).encode()

    def _auth_data(self, rp_id, flags, extra=b""):
        return hashlib.sha256(rp_id.encode()).digest() + bytes([flags]) + struct.pack(">I", self.count) + extra

    def create(self, options, origin=ORIGIN, flags=UP | UV):
        n = self.key.public_key().public_numbers()
        cose = cbor2.dumps({1: 2, 3: -7, -1: 1, -2: n.x.to_bytes(32, "big"), -3: n.y.to_bytes(32, "big")})
        extra = bytes(16) + struct.pack(">H", len(self.id)) + self.id + cose
        auth_data = self._auth_data(options["rp"]["id"], flags | AT, extra)
        return {"id": b64(self.id), "rawId": b64(self.id), "type": "public-key", "clientExtensionResults": {},
                "response": {"clientDataJSON": b64(self._client_data("webauthn.create", options, origin)),
                             "attestationObject": b64(cbor2.dumps(
                                 {"fmt": "none", "attStmt": {}, "authData": auth_data}))}}

    def get(self, options, origin=ORIGIN, flags=UP | UV, rp_id=None):
        client_data = self._client_data("webauthn.get", options, origin)
        auth_data = self._auth_data(rp_id or options["rpId"], flags)
        signature = self.key.sign(auth_data + hashlib.sha256(client_data).digest(), ec.ECDSA(hashes.SHA256()))
        return {"id": b64(self.id), "rawId": b64(self.id), "type": "public-key", "clientExtensionResults": {},
                "response": {"clientDataJSON": b64(client_data), "authenticatorData": b64(auth_data),
                             "signature": b64(signature), "userHandle": b64(passkeys.USER_HANDLE)}}


@pytest.fixture
def web(client):
    client.headers["Origin"] = ORIGIN
    return client


def _options(c, password=PASSWORD):
    return c.post("/auth/passkeys/options", json={"password": password})


def _register(c, device, name="iPhone"):
    r = c.post("/auth/passkeys", json={"name": name, "credential": device.create(_options(c).json())})
    assert r.status_code == 201, r.text
    return r.json()


def _login(c, device, remember=True, **kw):
    options = c.post("/auth/login/passkey/options").json()
    return c.post("/auth/login/passkey", json={"credential": device.get(options, **kw), "remember": remember})


@pytest.fixture
def device(web):
    d = Device()
    d.row = _register(web, d)
    return d


def test_register_and_login(web, device):
    assert device.row["name"] == "iPhone" and device.row["domain"] == HOST and device.row["last_used_at"] is None
    web.cookies.clear()
    assert web.get("/auth/me").status_code == 401
    r = _login(web, device)
    assert r.status_code == 200, r.text
    assert "max-age=2592000" in r.headers["set-cookie"].lower()
    assert web.get("/auth/passkeys").json()[0]["last_used_at"]
    web.cookies.clear()
    assert "max-age=" not in _login(web, device, remember=False).headers["set-cookie"].lower()
    # Das Passwort gilt weiterhin.
    web.cookies.clear()
    assert web.post("/auth/login", json={"password": PASSWORD}).status_code == 200


def test_options_ask_for_verification(web, device):
    created = _options(web).json()
    assert created["rp"]["id"] == HOST
    assert created["authenticatorSelection"]["userVerification"] == "required"
    assert created["authenticatorSelection"]["residentKey"] == "required"
    assert [c["id"] for c in created["excludeCredentials"]] == [b64(device.id)]
    login = web.post("/auth/login/passkey/options").json()
    assert login["userVerification"] == "required"
    assert not login.get("allowCredentials")  # verrät keine Passkeys


def test_available_only_for_the_domain(web):
    def available(host):
        return web.get("/auth/login/passkey", params={"host": host}).json()["available"]
    assert available(HOST) is False
    _register(web, Device())
    assert available(HOST) is True
    assert available("other.example.org") is False


def test_register_needs_session_password_and_csrf(web):
    r = _options(web, "falsch")
    assert r.status_code == 403 and r.json()["error"] == "Passwort falsch."
    del web.headers["X-Filmlog"]
    assert _options(web).status_code == 403
    web.headers["X-Filmlog"] = "1"
    web.cookies.clear()
    assert _options(web).status_code == 401
    assert web.get("/auth/passkeys").status_code == 401


def test_api_token_cannot_manage_passkeys(web, device):
    token = web.post("/api/v2/tokens", json={"name": "exif"}).json()["token"]
    web.cookies.clear()
    headers = {"Authorization": f"Bearer {token}"}
    assert web.get("/api/v2/tokens", headers=headers).status_code == 200
    assert web.get("/auth/passkeys", headers=headers).status_code == 403
    assert web.delete(f"/auth/passkeys/{device.row['id']}", headers=headers).status_code == 403


@pytest.mark.parametrize("origin", ["http://filmlog.example.org", "https://192.168.1.5", "https://[::1]", "null", ""])
def test_needs_https_and_a_domain(web, origin):
    web.headers["Origin"] = origin
    assert _options(web).status_code == 400
    assert web.post("/auth/login/passkey/options").status_code == 400


def test_localhost_works_for_development(web):
    web.headers["Origin"] = "http://localhost:5173"
    assert _options(web).json()["rp"]["id"] == "localhost"


@pytest.mark.parametrize("kw", [
    {"origin": "https://evil.example.org"},
    {"rp_id": "evil.example.org"},
    {"flags": UP},  # ohne Face ID / PIN
])
def test_login_rejects_wrong_answers(web, device, kw):
    web.cookies.clear()
    assert _login(web, device, **kw).status_code == 401
    assert web.get("/auth/me").status_code == 401


def test_login_rejects_foreign_key_and_unknown_passkey(web, device):
    web.cookies.clear()
    fake = Device()
    assert _login(web, fake).status_code == 401
    fake.id = device.id
    assert _login(web, fake).status_code == 401


def test_register_rejects_missing_verification(web):
    options = _options(web).json()
    r = web.post("/auth/passkeys", json={"name": "x", "credential": Device().create(options, flags=UP)})
    assert r.status_code == 400
    assert web.get("/auth/passkeys").json() == []


def test_challenge_is_single_use_and_bound_to_its_purpose(web, device, monkeypatch):
    options = web.post("/auth/login/passkey/options").json()
    body = {"credential": device.get(options)}
    assert web.post("/auth/login/passkey", json=body).status_code == 200
    assert web.post("/auth/login/passkey", json=body).status_code == 400
    # Eine Anfrage zum Anlegen taugt nicht zum Anmelden.
    created = _options(web).json()
    body = {"credential": device.get({"challenge": created["challenge"], "rpId": HOST})}
    assert web.post("/auth/login/passkey", json=body).status_code == 400
    monkeypatch.setattr(passkeys, "CHALLENGE_SECONDS", -1)
    assert _login(web, device).status_code == 400


@pytest.mark.parametrize("credential", [{}, {"response": None}, {"response": {"clientDataJSON": "%%%"}},
                                        {"response": {"clientDataJSON": b64(b"[]")}}])
def test_broken_answers_are_refused(web, credential):
    assert web.post("/auth/login/passkey", json={"credential": credential}).status_code == 400


def test_copied_passkey_is_detected_by_the_counter(web, device):
    device.count = 5
    assert _login(web, device).status_code == 200
    device.count = 4
    assert _login(web, device).status_code == 401


def test_failed_passkeys_count_for_the_rate_limit(web, device):
    for _ in range(5):
        assert _login(web, Device()).status_code == 401
    assert web.post("/auth/login/passkey/options").status_code == 429
    assert web.post("/auth/login", json={"password": PASSWORD}).status_code == 429


def test_delete_ends_its_sessions_but_not_the_current_one(web, app, device):
    with TestClient(app, headers={"Origin": ORIGIN, "X-Filmlog": "1"}) as lost:
        assert _login(lost, device).status_code == 200
        assert _login(web, device).status_code == 200
        assert web.delete(f"/auth/passkeys/{device.row['id']}").status_code == 200
        assert lost.get("/auth/me").status_code == 401
        assert web.get("/auth/me").status_code == 200
        assert _login(web, device).status_code == 401
    assert web.delete(f"/auth/passkeys/{device.row['id']}").status_code == 404


def test_passkey_survives_a_new_password(web, device, monkeypatch):
    monkeypatch.setenv("FILMLOG_ADMIN_PASSWORD", "anderes-pw-123")  # gitleaks:allow
    get_settings.cache_clear()
    with TestClient(create_app(), headers={"Origin": ORIGIN}) as c:
        assert web.get("/auth/me").status_code == 401
        assert _login(c, device).status_code == 200


def test_0005_keeps_sessions(app):
    upgrade("0004")
    db_file = get_settings().data_dir / "filmlog.db"
    con = sqlite3.connect(db_file)
    con.execute("INSERT INTO users (id, password_hash, created_at) VALUES (1, 'h', '2026-01-01')")
    con.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) "
                "VALUES ('s', 1, '2026-01-01', '2099-01-01', '')")
    con.commit()
    con.close()
    upgrade("head")
    con = sqlite3.connect(db_file)
    assert con.execute("SELECT token_hash, passkey_id FROM sessions").fetchall() == [("s", None)]
    con.close()
