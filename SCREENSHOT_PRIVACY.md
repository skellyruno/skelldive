# Draft 3 port: local PNG blackout

In **Workspace → Studio → Redact a support screenshot**, choose a PNG, drag over a sensitive area, or enter original-pixel coordinates. Review the opaque black rectangles and save a new `SkellDive-redacted.png`. The original remains unchanged. Open the saved copy before sharing and check everything you intend to hide.

This ports Opendive Draft 3's actual `blackoutBitmap` idea from `src/core/frameGuard.ts` (SHA-256 `0a9ac9643656d18c318cbed69dc3dc05cdcfced0e385003a224fd25d84c4ebfe`). The output overwrites RGBA pixels directly and re-encodes the PNG; it does not save a reversible overlay. Coordinates are clipped and rounded outward, invalid selections fail closed, and the UI adds a 2-pixel margin. Main UI limits files to PNG, 20 MiB and no more than 4096 × 4096. No screenshot acquisition, automatic password detection, uploaded pixels, logging, or connection to an agent is introduced. Clearing or leaving Studio discards the local editor state.

## Evidence

46 automated tests passed (34 Node, 12 Python). Chromium synthetic PNG smoke verified real download bytes, unchanged surrounding pixels, undo, clear-on-leave, and no network upload from the privacy editor. The original native frame and password-field integration is still open; this ports the blackout kernel, not full secure-field detection or unattended masking. Windows and FL Studio remain unverified.

## Draft 3 compatibility: search an existing OCR sidecar

Optionally choose a Tesseract TSV made from the exact original PNG at its original size, then type the text to locate. Select individual candidates to apply blackout rectangles, and review the exported image. The TSV cannot prove it belongs to this image: same-size screenshots can differ. Search can miss content. This tool does not produce or run OCR, capture anything, automate clicks, or upload the screenshot, text or TSV. All three are cleared when you leave Studio or change the image.

This ports the word-box parser, confidence floor and Unicode normalization from Draft 3 Opendive `src/core/ocr.ts` (SHA-256 `b6dcbdabed97ce96e0ae7c589800f94dcb0c2dc03c6d1095ac8c9cc94b2b3459`). The port uses exact contiguous phrases rather than fuzzy search, rejects malformed/out-of-image boxes and TSV page size mismatches, and limits the sidecar to 1 MiB. Native OCR and input automation were not imported.

Sidecar checkpoint: 49 automated tests passed (37 Node, 12 Python). Chromium at 390px verified that a candidate is inert until chosen, the real PNG export contains opaque black and preserves other pixels, and leaving Studio clears the text. No POST occurred while using the screenshot editor. Physical Windows remains unverified.
