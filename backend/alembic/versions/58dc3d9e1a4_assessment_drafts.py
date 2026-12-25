"""assessment drafts

Revision ID: 58dc3d9e1a4
Revises: fa6fa6ee8167
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "58dc3d9e1a4"
down_revision: Union[str, Sequence[str], None] = "fa6fa6ee8167"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "assessment_drafts",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("topic_id", sa.Integer(), nullable=False),
        sa.Column("answers", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["topic_id"], ["topics.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "topic_id"),
    )
    op.create_index(op.f("ix_assessment_drafts_topic_id"), "assessment_drafts", ["topic_id"], unique=False)
    op.create_index(op.f("ix_assessment_drafts_user_id"), "assessment_drafts", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_assessment_drafts_user_id"), table_name="assessment_drafts")
    op.drop_index(op.f("ix_assessment_drafts_topic_id"), table_name="assessment_drafts")
    op.drop_table("assessment_drafts")
