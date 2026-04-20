#!/usr/bin/env python3
"""Build the static archive manifest used by the GitHub Pages viewer."""

from __future__ import annotations

import json
import pathlib
import zipfile
from datetime import UTC, datetime


ROOT = pathlib.Path("data")
OUT = pathlib.Path("assets/manifest.json")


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


def zip_children(path: pathlib.Path) -> list[dict]:
    children: list[dict] = []
    try:
        with zipfile.ZipFile(path) as archive:
            for info in archive.infolist():
                item_type, ext = classify(info.filename)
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
    except zipfile.BadZipFile:
        pass
    return children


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
    }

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
            item["children"] = zip_children(path)
            zip_trg_entries = sum(1 for child in item["children"] if child["type"] == "trg")
            stats["zipTrgEntries"] += zip_trg_entries
            stats["trgFiles"] += zip_trg_entries
        elif item_type == "trg":
            stats["looseTrgFiles"] += 1
            stats["trgFiles"] += 1

        files.append(item)

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "generatedAt": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "root": ROOT.as_posix(),
                "stats": stats,
                "directories": directories,
                "files": files,
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"Wrote {OUT} with {stats['files']} files and {stats['trgFiles']} TRG files")


if __name__ == "__main__":
    main()
