"""add stem_interactions table for persistent STEM learning intelligence

Revision ID: e6f7a8b9c0d1
Revises: d4e5f6a7b8c9
Create Date: 2026-12-31
"""
from alembic import op
import sqlalchemy as sa


revision = "e6f7a8b9c0d1"
down_revision = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "stem_interactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topics.id", ondelete="SET NULL"), nullable=True),
        sa.Column("subject", sa.String(length=40), nullable=False),
        sa.Column("problem_type", sa.String(length=60), nullable=False),
        sa.Column("params", sa.JSON(), nullable=False),
        sa.Column("answer", sa.Text(), nullable=False),
        sa.Column("unit", sa.String(length=40), nullable=True),
        sa.Column("spoken_summary", sa.Text(), nullable=False),
        sa.Column("steps", sa.JSON(), nullable=False),
        sa.Column("step_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("event_type", sa.String(length=30), nullable=False, server_default="solution_requested"),
        sa.Column("student_attempt", sa.String(length=240), nullable=True),
        sa.Column("is_correct", sa.Boolean(), nullable=True),
        sa.Column("request_key", sa.String(length=64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "request_key", name="uq_stem_interaction_user_key"),
    )
    op.create_index("ix_stem_interactions_user_id", "stem_interactions", ["user_id"])
    op.create_index("ix_stem_interactions_topic_id", "stem_interactions", ["topic_id"])


def downgrade() -> None:
    op.drop_index("ix_stem_interactions_topic_id", table_name="stem_interactions")
    op.drop_index("ix_stem_interactions_user_id", table_name="stem_interactions")
    op.drop_table("stem_interactions")
