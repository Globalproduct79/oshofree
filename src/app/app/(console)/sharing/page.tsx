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
import { audienceQuery, pageWanted } from '@/lib/audience-params'
import { Drawer } from '@/components/og'
import { PersonStory } from '@/components/sharing/PersonStory'
import { MAX_SHARERS, workspaceSharers } from '@/lib/activity'
import { audienceRows, audienceSegment, channelConversion, networkSummary, perWanted, topChains } from '@/lib/sharer-network'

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
  searchParams?: Promise<{ segment?: string | string[]; page?: string | string[]; q?: string | string[]; c?: string | string[]; per?: string | string[]; person?: string | string[] }>
}) {
  const search = (await searchParams) ?? {}
  const { workspace: ws, role } = await requireMember('view')
  const segment = audienceSegment(one(search.segment))
  const per = perWanted(search.per)
  const pageNo = pageWanted(search.page)
  // Full numbers are for the roles that act on campaigns (Owner, Manager, Global); a Viewer reads the
  // page with masked numbers and no number search (security review, 6 Dec 2026).
  const reveal = can(role, 'campaigns')
  const q = reveal ? one(search.q).trim().slice(0, 40) : ''
  const s = await workspaceSharing(ws.id)
  // ?c= multi-selects campaigns (comma-separated); only this workspace's own survive the parse.
  const own = new Set(s.byCampaign.map((c) => c.id))
  const selected = one(search.c).split(',').filter((id) => own.has(id))
  const personId = one(search.person)
  const [network, audience, chains, channels, wentLive, person] = await Promise.all([
    networkSummary(ws.id),
    audienceRows(ws.id, { segment, limit: per, page: pageNo, q, campaignIds: selected }),
    topChains(ws.id),
    channelConversion(ws.id),
    db.campaign.count({ where: { workspaceId: ws.id, status: { in: ['live', 'paused', 'ended'] } } }),
    personId
      ? db.consumer.findFirst({ where: { id: personId, shareLinks: { some: { campaign: { workspaceId: ws.id } } } } })
      : null,
  ])
  const personRows = person ? (await workspaceSharers(ws.id, { sharer: `c:${person.id}`, limit: MAX_SHARERS })).rows : []
  const closeHref = audienceQuery({ segment, q, selected, per, page: audience.page })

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
          rows={reveal ? audience.rows : audience.rows.map((r) => ({ ...r, name: null }))}
          counts={audience.counts}
          segment={segment}
          page={audience.page}
          pages={audience.pages}
          q={q}
          selected={selected}
          per={per}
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
      {person && (
        <Drawer title={SHARING.person.crumb} closeHref={closeHref === '?' ? '/app/sharing' : closeHref}>
          <PersonStory consumer={reveal ? person : { ...person, name: null }} rows={personRows} reveal={reveal} />
        </Drawer>
      )}
    </>
  )
}
