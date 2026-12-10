"""Tests that the extractor only produces frequencies staff can select in condition-web."""

from condition_cron.extraction import reports

# Must match the Reports frequency drop-down in condition-web (Reports/constants.ts).
WEB_FREQUENCIES = ["As Needed", "One Time", "Monthly", "Quarterly", "Semi-Annually", "Annually", "Other"]


def test_frequencies_match_the_web_drop_down():
    """Same values, same order as the staff UI."""
    assert reports.REPORT_FREQUENCIES == WEB_FREQUENCIES


def test_model_is_limited_to_those_frequencies(monkeypatch):
    """The frequency enum sent to the model is exactly that list."""
    captured = {}

    class _Completions:
        def create(self, **kwargs):
            captured["tools"] = kwargs["tools"]
            raise RuntimeError("stop after capturing the request")

    class _Client:
        chat = type("Chat", (), {"completions": _Completions()})()

    monkeypatch.setattr(reports, "get_openai_client", lambda: _Client())

    try:
        reports.extract_report_info_using_gpt("text")
    except RuntimeError:
        pass

    schedule = (captured["tools"][0]["function"]["parameters"]["properties"]["reports"]
                ["items"]["properties"]["submission_schedule"]["items"]["properties"])
    assert schedule["frequency"]["enum"] == WEB_FREQUENCIES
