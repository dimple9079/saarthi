"""add hint_events idempotency ledger and mock_exams table

Revision ID: d4e5f6a7b8c9
Revises: c2d4e6f8a0b2
Create Date: 2026-12-31
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d4e5f6a7b8c9"
down_revision: Union[str, Sequence[str], None] = "c2d4e6f8a0b2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "hint_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("topic_id", sa.Integer(), sa.ForeignKey("topics.id", ondelete="CASCADE"), nullable=False),
        sa.Column("request_key", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("user_id", "topic_id", "request_key", name="uq_hint_event_user_topic_key"),
    )
    op.create_index("ix_hint_events_user_id", "hint_events", ["user_id"])
    op.create_index("ix_hint_events_topic_id", "hint_events", ["topic_id"])

    op.create_table(
        "mock_exams",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("subject_slug", sa.String(length=40), nullable=True),
        sa.Column("class_level", sa.Integer(), nullable=True),
        sa.Column("chapter_ids", sa.JSON(), nullable=False),
        sa.Column("question_ids", sa.JSON(), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False, server_default="20"),
        sa.Column("total_marks", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="in_progress"),
        sa.Column("answers", sa.JSON(), nullable=False),
        sa.Column("score", sa.Integer(), nullable=True),
        sa.Column("passed", sa.Boolean(), nullable=True),
        sa.Column("results", sa.JSON(), nullable=True),
        sa.Column("submission_key", sa.String(length=64), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("user_id", "submission_key", name="uq_mock_exam_user_submission_key"),
    )
    op.create_index("ix_mock_exams_user_id", "mock_exams", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_mock_exams_user_id", table_name="mock_exams")
    op.drop_table("mock_exams")
    op.drop_index("ix_hint_events_topic_id", table_name="hint_events")
    op.drop_index("ix_hint_events_user_id", table_name="hint_events")
    op.drop_table("hint_events")
