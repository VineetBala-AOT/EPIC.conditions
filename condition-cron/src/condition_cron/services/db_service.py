"""DB service — read and update extraction_requests, fetch supporting metadata."""

import logging
import json
from datetime import date, datetime
from typing import Optional

import psycopg2
from psycopg2.extras import Json
from flask import current_app

logger = logging.getLogger(__name__)


def _get_connection():
    cfg = current_app.config
    conn = psycopg2.connect(
        host=cfg['DB_HOST'],
        port=cfg['DB_PORT'],
        dbname=cfg['DB_NAME'],
        user=cfg['DB_USER'],
        password=cfg['DB_PASSWORD'],
    )
    return conn, conn.cursor()


def _json_default(value):
    """Serialize DB-native values that can be carried into extracted_data metadata."""
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    raise TypeError(f'Object of type {value.__class__.__name__} is not JSON serializable')


REQUEST_SELECT = """
    SELECT
        er.id,
        er.project_id,
        er.document_id,
        er.document_type_id,
        er.document_label,
        er.s3_url,
        er.status,
        p.project_name,
        p.project_type,
        d.date_issued,
        d.act,
        d.document_file_name,
        dt.document_type
    FROM condition.extraction_requests er
    LEFT JOIN condition.projects p ON p.project_id = er.project_id
    LEFT JOIN condition.documents d ON d.document_id = er.document_id
    LEFT JOIN condition.document_types dt ON dt.id = er.document_type_id
"""


def _fetch_one_request(cur, where_clause: str, params: tuple) -> Optional[dict]:
    """Fetch one extraction request row and return it as a dict."""
    cur.execute(f"""
        {REQUEST_SELECT}
        WHERE {where_clause}
        ORDER BY er.created_date ASC
        LIMIT 1
    """, params)
    row = cur.fetchone()
    if not row:
        return None

    cols = [desc[0] for desc in cur.description]
    return dict(zip(cols, row))


def get_pending_requests() -> list[dict]:
    """Return at most one request that is eligible for the next cron run.

    Queue rules:
    - If a fresh processing request already exists, do not fetch another one.
    - If a processing request is stale, retry that request first.
    - Otherwise fetch the oldest pending request.
    """
    conn, cur = _get_connection()
    try:
        stale_after_minutes = current_app.config['EXTRACTION_PROCESSING_STALE_AFTER_MINUTES']

        cur.execute(
            """
            SELECT 1
            FROM condition.extraction_requests er
            WHERE er.status = 'processing'
              AND er.updated_date >= NOW() - (%s * INTERVAL '1 minute')
            LIMIT 1
            """,
            (stale_after_minutes,),
        )
        if cur.fetchone():
            return []

        stale_request = _fetch_one_request(
            cur,
            "er.status = 'processing' AND er.updated_date < NOW() - (%s * INTERVAL '1 minute')",
            (stale_after_minutes,),
        )
        if stale_request:
            return [stale_request]

        pending_request = _fetch_one_request(cur, "er.status = 'pending'", ())
        return [pending_request] if pending_request else []
    finally:
        cur.close()
        conn.close()


def get_request_status(request_id: int) -> Optional[str]:
    """Return the current status for an extraction request."""
    conn, cur = _get_connection()
    try:
        cur.execute(
            "SELECT status FROM condition.extraction_requests WHERE id = %s",
            (request_id,),
        )
        row = cur.fetchone()
        return row[0] if row else None
    finally:
        cur.close()
        conn.close()


def _update_extraction_request_state(
    request_id: int,
    status: str,
    error_message: str = None,
    extracted_data: dict = None,
) -> None:
    """Update request state, optional error text, and optional extracted JSON."""
    conn, cur = _get_connection()
    try:
        extracted_data_json = (
            Json(extracted_data, dumps=lambda value: json.dumps(value, default=_json_default))
            if extracted_data
            else None
        )
        cur.execute(
            """
            UPDATE condition.extraction_requests
            SET status = %s,
                error_message = %s,
                extracted_data = %s,
                updated_date = NOW()
            WHERE id = %s
            """,
            (status, error_message, extracted_data_json, request_id),
        )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()
        conn.close()


def mark_processing(request_id: int) -> None:
    """Mark an extraction request as actively processing."""
    _update_extraction_request_state(request_id, 'processing')


def mark_failed(request_id: int, error_message: str) -> None:
    """Mark an extraction request as failed with an error message."""
    _update_extraction_request_state(request_id, 'failed', error_message=error_message)


def mark_unsupported(request_id: int, reason: str, eligibility: dict) -> None:
    """Mark an extraction request as unsupported with classifier details."""
    extracted_data = {
        "conditions": [],
        "eligibility": eligibility or {},
    }
    _update_extraction_request_state(
        request_id,
        'unsupported',
        error_message=reason,
        extracted_data=extracted_data,
    )


def get_active_report_phases() -> list[str]:
    """Return the active report phase names, in chronological order.

    condition.report_phases (owned by condition-api) is the single source of
    report phases. The extracted phases must be one of these, or condition-api
    rejects them when the extraction is imported.
    """
    conn, cur = _get_connection()
    try:
        cur.execute(
            """
            SELECT name
            FROM condition.report_phases
            WHERE is_active = true
            ORDER BY sort_order
            """
        )
        phases = [row[0] for row in cur.fetchall()]
    finally:
        cur.close()
        conn.close()

    if not phases:
        raise RuntimeError("No active report phases found in condition.report_phases.")
    return phases


def save_extraction_result(request_id: int, extracted_data: dict) -> None:
    """Save parsed extraction JSON and mark the request completed."""
    _update_extraction_request_state(request_id, 'completed', extracted_data=extracted_data)
