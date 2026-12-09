"""Public context is advisory and explicitly age/coverage labelled."""
import datetime as dt
import json
import urllib.request

URLS = {"forecast": "https://api.data.gov.my/weather/forecast", "warning": "https://api.data.gov.my/weather/warning"}


def fetch_weather(region="Kuala Lumpur"):
    now = dt.datetime.now(dt.timezone.utc)
    result = {"provider": "MET Malaysia / data.gov.my", "license": "CC BY 4.0", "fetched_at": now.timestamp(),
              "region": region, "scope": "Regional advisory; not a junction observation or road closure", "sources": URLS, "status": "ok"}
    for name, url in URLS.items():
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "UShield-prototype/3"})
            with urllib.request.urlopen(request, timeout=8) as response:
                rows = json.loads(response.read(2 * 1024 * 1024))
            if not isinstance(rows, list):
                raise ValueError("Unexpected data contract")
            matching = [r for r in rows if region.casefold() in json.dumps(r).casefold()]
            today = (now + dt.timedelta(hours=8)).date().isoformat()
            if name == "forecast":
                matching = [r for r in matching if str(r.get("date", ""))[:10] >= today]
            result[name] = {"status": ("forecast_records" if name == "forecast" else "records_require_validity_review") if matching else "no_matching_record",
                            "records": matching[:3], "count": len(matching),
                            "note": "No matching record does not establish all-clear. Review provider issue/validity dates; regional coverage only."}
        except Exception as exc:
            result[name] = {"status": "unavailable", "error": type(exc).__name__, "records": []}
            result["status"] = "partial" if result["status"] == "ok" else "unavailable"
    return result
