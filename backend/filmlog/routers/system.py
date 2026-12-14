# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

import io
import os
import tempfile
import zipfile
from datetime import date, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from .. import __version__, importer, services, tiles, updatecheck
from ..auth import require_user
from ..config import get_settings
from ..db import get_db, get_engine
from ..models import Roll

router = APIRouter()
api = APIRouter(prefix="/api/v2", dependencies=[Depends(require_user)])

MAX_IMPORT_BYTES = 50 * 1024 * 1024


@router.get("/healthz")
def healthz(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"ok": True}


def _update_info() -> dict:
    release = updatecheck.available(__version__)
    checked = updatecheck.checked_at()
    return {
        "current": __version__,
        "auto_check": get_settings().update_check,
        "checked_at": datetime.fromtimestamp(checked).isoformat(timespec="seconds") if checked else None,
        "available": {"version": release.version, "url": release.url, "command": release.command}
        if release else None,
    }


@api.get("/system")
def system_info():
    return {"version": __version__, "map_tiles": get_settings().map_tiles, "update": _update_info()}


@api.post("/system/update-check")
def update_check_now():
    # Ausdrücklich angestoßen: läuft auch, wenn der automatische Check abgeschaltet ist.
    updatecheck.check_now(__version__)
    return _update_info()


@api.get("/tiles/{z}/{x}/{y}.png")
def tile(z: int, x: int, y: int):
    if not get_settings().map_tiles:
        raise HTTPException(404, "Kartenkacheln sind abgeschaltet (FILMLOG_MAP_TILES).")
    if not tiles.valid(z, x, y):
        raise HTTPException(404, "Diese Kachel gibt es nicht.")
    try:
        data = tiles.get_tile(get_settings().data_dir / "cache" / "tiles", z, x, y)
    except tiles.TileError as e:
        raise HTTPException(502, "Kartenkachel nicht erreichbar.") from e
    return Response(data, media_type="image/png", headers={"Cache-Control": "private, max-age=604800"})


@api.get("/export.json")
def export_json(db: Session = Depends(get_db)):
    import json

    data = services.catalog(db)
    rolls = []
    for r in db.scalars(select(Roll).order_by(Roll.number)):
        d = services.roll_dict(r)
        d["frames"] = [services.frame_dict(f, r) for f in r.frames]
        rolls.append(d)
    data["rolls"] = rolls
    data["exported_at"] = services.iso(services.now())
    body = json.dumps(data, ensure_ascii=False, indent=2)
    return Response(body.encode(), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="filmlog-{date.today()}.json"'})


@api.get("/backup.sqlite")
def backup():
    engine = get_engine()
    if engine.dialect.name != "sqlite":
        raise HTTPException(400, "Backup nur für SQLite verfügbar.")
    fd, path = tempfile.mkstemp(suffix=".sqlite", dir=get_settings().data_dir if get_settings().data_dir.exists()
                                else None)
    os.close(fd)
    os.unlink(path)
    with engine.connect() as conn:
        conn.exec_driver_sql("VACUUM INTO ?", (path,))
    return FileResponse(path, media_type="application/vnd.sqlite3", filename=f"filmlog-{date.today()}.sqlite",
                        background=BackgroundTask(os.unlink, path))


async def _read(upload: UploadFile | None, label: str) -> bytes | None:
    if upload is None:
        return None
    data = await upload.read(MAX_IMPORT_BYTES + 1)
    if len(data) > MAX_IMPORT_BYTES:
        raise HTTPException(413, f"{label} ist zu groß.")
    return data


@api.post("/import/v1")
async def import_v1(db_file: UploadFile = File(alias="db"), optionen: UploadFile | None = File(default=None),
                    dry_run: str = Form("true"), db: Session = Depends(get_db)):
    try:
        db_data = importer.load_yaml(await _read(db_file, "db.yaml"), "db.yaml")
        opt_data = importer.load_yaml(await _read(optionen, "optionen.yaml"), "optionen.yaml")
        report = importer.import_v1(db, db_data, opt_data, dry_run=dry_run.lower() in ("1", "true", "yes", "ja"))
    except importer.ImportError_ as e:
        db.rollback()
        raise HTTPException(422, str(e)) from e
    return report.as_dict()


WINDOWS_CLIENT_FILENAME = "filmlog-client-windows-x86_64.exe"


@router.get("/client/download/windows", dependencies=[Depends(require_user)])
def client_download_windows():
    exe = get_settings().client_path / "bin" / WINDOWS_CLIENT_FILENAME
    if not exe.is_file():
        raise HTTPException(404, "Windows-Client ist in dieser Installation nicht enthalten.")
    return FileResponse(exe, media_type="application/vnd.microsoft.portable-executable",
                        filename=WINDOWS_CLIENT_FILENAME)


@router.get("/client/download", dependencies=[Depends(require_user)])
def client_download():
    client_dir = get_settings().client_path
    if not client_dir.is_dir():
        raise HTTPException(404, "Client-Ordner nicht gefunden.")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in sorted(client_dir.iterdir()):
            if p.is_file() and not p.name.endswith(".config.json"):
                zf.write(p, arcname=p.name)
    return Response(buf.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": 'attachment; filename="filmlog-client.zip"'})
