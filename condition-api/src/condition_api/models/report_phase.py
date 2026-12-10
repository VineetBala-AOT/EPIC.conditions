"""Report Phase model class.

Lookup table and single source of truth for report submission phases.
report_submissions.phase references report_phases.name (ON UPDATE CASCADE).
"""
from sqlalchemy import Boolean, Column, Integer, String, text

from .base_model import BaseModel


class ReportPhase(BaseModel):
    """Definition of the Report Phase entity."""

    __tablename__ = 'report_phases'
    __table_args__ = {'schema': 'condition'}

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String, nullable=False, unique=True)
    # Chronological order: drives dropdown order, phase grouping and the
    # extraction prompt's "X days prior to <phase>" reasoning.
    sort_order = Column(Integer, nullable=False, unique=True)
    # Inactive phases are kept for existing submissions but are not published
    # and cannot be used for new submissions.
    is_active = Column(Boolean, nullable=False, server_default=text('true'))

    @classmethod
    def get_active(cls):
        """Return the active phases in chronological order."""
        return cls.query.filter(cls.is_active.is_(True)).order_by(cls.sort_order).all()

    @classmethod
    def get_active_names(cls):
        """Return the set of active phase names."""
        return {name for (name,) in cls.query.with_entities(cls.name).filter(cls.is_active.is_(True)).all()}
