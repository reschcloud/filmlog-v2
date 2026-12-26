# SPDX-FileCopyrightText: 2026 Michael Resch
# SPDX-License-Identifier: EUPL-1.2

"""users wieder ohne username (ADR-0051)

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-26 12:00:00
"""
import sqlalchemy as sa
from alembic import op

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # batch baut die Tabelle neu auf; Fremdschlüssel sind dabei abgeschaltet (migrations/env.py, siehe 0002).
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_constraint('uq_users_username', type_='unique')
        batch_op.drop_column('username')


def downgrade() -> None:
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('username', sa.String(length=100), nullable=False, server_default='admin'))
        batch_op.create_unique_constraint('uq_users_username', ['username'])
