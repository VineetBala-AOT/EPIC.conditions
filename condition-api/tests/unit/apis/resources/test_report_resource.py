"""Test Report.

Tests for the report phases endpoint and the report_phases lookup table.
"""
from http import HTTPStatus

from condition_api.models.db import db
from condition_api.models.report import Report
from condition_api.models.report_phase import ReportPhase
from condition_api.models.report_submission import ReportSubmission
from tests.utilities.factory_scenarios import TestJwtClaims
from tests.utilities.factory_utils import (
    factory_auth_header, factory_condition_model, factory_document_model, factory_project_model,
    get_seeded_document_type
)

PHASES_URL = "/api/reports/phases"

# Seeded by migrations c6d7e8f9a0b1 and d7e8f9a0b1c2, in chronological order.
SEEDED_PHASES = [
    "Any Phase as Required",
    "Post-Issuance",
    "Pre-Construction",
    "Construction",
    "Commissioning",
    "Operations",
    "Care and Maintenance",
    "Decommissioning",
    "Closure",
    "Post-Closure",
]


def _staff_headers(jwt):
    return factory_auth_header(jwt=jwt, claims=TestJwtClaims.staff_admin_role)


def _make_condition():
    project = factory_project_model()
    doc_type = get_seeded_document_type("Certificate")
    document = factory_document_model(project_id=project.project_id, document_type_id=doc_type.id)
    return factory_condition_model(document_id=document.document_id, project_id=project.project_id)


def _make_submission(condition, phase):
    report = Report(condition_id=condition.id, report_type="Compliance Notification")
    db.session.add(report)
    db.session.flush()
    submission = ReportSubmission(report_id=report.id, phase=phase, frequency="Annually")
    db.session.add(submission)
    db.session.flush()
    return submission


# --- GET /api/reports/phases -------------------------------------------------

def test_get_report_phases_requires_auth(client):
    """Test the phases endpoint rejects a request without a token."""
    response = client.get(PHASES_URL)
    assert response.status_code == HTTPStatus.UNAUTHORIZED


def test_get_report_phases_rejects_invalid_token(client):
    """Test the phases endpoint rejects a token it cannot verify."""
    response = client.get(PHASES_URL, headers={"Authorization": "Bearer not-a-real-token"})
    assert response.status_code == HTTPStatus.UNAUTHORIZED


def test_get_report_phases_success(client, jwt):
    """Test the phases endpoint returns the seeded phases, in chronological order."""
    response = client.get(PHASES_URL, headers=_staff_headers(jwt))

    assert response.status_code == HTTPStatus.OK
    assert response.get_json() == {"phases": SEEDED_PHASES}
    # Token-gated data: the app-wide security headers forbid storing it.
    assert "no-store" in response.headers["Cache-Control"]


def test_get_report_phases_allows_token_without_staff_roles(client, jwt):
    """Test an external application's token (no condition staff roles) is accepted."""
    claims = dict(TestJwtClaims.staff_admin_role.value)
    claims["realm_access"] = {"roles": []}
    claims["resource_access"] = {}
    headers = factory_auth_header(jwt=jwt, claims=claims)

    response = client.get(PHASES_URL, headers=headers)

    assert response.status_code == HTTPStatus.OK
    assert len(response.get_json()["phases"]) == len(SEEDED_PHASES)


def test_get_report_phases_hides_inactive(client, jwt, session):
    """Test inactive (legacy) phases are not published."""
    session.add(ReportPhase(name="Legacy Phase", sort_order=1001, is_active=False))
    session.flush()

    response = client.get(PHASES_URL, headers=_staff_headers(jwt))

    assert response.get_json()["phases"] == SEEDED_PHASES


# --- Auth errors as deployed (no exception propagation) -----------------------

def test_missing_token_returns_401_with_message_when_deployed(app, client, monkeypatch):
    """Test a missing token returns 401 with a clear message, not 500, outside test mode.

    In deployed environments Flask does not propagate exceptions, so Flask-RESTX
    handles AuthError itself. This reproduces that setting.
    """
    monkeypatch.setitem(app.config, "PROPAGATE_EXCEPTIONS", False)

    response = client.get(PHASES_URL)

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    body = response.get_json()
    assert body["code"] == "authorization_header_missing"
    assert body["message"]
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_invalid_token_returns_401_with_message_when_deployed(app, client, monkeypatch):
    """Test an unverifiable token returns 401 with a message outside test mode."""
    monkeypatch.setitem(app.config, "PROPAGATE_EXCEPTIONS", False)

    response = client.get(PHASES_URL, headers={"Authorization": "Bearer not-a-real-token"})

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.get_json()["message"]


def test_missing_role_returns_401_with_message_when_deployed(app, client, jwt, monkeypatch):
    """Test a valid token without a condition role gets a clear error on a staff endpoint."""
    monkeypatch.setitem(app.config, "PROPAGATE_EXCEPTIONS", False)

    response = client.get("/api/reports/condition/1", headers=_external_headers(jwt))

    assert response.status_code == HTTPStatus.UNAUTHORIZED
    assert response.get_json()["code"] == "missing_a_valid_role"


# --- GET /api/reports/project/{id} -------------------------------------------

def _external_headers(jwt, **overrides):
    """Token like an external service account's: valid audience, no condition roles."""
    claims = dict(TestJwtClaims.staff_admin_role.value)
    claims["realm_access"] = {"roles": []}
    claims["resource_access"] = {}
    claims.update(overrides)
    return factory_auth_header(jwt=jwt, claims=claims)


