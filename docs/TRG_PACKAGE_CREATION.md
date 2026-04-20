# TRG package creation notes

These notes are based on the files in `data/_The.Reviewer's.Guild_` and the four reader packages in `data/Review.Readers`.

## Packages inspected

| Package | Contents | Notes |
| --- | --- | --- |
| `ReviewCreator.zip` | `CreateReview.exe`, `htmltemplate.html`, `trgtemplate.html` | Delphi/Win32 authoring tool dated 1999-07-11. Embedded title: `The TRG Review Creator Ver 4.0 - By WarezPoet of #Warez-_-Sites`. |
| `ReviewCreator2.zip` | `CreateReview.exe` | Updated authoring tool dated 1999-07-12. It has the same creator title and adds `Import Old TRG Format` / `Old TRG Format|*.TRG` strings. |
| `ReviewInstaller.zip` | `Install.exe`, `readme.txt` | Installer helper. The readme says to package it with `REVIEW.EXE`; it updates the registry, copies `REVIEW.EXE`, and associates double-clicked `.TRG` files with the reader. |
| `ReView.zip` | `Review.exe`, `ILDA32.DLL` | Reader 4 runtime. It is byte-identical to `Review.Readers/Review.Reader.4-TRG/Review.exe`. |
| `CreateReview.exe` | Loose copy plus converted copies | The loose and converted copies are part of the creator/tooling area rather than review releases. |

## Reader package lineage

| Reader package | Key files | Format support indicated by the archive |
| --- | --- | --- |
| `Review.Reader-TRG/rvw-trg.zip` | `REVIEW.EXE`, `INSTALL.EXE`, `TRG.NFO`, `FILE_ID.DIZ` | First Windows review viewer package. Some early review ZIPs also bundled `REVIEW.EXE`, `INSTALL.EXE`, `TRG.BAT`, and the `.TRG` file together. |
| `Review.Reader.2-TRG/rvw-trg2.zip` | `REVIEW.EXE`, `INSTALL.EXE`, `TRG.NFO` | NFO calls it `TRG Review Reader v2.0`; it advertises arrow-key navigation for previous reviews/screenshots. |
| `Review.Reader.3-TRG/trg-trg3.zip` | `Review.exe`, `INSTALL.EXE`, `TRG.NFO` | NFO says future reviews from 1997-11-18 onward need Reader 3. |
| `Review.Reader.4-TRG/trg-trg4.zip` | `Review.exe`, `ILDA32.DLL`, `Install.exe`, `Trg.nfo` | NFO says Reader 4 has a brand new file format, is not backward compatible, and supports review files as of 1999-06-06. |

## Authoring workflow inferred from the creator

The Reader 4 creator is a Delphi VCL application. Its embedded form and string resources expose the workflow:

1. Enter game name and system requirements.
2. Add one or more reviews. Each review stores reviewer name, email, reviewer system, body text, and rating values.
3. Add one or more JPEG screenshots. The creator validates that at least one screenshot exists.
4. Rate graphics, sound, gameplay, fun factor, multiplayer, and overall impression. The masks and template show the weights: graphics 20, sound 15, gameplay 30, fun factor 20, multiplayer 5, overall 10.
5. Save a `.trg` file with the `Reviews|*.trg` save dialog.
6. Optionally export a web page. Embedded strings mention `HTML\index.html`, `HtmlTemplate1.HTML`, `HtmlTemplate.HTML`, `TRGTemplate1.HTML`, and `TRGTemplate.HTML`.

The validation strings are explicit:

- `Please enter game name !`
- `At least 1 review should be written !`
- `At least 1 screenshot should be included !`
- `Review MUST include SOME text !`

## Template system

The two templates in `ReviewCreator.zip` show that Reader 4 reviews were generated from late-1990s Game Over HTML:

- `htmltemplate.html` is the web-site export template. It includes the GameOver review masthead, AdZerver code, rating image references, and server-side include date markup.
- `trgtemplate.html` is the embedded TRG template. It is similar, but the later converted template replaces server-side date markup with `%%DATEPUBLISHED%%`.

The creator replaces placeholder tokens such as:

- `%%GAMENAME%%`
- `%%SYSREQS%%`
- `%%AVGRATING%%`
- `%%REVIEWERS%%`
- `%%STARTREVIEWFORMAT%%` / `%%ENDREVIEWFORMAT%%`
- `%%STARTSCREENSHOTSFORMAT%%` / `%%ENDSCREENSHOTSFORMAT%%`
- `%%NAME%%`, `%%REV_EMAIL%%`, `%%REVIEW%%`
- `%%GRAPHICS_RATING%%`, `%%SOUND_RATING%%`, `%%GAMEPLAY_RATING%%`, `%%FUNFACTOR_RATING%%`, `%%MULTIPLAYER_RATING%%`, `%%OVERALL_RATING%%`, `%%TOTAL_RATING%%`
- `%%SHOTNAME%%`, `%%SHOTNAME_THUMBNAIL%%`

## Release package shape

The release ZIPs in `data/Review.Archives` show a transition:

- Early releases often contain NFO/DIZ files, the `.TRG`, and sometimes `REVIEW.EXE`, `INSTALL.EXE`, `TRG.BAT`, or older group NFOs.
- Later releases usually contain one `.TRG` plus `TRG.NFO` or `Trg-Rev.nfo`.
- Reader 4 `.TRG` files embed the rendered HTML and JPEG screenshots, so the ZIP package no longer needs separate screenshot files.

## Preservation implications

- Keep the original ZIPs and loose files. They are the historical FTP artifacts.
- Serve the archive with `.nojekyll`; GitHub Pages otherwise hides folders whose names begin with `_`.
- Use `tools/build_manifest.py` after adding or removing files so the static browser can list the FTP tree and ZIP contents.
- For Reader 4 files, the embedded HTML is authoritative. For pre-Reader-4 files, text and screenshots can be recovered, but the old Delphi rich-text layout is not fully reproduced by the browser viewer.
