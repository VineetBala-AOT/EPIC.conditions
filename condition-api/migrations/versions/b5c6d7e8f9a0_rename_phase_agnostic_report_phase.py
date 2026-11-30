"""rename 'Phase-Agnostic (submittable at any point)' report submission phase to 'Any Phase as Required'

Revision ID: b5c6d7e8f9a0
Revises: a4b5c6d7e8f9
Create Date: 2026-11-29

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'b5c6d7e8f9a0'
down_revision = 'a4b5c6d7e8f9'
branch_labels = None
depends_on = None

OLD_PHASE = 'Phase-Agnostic (submittable at any point)'
NEW_PHASE = 'Any Phase as Required'


def _rename_phase(old, new):
    op.get_bind().execute(
        sa.text(
            "UPDATE condition.report_submissions SET phase = :new WHERE phase = :old"
        ),
        {"old": old, "new": new},
    )


def upgrade():
    _rename_phase(OLD_PHASE, NEW_PHASE)


def downgrade():
    _rename_phase(NEW_PHASE, OLD_PHASE)
