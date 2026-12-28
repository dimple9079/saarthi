"""add assessment submission idempotency key

Revision ID: b1784a2d6c9e
Revises: e2b9f4d11c36
Create Date: 2026-12-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b1784a2d6c9e"
down_revision: Union[str, Sequence[str], None] = "e2b9f4d11c36"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("assessment_attempts", sa.Column("submission_key", sa.String(length=36), nullable=True))
    op.create_unique_constraint(
        "uq_assessment_attempt_user_topic_submission_key",
        "assessment_attempts",
        ["user_id", "topic_id", "submission_key"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_assessment_attempt_user_topic_submission_key",
        "assessment_attempts",
        type_="unique",
    )
    op.drop_column("assessment_attempts", "submission_key")
