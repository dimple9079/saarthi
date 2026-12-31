"""add nullable request_key unique constraint to practice_answers for idempotent evaluation

Revision ID: f7a8b9c0d1e2
Revises: e6f7a8b9c0d1
Create Date: 2026-12-31
"""
from alembic import op
import sqlalchemy as sa


revision = "f7a8b9c0d1e2"
down_revision = "e6f7a8b9c0d1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("practice_answers", sa.Column("request_key", sa.String(length=64), nullable=True))
    op.create_unique_constraint(
        "uq_practice_answer_user_key",
        "practice_answers",
        ["user_id", "request_key"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_practice_answer_user_key", "practice_answers", type_="unique")
    op.drop_column("practice_answers", "request_key")
