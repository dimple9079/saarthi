"""add optimistic concurrency version to assessment drafts

Revision ID: e2b9f4d11c36
Revises: 58dc3d9e1a4
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "e2b9f4d11c36"
down_revision: Union[str, Sequence[str], None] = "58dc3d9e1a4"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "assessment_drafts",
        sa.Column("version", sa.Integer(), server_default=sa.text("1"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("assessment_drafts", "version")
