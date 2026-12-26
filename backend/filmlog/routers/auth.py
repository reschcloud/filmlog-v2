# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import auth, passkeys
from ..config import get_settings
from ..db import get_db
from ..models import ApiToken, Passkey, User
from ..schemas import LoginIn, PasskeyIn, PasskeyLoginIn, PasskeyOptionsIn, TokenIn
from ..services import iso

router = APIRouter()


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "?"


def _check_rate_limit(key: str) -> None:
    if auth.rate_limiter.blocked(key):
        raise HTTPException(429, "Zu viele Fehlversuche. Bitte in ein paar Minuten erneut versuchen.")


def _start_session(db: Session, user: User, remember: bool, request: Request, response: Response,
                   passkey_id: int | None = None) -> None:
    token, expires = auth.create_session(db, user, remember, request.headers.get("user-agent"), passkey_id)
    response.set_cookie(
        auth.COOKIE_NAME, token, httponly=True, secure=get_settings().secure_cookies, samesite="lax", path="/",
        max_age=int((expires - auth.now()).total_seconds()) if remember else None,
    )


@router.get("/auth/me")
def me(_user: User = Depends(auth.require_user)):
    return {"ok": True}


@router.post("/auth/login")
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    problem = auth.password_problem()
    if problem:
        raise HTTPException(503, problem)
    key = _client_ip(request)
    _check_rate_limit(key)
    user = auth.authenticate(db, data.password)
    if user is None:
        auth.rate_limiter.fail(key)
        raise HTTPException(401, "Passwort falsch.")
    auth.rate_limiter.reset(key)
    _start_session(db, user, data.remember, request, response)
    return {"ok": True}


# ---------- Passkeys (ADR-0052) ----------

@router.get("/auth/login/passkey")
def passkey_available(host: str = Query(max_length=255), db: Session = Depends(get_db)):
    """Ob es für diese Domain einen Passkey gibt; nur dann zeigt die Login-Seite den Knopf."""
    return {"available": passkeys.exists_for(db, host)}


@router.post("/auth/login/passkey/options")
def passkey_login_options(request: Request):
    _check_rate_limit(_client_ip(request))
    return passkeys.login_options(request)


@router.post("/auth/login/passkey")
def passkey_login(data: PasskeyLoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    key = _client_ip(request)
    _check_rate_limit(key)
    passkey = passkeys.authenticate(db, data.credential)
    if passkey is None:
        auth.rate_limiter.fail(key)
        raise HTTPException(401, "Dieser Passkey ist hier nicht gültig. Mit dem Passwort anmelden.")
    auth.rate_limiter.reset(key)
    user = db.get(User, passkey.user_id)
    _start_session(db, user, data.remember, request, response, passkey.id)
    return {"ok": True}


def _passkey_json(p: Passkey) -> dict:
    return {"id": p.id, "name": p.name, "domain": p.rp_id, "created_at": iso(p.created_at),
            "last_used_at": iso(p.last_used_at)}


@router.get("/auth/passkeys")
def list_passkeys(db: Session = Depends(get_db), user: User = Depends(auth.require_browser_user)):
    rows = db.scalars(select(Passkey).where(Passkey.user_id == user.id).order_by(Passkey.id))
    return [_passkey_json(p) for p in rows]


@router.post("/auth/passkeys/options")
def passkey_options(data: PasskeyOptionsIn, request: Request, db: Session = Depends(get_db),
                    user: User = Depends(auth.require_browser_user)):
    problem = auth.password_problem()
    if problem:
        raise HTTPException(409, problem)
    key = _client_ip(request)
    _check_rate_limit(key)
    if auth.authenticate(db, data.password) is None:
        auth.rate_limiter.fail(key)
        raise HTTPException(403, "Passwort falsch.")  # nicht 401: Die Sitzung selbst ist gültig.
    auth.rate_limiter.reset(key)
    return passkeys.registration_options(db, user, request)


@router.post("/auth/passkeys", status_code=201)
def create_passkey(data: PasskeyIn, db: Session = Depends(get_db), user: User = Depends(auth.require_browser_user)):
    return _passkey_json(passkeys.register(db, user, data.name, data.credential))


@router.delete("/auth/passkeys/{passkey_id}")
def delete_passkey(passkey_id: int, request: Request, db: Session = Depends(get_db),
                   user: User = Depends(auth.require_browser_user)):
    row = db.get(Passkey, passkey_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(404, "Passkey nicht gefunden.")
    auth.delete_passkey(db, row, request.cookies.get(auth.COOKIE_NAME))
    return {"ok": True}


@router.post("/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    cookie = request.cookies.get(auth.COOKIE_NAME)
    if cookie:
        auth.delete_session(db, cookie)
    response.delete_cookie(auth.COOKIE_NAME, path="/")
    return {"ok": True}


@router.post("/auth/password")
def change_password(_user: User = Depends(auth.require_user)):
    # Entfernt (ADR-0036); bleibt nur, damit ältere PWA-Versionen eine verständliche Meldung zeigen.
    raise HTTPException(410, "Das Passwort wird in der .env festgelegt (FILMLOG_ADMIN_PASSWORD) "
                             "und gilt nach einem Neustart des Containers.")


@router.get("/api/v2/tokens")
def list_tokens(db: Session = Depends(get_db), user: User = Depends(auth.require_user)):
    rows = db.scalars(select(ApiToken).where(ApiToken.user_id == user.id).order_by(ApiToken.created_at.desc()))
    return [{"id": t.id, "name": t.name, "created_at": iso(t.created_at), "last_used_at": iso(t.last_used_at)}
            for t in rows]


@router.post("/api/v2/tokens", status_code=201)
def create_token(data: TokenIn, db: Session = Depends(get_db), user: User = Depends(auth.require_user)):
    row, token = auth.create_api_token(db, user, data.name.strip())
    return {"id": row.id, "name": row.name, "token": token, "created_at": iso(row.created_at)}


@router.delete("/api/v2/tokens/{token_id}")
def delete_token(token_id: int, db: Session = Depends(get_db), user: User = Depends(auth.require_user)):
    row = db.get(ApiToken, token_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(404, "Token nicht gefunden.")
    db.delete(row)
    db.commit()
    return {"ok": True}
