# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2
import io
import json
import os
import time
import zipfile

import pytest

from filmlog import __version__, tiles, updatecheck

PNG = b"\x89PNG\r\n\x1a\n" + b"x" * 32


class _Resp(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def _fake_github(monkeypatch, tag, seen=None):
    def urlopen(request, timeout):
        if seen is not None:
            seen.append(request)
        body = {"tag_name": tag, "html_url": f"https://github.com/reschcloud/filmlog-v2/releases/tag/{tag}"}
        return _Resp(json.dumps(body).encode())
    monkeypatch.setattr(updatecheck.urllib.request, "urlopen", urlopen)


def test_system_info_without_check(client):
    r = client.get("/api/v2/system").json()
    assert r["version"] == __version__
    assert r["map_tiles"] is True
    assert r["update"]["auto_check"] is False
    assert r["update"]["available"] is None
    assert r["update"]["checked_at"] is None


def test_check_now_reports_newer_release(client, monkeypatch):
    seen = []
    _fake_github(monkeypatch, "v99.0.0", seen)
    r = client.post("/api/v2/system/update-check").json()
    assert r["available"] == {"version": "99.0.0", "command": "./setup.sh update",
                              "url": "https://github.com/reschcloud/filmlog-v2/releases/tag/v99.0.0"}
    assert r["checked_at"]
    # Nur der User-Agent identifiziert die App, keine Installations-ID.
    assert seen[0].get_header("User-agent") == f"filmlog-v2/{__version__}"
    assert client.get("/api/v2/system").json()["update"]["available"]["version"] == "99.0.0"


def test_check_now_ignores_older_release_and_errors(client, monkeypatch):
    _fake_github(monkeypatch, "v0.0.1")
    assert client.post("/api/v2/system/update-check").json()["available"] is None

    def offline(request, timeout):
        raise OSError("offline")
    monkeypatch.setattr(updatecheck.urllib.request, "urlopen", offline)
    assert client.post("/api/v2/system/update-check").status_code == 200


def test_development_versions_never_check(monkeypatch):
    _fake_github(monkeypatch, "v99.0.0")
    assert updatecheck.check_now("dev") is None
    assert updatecheck.start("dev", lambda: True) is None


def test_tile_is_fetched_once_and_cached(client, monkeypatch, tmp_path):
    calls = []

    def fetch(z, x, y):
        calls.append((z, x, y))
        return PNG
    monkeypatch.setattr(tiles, "_fetch", fetch)
    for _ in range(2):
        r = client.get("/api/v2/tiles/3/4/5.png")
        assert r.status_code == 200
        assert r.content == PNG
        assert r.headers["content-type"] == "image/png"
    assert calls == [(3, 4, 5)]
    assert (tmp_path / "cache" / "tiles" / "3" / "4" / "5.png").read_bytes() == PNG


def test_stale_tile_is_served_when_offline(client, monkeypatch, tmp_path):
    path = tmp_path / "cache" / "tiles" / "1" / "0" / "0.png"
    path.parent.mkdir(parents=True)
    path.write_bytes(PNG)
    old = time.time() - tiles.MAX_AGE_S - 10
    os.utime(path, (old, old))

    def offline(z, x, y):
        raise OSError("offline")
    monkeypatch.setattr(tiles, "_fetch", offline)
    assert client.get("/api/v2/tiles/1/0/0.png").content == PNG
    assert client.get("/api/v2/tiles/1/1/1.png").status_code == 502


@pytest.mark.parametrize("path", ["/api/v2/tiles/20/0/0.png", "/api/v2/tiles/2/4/0.png", "/api/v2/tiles/2/0/-1.png"])
def test_invalid_tiles(client, path):
    assert client.get(path).status_code in (404, 422)


def test_tiles_can_be_switched_off(client, monkeypatch):
    from filmlog.config import get_settings
    monkeypatch.setenv("FILMLOG_MAP_TILES", "false")
    get_settings.cache_clear()
    assert client.get("/api/v2/system").json()["map_tiles"] is False
    assert client.get("/api/v2/tiles/1/0/0.png").status_code == 404


def test_tiles_need_login(anon):
    assert anon.get("/api/v2/tiles/1/0/0.png").status_code == 401


def test_client_downloads(client, monkeypatch, tmp_path):
    from filmlog.config import get_settings
    client_dir = tmp_path / "client"
    bin_dir = client_dir / "bin"
    bin_dir.mkdir(parents=True)
    exe_bytes = b"MZ-filmlog-client"
    exe = bin_dir / "filmlog-client-windows-x86_64.exe"
    exe.write_bytes(exe_bytes)
    (client_dir / "filmlog_client.py").write_text("#!/usr/bin/env python3\n", encoding="utf-8")
    (client_dir / "filmlog-client.config.json").write_text("{}", encoding="utf-8")
    monkeypatch.setenv("FILMLOG_CLIENT_DIR", str(client_dir))
    get_settings.cache_clear()
    try:
        r = client.get("/client/download/windows")
        assert r.status_code == 200
        assert r.content == exe_bytes
        assert "filmlog-client-windows-x86_64.exe" in r.headers["content-disposition"]

        z = client.get("/client/download")
        assert z.status_code == 200
        assert "filmlog-client.zip" in z.headers["content-disposition"]
        with zipfile.ZipFile(io.BytesIO(z.content)) as zf:
            assert zf.namelist() == ["filmlog_client.py"]

        exe.unlink()
        get_settings.cache_clear()
        assert client.get("/client/download/windows").status_code == 404
    finally:
        get_settings.cache_clear()


def test_client_windows_needs_login(anon):
    assert anon.get("/client/download/windows").status_code == 401
