"""Collect the 2026 Liaoning remaining-plan bulletins. Keep each publication separate."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
import json
import re

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".local" / "track-materials"
OUTPUT = ROOT / "backend/src/main/resources/catalog/liaoning-rounds-2026.json"
BASE = "https://www.lnzsks.com/"
INDEX = urljoin(BASE, "listinfo/NewsList_1101_1.html")


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.current = None

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            attrs = dict(attrs)
            self.current = [attrs.get("href", ""), attrs.get("title", ""), ""]

    def handle_data(self, data):
        if self.current:
            self.current[2] += data

    def handle_endtag(self, tag):
        if tag == "a" and self.current:
            self.links.append((self.current[0], self.current[2].strip() or self.current[1]))
            self.current = None


def official(url):
    parts = urlsplit(url)
    if parts.scheme != "https" or parts.netloc != "www.lnzsks.com":
        raise ValueError("Unexpected source " + url)
    return url


def download(url):
    with urlopen(Request(official(url), headers={"User-Agent": "LiaoningAdmissionsCatalog/1.0"}), timeout=35) as response:
        official(response.url)
        return response.read()


def links(data):
    parser = Links()
    parser.feed(data.decode("utf-8-sig"))
    return parser.links


def collect(item):
    url, title = item
    notice = download(url)
    day = re.search(r"IMS_(2026\d{4})_", url)[1]
    attachments = []
    for href, label in links(notice):
        if not re.search(r"\.(pdf|xlsx?)$", href, re.I):
            continue
        target = official(urljoin(url, href))
        if any(a["url"] == target for a in attachments):
            continue
        data = download(target)
        name = Path(urlsplit(target).path).name
        if (name.lower().endswith(".pdf") and not data.startswith(b"%PDF")) or len(data) < 100:
            raise ValueError("Invalid attachment " + name)
        (CACHE / name).write_bytes(data)
        attachments.append({"label": label, "url": target, "sha256": sha256(data).hexdigest()})
    if not attachments:
        raise ValueError("Missing attachments " + title)
    track = next((t for t in ("艺术类", "体育类", "普通类") if t in title), None)
    if not track:
        raise ValueError("Unknown category " + title)
    return {"id": Path(urlsplit(url).path).stem, "date": f"{day[:4]}-{day[4:6]}-{day[6:]}",
            "title": title, "category": track, "early": "提前批" in title, "url": url,
            "attachments": attachments}


def main():
    CACHE.mkdir(exist_ok=True, parents=True)
    # The provincial index paginates as new notices arrive. Keep the verified 2026 URLs
    # from the previous snapshot, also pick up additions from the current index.
    known = {row["url"]: row["title"] for row in json.loads(OUTPUT.read_text("utf-8"))} if OUTPUT.exists() else {}
    for page in range(1, 5):
        index = INDEX.replace("_1.html", f"_{page}.html")
        for href, title in links(download(index)):
            if ("2026年普通高等学校招生录取" in title and "剩余计划" in title
                    and re.search(r"/IMS_2026\d{4}_", href)):
                known[official(urljoin(index, href))] = title
    if not known:
        raise ValueError("No remaining-plan publications found")
    with ThreadPoolExecutor(max_workers=3) as pool:
        notices = sorted(pool.map(collect, sorted(known.items())), key=lambda row: (row["date"], row["id"]), reverse=True)
    OUTPUT.parent.mkdir(exist_ok=True, parents=True)
    temp = OUTPUT.with_suffix(".tmp")
    temp.write_text(json.dumps(notices, ensure_ascii=False, indent=2) + "\n", "utf-8")
    temp.replace(OUTPUT)
    print(len(notices), "notices,", sum(len(n["attachments"]) for n in notices), "attachments")


if __name__ == "__main__":
    main()
