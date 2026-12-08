"""product barcode

Revision ID: a3c51e7d9b20
Revises: 19f998db446f
Create Date: 2026-11-27 10:12:41.318204

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a3c51e7d9b20"
down_revision: str | Sequence[str] | None = "19f998db446f"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column("products", sa.Column("barcode", sa.Text(), nullable=True))
    # Уникальность только среди заданных значений: NULL в PostgreSQL друг другу не равны
    op.create_unique_constraint(op.f("uq_products_barcode"), "products", ["barcode"])
    op.create_check_constraint(
        op.f("ck_products_barcode"),
        "products",
        "barcode IS NULL OR length(barcode) BETWEEN 1 AND 64",
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint(op.f("ck_products_barcode"), "products", type_="check")
    op.drop_constraint(op.f("uq_products_barcode"), "products", type_="unique")
    op.drop_column("products", "barcode")
