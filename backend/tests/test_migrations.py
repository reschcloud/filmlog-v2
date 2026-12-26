# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

import sqlite3

from filmlog.config import get_settings
from filmlog.migrate import upgrade


def test_0002_drops_username_and_keeps_tokens(app):
    # `app` setzt nur ENV und Datenverzeichnis; der Lifespan (Migrationen) läuft hier nicht.
    upgrade("0001")
    db_file = get_settings().data_dir / "filmlog.db"
    con = sqlite3.connect(db_file)
    con.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'max', 'h', '2026-01-01')")
    con.execute("INSERT INTO api_tokens (name, token_hash, user_id, created_at) VALUES ('exif', 't', 1, '2026-01-01')")
    con.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) "
                "VALUES ('s', 1, '2026-01-01', '2099-01-01', '')")
    con.commit()
    con.close()

    upgrade("0002")

    con = sqlite3.connect(db_file)
    cols = [r[1] for r in con.execute("PRAGMA table_info(users)")]
    assert "username" not in cols
    assert con.execute("SELECT id, password_hash FROM users").fetchall() == [(1, "h")]
    assert con.execute("SELECT count(*) FROM api_tokens").fetchone() == (1,)
    assert con.execute("SELECT count(*) FROM sessions").fetchone() == (1,)
    con.close()


def test_0004_drops_username_and_keeps_tokens(app):
    upgrade("0003")
    db_file = get_settings().data_dir / "filmlog.db"
    con = sqlite3.connect(db_file)
    con.execute("INSERT INTO users (id, username, password_hash, created_at) VALUES (1, 'max', 'h', '2026-01-01')")
    con.execute("INSERT INTO api_tokens (name, token_hash, user_id, created_at) VALUES ('exif', 't', 1, '2026-01-01')")
    con.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) "
                "VALUES ('s', 1, '2026-01-01', '2099-01-01', '')")
    con.commit()
    con.close()

    upgrade("head")

    con = sqlite3.connect(db_file)
    assert "username" not in [r[1] for r in con.execute("PRAGMA table_info(users)")]
    assert con.execute("SELECT id, password_hash FROM users").fetchall() == [(1, "h")]
    assert con.execute("SELECT count(*) FROM api_tokens").fetchone() == (1,)
    assert con.execute("SELECT count(*) FROM sessions").fetchone() == (1,)
    con.close()


def test_0003_readds_username_and_keeps_tokens(app):
    upgrade("0002")
    db_file = get_settings().data_dir / "filmlog.db"
    con = sqlite3.connect(db_file)
    con.execute("INSERT INTO users (id, password_hash, created_at) VALUES (1, 'h', '2026-01-01')")
    con.execute("INSERT INTO api_tokens (name, token_hash, user_id, created_at) VALUES ('exif', 't', 1, '2026-01-01')")
    con.execute("INSERT INTO sessions (token_hash, user_id, created_at, expires_at, user_agent) "
                "VALUES ('s', 1, '2026-01-01', '2099-01-01', '')")
    con.commit()
    con.close()

    upgrade("0003")

    con = sqlite3.connect(db_file)
    assert con.execute("SELECT id, username, password_hash FROM users").fetchall() == [(1, "admin", "h")]
    assert con.execute("SELECT count(*) FROM api_tokens").fetchone() == (1,)
    assert con.execute("SELECT count(*) FROM sessions").fetchone() == (1,)
    con.close()
