# TRG file format notes

This document describes the `.TRG` files present in this archive snapshot. The browser viewer in `assets/app.js` implements the same split documented here.

## Snapshot summary

The archive contains 682 `.TRG` files when loose files and ZIP entries are counted together.

| Family | Count | Signature | Reader association |
| --- | ---: | --- | --- |
| Legacy binary | 546 | ASCII `TRG Review` at offset `0x00` | Reader 1, Reader 2, Reader 3 |
| Reader 4 HTML container | 136 | 32-bit little-endian HTML length at `0x00`, then `<html>` at `0x04` | Reader 4 |
| Unknown | 0 | n/a | n/a |

Two ZIP files in the snapshot are not readable as ZIP archives: `data/Review.Archives/Aa/Ancient.Conquest.The.Golden.Fleet.Review-TRG/trg-anct.zip` and `data/Misc/Trainers/TetraBlocks_Trainer_Plus_3-TRG/TRG-TBTR.ZIP`.

## Reader 4 HTML container

Reader 4 introduced a new file format and is not backward compatible with earlier reviews. The Reader 4 NFO states that it supports review files as of 1999-06-06.

The container layout is:

| Offset | Type | Description |
| --- | --- | --- |
| `0x00` | `uint32le` | Length of the embedded HTML document in bytes. |
| `0x04` | bytes | HTML document, encoded like the original template (`iso-8859-1` / Windows-1252 compatible text). It begins with `<html>`. |
| `0x04 + html_length` | `uint16le` | Screenshot count. |
| next | repeated | For each screenshot: `uint32le jpeg_length`, then `jpeg_length` bytes of JPEG data. |

The screenshot block ends exactly at end of file for valid Reader 4 samples.

Example from `data/New.Reviews/The.Sims.Review-TRG/trg-sims.zip!TheSims.trg`:

```text
00000000  3a 38 00 00 3c 68 74 6d 6c 3e ...
```

- `0x0000383a` = 14394 bytes of HTML.
- The HTML starts at offset `0x04`.
- At offset `0x383e`, the screenshot count is `0x0009`.
- The first JPEG length is `0x0002b912` = 178450 bytes.
- The first JPEG begins with `ff d8 ff e0 00 10 4a 46 49 46`.

Reader 4 HTML references screenshots as `Screen0.JPG`, `Screen1.JPG`, and so on. Thumbnails are referenced as `ScreenTN0.JPG`, `ScreenTN1.JPG`, and so on. The TRG file stores one JPEG per screenshot; the browser viewer maps both full-size and thumbnail references to that embedded JPEG.

Reader 4 HTML also references Game Over site chrome such as:

- `../../images/gamereview-head.jpg`
- `../../images/gamereview-gap-new.jpg`
- `../../images/rating/rating-graphics.jpg`
- `../../images/sshots-new.jpg`

Those assets are not present in this FTP snapshot. The browser viewer replaces missing chrome images with small labeled placeholders and preserves the actual screenshot images.

## Legacy binary files

Legacy files begin with:

```text
54 52 47 20 52 65 76 69 65 77
T  R  G     R  e  v  i  e  w
```

There are two observed header shapes in this snapshot.

### Legacy shape A

Observed in 532 files.

| Offset | Type | Description |
| --- | --- | --- |
| `0x00` | 10 bytes | ASCII `TRG Review`. |
| `0x0a` | `uint32le` | Zero. This appears to be a later legacy marker or reserved field. |
| `0x0e` | `uint32le` | Title block length, normally one more than the title text length. |
| `0x12` | byte | Title text length. |
| `0x13` | bytes | Title text. |

Example from `QUAKE2.TRG`:

```text
00000000  54 52 47 20 52 65 76 69 65 77 00 00 00 00 23 00
00000010  00 00 22 51 75 61 6b 65 20 32 20 28 63 29 20 49
```

- `0x0a..0x0d` = zero marker.
- `0x0e..0x11` = `0x23`, title block length.
- `0x12` = `0x22`, title length.
- Title = `Quake 2 (c) Id Software/Activision`.

### Legacy shape B

Observed in 14 files.

| Offset | Type | Description |
| --- | --- | --- |
| `0x00` | 10 bytes | ASCII `TRG Review`. |
| `0x0a` | `uint32le` | Title block length, normally one more than the title text length. |
| `0x0e` | byte | Title text length. |
| `0x0f` | bytes | Title text. |

Example from `WAR3.TRG`:

```text
00000000  54 52 47 20 52 65 76 69 65 77 3c 00 00 00 3b 57
00000010  61 72 6c 6f 72 64 73 20 33 3a 20 52 65 69 67 6e
```

- `0x0a..0x0d` = `0x3c`, title block length.
- `0x0e` = `0x3b`, title length.
- Title = `Warlords 3: Reign of Heroes (c) SSG / Red Orb Entertainment`.

## Legacy payload observations

After the title, legacy files store Delphi/VCL-era data. The complete structure has not been fully recovered, but the archive gives consistent landmarks:

- A small integer follows the title. Depending on file generation it appears to represent either a review/styled-block count or another record count.
- Font/style records appear as readable runs such as `Arial\r10\r-13\r0\r0\r0\r0\r` or `MS Sans Serif\r10\r-13\r0\r0\r0\r0\r`.
- Review text is stored before the first JPEG as mostly plain text with CRLF line endings, broken by binary style records.
- JPEG screenshots are embedded as raw JPEG streams. They can be recovered by scanning for `ff d8 ff` start markers and `ff d9` end markers.

The static viewer uses this conservative recovery strategy for legacy files:

1. Identify the title from the legacy header.
2. Scan the pre-JPEG region for long printable text blocks.
3. Remove repeated font-record fragments.
4. Extract each JPEG stream by marker scanning.
5. Present the recovered text and screenshots without claiming to reproduce the original Reader 1-3 layout.

## Identification rules

Use these checks in order:

1. If bytes `0..3` form a plausible little-endian length and bytes `4..9` are `<html>`, parse as Reader 4.
2. If bytes `0..9` are `TRG Review`, parse as legacy.
3. Otherwise, treat the file as unknown.

Reader 4 files are easy to validate: the parser should end exactly at the file length after reading the declared HTML and all declared JPEGs.

Legacy files are easy to identify but harder to validate. A successful legacy recovery should at least produce a title and one or more text blocks or JPEG screenshots.

## JavaScript rendering notes

The GitHub Pages viewer reads `.TRG` bytes with `fetch()` and `ArrayBuffer`.

- Reader 4 files are decoded directly in JavaScript.
- Legacy files are decoded heuristically in JavaScript.
- ZIP entries are read client-side. Stored entries and deflated entries are supported; deflated entries require browser `DecompressionStream("deflate-raw")` support.
- NFO/DIZ text is decoded with a CP437 mapping so box-drawing art survives in modern browsers.
