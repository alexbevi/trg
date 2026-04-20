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

`CreateReview.exe` confirms this layout. The v4 writer routine at `0046afc4` (`WriteV4TrgContainer`) builds an HTML document from `TRGTemplate.HTML` or `TRGTemplate1.HTML` (`TRGTemplate1.HTML` is selected when the rounded average overall rating is at least 90), writes the HTML stream length, writes the HTML bytes, writes a 16-bit screenshot count, then writes each screenshot as a length-prefixed JPEG stream. Reader 4 confirms the same read path in `Review.exe` at `00482dc0` (`LoadV4TrgContainer`).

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

Reader 4 resolves image requests at `00482fc0` (`ResolveV4HtmlImageRequest`). It strips path components and the `.JPG` extension, treats `Screen<N>` as an embedded screenshot lookup, and treats `ScreenTN<N>` as the same lookup after removing `TN`. This confirms the Reader 4 thumbnail path does not use a second embedded thumbnail image.

The HTML template expander at `0046a1b8` (`BuildReviewHtmlFromTemplate`) expands these markers:

| Marker | Source |
| --- | --- |
| `%%NAME%%` | Reviewer name. |
| `%%REV_SYS%%` | Reviewer system. |
| `%%REV_EMAIL%%` | Reviewer email. |
| `%%GRAPHICS_RATING%%` | Graphics score. |
| `%%SOUND_RATING%%` | Sound score. |
| `%%GAMEPLAY_RATING%%` | Gameplay score. |
| `%%FUNFACTOR_RATING%%` | Fun factor score. |
| `%%MULTIPLAYER_RATING%%` | Multiplayer score. |
| `%%OVERALL_RATING%%` | Overall score. |
| `%%TOTAL_RATING%%` | Total/average score text. |
| `%%REVIEW%%` | Review text lines. |
| `%%SHOTNAME%%` | `Screen` plus screenshot index. |
| `%%SHOTNAME_THUMBNAIL%%` | `ScreenTN` plus screenshot index. |

