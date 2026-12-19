# Draft 3 port: local PNG blackout

In **Workspace → Studio → Redact a support screenshot**, choose a PNG, drag over a sensitive area, or enter original-pixel coordinates. Review the opaque black rectangles and save a new `SkellDive-redacted.png`. The original remains unchanged. A local worker prepares the full-size PNG off the Workspace thread. Cancel stops the export but keeps your masks. Closing the panel, clearing the screenshot, or selecting a replacement cancels the job and prevents a late download. Open the saved copy before sharing and check everything you intend to hide.

This ports Opendive Draft 3's actual `blackoutBitmap` idea from `src/core/frameGuard.ts` (SHA-256 `0a9ac9643656d18c318cbed69dc3dc05cdcfced0e385003a224fd25d84c4ebfe`). The output overwrites RGBA pixels directly and re-encodes the PNG; it does not save a reversible overlay. Coordinates are clipped and rounded outward, invalid selections fail closed, and the UI adds a 2-pixel margin. Main UI limits files to PNG, 20 MiB and no more than 4096 × 4096. No screenshot acquisition, automatic password detection, uploaded pixels, logging, or connection to an agent is introduced. Clearing or leaving Studio discards the local editor state.

## Evidence

46 automated tests passed (34 Node, 12 Python). Chromium synthetic PNG smoke verified real download bytes, unchanged surrounding pixels, undo, clear-on-leave, and no network upload from the privacy editor. The original native frame and password-field integration is still open; this ports the blackout kernel, not full secure-field detection or unattended masking. Windows and FL Studio remain unverified.

## Draft 3 compatibility: search an existing OCR sidecar

Optionally choose a Tesseract TSV made from the exact original PNG at its original size, then type the text to locate and press Enter or choose Find text. Malformed UTF-8 is rejected rather than silently substituted. Select individual candidates to apply blackout rectangles, and review the exported image. The TSV cannot prove it belongs to this image: same-size screenshots can differ. Search can miss content. This tool does not produce or run OCR, capture anything, automate clicks, or upload the screenshot, text or TSV. All three are cleared when you leave Studio or change the image.

This ports the word-box parser, confidence floor and Unicode normalization from Draft 3 Opendive `src/core/ocr.ts` (SHA-256 `b6dcbdabed97ce96e0ae7c589800f94dcb0c2dc03c6d1095ac8c9cc94b2b3459`). The port uses exact contiguous phrases rather than fuzzy search, rejects malformed/out-of-image boxes and TSV page size mismatches, and limits the sidecar to 1 MiB. Native OCR and input automation were not imported.

Sidecar checkpoint: 49 automated tests passed (37 Node, 12 Python). Chromium at 390px verified that a candidate is inert until chosen, the real PNG export contains opaque black and preserves other pixels, and leaving Studio clears the text. No POST occurred while using the screenshot editor. Physical Windows remains unverified.

## Local support text review: Drafts 3 and 5

In **Workspace → Studio → Redact support text**, paste a short support note or log, optionally list exact sensitive text (one value per line), and preview the result before downloading a separate text file. Editing either input invalidates the preview. Clear the panel or leave Studio to discard the inputs; nothing is recorded or uploaded.

The browser-side port draws on OpenDive Draft 3's explicit secret matching (`src/core/scrub.ts`, SHA-256 `8c6328d38729263ec75102bb4232eec589225d42f5bab71b8cfe58c330a0dc34`) and Freefall Draft 5's origin-only URL handling (`src/freefall/redact.py`, SHA-256 `a4ecf18ecc090958ce161b8cfd6c377bdc5e6bb8189f9c1b1bce44a0cbe226cc`). It recognizes common credential strings, header lines, selected JSON field names and private-key blocks. It does not inspect the computer, clipboard, processes, environment variables or existing logs. This is best-effort redaction, not proof of anonymity; hostnames, custom secrets, personal information, and file paths can remain. Check the complete output before sharing.

64 automated checks passed (46 Node and 18 Python). Chromium verified at 390px that masked output bytes match the download, edits invalidate old output, tab changes clear the text, and no pasted text is transmitted. Native Windows remains unverified.
 
## Compare two screenshots (Draft 4)

In Workspace → Studio → Compare two screenshots, choose two same-size PNGs. The comparison reports the count, percentage, and rectangular extent of changed pixels. It defaults to the original LocalDive Draft 4 per-channel RGB threshold (ignore differences of 12 or less); turn that off for exact decoded pixel comparison. Alpha changes are always counted. PNGs are limited to 20 MiB each and 8,388,608 pixels each, with a 4096-pixel limit per axis. Comparison runs in the local Studio worker so PNG decoding and pixel scanning do not block the Workspace renderer. Cancel stops the worker and keeps the pair selected for retry; closing the panel or leaving Studio cancels the worker and clears selections.

The port covers only the still-image comparison idea from `src/localdive/perception/change.py`. It does not capture the screen, wait for a live screen to settle, cancel background tasks, filter caret or clock movement, transmit data, or infer that an action succeeded. Browser decoding can normalize color or transparent pixel data; exact mode compares decoded pixels, not files or metadata.

Linux verification: 56 Node and 21 Python checks passed. Real Chromium exercised the new comparison UI with synthetic separate PNGs, noise on/off, different dimensions, clear-on-leave, and no upload. A follow-up Chromium check verified cancellation on a delayed worker and confirmed the existing WAV worker paths still work. The existing opaque-blackout and export smoke also passed. No Windows or FL Studio qualification in this pass.

**Compare only a region:** enter whole-pixel X/Y and width/height measured from the PNG's top-left corner. Both images must contain the entire rectangle; an out-of-bounds rectangle is rejected rather than clipped or replaced by a full-image comparison. Counts and percentages apply to the selected region, and the changed bounds are still reported in full-image coordinates. The worker scans only the crop, after decoding each PNG. Chromium verified the known crop result and rejection of an oversized region with real in-memory PNGs.


An exact OCR search lists possible matches without applying a mask. Choose individual candidates or **Black out all N shown matches** to apply the displayed batch at once. Hover or focus an individual match to see an outline without changing the export. The full batch is rejected if it would exceed the region limit. Undo restores the last region or batch and returns its candidates to the active search; it never restores results from a superseded search. Review the visible preview and saved PNG before sharing; OCR can miss text and a same-size TSV does not prove it came from this screenshot.
