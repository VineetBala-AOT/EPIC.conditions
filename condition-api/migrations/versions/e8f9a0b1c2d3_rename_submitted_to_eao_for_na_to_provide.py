"""rename the 'N/A' value of 'Submitted to EAO for' to 'Provide'

Updates every condition attribute (independent, management plan and IEM terms)
whose key is 'Submitted to EAO for' and whose value is 'N/A'. Values of other
attributes are not touched.

Revision ID: e8f9a0b1c2d3
Revises: d7e8f9a0b1c2
Create Date: 2026-12-10

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'e8f9a0b1c2d3'
down_revision = 'd7e8f9a0b1c2'
branch_labels = None
depends_on = None

ATTRIBUTE_KEY = 'Submitted to EAO for'
OLD_VALUE = 'N/A'
NEW_VALUE = 'Provide'


def _rename_value(from_value, to_value):
    conn = op.get_bind()
    result = conn.execute(
        sa.text(
            """
            UPDATE condition.condition_attributes AS ca
            SET attribute_value = :to_value
            FROM condition.attribute_keys AS ak
            WHERE ca.attribute_key_id = ak.id
              AND ak.key_name = :key_name
              AND ca.attribute_value = :from_value
            """
        ),
        {"key_name": ATTRIBUTE_KEY, "from_value": from_value, "to_value": to_value},
    )
    print(f"'{ATTRIBUTE_KEY}': changed {result.rowcount} value(s) from '{from_value}' to '{to_value}'")


def upgrade():
    _rename_value(OLD_VALUE, NEW_VALUE)


def downgrade():
    _rename_value(NEW_VALUE, OLD_VALUE)
