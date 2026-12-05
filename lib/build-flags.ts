/**
 * Build-time switches for CI's staging APK only (.github/workflows/android.yml builds it with these set, next to the
 * release APK, and checks the release bundle carries none of them). Expo inlines EXPO_PUBLIC_* only on direct
 * `process.env.X` access, so keep that exact form.
 */
const ocrDump = process.env.EXPO_PUBLIC_OCR_DUMP

/** Log every OCR read as "chenh-ocr" lines (features/scan/ocr-dump.ts) so CI keeps the real ML Kit output. */
export const OCR_DUMP: boolean = ocrDump === '1'
