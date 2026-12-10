"""update report phases: add Commissioning, Care and Maintenance, Decommissioning; retire Post-Construction

- Moves every report submission on 'Post-Construction' to 'Operations', then
  removes the (inactive) 'Post-Construction' phase.
- Adds 'Commissioning', 'Care and Maintenance' and 'Decommissioning'.
- Re-numbers sort_order so the active phases are in this order:
    Any Phase as Required, Post-Issuance, Pre-Construction, Construction,
    Commissioning, Operations, Care and Maintenance, Decommissioning,
    Closure, Post-Closure

Other inactive (legacy) phases are left as they are.

Revision ID: d7e8f9a0b1c2
Revises: c6d7e8f9a0b1
Create Date: 2026-12-10

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'd7e8f9a0b1c2'
down_revision = 'c6d7e8f9a0b1'
branch_labels = None
depends_on = None

RETIRED_PHASE = 'Post-Construction'
RETIRED_PHASE_REPLACEMENT = 'Operations'

NEW_PHASES = ['Commissioning', 'Care and Maintenance', 'Decommissioning']

# Chronological order after this migration.
REPORT_PHASES = [
    'Any Phase as Required',
    'Post-Issuance',
    'Pre-Construction',
    'Construction',
    'Commissioning',
    'Operations',
    'Care and Maintenance',
    'Decommissioning',
    'Closure',
    'Post-Closure',
]

# Order before this migration (c6d7e8f9a0b1), restored on downgrade.
PREVIOUS_REPORT_PHASES = [
    'Any Phase as Required',
    'Post-Issuance',
    'Pre-Construction',
    'Construction',
    'Operations',
    'Closure',
    'Post-Closure',
]

# Inactive legacy phases sit at 1000+, active ones below. sort_order is unique,
# so active phases are moved out of the way before being re-numbered.
LEGACY_SORT_ORDER_START = 1000
TEMP_SORT_ORDER_OFFSET = 500


def _move_active_out_of_the_way(conn):
    conn.execute(sa.text(
        "UPDATE condition.report_phases SET sort_order = sort_order + :offset "
        "WHERE sort_order < :legacy_start"
    ), {'offset': TEMP_SORT_ORDER_OFFSET, 'legacy_start': LEGACY_SORT_ORDER_START})


def _set_active_order(conn, names):
    for index, name in enumerate(names, start=1):
        conn.execute(sa.text(
            "INSERT INTO condition.report_phases (name, sort_order, is_active, created_date) "
            "VALUES (:name, :sort_order, true, NOW()) "
            "ON CONFLICT (name) DO UPDATE "
            "SET sort_order = EXCLUDED.sort_order, is_active = true, updated_date = NOW()"
        ), {'name': name, 'sort_order': index})


def upgrade():
    conn = op.get_bind()

    moved = conn.execute(sa.text(
        "UPDATE condition.report_submissions SET phase = :replacement WHERE phase = :retired"
    ), {'replacement': RETIRED_PHASE_REPLACEMENT, 'retired': RETIRED_PHASE}).rowcount
    print(f"report_phases: moved {moved} submission(s) from '{RETIRED_PHASE}' to '{RETIRED_PHASE_REPLACEMENT}'")

    # No submission uses it any more, so the foreign key allows the delete.
    conn.execute(sa.text(
        "DELETE FROM condition.report_phases WHERE name = :retired"
    ), {'retired': RETIRED_PHASE})

    _move_active_out_of_the_way(conn)
    # Also re-activates a new phase if it already existed as an inactive legacy phase.
    _set_active_order(conn, REPORT_PHASES)


def downgrade():
    conn = op.get_bind()

    _move_active_out_of_the_way(conn)

    # Remove the new phases. One still used by a submission is kept, as an
    # inactive legacy phase, so no submission data is changed or lost.
    next_legacy = conn.execute(sa.text(
        "SELECT COALESCE(MAX(sort_order) + 1, :legacy_start) FROM condition.report_phases "
        "WHERE sort_order >= :legacy_start"
    ), {'legacy_start': LEGACY_SORT_ORDER_START}).scalar()
    for name in NEW_PHASES:
        in_use = conn.execute(sa.text(
            "SELECT 1 FROM condition.report_submissions WHERE phase = :name LIMIT 1"
        ), {'name': name}).first()
        if in_use:
            conn.execute(sa.text(
                "UPDATE condition.report_phases SET is_active = false, sort_order = :sort_order "
                "WHERE name = :name"
            ), {'name': name, 'sort_order': next_legacy})
            next_legacy += 1
        else:
            conn.execute(sa.text(
                "DELETE FROM condition.report_phases WHERE name = :name"
            ), {'name': name})

    _set_active_order(conn, PREVIOUS_REPORT_PHASES)
    # Submissions moved to 'Operations' are not moved back: which ones were
    # 'Post-Construction' is not recorded, and the phase is retired.
