"""support reviewed short-answer questions

Revision ID: d9d12c4e6a8b
Revises: c83f2b41d7a9
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d9d12c4e6a8b"
down_revision: Union[str, Sequence[str], None] = "c83f2b41d7a9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("ALTER TYPE question_type ADD VALUE IF NOT EXISTS 'short_answer'")
    op.add_column("questions", sa.Column("accepted_answers", sa.JSON(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    has_short_answers = bind.execute(
        sa.text("SELECT 1 FROM questions WHERE qtype = 'short_answer' LIMIT 1")
    ).first()
    if has_short_answers:
        raise RuntimeError("Cannot downgrade while short-answer questions exist; their rubric data must be retained.")
    op.drop_column("questions", "accepted_answers")
