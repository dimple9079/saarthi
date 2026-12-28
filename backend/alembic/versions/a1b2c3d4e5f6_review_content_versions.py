"""link academic review records to the exact reviewed content version

Revision ID: a1b2c3d4e5f6
Revises: f4a9c2e8b103
Create Date: 2026-12-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "f4a9c2e8b103"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "content_reviews",
        sa.Column("content_id", sa.Integer(), sa.ForeignKey("topic_contents.id", ondelete="SET NULL"), nullable=True),
    )
    op.add_column("content_reviews", sa.Column("content_language", sa.String(length=8), nullable=True))
    op.add_column("content_reviews", sa.Column("content_version", sa.Integer(), nullable=True))
    op.add_column("content_reviews", sa.Column("question_version", sa.Integer(), nullable=True))
    op.create_index("ix_content_reviews_content_id", "content_reviews", ["content_id"])


def downgrade() -> None:
    op.drop_index("ix_content_reviews_content_id", table_name="content_reviews")
    op.drop_column("content_reviews", "question_version")
    op.drop_column("content_reviews", "content_version")
    op.drop_column("content_reviews", "content_language")
    op.drop_column("content_reviews", "content_id")
