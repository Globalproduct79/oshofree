import Link from 'next/link'
import { Box, DataTable } from '@/components/og'
import { PageHead } from '@/components/shell/PageHead'
import { AudienceTable } from '@/components/sharing/AudienceTable'
import { Chains } from '@/components/sharing/Chains'
import { Channels } from '@/components/sharing/Channels'
import { LoopPanel } from '@/components/sharing/LoopPanel'
import { NetworkHero } from '@/components/sharing/NetworkHero'
import { SHARING } from '@/lib/copy-sharing'
import { db } from '@/lib/db'
import { fmt, usd } from '@/lib/format'
import { MARKETS } from '@/lib/markets'
import { can, requireMember } from '@/lib/permissions'
import { workspaceSharing } from '@/lib/reports'
import { audienceRows, audienceSegment, channelConversion, networkSummary, peopleWanted, topChains } from '@/lib/sharer-network'

const S = SHARING

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ''

// Sharing, campaign first (the brand's own order, 6 Dec): the hero is the audience as one number; the
// by-campaign table sits directly under it, so which campaign built what comes before the mechanics; the
// named audience (campaign scope, a segment per tab, a ?q= number search) takes the full width next; the
// loop, chains and channels close the page. Until a campaign has been live on Phoenix the by-campaign
// table holds one line saying so, with New campaign for those who can make one.
export default async function SharingPage({
  searchParams,
}: {
  searchParams?: Promise<{ segment?: string | string[]; people?: string | string[]; q?: string | string[]; c?: string | string[] }>
}) {
  const search = (await searchParams) ?? {}
  const { workspace: ws, role } = await requireMember('view')
  const segment = audienceSegment(one(search.segment))
  const shown = peopleWanted(search.people)
  // Full numbers are for the roles that act on campaigns (Owner, Manager, Global); a Viewer reads the
  // page with masked numbers and no number search (security review, 6 Dec 2026).
  const reveal = can(role, 'campaigns')
  const q = reveal ? one(search.q).trim().slice(0, 40) : ''
  const campaignId = one(search.c)
  const s = await workspaceSharing(ws.id)
  // Only campaigns this workspace really has can scope the audience; a pasted ?c= from elsewhere falls back to all.
  const scope = s.byCampaign.some((c) => c.id === campaignId) ? campaignId : ''
  const [network, audience, chains, channels, wentLive] = await Promise.all([
    networkSummary(ws.id),
    audienceRows(ws.id, { segment, limit: shown, q, campaignId: scope }),
    topChains(ws.id),
    channelConversion(ws.id),
    db.campaign.count({ where: { workspaceId: ws.id, status: { in: ['live', 'paused', 'ended'] } } }),
  ])

  const rows = s.byCampaign.map((c) => [
    <>
      <b>{c.name}</b>
      <br />
      <small style={{ color: 'var(--ink3)' }}>{`${c.brand} · ${MARKETS[c.country].name}`}</small>
    </>,
    fmt(c.shares),
    fmt(c.sOpens),
    fmt(c.sClaims),
    c.viral.toFixed(2),
    usd(c.rewardCents),
  ])

  return (
    <>
      <PageHead
        crumb={[{ label: ws.name }, { label: S.growth }, { label: S.crumb }]}
        title={S.title}
        lead={S.lead}
        actions={null}
      />
      <NetworkHero s={network} />
      <Box title={S.byCampaign.title}>
        <DataTable
          head={S.byCampaign.head}
          rows={wentLive > 0 ? rows : []}
          emptyText={
            <>
              {S.byCampaign.empty}
              {can(role, 'campaigns') && (
                <>
                  {' '}
                  <Link href="/app/campaigns/new">{S.byCampaign.newCampaign}</Link>
                </>
              )}
            </>
          }
          align={[undefined, 'right', 'right', 'right', 'right', 'right']}
          rowHref={(i) => `/app/campaigns/${s.byCampaign[i].id}`}
        />
      </Box>
      <div className="aud">
        <AudienceTable
          rows={audience.rows}
          counts={audience.counts}
          segment={segment}
          shown={shown}
          q={q}
          campaignId={scope}
          campaigns={s.byCampaign.map(({ id, name }) => ({ id, name }))}
          reveal={reveal}
        />
      </div>
      <div className="two">
        <div>
          <LoopPanel shares={s.shares} sOpens={s.sOpens} sClaims={s.sClaims} opens={s.opens} pointsPerShare={ws.pointsPerShare} />
          <Chains chains={chains} reveal={reveal} />
        </div>
        <div>
          <Channels rows={channels} />
        </div>
      </div>
    </>
  )
}
