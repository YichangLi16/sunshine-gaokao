"""Create small display assets; keep source photographs outside the public build."""
import hashlib
import json
import shutil
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = (ROOT / "frontend/public").resolve()
MANIFEST = ROOT / "frontend/src/campus-images.json"
ARCHIVE = (ROOT / ".local/media-originals").resolve()


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inside(path, directory):
    path = path.resolve()
    if not path.is_relative_to(directory):
        raise ValueError(f"Media path outside expected directory: {path}")
    return path


def main():
    records = json.loads(MANIFEST.read_text(encoding="utf-8-sig"))
    ARCHIVE.mkdir(parents=True, exist_ok=True)
    source_bytes = served_bytes = 0
    archived_sources = []
    for school, record in records.items():
        if record.get("originalFile"):
            source = inside(ROOT / record["originalFile"], ARCHIVE)
        elif record["src"].startswith("https://"):
            continue  # External platform/CDN URLs can be used without local copies.
        else:
            source = inside(PUBLIC / record["src"].lstrip("/"), PUBLIC)
        source_hash = digest(source)
        source_bytes += source.stat().st_size
        archive = inside(ARCHIVE / f"{record['id']}-{source_hash[:12]}{source.suffix.lower()}", ARCHIVE)
        if source != archive:
            if archive.exists() and digest(archive) != source_hash:
                raise ValueError(f"Source archive conflict: {school}")
            if not archive.exists():
                shutil.copy2(source, archive)
        record["originalFile"] = archive.relative_to(ROOT).as_posix()
        record["originalSha256"] = source_hash
        with Image.open(source) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
            if record.get("displayCropAspect"):
                aspect = float(record["displayCropAspect"])
                if not 0.5 <= aspect <= 3:
                    raise ValueError(f"Invalid display crop aspect: {school}")
                # Crop only display derivatives; keep the source photograph intact.
                crop_width = min(image.width, round(image.height * aspect))
                crop_height = min(image.height, round(image.width / aspect))
                image = ImageOps.fit(image, (crop_width, crop_height), Image.Resampling.LANCZOS)
            for variant, width, quality in (("thumb", 240, 74), ("card", 720, 78), ("hero", 1600, 80)):
                display = image.copy()
                display.thumbnail((width, width), Image.Resampling.LANCZOS)
                encoded = BytesIO()
                display.save(encoded, "WEBP", quality=quality, method=6)
                display_hash = hashlib.sha256(encoded.getvalue()).hexdigest()
                output = inside(PUBLIC / "campus" / f"{record['id']}-{display_hash[:12]}-{variant}.webp", PUBLIC)
                output.write_bytes(encoded.getvalue())
                served_bytes += output.stat().st_size
                key = "src" if variant == "card" else f"{variant}Src"
                record[key] = "/" + output.relative_to(PUBLIC).as_posix()
                record[f"{variant}Width"], record[f"{variant}Height"] = display.size
                record[f"{variant}Sha256"] = digest(output)
        record["sha256"] = record["cardSha256"]
        if source.is_relative_to(PUBLIC):
            if digest(archive) != source_hash:
                raise ValueError(f"Archive verification failed: {school}")
            archived_sources.append(source)
    temporary = MANIFEST.with_suffix('.json.tmp')
    temporary.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(MANIFEST)
    for source in archived_sources:
        source.unlink()  # Only verified, archived project assets are removed.
    print(json.dumps({"schools": len(records), "sourceBytes": source_bytes,
                      "displayBytesAllSizes": served_bytes,
                      "reductionPercent": round((1 - served_bytes / source_bytes) * 100, 1)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
