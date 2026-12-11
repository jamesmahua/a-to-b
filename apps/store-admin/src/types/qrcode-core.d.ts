/**
 * Types for the core QR encoder in the `qrcode` package. We import only this
 * part: it's pure JavaScript (no Node file or PNG code), so it runs the same on
 * Android, iOS and in the browser.
 */
declare module 'qrcode/lib/core/qrcode' {
  export interface QRCodeModules {
    size: number
    get(row: number, col: number): number | boolean
  }
  export function create(
    text: string,
    options?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H' },
  ): { modules: QRCodeModules }
}
