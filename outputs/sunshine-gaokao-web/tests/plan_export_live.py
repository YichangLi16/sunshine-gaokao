"""Check frozen JSON and XLSX against a live local Java service; requires openpyxl."""
import io
import json
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener
from uuid import uuid4

from openpyxl import load_workbook


class Client:
    def __init__(self, origin):
        self.origin = origin
        self.opener = build_opener(HTTPCookieProcessor(CookieJar()))
        self.csrf = ""

    def get_bytes(self, route, method="GET", payload=None):
        body = None if payload is None else json.dumps(payload).encode()
        headers = {"Origin": self.origin, "X-CSRF-Token": self.csrf,
                   "Content-Type": "application/json"}
        req = Request(self.origin + "/api" + route, data=body, method=method, headers=headers)
        with self.opener.open(req, timeout=90) as response:
            return response.read(), response.headers

    def api(self, route, method="GET", payload=None):
        raw, _ = self.get_bytes(route, method, payload)
        result = json.loads(raw)["data"]
        if isinstance(result, dict) and "csrfToken" in result:
            self.csrf = result["csrfToken"]
        return result


def verify_excel(client, route, snapshot):
    plan = snapshot["plan"]
    content, headers = client.get_bytes(f"{route}/export?format=xlsx&version={plan['version']}")
    assert headers.get_content_type().endswith("spreadsheetml.sheet")
    assert f"v{plan['version']}.xlsx" in headers["Content-Disposition"]
    workbook = load_workbook(io.BytesIO(content))
    try:
        checklist, evidence = workbook.worksheets
        assert all(sheet.freeze_panes == "A5" for sheet in workbook)
        assert f"第 {plan['version']} 版" in checklist["A2"].value
        assert "个人志愿草案" in checklist["A3"].value
        if not plan["items"]:
            assert "尚未添加" in checklist["A5"].value
            return
        assert checklist.max_row == evidence.max_row == 4 + len(plan["items"])
        checks = snapshot["review"]
        assert f"冲突 {checks['counts']['BLOCK']} 项" in evidence["A3"].value
        assert f"冲突 {checks['counts']['BLOCK']} 项" in checklist["A3"].value
        for offset, item in enumerate(plan["items"], start=5):
            pos, school_code, school, major_code, major = checklist[offset][:5]
            assert pos.value == item["position"]
            assert school_code.data_type == major_code.data_type == "s"
            assert [school_code.value, school.value, major_code.value, major.value] == [
                item["schoolCode"], item["school"], item["majorCode"], item["major"]]
            assert all(cell.data_type != "f" for cell in checklist[offset])
            assert evidence.cell(offset, 1).value == item["position"]
            for issue in checks["issues"]:
                if issue["id"] == item["id"] and issue["severity"] in ("BLOCK", "REVIEW"):
                    assert issue["message"] in evidence.cell(offset, 6).value
    finally:
        workbook.close()


def main():
    client = Client("http://127.0.0.1:8081")
    client.api("/auth/session")
    client.api("/auth/register", "POST", {"username": "sheet_" + uuid4().hex[:12],
                                          "password": uuid4().hex})
    profile = {"year": 2026, "version": 0, "displayName": "核对表联测", "score": 600,
               "rank": None, "rankSource": "本人提供", "first": "物理", "seconds": ["化学", "生物"],
               "majors": "计算机", "budget": 10000}
    initial = client.api("/me/profile", "PUT", profile)
    plan = client.api("/me/plans/generate", "POST", {
        "year": 2026, "count": 112, "strategy": "BALANCED", "majors": "计算机",
        "fillToCapacity": True, "aiAssisted": False, "budget": 10000})
    route = "/me/plans/" + plan["id"]
    try:
        old_version = plan["version"]
        empty = client.api(route + "/versions/1")
        verify_excel(client, route, empty)
        original = client.api(f"{route}/versions/{old_version}")
        assert len(original["plan"]["items"]) == 112 and original["review"]["counts"]["BLOCK"] == 0
        first_ids = [item["id"] for item in original["plan"]["items"]]
        revised_profile = client.api("/me/profile", "PUT", {
            **profile, "version": initial["version"], "seconds": ["生物", "地理"]})
        updated = client.api(route, "PUT", {
            "version": old_version, "name": "更改选科与顺序后的核对表",
            "items": [{"id": key, "lockedContent": False, "lockedPosition": False}
                      for key in reversed(first_ids)]})
        revision = client.api(f"{route}/versions/{updated['version']}")
        assert revision["profile"]["version"] == revision["review"]["profileVersion"] == revised_profile["version"]
        assert revision["plan"]["generation"]["profile"]["version"] == initial["version"]
        assert [item["id"] for item in revision["plan"]["items"]] == list(reversed(first_ids))
        assert revision["review"]["counts"]["BLOCK"] > 0
        assert revision["review"] == client.api(route + "/checkup")
        verify_excel(client, route, original)
        verify_excel(client, route, revision)
        old_export, _ = client.get_bytes(f"{route}/export?version={old_version}")
        assert json.loads(old_export) == original
        try:
            Client(client.origin).get_bytes(f"{route}/export?format=xlsx&version={old_version}")
        except HTTPError as error:
            assert error.code == 401
        else:
            raise AssertionError("Anonymous download succeeded")
        print(json.dumps({"positionsChecked": len(first_ids), "versions": [old_version, updated["version"]],
                          "oldConflicts": original["review"]["counts"]["BLOCK"],
                          "newConflicts": revision["review"]["counts"]["BLOCK"],
                          "historicalJsonUnchanged": True, "emptyWorkbookChecked": True}))
    finally:
        current = client.api(route)
        client.api(f"{route}?version={current['version']}", "DELETE")


if __name__ == "__main__":
    main()
