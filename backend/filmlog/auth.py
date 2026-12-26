# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

import hashlib
import logging
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import ApiToken, Passkey, SessionToken, User, now

log = logging.getLogger("filmlog")

COOKIE_NAME = "filmlog_session"
CSRF_HEADER = "x-filmlog"
API_TOKEN_PREFIX = "flt_"

_hasher = PasswordHasher()
# Dummy-Hash, damit ein Login ohne angelegten Benutzer gleich lange braucht wie ein falsches Passwort.
_DUMMY_HASH = _hasher.hash("filmlog-dummy-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def _sha256(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def get_single_user(db: Session) -> User | None:
    return db.scalar(select(User).order_by(User.id).limit(1))


def authenticate(db: Session, password: str) -> User | None:
    user = get_single_user(db)
    if user is None:
        verify_password(_DUMMY_HASH, password)
        return None
    if not verify_password(user.password_hash, password):
        return None
    if _hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
        db.commit()
    return user


def create_session(db: Session, user: User, remember: bool, user_agent: str | None,
                   passkey_id: int | None = None) -> tuple[str, datetime]:
    settings = get_settings()
    token = secrets.token_urlsafe(32)
    lifetime = timedelta(days=settings.session_days) if remember else timedelta(hours=settings.session_hours_short)
    expires = now() + lifetime
    db.execute(delete(SessionToken).where(SessionToken.expires_at < now()))
    db.add(SessionToken(token_hash=_sha256(token), user_id=user.id, expires_at=expires,
                        user_agent=(user_agent or "")[:255], passkey_id=passkey_id))
    db.commit()
    return token, expires


def delete_session(db: Session, token: str) -> None:
    db.execute(delete(SessionToken).where(SessionToken.token_hash == _sha256(token)))
    db.commit()


def delete_passkey(db: Session, passkey: Passkey, current_token: str | None) -> None:
    """Löscht den Passkey und alle damit begonnenen Sitzungen; nur die eigene, aktuelle bleibt."""
    if current_token:
        db.execute(update(SessionToken).where(SessionToken.token_hash == _sha256(current_token))
                   .values(passkey_id=None))
    db.execute(delete(SessionToken).where(SessionToken.passkey_id == passkey.id))
    db.delete(passkey)
    db.commit()


def create_api_token(db: Session, user: User, name: str) -> tuple[ApiToken, str]:
    token = API_TOKEN_PREFIX + secrets.token_urlsafe(32)
    row = ApiToken(name=name, token_hash=_sha256(token), user_id=user.id)
    db.add(row)
    db.commit()
    return row, token


# Platzhalter aus .env.example (früher bitte-aendern, jetzt change-me wie im reschcloud-Standard).
EXAMPLE_PASSWORDS = {"bitte-aendern", "change-me"}
MIN_PASSWORD_LENGTH = 8


def password_problem() -> str | None:
    """Warum mit dem konfigurierten Passwort keine Anmeldung möglich ist, oder None."""
    pw = get_settings().admin_password
    if not pw:
        return "Kein Passwort konfiguriert: FILMLOG_ADMIN_PASSWORD in der .env setzen und den Container neu starten."
    if pw in EXAMPLE_PASSWORDS:
        return ("FILMLOG_ADMIN_PASSWORD steht noch auf dem Beispielwert: in der .env ändern "
                "und den Container neu starten.")
    if len(pw) < MIN_PASSWORD_LENGTH:
        return (f"FILMLOG_ADMIN_PASSWORD ist zu kurz (mindestens {MIN_PASSWORD_LENGTH} Zeichen): "
                "in der .env ändern und den Container neu starten.")
    return None


def sync_password(db: Session) -> None:
    """Übernimmt beim Start FILMLOG_ADMIN_PASSWORD als einziges gültiges Passwort (ADR-0051).

    Hat sich das Passwort geändert, werden alle Browser-Sitzungen beendet; API-Tokens und
    Passkeys bleiben (ADR-0052). Ist kein brauchbares Passwort gesetzt, bleibt die Datenbank unverändert
    und die Anmeldung mit Passwort gesperrt.
    """
    problem = password_problem()
    if problem:
        log.error(problem)
        return
    pw = get_settings().admin_password
    user = get_single_user(db)
    if user is None:
        db.add(User(password_hash=hash_password(pw)))
        db.commit()
        return
    if verify_password(user.password_hash, pw):
        return
    user.password_hash = hash_password(pw)
    db.execute(delete(SessionToken).where(SessionToken.user_id == user.id))
    db.commit()
    log.info("Passwort aus FILMLOG_ADMIN_PASSWORD übernommen; alle Sitzungen beendet.")


class LoginRateLimiter:
    def __init__(self) -> None:
        self._attempts: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, window: int) -> deque[float]:
        q = self._attempts[key]
        limit = time.monotonic() - window
        while q and q[0] < limit:
            q.popleft()
        return q

    def blocked(self, key: str) -> bool:
        s = get_settings()
        with self._lock:
            return len(self._prune(key, s.login_window_seconds)) >= s.login_max_attempts

    def fail(self, key: str) -> None:
        with self._lock:
            self._attempts[key].append(time.monotonic())

    def reset(self, key: str) -> None:
        with self._lock:
            self._attempts.pop(key, None)


rate_limiter = LoginRateLimiter()


def _user_from_request(request: Request, db: Session) -> tuple[User | None, str | None]:
    """-> (User, Art der Anmeldung: 'cookie' | 'token')"""
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        token = header[7:].strip()
        row = db.scalar(select(ApiToken).where(ApiToken.token_hash == _sha256(token)))
        if row is None:
            return None, None
        if row.last_used_at is None or (now() - row.last_used_at).total_seconds() > 60:
            row.last_used_at = now()
            db.commit()
        return db.get(User, row.user_id), "token"

    cookie = request.cookies.get(COOKIE_NAME)
    if cookie:
        row = db.scalar(select(SessionToken).where(SessionToken.token_hash == _sha256(cookie)))
        if row is not None and row.expires_at > now():
            return db.get(User, row.user_id), "cookie"
    return None, None


def require_user(request: Request, db: Session = Depends(get_db)) -> User:
    user, kind = _user_from_request(request, db)
    if user is None:
        raise HTTPException(401, "Nicht angemeldet.")
    if kind == "cookie" and request.method not in ("GET", "HEAD", "OPTIONS"):
        if request.headers.get(CSRF_HEADER) != "1":
            raise HTTPException(403, "CSRF-Header fehlt.")
    return user


def require_browser_user(request: Request, user: User = Depends(require_user)) -> User:
    """Wie require_user, aber nicht für API-Tokens: Sie dürfen keine Anmeldewege ändern."""
    if request.headers.get("authorization"):
        raise HTTPException(403, "Mit einem API-Token nicht erlaubt.")
    return user
