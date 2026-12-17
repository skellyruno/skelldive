# Draft 3 port: local PNG blackout

In **Workspace → Studio → Redact a support screenshot**, choose a PNG, drag over a sensitive area, or enter original-pixel coordinates. Review the opaque black rectangles and save a new `SkellDive-redacted.png`. The original remains unchanged. Open the saved copy before sharing and check everything you intend to hide.

This ports Opendive Draft 3's actual `blackoutBitmap` idea from `src/core/frameGuard.ts` (SHA-256 `0a9ac9643656d18c318cbed69dc3dc05cdcfced0e385003a224fd25d84c4ebfe`). The output overwrites RGBA pixels directly and re-encodes the PNG; it does not save a reversible overlay. Coordinates are clipped and rounded outward, invalid selections fail closed, and the UI adds a 2-pixel margin. Main UI limits files to PNG, 20 MiB and no more than 4096 × 4096. No screenshot acquisition, automatic password detection, uploaded pixels, logging, or connection to an agent is introduced. Clearing or leaving Studio discards the local editor state.

## Evidence

46 automated tests passed (34 Node, 12 Python). Chromium synthetic PNG smoke verified real download bytes, unchanged surrounding pixels, undo, clear-on-leave, and no network upload from the privacy editor. The original native frame and password-field integration is still open; this ports the blackout kernel, not full secure-field detection or unattended masking. Windows and FL Studio remain unverified.
