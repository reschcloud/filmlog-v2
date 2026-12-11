# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2
"""Map tiles through the server (reschcloud project standard, section 11; ADR-0041).

The browser loads nothing from third parties, so the stats map asks /api/v2/tiles/… and the
server fetches the OpenStreetMap tile once, caches it under <data>/cache/tiles and serves it
from there. The request carries only the tile coordinates and an identifying User-Agent, as
the OSM tile usage policy requires. Off with FILMLOG_MAP_TILES=false.
"""

from __future__ import annotations

import logging
import os
import tempfile
import time
import urllib.request
from pathlib import Path

from . import __version__

TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
USER_AGENT = f"filmlog-v2/{__version__} (+https://github.com/reschcloud/filmlog-v2)"
MAX_ZOOM = 19
MAX_AGE_S = 30 * 24 * 60 * 60   # OSM asks for at least 7 days of caching
TIMEOUT_S = 10
MAX_BYTES = 1024 * 1024

log = logging.getLogger("filmlog")


class TileError(Exception):
    pass


def valid(z: int, x: int, y: int) -> bool:
    return 0 <= z <= MAX_ZOOM and 0 <= x < 2**z and 0 <= y < 2**z


def _fetch(z: int, x: int, y: int) -> bytes:
    request = urllib.request.Request(TILE_URL.format(z=z, x=x, y=y), headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
        data = response.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES or not data.startswith(b"\x89PNG"):
        raise TileError("unexpected tile response")
    return data


def get_tile(cache_dir: Path, z: int, x: int, y: int) -> bytes:
    """Cached tile if fresh, otherwise fetch it; a stale tile is better than none when offline."""
    path = cache_dir / str(z) / str(x) / f"{y}.png"
    try:
        age = time.time() - path.stat().st_mtime
    except FileNotFoundError:
        age = None
    if age is not None and age < MAX_AGE_S:
        return path.read_bytes()
    try:
        data = _fetch(z, x, y)
    except Exception as exc:
        if age is not None:
            return path.read_bytes()
        log.debug("tile %s/%s/%s failed: %s", z, x, y, exc)
        raise TileError(str(exc)) from exc
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "wb") as fh:
        fh.write(data)
    os.replace(tmp, path)
    return data
