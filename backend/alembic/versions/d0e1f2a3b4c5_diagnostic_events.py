"""create diagnostic_events table for persistent misconception lifecycle

Revision ID: d0e1f2a3b4c5
Revises: c9d0e1f2a3b4
Create Date: 2027-01-01
"""
from alembic import op
import sqlalchemy as sa


revision = "d0e1f2a3b4c5"
down_revision = "c9d0e1f2a3b4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "diagnostic_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topics.id", ondelete="CASCADE"), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("question_id", sa.Integer(), sa.ForeignKey("questions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("request_key", sa.String(length=64), nullable=False),
        sa.Column("event_kind", sa.String(length=24), nullable=False, server_default="attempt"),
        sa.Column("response", sa.String(length=400), nullable=False, server_default=""),
        sa.Column("is_correct", sa.Boolean(), nullable=True),
        sa.Column("previous_status", sa.String(length=24), nullable=False),
        sa.Column("new_status", sa.String(length=24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "request_key", name="uq_diagnostic_event_user_key"),
    )
    op.create_index("ix_diagnostic_events_user_id", "diagnostic_events", ["user_id"])
    op.create_index("ix_diagnostic_events_topic_id", "diagnostic_events", ["topic_id"])


def downgrade() -> None:
    op.drop_index("ix_diagnostic_events_topic_id", table_name="diagnostic_events")
    op.drop_index("ix_diagnostic_events_user_id", table_name="diagnostic_events")
    op.drop_table("diagnostic_events")
