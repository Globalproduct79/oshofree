import { notFound } from 'next/navigation'
import { Box, EmptyState, LinkButton, MetricCard } from '@/components/og'
import { PageHead } from '@/components/shell/PageHead'
import { workspaceSharers } from '@/lib/activity'
import { SHARING } from '@/lib/copy-sharing'
import { db } from '@/lib/db'
import { fmt, longDate } from '@/lib/format'
import { MARKETS } from '@/lib/markets'
import { can, requireMember } from '@/lib/permissions'
import { MAX_SHARERS } from '@/lib/activity'

const P = SHARING.person

// One person of the audience (ADV: the number is the asset): who they are, when they became named, and —
// per campaign — what they shared on, how many friends opened and claimed, the rewards, and their
// friends' events with the market's timestamps. The full number shows to the roles that act on
// campaigns; a Viewer reads the page with the number masked.
export default async function PersonPage({ params }: { params: Promise<{ consumerId: string }> }) {
  const { consumerId } = await params
  const { workspace: ws, role } = await requireMember('view')
  const consumer = await db.consumer.findUnique({ where: { id: consumerId } })
  if (!consumer) notFound()
  // Only a person this workspace's campaigns reached is its business to open.
  const reached = await db.shareLink.findFirst({
    where: { consumerId, campaign: { workspaceId: ws.id } },
    select: { id: true },
  })
  if (!reached) notFound()
  const reveal = can(role, 'campaigns')
  const shown = reveal ? consumer.phone : `···${consumer.phone.replace(/\D/g, '').slice(-4)}`
  const { rows } = await workspaceSharers(ws.id, { sharer: `c:${consumer.id}`, limit: MAX_SHARERS })
  const totals = {
    campaigns: rows.length,
    opened: rows.reduce((a, r) => a + r.opened, 0),
    claimed: rows.reduce((a, r) => a + r.claimed, 0),
    shares: rows.filter((r) => r.via).length,
  }
  return (
    <>
      <PageHead
        crumb={[{ label: ws.name }, { label: SHARING.crumb, href: '/app/sharing' }, { label: P.crumb }]}
        title={shown}
        lead={P.lead}
        actions={
          <LinkButton variant="ghost" href="/app/sharing">
            {P.back}
          </LinkButton>
        }
      />
      <p className="stl">{P.joined(longDate(consumer.createdAt, MARKETS[consumer.country].timezone))}</p>
      <div className="mgrid m4">
        <MetricCard title={P.stats.campaigns} value={fmt(totals.campaigns)} sub={null} fill={100} />
        <MetricCard title={P.stats.shares} value={fmt(totals.shares)} sub={null} fill={100} />
        <MetricCard title={P.stats.friends} value={fmt(totals.opened)} sub={null} fill={100} />
        <MetricCard title={P.stats.claims} value={fmt(totals.claimed)} sub={null} fill={100} />
      </div>
      {rows.length === 0 && (
        <Box title={P.activity}>
          <EmptyState>{P.noLines}</EmptyState>
        </Box>
      )}
      {rows.map((r) => (
        <Box
          key={r.key}
          title={P.perCampaign(r.campaign)}
          sub={`${r.via ? P.sharedOn(r.via) : P.notSharedYet} · ${P.counts(r.opened, r.claimed)}${r.rewards ? ` · ${r.rewards}` : ''}`}
        >
          {r.lines.length ? (
            <div>
              {r.lines.map((l) => (
                <div key={l.key} className="lead" title={l.title ?? undefined}>
                  {l.text}
                </div>
              ))}
              {r.total > r.lines.length && <small style={{ color: 'var(--ink3)' }}>{P.moreLines(r.total - r.lines.length)}</small>}
            </div>
          ) : (
            <EmptyState>{P.noLines}</EmptyState>
          )}
        </Box>
      ))}
    </>
  )
}
