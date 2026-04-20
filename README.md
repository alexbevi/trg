# TRG FTP Archive Preservation

Static preservation viewer for a late-1990s Game Over Online / The Reviewer's Guild FTP mirror.

## Open locally

Run a static server from this directory:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.

Opening `index.html` directly is not enough for most browsers because the viewer fetches archive files and the generated manifest.

## Update the archive manifest

After adding, removing, or moving files under `data/`, rebuild the manifest:

```sh
python3 tools/build_manifest.py
```

## Documentation

- `docs/TRG_PACKAGE_CREATION.md` documents the creator, installer, reader packages, and inferred authoring workflow.
- `docs/TRG_FORMAT.md` documents the legacy and Reader 4 `.TRG` formats found in this snapshot.

## GitHub Pages

This directory includes `.nojekyll` so GitHub Pages will serve underscore-prefixed archive folders such as `data/_The.Reviewer's.Guild_`.
