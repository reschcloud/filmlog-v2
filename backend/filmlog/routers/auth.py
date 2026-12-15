# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import auth
from ..config import get_settings
from ..db import get_db
from ..models import ApiToken, User
from ..schemas import LoginIn, TokenIn
from ..services import iso

router = APIRouter()


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "?"


@router.get("/auth/me")
def me(_user: User = Depends(auth.require_user)):
    return {"ok": True}


@router.post("/auth/login")
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    problem = auth.credentials_problem()
    if problem:
        raise HTTPException(503, problem)
    key = _client_ip(request)
    if auth.rate_limiter.blocked(key):
        raise HTTPException(429, "Zu viele Fehlversuche. Bitte in ein paar Minuten erneut versuchen.")
    user = auth.authenticate(db, data.username, data.password)
    if user is None:
        auth.rate_limiter.fail(key)
        raise HTTPException(401, "Benutzername oder Passwort falsch.")
    auth.rate_limiter.reset(key)
    token, expires = auth.create_session(db, user, data.remember, request.headers.get("user-agent"))
    settings = get_settings()
    response.set_cookie(
        auth.COOKIE_NAME, token, httponly=True, secure=settings.secure_cookies, samesite="lax", path="/",
        max_age=int((expires - auth.now()).total_seconds()) if data.remember else None,
    )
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
    raise HTTPException(410, "Benutzername und Passwort werden in der .env festgelegt "
                             "(FILMLOG_ADMIN_USERNAME, FILMLOG_ADMIN_PASSWORD) "
                             "und gelten nach einem Neustart des Containers.")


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
