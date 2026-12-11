# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2
"""Update check on the server (reschcloud project standard, section 4; ADR-0039).

Adapted from project-template/snippets/update-check/updatecheck.py:

- asks https://api.github.com/repos/reschcloud/filmlog-v2/releases/latest at most once every 24 hours
- sends nothing except standard headers and "User-Agent: filmlog-v2/<version>"
- silent when offline; keeps the last result
- automatic checks off with FILMLOG_UPDATE_CHECK=false; "check now" in the UI still works
- development builds (version not X.Y.Z) never check
"""

from __future__ import annotations

import json
import logging
import re
import threading
import time
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass

REPOSITORY = "reschcloud/filmlog-v2"
UPDATE_COMMAND = "./setup.sh update"
INTERVAL_S = 24 * 60 * 60
TIMEOUT_S = 5

log = logging.getLogger("filmlog")
_VERSION = re.compile(r"v?(\d+)\.(\d+)\.(\d+)")


@dataclass(frozen=True)
class Release:
    version: str        # "2.12.0"
    url: str            # release page with the notes
    command: str = UPDATE_COMMAND


_lock = threading.Lock()
_latest: Release | None = None
_checked_at: float = 0.0
_started = False


def parse(version: str) -> tuple[int, int, int] | None:
    m = _VERSION.fullmatch(version.strip())
    return (int(m[1]), int(m[2]), int(m[3])) if m else None


def checked_at() -> float | None:
    with _lock:
        return _checked_at or None


def check_now(current: str) -> Release | None:
    """Ask GitHub now. Returns the newer release or None; raises nothing."""
    global _latest, _checked_at
    if parse(current) is None:
        return None
    request = urllib.request.Request(
        f"https://api.github.com/repos/{REPOSITORY}/releases/latest",
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": f"{REPOSITORY.split('/')[1]}/{current}",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            payload = json.load(response)
    except Exception as exc:  # offline, rate limit, bad JSON: stay silent
        log.debug("update check failed: %s", exc)
        return available(current)
    tag = payload.get("tag_name") if isinstance(payload, dict) else None
    latest = parse(tag) if isinstance(tag, str) else None
    url = payload.get("html_url") if isinstance(payload, dict) else None
    if not isinstance(url, str) or not url.startswith("https://github.com/"):
        url = f"https://github.com/{REPOSITORY}/releases"
    with _lock:
        _checked_at = time.time()
        if latest is not None:
            _latest = Release(".".join(map(str, latest)), url)
    return available(current)


def available(current: str) -> Release | None:
    """The newer release found by the last check, if any (no network access)."""
    with _lock:
        release = _latest
    mine = parse(current)
    if release is None or mine is None:
        return None
    theirs = parse(release.version)
    return release if theirs is not None and theirs > mine else None


def start(current: str, enabled: Callable[[], bool]) -> threading.Thread | None:
    """Check in a daemon thread now and then every 24 hours while ``enabled()``. Starts only once."""
    global _started
    if parse(current) is None or _started:
        return None
    _started = True

    def loop() -> None:
        while True:
            if enabled() and time.time() - (checked_at() or 0.0) >= INTERVAL_S:
                check_now(current)
            time.sleep(60 * 60)

    thread = threading.Thread(target=loop, name="update-check", daemon=True)
    thread.start()
    return thread


def _reset_for_tests() -> None:
    global _latest, _checked_at, _started
    with _lock:
        _latest, _checked_at, _started = None, 0.0, False