The creator also has an HTML-only export path at `00469cd4` (`ExportReviewHtml`). That path copies each screenshot to an `HTML\` folder as `Screen<N>.JPG`, writes thumbnails as `ScreenTN<N>.JPG`, and saves the expanded document as `index.html`.

Reader 4 HTML also references Game Over site chrome such as:

- `../../images/gamereview-head.jpg`
- `../../images/gamereview-gap-new.jpg`
- `../../images/rating/rating-graphics.jpg`
- `../../images/sshots-new.jpg`

Those assets are not present in this FTP snapshot. The browser viewer replaces missing chrome images with small labeled placeholders and preserves the actual screenshot images.

Reader 4 does not read those chrome images from the `.TRG` file. For non-`Screen` image requests, it strips path components, removes hyphens from the base filename, and loads a JPEG-like resource from the reader executable's `DATA` resources. The archive preserves the `.TRG` files but does not include those extracted executable resources, so the browser viewer should continue treating them as external/missing chrome unless those resources are extracted separately.

Unlike Readers 1-3, Reader 4 does not contain the `TRG Review` legacy signature string or the legacy invalid-file message. No legacy import/read path was found in the v4 reader binary.

## Legacy binary files

Legacy files begin with:

```text
54 52 47 20 52 65 76 69 65 77
T  R  G     R  e  v  i  e  w
```

There are two observed header shapes in this snapshot.

### Legacy shape A

Observed in 532 files. `CreateReview.exe` writes this shape in the legacy writer routine at `00468cb8` (`WriteLegacyTrgContainer`). Reader 1 reads it in `REVIEW.EXE` at `00441ddc` (`LoadLegacyTrgFile`), Reader 2 reads it in `REVIEW.EXE` at `00442f68` (`LoadLegacyTrgFile`), and Reader 3 reads it in `Review.exe` at `00447704` (`LoadLegacyTrgFile`).

| Offset | Type | Description |
| --- | --- | --- |
| `0x00` | 10 bytes | ASCII `TRG Review`. |
| `0x0a` | `uint32le` | Zero marker, reserved field, or Reader 1 display-mode flag. |
| `0x0e` | `uint32le` | Title block length, normally one more than the title text length. |
| `0x12` | byte | Title text length. |
| `0x13` | bytes | Title text. |

Readers 1, 2, and 3 validate the signature and consume the four-byte field at `0x0a` before reading the title block. Reader 1 uses the field to choose an initial display mode; Readers 2 and 3 consume it without using it for the core parse. Reader 2's title reader is at `00442a5c`; Reader 3's title reader is at `00446e3c`. Reader 1 has the same title-block read inline in `LoadLegacyTrgFile`. All three consume a 32-bit block length and then read that many bytes into a Delphi short-string buffer. There is no fallback in these readers for shape B.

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

Observed in 14 files. The v4 creator's legacy importer at `0046b830` (`ImportLegacyTrgFile`) expects this shape when converting older reviews: after the signature it discards four bytes as the title block length, then reads the title as a Delphi short string. Readers 1, 2, and 3 do not appear to read this shape.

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

After the title, legacy files store Delphi/VCL-era data. `CreateReview.exe` gives a clearer structure for the shape A writer and the shape B importer, and Readers 1, 2, and 3 confirm the shape A read path:

| Field | Type | Description |
| --- | --- | --- |
| Review count | `uint32le` | Number of review records. |
| Review font/style record | 100 bytes per review | Fixed-size CR-delimited font record. |
| Review stream length | `uint32le` | Length of the following review text stream. |
| Review stream | bytes | Rendered review text plus score lines. |
| Screenshot count | `uint32le` | Number of screenshot records. |
| Screenshot length | `uint32le` per screenshot | Length of the following JPEG stream. |
| Screenshot stream | bytes | JPEG bytes. |

The 100-byte review font/style record is generated at `00468afc` (`SerializeLegacyFontRecord`). It serializes seven CR-delimited values and pads/truncates the result to 100 bytes:

1. Font name.
2. Font size.
3. Font color.
4. Bold flag.
5. Underline flag.
6. Italic flag.
7. Strikeout flag.

That matches visible archive fragments such as `Arial\r10\r-13\r0\r0\r0\r0\r` and `MS Sans Serif\r10\r-13\r0\r0\r0\r0\r`.

The legacy importer splits that 100-byte field with `0x0d` delimiters (`PopLegacyCrDelimitedField` at `0046b3c0`), then loads the length-prefixed review stream and length-prefixed screenshots. The screenshot importer at `0046b680` (`ImportLegacyTrgScreenshots`) reads a 32-bit count, then repeats `uint32le jpeg_length` plus JPEG data.

Readers 1, 2, and 3 have the same payload structure for shape A. Reader 1's loader reads the 32-bit review count, then `ImportLegacyTrgReviewRecord` at `00442340` consumes each 100-byte font/style record, 32-bit review stream length, and review stream bytes. Reader 2's `ImportLegacyTrgReviews` at `00442bb0` and Reader 3's `ImportLegacyTrgReviews` at `00446f90` read the same repeated record structure in an import loop. Reader 1 splits the font/style fields at `00442288`; Reader 2 splits them at `00442af8`; Reader 3 splits them at `00446ed8`. In all three readers, the fields are split by `0x0d` and the four style flags use masks `1`, `4`, `2`, and `8`, matching the creator's serialized order.

Reader 1 reads the screenshot count after the final review record, then `LoadLegacyTrgScreenshot` at `00441cb0` repeats `uint32le jpeg_length` plus JPEG data. Reader 2's screenshot routine at `00442e3c` and Reader 3's screenshot routine at `004474a4` use the same length-prefixed JPEG structure. All three readers load each JPEG into an image object and use the decoded dimensions for display, so the file does not need separate width or height fields.

The complete in-memory review stream format has not been fully recovered, but the creator and archive give consistent landmarks:

- The 32-bit integer after the title is the review count for the writer/importer paths inspected so far.
- Review stream data is stored before the first JPEG as mostly plain text with CRLF line endings, rating lines, and occasional control/styling bytes.
- Reader 3 treats a first review line beginning with byte `0x01` as a metadata prefix rather than visible review text. It splits that prefix on `0x01` delimiters to populate reviewer labels, then removes the metadata line from the rich text view. Readers 1 and 2 do not contain the corresponding `Reviewed by:` string or metadata extraction path and appear to show the review stream directly.
- JPEG screenshots are embedded as raw JPEG streams. They can be recovered by scanning for `ff d8 ff` start markers and `ff d9` end markers.

## Reader 1 vs Reader 2

The v1 and v2 readers do not expose a reliable file-level version marker. Both identify files with the same `TRG Review` signature and both read legacy shape A. Their core fields are the same: the four-byte field at `0x0a`, title block, review count, repeated 100-byte font/style records, length-prefixed review streams, screenshot count, and length-prefixed JPEG streams.

The meaningful differences found so far are in reader behavior, not the durable container format:

- Reader 1 uses the four-byte field at `0x0a` as a display-mode flag before reading the title block. The snapshot's 532 shape A files all have this field set to zero, which is why the same files also work as Reader 2/3 shape A.
- Reader 1 loads one review record into the UI, then uses `ShowNextLegacyReviewOrScreenshots` at `00442168` to advance through remaining review records before switching to screenshots.
- Reader 2 reads the same repeated review records in one import loop and appends smaller 16-byte in-memory display records.

Because the shared on-disk fields match, `.TRG` files generally cannot be cleanly divided into "Reader 1" and "Reader 2" files from the header alone. A nonzero value at `0x0a` may be a Reader 1 display-mode hint, but it is not a reliable reader-version marker, and it was not observed in this archive's shape A files.

## Reader 2 vs Reader 3

The v2 and v3 readers do not expose a reliable file-level version marker. Both identify files with the same `TRG Review` signature and both read legacy shape A. Their core file fields are the same: the zero/reserved dword, title block, review count, repeated 100-byte font/style records, length-prefixed review streams, screenshot count, and length-prefixed JPEG streams.

The meaningful difference found so far is in post-load UI metadata:

- Reader 2 appends 16-byte in-memory display records and does not parse hidden reviewer metadata from the review text stream.
- Reader 3 appends larger 80-byte in-memory display records and parses an optional `0x01`-delimited metadata prefix from the first review text line. It stores that data for reviewer/screenshot labels and removes the prefix from the visible rich text.

That means `.TRG` files generally cannot be cleanly divided into "Reader 2" and "Reader 3" files from the container header alone. A hidden leading `0x01` metadata prefix is a useful hint that a legacy file was intended for, or at least benefits from, Reader 3 behavior, but absence of that prefix does not prove a file is Reader 2-only. In this snapshot, 423 of the 532 shape A files have a first review stream beginning with `0x01`, so the hint is common but still not a formal version field.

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
3. For legacy files, if the 32-bit value at `0x0a` is zero and the 32-bit value at `0x0e` is a plausible short-string block length, treat it as Reader 1/2/3 legacy shape A.
4. Otherwise, if the 32-bit value at `0x0a` is a plausible short-string block length and byte `0x0e` is normally one less than that value, treat it as legacy shape B.
5. Otherwise, treat the file as unknown.

Reader 4 files are easy to validate: the parser should end exactly at the file length after reading the declared HTML and all declared JPEGs.

Legacy files are easy to identify but harder to validate. A successful legacy recovery should at least produce a title and one or more text blocks or JPEG screenshots.

## JavaScript rendering notes

The GitHub Pages viewer reads `.TRG` bytes with `fetch()` and `ArrayBuffer`.

- Reader 4 files are decoded directly in JavaScript.
- Legacy files are decoded heuristically in JavaScript.
- ZIP entries are read client-side. Stored entries and deflated entries are supported; deflated entries require browser `DecompressionStream("deflate-raw")` support.
- NFO/DIZ text is decoded with a CP437 mapping so box-drawing art survives in modern browsers.
