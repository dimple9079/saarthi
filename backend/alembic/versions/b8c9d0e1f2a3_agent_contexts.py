"""create agent_contexts table for student-isolated persistent conversational context

Revision ID: b8c9d0e1f2a3
Revises: f7a8b9c0d1e2
Create Date: 2027-01-01
"""
from alembic import op
import sqlalchemy as sa


revision = "b8c9d0e1f2a3"
down_revision = "f7a8b9c0d1e2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "agent_contexts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("subject", sa.String(length=40), nullable=True),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topics.id", ondelete="SET NULL"), nullable=True),
        sa.Column("activity", sa.String(length=40), nullable=False, server_default="idle"),
        sa.Column("last_action", sa.String(length=60), nullable=True),
        sa.Column("last_result_summary", sa.String(length=240), nullable=True),
        sa.Column("last_correction", sa.String(length=240), nullable=True),
        sa.Column("pending_plan", sa.JSON(), nullable=False),
        sa.Column("plan_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", name="uq_agent_context_user"),
    )
    op.create_index("ix_agent_contexts_user_id", "agent_contexts", ["user_id"])
    op.create_index("ix_agent_contexts_topic_id", "agent_contexts", ["topic_id"])


def downgrade() -> None:
    op.drop_index("ix_agent_contexts_topic_id", table_name="agent_contexts")
    op.drop_index("ix_agent_contexts_user_id", table_name="agent_contexts")
    op.drop_table("agent_contexts")
