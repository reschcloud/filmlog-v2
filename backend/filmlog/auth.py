# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

import hashlib
import hmac
import logging
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import ApiToken, SessionToken, User, now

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


def authenticate(db: Session, username: str, password: str) -> User | None:
    user = get_single_user(db)
    if user is None:
        verify_password(_DUMMY_HASH, password)
        return None
    # Beide Prüfungen laufen immer, damit falscher Name und falsches Passwort gleich lange brauchen.
    name_ok = hmac.compare_digest(username, user.username)
    pass_ok = verify_password(user.password_hash, password)
    if not (name_ok and pass_ok):
        return None
    if _hasher.check_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)
        db.commit()
    return user


def create_session(db: Session, user: User, remember: bool, user_agent: str | None) -> tuple[str, datetime]:
    settings = get_settings()
    token = secrets.token_urlsafe(32)
    lifetime = timedelta(days=settings.session_days) if remember else timedelta(hours=settings.session_hours_short)
    expires = now() + lifetime
    db.execute(delete(SessionToken).where(SessionToken.expires_at < now()))
    db.add(SessionToken(token_hash=_sha256(token), user_id=user.id, expires_at=expires,
                        user_agent=(user_agent or "")[:255]))
    db.commit()
    return token, expires


def delete_session(db: Session, token: str) -> None:
    db.execute(delete(SessionToken).where(SessionToken.token_hash == _sha256(token)))
    db.commit()


def create_api_token(db: Session, user: User, name: str) -> tuple[ApiToken, str]:
    token = API_TOKEN_PREFIX + secrets.token_urlsafe(32)
    row = ApiToken(name=name, token_hash=_sha256(token), user_id=user.id)
    db.add(row)
    db.commit()
    return row, token


# Platzhalter aus .env.example (früher bitte-aendern, jetzt change-me wie im reschcloud-Standard).
EXAMPLE_VALUES = {"bitte-aendern", "change-me"}
MIN_PASSWORD_LENGTH = 8
MAX_USERNAME_LENGTH = 100


def configured_username() -> str | None:
    name = get_settings().admin_username
    name = name.strip() if name is not None else None
    return name or None


def username_problem() -> str | None:
    """Warum mit dem konfigurierten Anmeldenamen keine Anmeldung möglich ist, oder None."""
    name = configured_username()
    if name is None:
        return ("Kein Benutzername konfiguriert: FILMLOG_ADMIN_USERNAME in der .env setzen "
                "und den Container neu starten.")
    if name in EXAMPLE_VALUES:
        return ("FILMLOG_ADMIN_USERNAME steht noch auf dem Beispielwert: in der .env ändern "
                "und den Container neu starten.")
    if len(name) > MAX_USERNAME_LENGTH:
        return (f"FILMLOG_ADMIN_USERNAME ist zu lang (höchstens {MAX_USERNAME_LENGTH} Zeichen): "
                "in der .env ändern und den Container neu starten.")
    return None


def password_problem() -> str | None:
    """Warum mit dem konfigurierten Passwort keine Anmeldung möglich ist, oder None."""
    pw = get_settings().admin_password
    if not pw:
        return "Kein Passwort konfiguriert: FILMLOG_ADMIN_PASSWORD in der .env setzen und den Container neu starten."
    if pw in EXAMPLE_VALUES:
        return ("FILMLOG_ADMIN_PASSWORD steht noch auf dem Beispielwert: in der .env ändern "
                "und den Container neu starten.")
    if len(pw) < MIN_PASSWORD_LENGTH:
        return (f"FILMLOG_ADMIN_PASSWORD ist zu kurz (mindestens {MIN_PASSWORD_LENGTH} Zeichen): "
                "in der .env ändern und den Container neu starten.")
    return None


def credentials_problem() -> str | None:
    """Warum mit den konfigurierten Anmeldedaten keine Anmeldung möglich ist, oder None."""
    return username_problem() or password_problem()


def sync_credentials(db: Session) -> None:
    """Übernimmt beim Start Benutzername und Passwort aus der .env (ADR-0050).

    Hat sich eines von beiden geändert, werden alle Browser-Sitzungen beendet; API-Tokens bleiben.
    Ist eine Angabe unbrauchbar, bleibt die Datenbank unverändert und der Login gesperrt.
    """
    problem = credentials_problem()
    if problem:
        log.error(problem)
        return
    username = configured_username()
    pw = get_settings().admin_password
    assert username is not None and pw is not None
    user = get_single_user(db)
    if user is None:
        db.add(User(username=username, password_hash=hash_password(pw)))
        db.commit()
        return
    name_changed = user.username != username
    password_changed = not verify_password(user.password_hash, pw)
    if not name_changed and not password_changed:
        return
    if name_changed:
        user.username = username
    if password_changed:
        user.password_hash = hash_password(pw)
    db.execute(delete(SessionToken).where(SessionToken.user_id == user.id))
    db.commit()
    log.info("Anmeldedaten aus der .env übernommen; alle Sitzungen beendet.")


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
