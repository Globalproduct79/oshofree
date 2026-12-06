import Link from 'next/link'
import { Box, DataTable, LinkButton } from '@/components/og'
import { SHARING } from '@/lib/copy-sharing'
import { fmt, shortDate } from '@/lib/format'
import type { AudienceRow, AudienceSegment } from '@/lib/sharer-network'

const A = SHARING.audience
const SEGMENTS: readonly AudienceSegment[] = ['all', 'sharers', 'converters', 'repeat']
const STATUSES = ['pending', 'paid', 'held', 'blocked'] as const
// The status pill colours: held and blocked borrow the amber and red pills.
const PILL = { pending: 'st-pending', paid: 'st-paid', held: 'st-paused', blocked: 'st-rejected' } as const

const href = (segment: AudienceSegment, people?: number) => {
  const q = new URLSearchParams()
  if (segment !== 'all') q.set('segment', segment)
  if (people) q.set('people', String(people))
  const s = q.toString()
  return s ? `?${s}` : '?'
}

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

// The named people the offers built: a segment per tab, one row per person.
export function AudienceTable({
  rows,
  counts,
  segment,
  shown,
}: {
  rows: AudienceRow[]
  counts: Record<AudienceSegment, number>
  segment: AudienceSegment
  shown: number
}) {
  return (
    // Action seam: push lands here (design doc 6 Dec 2026); no dead controls until it does.
    <Box title={A.title} actions={null}>
      <div className="pills">
        {SEGMENTS.map((k) => (
          <Link key={k} href={href(k)} className="pill" aria-pressed={k === segment}>
            {A.tabs[k]}
            <i>{fmt(counts[k])}</i>
          </Link>
        ))}
      </div>
      <DataTable
        head={A.head}
        emptyText={A.empty}
        align={[undefined, 'right', 'right', 'right', 'right', undefined, 'right']}
        rows={rows.map((r) => [
          r.phoneMasked,
          fmt(r.campaigns),
          fmt(r.shares),
          fmt(r.friendsBrought),
          fmt(r.claimsCaused),
          <Rewards key="rw" r={r.rewards} />,
          r.lastActiveAt ? shortDate(r.lastActiveAt) : '—',
        ])}
      />
      {rows.length < counts[segment] && (
        <LinkButton href={href(segment, shown + 30)} variant="ghost" size="s">
          {A.more}
        </LinkButton>
      )}
    </Box>
  )
}
