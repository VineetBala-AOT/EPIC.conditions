"""Tests for report extraction's use of the report_phases table."""

from condition_cron.extraction import reports


def _input_json():
    return {
        "conditions": [
            {"condition_number": 1, "condition_name": "One", "condition_text": "text one"},
            {"condition_number": 2, "condition_name": "Two", "condition_text": "text two"},
        ]
    }


def test_phases_are_read_once_per_document_and_passed_to_each_condition(monkeypatch):
    """The allowed phases come from the database once, not per condition."""
    calls = {"db": 0, "phases_seen": []}

    def fake_get_phases():
        calls["db"] += 1
        return ["Any Phase as Required", "Construction"]

    def fake_extract(condition_text, report_phases):
        calls["phases_seen"].append(report_phases)
        return None

    monkeypatch.setattr(reports, "get_active_report_phases", fake_get_phases)
    monkeypatch.setattr(reports, "extract_report_info", fake_extract)

    result = reports.extract_report_info_from_json(_input_json())

    assert calls["db"] == 1
    assert calls["phases_seen"] == [["Any Phase as Required", "Construction"]] * 2
    assert all(c["report_submissions"] == [] for c in result["conditions"])


def test_phases_passed_in_skip_the_database(monkeypatch):
    """Callers that already have the phases don't trigger a database read."""
    def fail():
        raise AssertionError("database should not be read")

    monkeypatch.setattr(reports, "get_active_report_phases", fail)
    monkeypatch.setattr(reports, "extract_report_info", lambda text, phases: None)

    reports.extract_report_info_from_json(_input_json(), report_phases=["Construction"])


def test_phase_enum_in_tool_definition_comes_from_the_table(monkeypatch):
    """The model may only choose phases from the list it was given."""
    captured = {}

    class _Completions:
        def create(self, **kwargs):
            captured["tools"] = kwargs["tools"]
            raise RuntimeError("stop after capturing the request")

    class _Client:
        chat = type("Chat", (), {"completions": _Completions()})()

    monkeypatch.setattr(reports, "get_openai_client", lambda: _Client())

    try:
        reports.extract_report_info_using_gpt("text", ["Phase A", "Phase B"])
    except RuntimeError:
        pass

    schedule = (captured["tools"][0]["function"]["parameters"]["properties"]["reports"]
                ["items"]["properties"]["submission_schedule"]["items"]["properties"])
    assert schedule["phase"]["enum"] == ["Phase A", "Phase B"]
    # The chronological sequence in the prompt is built from the same list.
    assert "phase sequence is: Phase A, Phase B." in schedule["phase"]["description"]


def test_prompt_sequence_skips_any_phase_and_keeps_table_order(monkeypatch):
    """'Any Phase as Required' is not a point in time, so it isn't in the sequence."""
    captured = {}

    class _Completions:
        def create(self, **kwargs):
            captured["tools"] = kwargs["tools"]
            raise RuntimeError("stop after capturing the request")

    class _Client:
        chat = type("Chat", (), {"completions": _Completions()})()

    monkeypatch.setattr(reports, "get_openai_client", lambda: _Client())
    phases = ["Any Phase as Required", "Construction", "Commissioning", "Operations"]

    try:
        reports.extract_report_info_using_gpt("text", phases)
    except RuntimeError:
        pass

    description = (captured["tools"][0]["function"]["parameters"]["properties"]["reports"]
                   ["items"]["properties"]["submission_schedule"]["items"]["properties"]
                   ["phase"]["description"])
    assert "phase sequence is: Construction, Commissioning, Operations." in description
