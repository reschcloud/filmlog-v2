# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

"""users ohne username (ADR-0036)

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-11 12:00:00
"""
import sqlalchemy as sa
from alembic import op

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # SQLite kann eine UNIQUE-Spalte nicht direkt löschen; batch baut die Tabelle neu auf.
    # Die Fremdschlüssel sind dabei abgeschaltet (migrations/env.py), sonst würde das DROP TABLE
    # per ON DELETE CASCADE alle Sitzungen und API-Tokens mitlöschen.
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_column('username')


def downgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('username', sa.String(length=100), nullable=False, server_default='admin'))
