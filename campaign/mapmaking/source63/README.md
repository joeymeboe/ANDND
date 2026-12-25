# Mapmaking · native source interpretation

Run this desktop step from the project root. Pass original files together, with one private output directory per project. The first run needs no sheet names, crops, key list or answers.

```sh
node campaign/mapmaking/v2/index.cjs interpret path/to/maps.pdf path/to/notes.md --out private/mapmaking/my-study
```

The equivalent Python command is `python3 -B -m campaign.mapmaking.source63 FILE ... --out DIRECTORY`. Node uses `ANDND_MAP_PYTHON`, the installed Codex Python runtime or system Python, in that order. Use Python 3.11+ with pypdfium2, NumPy and Pillow.

The current default uses PDF text, page layout, vector leaders, supplied notes and raster geometry. No learned OCR or models run. Scanned text and suspect encodings remain unresolved. `andnd.map-sources.native.1` separates cache records from V3. It uses source IDs `s1`, `s2` in input order and sheet IDs such as `s1p2` to match atlas tracing. Stored evidence includes original lines, segment coordinates and page digests. Temporary image files are discarded. Profiles are not supported.

Use `campaign.mapmaking.source63.native.read(paths)` to obtain the same evidence in memory with a fresh temporary workspace. Inspect `holds`, `conflicts` and `unresolved` before consuming any links. A missing description does not imply an empty space.

## Historical V3 reference

The following setup and behavior describe the prior study only. They are not required by the current entry points.

Local English OCR is configured for this desktop's Tesseract 5.5, Leptonica 6 and English data in `/run/host/usr`. Native text can work without OCR. Check the diagnostics for skipped visual reads. Inference makes no network requests or game writes.

### V3 models and setup

This machine already has the models and runtime in `private/mapmaking/source63-v2`. Set `ANDND_MAP_HOME` to use another private directory. On a clean host, install onnxruntime 1.23.2 and opencv-python-headless 4.12.0.88 with their dependencies into the Python environment or the `runtime/` subdirectory. The setup helper checks the pinned local files and can explicitly obtain missing files.

```sh
python3 -B tools/map_source63_models.py --download
python3 -B tools/map_source63_models.py
```

[PP-DocLayout-S](https://huggingface.co/stefanj0/PP-DocLayout-S-ONNX) identifies regions. [Pretrained CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/main/onnx) compares map, table, prose and illustration descriptions. Embedded charts with strong table evidence lose their marker bindings. A badly encoded PDF text layer can trigger an independent page OCR read. Check `textRecovery` for the decision.

V3 searches the drawing before it reads the list of descriptions. OpenCV isolates dark, light, colored, repeated, low-contrast and ringed shapes. Tesseract and [English PP-OCRv4](https://huggingface.co/breezedeus/cnocr-ppocr-en_PP-OCRv4/blob/main/en_PP-OCRv4_rec_infer.onnx) with its [alphabet](https://github.com/PaddlePaddle/PaddleOCR/blob/release/2.7/ppocr/utils/en_dict.txt) independently read up to 160 candidate crops per page. The existing higher-resolution and leader-line passes remain available.

The local CLIP image and text encoders compare uncertain crops to the digits proposed by OCR and a non-marker alternative. A close vote abstains. There is a budget of 32 comparisons per page. Clear agreements also supply reference glyphs for direct same-panel shape comparison. These temporary examples expire with the page. No model training, external inference or manual corrections are necessary to run this path. The new cropped readers specialize in decimal IDs. Native text, leaders and full-string OCR still handle names and mixed identifiers.

The `andnd.map-sources.3` record includes `pages[].independent` with original boxes, style, votes, review scores, decisions and template sources. `metrics.counts` separates proposed, added, replaced, merged and withheld marks. A merged mark corroborates an existing anchor. A withheld shape can be unrelated artwork. Consult `diagnostics` for unavailable readers. Model checksums cover the two additional OCR assets.

## Optional legacy V2 corrections

Create a private JSON array of region judgments. Each row contains `image` relative to that file's directory, the page PNG's SHA-256 in `raster`, `box` in page pixels, `kind` from map, prose, table or illustration, `verified` set to true, `reviewer` and `reason`. Keep previously reviewed examples when adding new corrections. Fitting requires two or more classes. It refuses duplicate boxes, unverified inputs and changed rasters. Run the following with the same Python and model home used for inference.

```sh
python3 -B -m campaign.mapmaking.source63.learning reviews.json new-profile.json
node campaign/mapmaking/v2/index.cjs interpret path/to/map.pdf --profile new-profile.json --out private/mapmaking/my-study
```

This optional V2 utility fits a nearest-centroid classifier from explicitly reviewed examples. The V2 benchmark used a profile. V3 was run with the pretrained models alone. Leave out `--profile` to use the V3 default. A null `regionProfile` records this choice.

## How to use the result

1. Supply PDF, PNG, JPEG, WebP, TIFF, UTF-8 text or Markdown. Map panels, symbols, figure captions and descriptions retain source references. Native text, font changes, vector leaders, local OCR and glyph retries supply the candidates. The matcher checks floor and variant context, compares competing readings and preserves ties.
2. Read `last.json` and follow its relative `file` to `runs/<id>.json`. Each run includes a source list, content hashes, engine fingerprint, evidence digest, stage events and counts. The `cache` directory holds page rasters, word boxes and pre-matching records. Page numbers start at one. Boxes are left, top, right and bottom in rendered page pixels with a top-left origin. Notes use virtual line coordinates. Keep the directory private.
3. Consume `locations` for candidate associations, with a box on the drawing and a separately cited description. Inspect `pages[].legends`, `illustrations`, `unresolved`, `conflicts` and page diagnostics. An isolated symbol, uncited heading or disputed interpretation can remain unlinked. Confidence gives a ranking signal only. The result grants no game permissions.
4. A run with no links is `unresolved`. Outstanding issues or conflicting readings make a linked run `partial`. Even `matched` means the reader found no outstanding issues among its candidates. It cannot certify that every feature in the source was detected. Read failures are reported separately and return a nonzero exit code. Existing run records survive retries.

Use `--prefer FILE` only for a known revision priority. When supplied more than once the last such file has highest priority. Distinct story variants and floors still require matching evidence. With `--feedback PATH`, a later stage can exclude a contradicted association. The JSON file must cite the current report's `sourceSet` and include `exclude`, an array of objects containing `doc`, `page`, `panel`, `key` and `reason`. Copy those identifiers from the affected location. The runner validates the source set and panel, reuses unchanged page data and revisits associations without modifying the original.

Grid calibration, geometry and travel bindings remain separate downstream work. See the [V3 Brain Tree](../../../design/production/map-source63-v3.md), [controlled comparison](../../../evidence/production/map-source63/r3/receipt.md) and [original V2 benchmark](../../../evidence/production/map-source63/r2/receipt.md).
