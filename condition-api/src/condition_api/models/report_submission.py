"""Report Submission model class."""
from sqlalchemy import Boolean, Column, ForeignKey, Integer, String, Text, text
from sqlalchemy.orm import relationship

from .base_model import BaseModel


class ReportSubmission(BaseModel):
    """Definition of the Report Submission entity. One row = one phase."""

    __tablename__ = 'report_submissions'
    __table_args__ = {'schema': 'condition'}

    id = Column(Integer, primary_key=True, autoincrement=True)
    report_id = Column(Integer, ForeignKey('condition.reports.id', ondelete='CASCADE'), nullable=False)
    # Must be a report_phases.name; renames there cascade here.
    phase = Column(
        String,
        ForeignKey('condition.report_phases.name', onupdate='CASCADE'),
        nullable=False
    )
    frequency = Column(String, nullable=True)
    timing = Column(Text, nullable=True)
    condition_subsection = Column(Text, nullable=True)
    report_submission_type = Column(String, nullable=True)
    is_approved = Column(Boolean, nullable=True, server_default=text('false'))
    linked_management_plan_id = Column(
        Integer,
        ForeignKey('condition.management_plans.id', ondelete='SET NULL'),
        nullable=True
    )
    report_title = Column(Text, nullable=True)

    report = relationship('Report', back_populates='submissions')

    @classmethod
    def get_by_report_id(cls, report_id):
        """Get submissions by report ID."""
        return cls.query.filter_by(report_id=report_id).all()
