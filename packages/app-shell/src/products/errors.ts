/** Plain-language errors for product and category saves (v0.14.0). */
export function productSaveError(error: unknown): string {
  const e = error as { code?: string } | null
  if (e?.code === 'unavailable' || e?.code === 'failed-precondition') {
    return 'No connection right now. Check your data or Wi-Fi and try again.'
  }
  if (e?.code === 'permission-denied') {
    return 'That change isn’t allowed. Check the details, or log out and in again.'
  }
  return 'That didn’t save. Please try again.'
}
