"""create agent_executions table for persistent multi-step tool orchestration

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
Create Date: 2027-01-01
"""
from alembic import op
import sqlalchemy as sa


revision = "c9d0e1f2a3b4"
down_revision = "b8c9d0e1f2a3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "agent_executions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("request_key", sa.String(length=64), nullable=False),
        sa.Column("original_request", sa.String(length=400), nullable=False, server_default=""),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("steps", sa.JSON(), nullable=False),
        sa.Column("current_index", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("lease_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "request_key", name="uq_agent_execution_user_key"),
    )
    op.create_index("ix_agent_executions_user_id", "agent_executions", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_agent_executions_user_id", table_name="agent_executions")
    op.drop_table("agent_executions")
