/** Preserve the legacy full-page cache while isolating dashboard and paginated reads. */
export function photoCacheKey(albumId: string, params: { limit?: number; offset?: number } = {}): string {
  if (params.limit === undefined && params.offset === undefined) return `photos:${albumId}`;
  return `photos:${albumId}:${params.limit ?? 60}:${params.offset ?? 0}`;
}
