"""Compare all served vacancy records with the 21 dated, original Liaoning attachments."""
import argparse
from collections import Counter
from datetime import datetime, timezone
from hashlib import sha256
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
spec = spec_from_file_location("parse_rounds", ROOT / "scripts/parse-round-attachments.py")
parser = module_from_spec(spec)
spec.loader.exec_module(parser)
FIELDS = ("schoolCode", "majorCode", "school", "major", "subject", "batch", "count", "requirement", "note", "tuition")


def values(row):
    return tuple(str(row.get(key) or "") for key in FIELDS)


def check(site, source_dir):
    def query(**params):
        with urlopen(site.rstrip("/") + "/api/explore/tracks?" + urlencode({"track": "collection", **params}), timeout=20) as response:
            return json.load(response)["data"]

    official = json.loads((parser.RESOURCE / "liaoning-rounds-2026.json").read_text("utf-8"))
    assert set(n["id"] for n in query()["notices"]) == set(n["id"] for n in official), "Bulletin index mismatch"
    groups = []
    for notice in official:
        published = {}
        page = 1
        while True:
            result = query(bulletin=notice["id"], page=page)
            assert result["noticeId"] == notice["id"] and result["phase"] == "collection" and result["year"] == 2026
            for item in result["items"]:
                published.setdefault(item["attachment"], Counter())[values(item)] += 1
            if page * result["pageSize"] >= result["total"]:
                break
            if not result["items"]:
                raise ValueError("Missing page: " + notice["id"])
            page += 1
        assert sum(sum(counter.values()) for counter in published.values()) == result["total"]
        for attachment in notice["attachments"]:
            url = attachment["url"]
            file = source_dir / Path(urlsplit(url).path).name
            assert sha256(file.read_bytes()).hexdigest() == attachment["sha256"], file.name
            label = attachment["label"]
            subject = parser.subject_of(label)
            batch = label.split("招生录取", 1)[1].split("（" + subject[0:2] + "学科类）", 1)[0]
            expected = Counter(values({**row, "batch": batch, "subject": subject}) for row in parser.read_attachment(file, label))
            actual = published.pop(url, Counter())
            missing = sum((expected - actual).values())
            unexpected = sum((actual - expected).values())
            assert not missing and not unexpected, (file.name, missing, unexpected)
            groups.append({"date": notice["date"], "url": url, "subject": subject, "batch": batch,
                           "sha256": attachment["sha256"], "matched": sum(actual.values()),
                           "missing": missing, "unexpected": unexpected})
        assert not published, "Unexpected attachment " + notice["id"]
    return {"site": site, "checkedAt": datetime.now(timezone.utc).isoformat(), "notices": len(official),
            "rows": sum(g["matched"] for g in groups), "fields": FIELDS, "groups": groups}


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--site", default="http://127.0.0.1:8081")
    cli.add_argument("--source-dir", type=Path, default=parser.CACHE)
    cli.add_argument("--report", type=Path)
    args = cli.parse_args()
    result = check(args.site, args.source_dir)
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(result, ensure_ascii=False, indent=2), "utf-8")
    print(f"{result['notices']} bulletins, {len(result['groups'])} attachments, {result['rows']} published rows matched.")