def test_get_project_reports_requires_auth(client, session):
    """Test the approved-reports endpoint rejects a request without a token."""
    condition = _make_condition()
    session.flush()

    response = client.get(f"/api/reports/project/{condition.project_id}")

    assert response.status_code == HTTPStatus.UNAUTHORIZED


def test_get_project_reports_rejects_invalid_token(client, session):
    """Test the approved-reports endpoint rejects a token it cannot verify."""
    condition = _make_condition()
    session.flush()

    response = client.get(
        f"/api/reports/project/{condition.project_id}",
        headers={"Authorization": "Bearer not-a-real-token"},
    )

    assert response.status_code == HTTPStatus.UNAUTHORIZED


def test_get_project_reports_rejects_wrong_audience(client, jwt, session):
    """Test a validly signed token issued for another application is rejected."""
    condition = _make_condition()
    session.flush()

    response = client.get(
        f"/api/reports/project/{condition.project_id}",
        headers=_external_headers(jwt, aud="some-other-application"),
    )

    assert response.status_code == HTTPStatus.UNAUTHORIZED


def test_get_project_reports_with_audience_token_returns_approved_only(client, jwt, session):
    """Test a token with the right audience and no roles gets approved submissions only."""
    condition = _make_condition()
    approved = _make_submission(condition, "Construction")
    approved.is_approved = True
    unapproved = ReportSubmission(report_id=approved.report_id, phase="Operations", is_approved=False)
    session.add(unapproved)
    session.flush()

    response = client.get(f"/api/reports/project/{condition.project_id}", headers=_external_headers(jwt))

    assert response.status_code == HTTPStatus.OK
    reports = response.get_json()["reports"]
    assert len(reports) == 1
    assert [s["phase"] for s in reports[0]["submissions"]] == ["Construction"]


# --- Phase validation on write ------------------------------------------------

def test_create_report_rejects_unknown_phase(client, jwt, session):
    """Test creating a report with an unknown phase returns 400, not a database error."""
    condition = _make_condition()
    session.flush()

    payload = {
        "report_type": "Compliance Notification",
        "submissions": [{"phases": ["Construction", "Not A Phase"], "frequency": "Annually"}],
    }
    response = client.post(f"/api/reports/condition/{condition.id}", json=payload, headers=_staff_headers(jwt))

    assert response.status_code == HTTPStatus.BAD_REQUEST
    assert "Not A Phase" in response.get_json()["message"]
    assert Report.query.filter_by(condition_id=condition.id).count() == 0


def test_create_report_accepts_known_phases(client, jwt, session):
    """Test creating a report with valid phases succeeds."""
    condition = _make_condition()
    session.flush()

    payload = {
        "report_type": "Compliance Notification",
        "submissions": [{"phases": ["Construction", "Operations"], "frequency": "Annually"}],
    }
    response = client.post(f"/api/reports/condition/{condition.id}", json=payload, headers=_staff_headers(jwt))

    assert response.status_code == HTTPStatus.CREATED
    assert sorted(s["phase"] for s in response.get_json()["submissions"]) == ["Construction", "Operations"]


def test_add_submission_rejects_unknown_phase(client, jwt, session):
    """Test adding a submission with an unknown phase returns 400."""
    condition = _make_condition()
    submission = _make_submission(condition, "Construction")

    response = client.post(
        f"/api/reports/{submission.report_id}/submissions",
        json={"phases": ["Not A Phase"]},
        headers=_staff_headers(jwt),
    )

    assert response.status_code == HTTPStatus.BAD_REQUEST


def test_update_submission_keeps_legacy_phase(client, jwt, session):
    """Test a submission on an inactive legacy phase can still be edited, but not moved to one."""
    session.add(ReportPhase(name="Legacy Phase", sort_order=1001, is_active=False))
    session.flush()
    condition = _make_condition()
    submission = _make_submission(condition, "Legacy Phase")
    other = _make_submission(condition, "Construction")
    url = f"/api/reports/submissions/{submission.id}"

    # Editing another field while sending the unchanged legacy phase is allowed.
    response = client.patch(url, json={"phase": "Legacy Phase", "frequency": "Quarterly"},
                            headers=_staff_headers(jwt))
    assert response.status_code == HTTPStatus.OK
    assert response.get_json()["frequency"] == "Quarterly"

    # Moving a submission onto an inactive phase is not.
    response = client.patch(f"/api/reports/submissions/{other.id}", json={"phase": "Legacy Phase"},
                            headers=_staff_headers(jwt))
    assert response.status_code == HTTPStatus.BAD_REQUEST

    # Moving it to an active phase is.
    response = client.patch(url, json={"phase": "Operations"}, headers=_staff_headers(jwt))
    assert response.status_code == HTTPStatus.OK
    assert response.get_json()["phase"] == "Operations"


# --- Foreign key ----------------------------------------------------------------

def test_renaming_phase_cascades_to_submissions(session):
    """Test renaming a phase in report_phases updates the submissions that use it."""
    condition = _make_condition()
    submission = _make_submission(condition, "Closure")

    phase = ReportPhase.query.filter_by(name="Closure").one()
    phase.name = "Closure (Renamed)"
    session.flush()
    session.expire(submission)

    assert submission.phase == "Closure (Renamed)"
