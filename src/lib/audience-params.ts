// The audience table's URL vocabulary, importable from client components: no database here.

// The page sizes the audience table offers; anything else falls back to the default.
export const PAGE_SIZES = [10, 20, 50, 100] as const
export type PageSize = (typeof PAGE_SIZES)[number]

export type AudienceSegment = 'all' | 'sharers' | 'converters' | 'repeat'

// 1-based page number from the URL; garbage falls back to the first page.
export function pageWanted(v: string | string[] | undefined): number {
  const n = Number(Array.isArray(v) ? v[0] : v)
  return Number.isInteger(n) && n >= 1 ? n : 1
}

export type AudienceQuery = { segment: AudienceSegment; q: string; selected: string[]; per: PageSize; page?: number; person?: string }

// One query string carrying the audience's whole state; page 1 and the defaults stay out of the URL.
export const audienceQuery = ({ segment, q, selected, per, page, person }: AudienceQuery): string => {
  const p = new URLSearchParams()
  if (segment !== 'all') p.set('segment', segment)
  if (q) p.set('q', q)
  if (selected.length) p.set('c', selected.join(','))
  if (per !== 20) p.set('per', String(per))
  if (page && page > 1) p.set('page', String(page))
  if (person) p.set('person', person)
  const s = p.toString()
  return s ? `?${s}` : '?'
}
