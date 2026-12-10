"""add report_phases lookup table and enforce report_submissions.phase against it

report_submissions.phase stays a text column, so existing API responses and
consumers are unchanged. A foreign key to report_phases.name now:
  - rejects unknown phases at the database level, and
  - cascades a rename (ON UPDATE CASCADE) to every submission using it.

Any phase already stored that is not one of the seeded phases is kept, added
as an inactive phase (is_active = false), so existing data is never changed or
lost and the foreign key can be created. Inactive phases are hidden from the
published list and rejected for new submissions; tidy them up afterwards.

Revision ID: c6d7e8f9a0b1
Revises: b5c6d7e8f9a0
Create Date: 2026-12-09

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c6d7e8f9a0b1'
down_revision = 'b5c6d7e8f9a0'
branch_labels = None
depends_on = None

# Chronological order. sort_order drives dropdown order, phase grouping and the
# extraction prompt's "X days prior to <phase>" reasoning.
REPORT_PHASES = [
    'Any Phase as Required',
    'Post-Issuance',
    'Pre-Construction',
    'Construction',
    'Operations',
    'Closure',
    'Post-Closure',
]

# Unrecognised legacy phases are placed after the real ones.
LEGACY_SORT_ORDER_START = 1000

FK_NAME = 'fk_report_submissions_phase_report_phases'


def upgrade():
    report_phases = op.create_table(
        'report_phases',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('sort_order', sa.Integer(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.text('true')),
        sa.Column('created_date', sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.Column('updated_date', sa.DateTime(), nullable=True),
        sa.Column('created_by', sa.String(length=50), nullable=True),
        sa.Column('updated_by', sa.String(length=50), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('name', name='uq_report_phases_name'),
        sa.UniqueConstraint('sort_order', name='uq_report_phases_sort_order'),
        schema='condition'
    )

    op.bulk_insert(
        report_phases,
        [
            {'name': name, 'sort_order': index, 'is_active': True}
            for index, name in enumerate(REPORT_PHASES, start=1)
        ],
    )

    # Keep any phase already stored that isn't one of the seeded phases, as an
    # inactive phase, so the foreign key below can be added without touching data.
    conn = op.get_bind()
    legacy_phases = [
        row[0] for row in conn.execute(sa.text(
            "SELECT DISTINCT phase FROM condition.report_submissions "
            "WHERE phase IS NOT NULL "
            "AND phase NOT IN (SELECT name FROM condition.report_phases) "
            "ORDER BY phase"
        ))
    ]
    if legacy_phases:
        print(f"report_phases: keeping {len(legacy_phases)} unrecognised phase(s) as inactive: {legacy_phases}")
        op.bulk_insert(
            report_phases,
            [
                {'name': name, 'sort_order': LEGACY_SORT_ORDER_START + index, 'is_active': False}
                for index, name in enumerate(legacy_phases)
            ],
        )

    op.create_foreign_key(
        FK_NAME,
        'report_submissions', 'report_phases',
        ['phase'], ['name'],
        source_schema='condition', referent_schema='condition',
        onupdate='CASCADE',
    )


def downgrade():
    op.drop_constraint(FK_NAME, 'report_submissions', schema='condition', type_='foreignkey')
    op.drop_table('report_phases', schema='condition')
