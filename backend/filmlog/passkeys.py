# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

"""Anmelden mit Passkeys (WebAuthn, ADR-0052). Das Passwort aus der .env gilt immer zusätzlich."""

import ipaddress
import json
import logging
import secrets
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass
from urllib.parse import urlsplit

import webauthn
from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from .models import Passkey, User, now

log = logging.getLogger("filmlog")

# Fester Wert für den einen Benutzer: Legt man auf demselben Gerät erneut an, ersetzt der Passkey den alten.
USER_HANDLE = b"filmlog"
CHALLENGE_SECONDS = 300
MAX_CHALLENGES = 1000


@dataclass(frozen=True)
class Challenge:
    purpose: str  # "register" | "login"
    origin: str
    rp_id: str
    expires: float


class ChallengeStore:
    """Offene Anfragen im Speicher (ein Prozess): jede gilt einmal und höchstens 5 Minuten."""

    def __init__(self) -> None:
        self._items: OrderedDict[bytes, Challenge] = OrderedDict()
        self._lock = threading.Lock()

    def create(self, purpose: str, origin: str, rp_id: str) -> bytes:
        value = secrets.token_bytes(32)
        with self._lock:
            while len(self._items) >= MAX_CHALLENGES:
                self._items.popitem(last=False)
            self._items[value] = Challenge(purpose, origin, rp_id, time.monotonic() + CHALLENGE_SECONDS)
        return value

    def take(self, value: bytes, purpose: str) -> Challenge | None:
        with self._lock:
            item = self._items.pop(value, None)
        if item is None or item.purpose != purpose or item.expires < time.monotonic():
            return None
        return item


challenges = ChallengeStore()


def origin_of(request: Request) -> tuple[str, str]:
    """-> (Origin, Domain) der aufgerufenen Seite. Der Browser setzt den Header Origin bei jedem POST selbst;
    anders als Host verändert ihn kein Reverse-Proxy."""
    origin = request.headers.get("origin", "")
    try:
        parts = urlsplit(origin)
        host = parts.hostname or ""
    except ValueError:
        parts, host = None, ""
    if parts is None or not host or not (parts.scheme == "https" or (parts.scheme == "http" and host == "localhost")):
        raise HTTPException(400, "Passkeys funktionieren nur über HTTPS.")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        return origin, host
    raise HTTPException(400, "Passkeys funktionieren nur mit einem Domainnamen, nicht mit einer IP-Adresse.")


def _take_challenge(credential: dict, purpose: str) -> tuple[bytes, Challenge]:
    try:
        client_data = json.loads(base64url_to_bytes(credential["response"]["clientDataJSON"]))
        value = base64url_to_bytes(client_data["challenge"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(400, "Ungültige Passkey-Antwort.") from None
    item = challenges.take(value, purpose)
    if item is None:
        raise HTTPException(400, "Die Passkey-Anfrage ist abgelaufen. Erneut versuchen.")
    return value, item


def exists_for(db: Session, host: str) -> bool:
    return db.scalar(select(Passkey.id).where(Passkey.rp_id == host.lower()).limit(1)) is not None


def registration_options(db: Session, user: User, request: Request) -> dict:
    origin, rp_id = origin_of(request)
    known = db.scalars(select(Passkey).where(Passkey.user_id == user.id, Passkey.rp_id == rp_id))
    options = webauthn.generate_registration_options(
        rp_id=rp_id,
        rp_name="Filmlog",
        user_id=USER_HANDLE,
        user_name="Filmlog",
        challenge=challenges.create("register", origin, rp_id),
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        exclude_credentials=[PublicKeyCredentialDescriptor(id=base64url_to_bytes(p.credential_id)) for p in known],
    )
    return json.loads(webauthn.options_to_json(options))


def register(db: Session, user: User, name: str, credential: dict) -> Passkey:
    value, challenge = _take_challenge(credential, "register")
    try:
        verified = webauthn.verify_registration_response(
            credential=credential,
            expected_challenge=value,
            expected_rp_id=challenge.rp_id,
            expected_origin=challenge.origin,
            require_user_verification=True,
        )
    except Exception as e:  # Eingabe von außen: Jeder Fehler der Prüfung heißt „nicht gültig“.
        log.warning("Passkey nicht angelegt: %s", type(e).__name__)
        raise HTTPException(400, "Der Passkey konnte nicht geprüft werden.") from None
    credential_id = bytes_to_base64url(verified.credential_id)
    if db.scalar(select(Passkey.id).where(Passkey.credential_id == credential_id)) is not None:
        raise HTTPException(409, "Dieser Passkey ist schon angelegt.")
    row = Passkey(user_id=user.id, name=name, rp_id=challenge.rp_id, credential_id=credential_id,
                  public_key=verified.credential_public_key, sign_count=verified.sign_count)
    db.add(row)
    db.commit()
    return row


def login_options(request: Request) -> dict:
    origin, rp_id = origin_of(request)
    # Ohne Liste der Passkeys: Das Gerät sucht selbst, und die Antwort verrät nichts.
    options = webauthn.generate_authentication_options(
        rp_id=rp_id,
        challenge=challenges.create("login", origin, rp_id),
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    return json.loads(webauthn.options_to_json(options))


def authenticate(db: Session, credential: dict) -> Passkey | None:
    """Prüft die Antwort des Geräts -> benutzter Passkey, oder None bei unbekanntem oder falschem Passkey."""
    value, challenge = _take_challenge(credential, "login")
    row = db.scalar(select(Passkey).where(Passkey.credential_id == str(credential.get("id", "")),
                                          Passkey.rp_id == challenge.rp_id))
    if row is None:
        return None
    try:
        verified = webauthn.verify_authentication_response(
            credential=credential,
            expected_challenge=value,
            expected_rp_id=challenge.rp_id,
            expected_origin=challenge.origin,
            credential_public_key=row.public_key,
            credential_current_sign_count=row.sign_count,
            require_user_verification=True,
        )
    except Exception as e:  # siehe register()
        log.warning("Anmeldung mit Passkey abgelehnt: %s", type(e).__name__)
        return None
    row.sign_count = verified.new_sign_count
    row.last_used_at = now()
    db.commit()
    return row
