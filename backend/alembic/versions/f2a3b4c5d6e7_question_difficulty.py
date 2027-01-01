"""add nullable difficulty column to questions table

Revision ID: f2a3b4c5d6e7
Revises: e1f2a3b4c5d6
Create Date: 2027-01-01
"""
from alembic import op
import sqlalchemy as sa


revision = "f2a3b4c5d6e7"
down_revision = "e1f2a3b4c5d6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("questions", sa.Column("difficulty", sa.String(length=16), nullable=True))


def downgrade() -> None:
    op.drop_column("questions", "difficulty")
