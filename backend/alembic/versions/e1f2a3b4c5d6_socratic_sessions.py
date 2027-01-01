"""create socratic_sessions table for persistent Socratic session continuity

Revision ID: e1f2a3b4c5d6
Revises: d0e1f2a3b4c5
Create Date: 2027-01-01
"""
from alembic import op
import sqlalchemy as sa


revision = "e1f2a3b4c5d6"
down_revision = "d0e1f2a3b4c5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "socratic_sessions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topics.id", ondelete="CASCADE"), nullable=False),
        sa.Column("session_id", sa.String(length=64), nullable=False),
        sa.Column("question_id", sa.Integer(), sa.ForeignKey("questions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="active"),
        sa.Column("stage", sa.String(length=32), nullable=False, server_default="assessing"),
        sa.Column("hint_level", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("delivered_hints", sa.JSON(), nullable=False),
        sa.Column("answer_draft", sa.String(length=400), nullable=False, server_default=""),
        sa.Column("diagnostic_category", sa.String(length=40), nullable=True),
        sa.Column("seen_question_ids", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "topic_id", name="uq_socratic_session_user_topic"),
    )
    op.create_index("ix_socratic_sessions_user_id", "socratic_sessions", ["user_id"])
    op.create_index("ix_socratic_sessions_topic_id", "socratic_sessions", ["topic_id"])


def downgrade() -> None:
    op.drop_index("ix_socratic_sessions_topic_id", table_name="socratic_sessions")
    op.drop_index("ix_socratic_sessions_user_id", table_name="socratic_sessions")
    op.drop_table("socratic_sessions")
