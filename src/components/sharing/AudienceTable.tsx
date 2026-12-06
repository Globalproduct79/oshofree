import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { Box, DataTable, LinkButton } from '@/components/og'
import { SHARING } from '@/lib/copy-sharing'
import { fmt, shortDate } from '@/lib/format'
import { audienceQuery, type AudienceQuery, type AudienceSegment, type PageSize } from '@/lib/audience-params'
import type { AudienceRow } from '@/lib/sharer-network'
import { AudienceFilters, type AudienceCampaign } from './AudienceFilters'

const A = SHARING.audience
const STATUSES = ['pending', 'paid', 'held', 'blocked'] as const
// The status pill colours: held and blocked borrow the amber and red pills.
const PILL = { pending: 'st-pending', paid: 'st-paid', held: 'st-paused', blocked: 'st-rejected' } as const

// Up to two counts, the most numerous status first; a dash when the person has no rewards.
function Rewards({ r }: { r: AudienceRow['rewards'] }) {
  const top = STATUSES.filter((k) => r[k] > 0)
    .sort((a, b) => r[b] - r[a])
    .slice(0, 2)
  if (!top.length) return <>—</>
  return (
    <>
      {top.map((k) => (
        <span key={k} className={`st ${PILL[k]}`} style={{ marginRight: 6 }}>{`${fmt(r[k])} ${A.rewards[k]}`}</span>
      ))}
    </>
  )
}

// The person as the brand knows them so far: the name leads once they have given one; the number is
// plain text (identity, not a link) — the row's action lives in its View button.
function Person({ r, reveal }: { r: AudienceRow; reveal: boolean }) {
  const number = reveal ? r.phone : r.phoneMasked
  // The name is identity too: it masks with the number (the pages also strip it server-side).
  if (!reveal || !r.name) return <>{number}</>
  return (
    <>
      <b>{r.name}</b>
      <br />
      <small style={{ color: 'var(--ink3)' }}>{number}</small>
    </>
  )
}

// Which page numbers show: every page up to seven; past that, the first, the last, and the current
// page's neighbours, with gaps as ellipses.
function pageList(page: number, pages: number): (number | '…')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const want = new Set([1, 2, page - 1, page, page + 1, pages - 1, pages].filter((n) => n >= 1 && n <= pages))
  const out: (number | '…')[] = []
  for (let n = 1; n <= pages; n++) {
    if (want.has(n)) out.push(n)
    else if (out[out.length - 1] !== '…') out.push('…')
  }
  return out
}

function Pager({ at, page, pages }: { at: AudienceQuery; page: number; pages: number }) {
  if (pages <= 1) return null
  return (
    <nav className="pager" aria-label={A.pager.label}>
      {page > 1 && (
        <Link className="pg" href={audienceQuery({ ...at, page: page - 1 })} aria-label={A.pager.prev}>
          <ChevronLeft size={16} aria-hidden="true" />
        </Link>
      )}
      {pageList(page, pages).map((n, i) =>
        n === '…' ? (
          <span key={`e${i}`} className="pg gap">
            …
          </span>
        ) : (
          <Link key={n} className="pg" href={audienceQuery({ ...at, page: n })} aria-current={n === page ? 'page' : undefined}>
            {n}
          </Link>
        ),
      )}
      {page < pages && (
        <Link className="pg" href={audienceQuery({ ...at, page: page + 1 })} aria-label={A.pager.next}>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      )}
    </nav>
  )
}

// The named people the offers built: one toolbar line of filters (multi-campaign, segment, number
// search, rows per page, Download on the right), numbered pages, the row's action at its end — View
// opens the person as a right-hand drawer over this table, filters intact.
export function AudienceTable({
  rows,
  counts,
  segment,
  page,
  pages,
  q,
  selected,
  per,
  campaigns,
  reveal,
}: {
  rows: AudienceRow[]
  counts: Record<AudienceSegment, number>
  segment: AudienceSegment
  page: number
  pages: number
  q: string
  selected: string[]
  per: PageSize
  campaigns: AudienceCampaign[]
  // Full numbers, the number search and the download are for the roles that act on campaigns.
  reveal: boolean
}) {
  const at: AudienceQuery = { segment, q, selected, per, page }
  return (
    // Action seam: push lands here (design doc 6 Dec 2026); no dead controls until it does.
    <Box title={A.title} actions={null}>
      <AudienceFilters campaigns={campaigns} counts={counts} segment={segment} selected={selected} q={q} per={per} reveal={reveal} />
      <DataTable
        head={A.head}
        emptyText={q ? A.noMatch : A.empty}
        align={[undefined, 'right', 'right', 'right', 'right', undefined, 'right', 'right']}
        rows={rows.map((r) => [
          <Person key="p" r={r} reveal={reveal} />,
          fmt(r.campaigns),
          fmt(r.shares),
          fmt(r.friendsBrought),
          fmt(r.claimsCaused),
          <Rewards key="rw" r={r.rewards} />,
          r.lastActiveAt ? shortDate(r.lastActiveAt) : '—',
          <LinkButton key="v" href={audienceQuery({ ...at, person: r.consumerId })} variant="ghost" size="s">
            {A.view}
          </LinkButton>,
        ])}
      />
      <Pager at={at} page={page} pages={pages} />
    </Box>
  )
}
