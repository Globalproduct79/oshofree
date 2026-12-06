import { Search } from 'lucide-react'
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

// A campaign the filter pills can scope to.
export type AudienceCampaign = { id: string; name: string }

type Query = { segment: AudienceSegment; q: string; campaignId: string; people?: number }

// One link target carrying every active filter; paging resets whenever a filter changes (`people` only
// survives through Show more, which passes it explicitly).
const href = ({ segment, q, campaignId, people }: Query) => {
  const p = new URLSearchParams()
  if (segment !== 'all') p.set('segment', segment)
  if (q) p.set('q', q)
  if (campaignId) p.set('c', campaignId)
  if (people) p.set('people', String(people))
  const s = p.toString()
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

// The named people the offers built: a campaign scope, a segment per tab, a number search, one row per
// person — with the full number shown, because this audience is what the brand paid for.
export function AudienceTable({
  rows,
  counts,
  segment,
  shown,
  q,
  campaignId,
  campaigns,
  reveal,
}: {
  rows: AudienceRow[]
  counts: Record<AudienceSegment, number>
  segment: AudienceSegment
  shown: number
  q: string
  campaignId: string
  campaigns: AudienceCampaign[]
  // Full numbers and the number search are for the roles that act on campaigns; a Viewer reads masked rows.
  reveal: boolean
}) {
  const at = { segment, q, campaignId }
  return (
    // The action seam's first occupant: the filtered audience leaves as a CSV, for the roles that may
    // take the numbers out. Push lands beside it later (design doc 6 Dec 2026); still no dead controls.
    <Box
      title={A.title}
      actions={
        reveal ? (
          <LinkButton href={`/app/sharing/export${href(at)}`} variant="ghost" size="s">
            {A.export}
          </LinkButton>
        ) : null
      }
    >
      {campaigns.length > 1 && (
        <div className="pills">
          <Link href={href({ ...at, campaignId: '' })} className="pill" aria-pressed={campaignId === ''}>
            {A.allCampaigns}
          </Link>
          {campaigns.map((c) => (
            <Link key={c.id} href={href({ ...at, campaignId: c.id })} className="pill" aria-pressed={c.id === campaignId}>
              {c.name}
            </Link>
          ))}
        </div>
      )}
      <div className="pills">
        {SEGMENTS.map((k) => (
          <Link key={k} href={href({ ...at, segment: k })} className="pill" aria-pressed={k === segment}>
            {A.tabs[k]}
            <i>{fmt(counts[k])}</i>
          </Link>
        ))}
      </div>
      {reveal && (
        <form method="get" className="find" role="search">
          {segment !== 'all' && <input type="hidden" name="segment" value={segment} />}
          {campaignId && <input type="hidden" name="c" value={campaignId} />}
          <Search size={16} aria-hidden="true" />
          <input type="search" name="q" defaultValue={q} placeholder={A.search} aria-label={A.search} />
        </form>
      )}
      <DataTable
        head={A.head}
        emptyText={q ? A.noMatch : A.empty}
        align={[undefined, 'right', 'right', 'right', 'right', undefined, 'right']}
        rows={rows.map((r) => [
          // The number opens the person's own page: their shares, their friends' opens and claims, timed.
          <Link key="p" href={`/app/sharing/${r.consumerId}`}>{reveal ? r.phone : r.phoneMasked}</Link>,
          fmt(r.campaigns),
          fmt(r.shares),
          fmt(r.friendsBrought),
          fmt(r.claimsCaused),
          <Rewards key="rw" r={r.rewards} />,
          r.lastActiveAt ? shortDate(r.lastActiveAt) : '—',
        ])}
      />
      {rows.length < counts[segment] && (
        <LinkButton href={href({ ...at, people: shown + 30 })} variant="ghost" size="s">
          {A.more}
        </LinkButton>
      )}
    </Box>
  )
}
