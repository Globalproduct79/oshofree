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

// Sharing: the network the offers built. The hero is the audience as one number; the named audience (a segment per tab,
// ?segment= and ?people=) takes the full width under it; below, the loop and the chains sit beside the channels that
// convert and the by-campaign table. Until a campaign has been live on Phoenix that table holds one line saying so, with New campaign
// for those who can make one.
export default async function SharingPage({
  searchParams,
}: {
  searchParams?: Promise<{ segment?: string | string[]; people?: string | string[] }>
}) {
  const search = (await searchParams) ?? {}
  const { workspace: ws, role } = await requireMember('view')
  const segment = audienceSegment(Array.isArray(search.segment) ? search.segment[0] : search.segment)
  const shown = peopleWanted(search.people)
  const [s, network, audience, chains, channels, wentLive] = await Promise.all([
    workspaceSharing(ws.id),
    networkSummary(ws.id),
    audienceRows(ws.id, { segment, limit: shown }),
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
      <div className="aud">
        <AudienceTable rows={audience.rows} counts={audience.counts} segment={segment} shown={shown} />
      </div>
      <div className="two">
        <div>
          <LoopPanel shares={s.shares} sOpens={s.sOpens} sClaims={s.sClaims} opens={s.opens} pointsPerShare={ws.pointsPerShare} />
          <Chains chains={chains} />
        </div>
        <div>
          <Channels rows={channels} />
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
        </div>
      </div>
    </>
  )
}
