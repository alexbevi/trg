#!/usr/bin/env python3
"""Build the static archive manifest used by the GitHub Pages viewer."""

from __future__ import annotations

import json
import pathlib
import re
import zipfile
from datetime import UTC, datetime


ROOT = pathlib.Path("data")
OUT = pathlib.Path("assets/manifest.json")
BOX_CHARS = "│║┃┌┐└┘┬┴├┤┼─═╔╗╚╝╠╣╦╩╬"


def classify(name: str) -> tuple[str, str]:
    suffix = pathlib.PurePosixPath(name).suffix.lower().lstrip(".")
    if suffix == "zip":
        return "zip", suffix
    if suffix == "trg":
        return "trg", suffix
    if suffix in {"nfo", "diz"}:
        return "nfo", suffix
    if suffix in {"txt", "asc", "me"}:
        return "text", suffix
    if suffix in {"htm", "html"}:
        return "html", suffix
    if suffix in {"exe", "dll", "bat", "com"}:
        return "exe", suffix
    return "binary", suffix


def iso_from_zip_date(date_time: tuple[int, int, int, int, int, int]) -> str:
    try:
        return datetime(*date_time).strftime("%Y-%m-%d %H:%M")
    except ValueError:
        return ""


def clean_nfo_value(value: str) -> str:
    value = value.strip(f" {BOX_CHARS}\r\n\t")
    return re.sub(r" +", " ", value).strip()


def extract_label(text: str, label: str) -> str:
    values: list[str] = []
    for line in text.splitlines():
        for match in re.finditer(re.escape(label) + r"\s*:", line, flags=re.IGNORECASE):
            next_label = re.search(r"[A-Za-z][A-Za-z ]{1,24}\s*:", line[match.end() :])
            end = match.end() + (next_label.start() if next_label else len(line[match.end() :]))
            value = clean_nfo_value(line[match.end() : end])
            if value:
                values.append(value)
    return values[-1] if values else ""


def extract_title_and_publisher(text: str) -> tuple[str, str]:
    for line in text.splitlines():
        match = re.search(r"[│║]?\s*(?P<title>.+?)\s+\([cC]\)\s+(?P<publisher>[^│║]+)", line)
        if not match:
            continue
        title = clean_nfo_value(match.group("title"))
        publisher = clean_nfo_value(match.group("publisher"))
        if title and publisher and "reviewer" not in title.lower():
            return title, publisher
    return "", ""


def parse_review_nfo(text: str) -> dict:
    title, publisher = extract_title_and_publisher(text)
    review = {
        "nfoTitle": title,
        "publisher": publisher,
        "reviewer": extract_label(text, "Reviewed By"),
        "releaseDate": extract_label(text, "Release Date"),
        "packager": extract_label(text, "Packaged By"),
    }
    review["score"] = sum(1 for value in review.values() if value)
    return review


def inspect_zip(path: pathlib.Path, rel: str) -> tuple[list[dict], dict | None]:
    children: list[dict] = []
    nfo_entries: list[zipfile.ZipInfo] = []
    has_trg = False
    try:
        with zipfile.ZipFile(path) as archive:
            for info in archive.infolist():
                item_type, ext = classify(info.filename)
                if item_type == "trg" and not info.is_dir():
                    has_trg = True
                if item_type == "nfo" and not info.is_dir():
                    nfo_entries.append(info)
                children.append(
                    {
                        "filename": info.filename,
                        "size": info.file_size,
                        "compressedSize": info.compress_size,
                        "modified": iso_from_zip_date(info.date_time),
                        "type": item_type,
                        "ext": ext,
                        "directory": info.is_dir(),
                    }
                )

            review: dict | None = None
            if has_trg:
                for info in nfo_entries:
                    text = archive.read(info).decode("cp437", errors="replace")
                    candidate = parse_review_nfo(text)
                    if candidate["score"] < 2:
                        continue
                    candidate.update(
                        {
                            "game": path.parent.name,
                            "zipPath": rel,
                            "zipName": path.name,
                            "nfoEntry": info.filename,
                        }
                    )
                    if review is None or candidate["score"] > review["score"]:
                        review = candidate
            return children, review
    except zipfile.BadZipFile:
        pass
    return children, None


def main() -> None:
    directories: list[dict] = []
    files: list[dict] = []
    stats = {
        "directories": 0,
        "files": 0,
        "zipFiles": 0,
        "trgFiles": 0,
        "looseTrgFiles": 0,
        "zipTrgEntries": 0,
        "reviews": 0,
    }
    reviews: list[dict] = []

    for path in sorted(ROOT.rglob("*"), key=lambda p: str(p).lower()):
        rel = path.as_posix()
        stat = path.stat()

        if path.is_dir():
            directories.append(
                {
                    "path": rel,
                    "name": path.name,
                    "modified": datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M"),
                }
            )
            stats["directories"] += 1
            continue

        if not path.is_file():
            continue

        item_type, ext = classify(path.name)
        item = {
            "path": rel,
            "name": path.name,
            "size": stat.st_size,
            "modified": datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M"),
            "type": item_type,
            "ext": ext,
        }

        stats["files"] += 1
        if item_type == "zip":
            stats["zipFiles"] += 1
            item["children"], review = inspect_zip(path, rel)
            zip_trg_entries = sum(1 for child in item["children"] if child["type"] == "trg")
            stats["zipTrgEntries"] += zip_trg_entries
            stats["trgFiles"] += zip_trg_entries
            if review:
                reviews.append(review)
                stats["reviews"] += 1
        elif item_type == "trg":
            stats["looseTrgFiles"] += 1
            stats["trgFiles"] += 1

        files.append(item)

    reviews.sort(key=lambda review: review["game"].lower())

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "root": ROOT.as_posix(),
                "stats": stats,
                "directories": directories,
                "reviews": reviews,
                "files": files,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"Wrote {OUT} with {stats['files']} files and {stats['trgFiles']} TRG files")


if __name__ == "__main__":
    main()
