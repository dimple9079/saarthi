"""persist each student's last lesson section

Revision ID: c83f2b41d7a9
Revises: b1784a2d6c9e
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c83f2b41d7a9"
down_revision: Union[str, Sequence[str], None] = "b1784a2d6c9e"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "topic_progress",
        sa.Column("lesson_section", sa.Integer(), server_default=sa.text("-1"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("topic_progress", "lesson_section")
