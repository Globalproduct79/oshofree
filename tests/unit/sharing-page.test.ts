import type { CampaignStatus, Prisma } from '@prisma/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SharingPage from '@/app/app/(console)/sharing/page'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

vi.mock('@/lib/auth', () => ({ auth: vi.fn(), signOut: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
const jar = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }))
vi.mock('next/navigation', async (o) => ({ ...(await o<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => '/app/sharing' }))
vi.mock('next/headers', () => ({ cookies: async () => jar }))

let seq = 0
const next = () => ++seq
const at = (iso: string) => new Date(iso)

function mkCampaign(workspaceId: string, name: string, status: CampaignStatus, o: Partial<Prisma.CampaignUncheckedCreateInput> = {}) {
  return db.campaign.create({
    data: {
      workspaceId, name, brand: 'Kola Bright', country: 'NG', category: 'Food & drink', headline: `${name} headline`,
      description: 'd', placement: 'card', redeemMethod: 'code', budgetUsd: 100, shareRewardLabel: 'r', status,
      startsAt: at('2026-11-06T23:00:00Z'), endsAt: at('2026-11-20T23:00:00Z'), ...o,
    },
  })
}

const text = (markup: string) =>
  markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')

async function setup(o: { pointsPerShare?: number } = {}) {
  const ws = await db.workspace.create({ data: { name: 'Kola Bright', type: 'Brand', country: 'NG', status: 'approved', ...o } })
  const user = await db.user.create({ data: { email: `u${next()}@x.test`, name: 'Tunde Okafor', passwordHash: 'x' } })
  await db.workspaceMember.create({ data: { userId: user.id, workspaceId: ws.id, role: 'Owner' } })
  vi.mocked(auth).mockResolvedValue({ user: { id: user.id, isGlobalAdmin: false }, expires: '' } as never)
  jar.get.mockImplementation((k: string) => (k === 'of_ws' ? { value: ws.id } : undefined))
  return ws
}

async function page(search: { segment?: string; people?: string; page?: string; person?: string } = {}) {
  const markup = renderToStaticMarkup(await SharingPage({ searchParams: Promise.resolve(search) }))
  return { markup, text: text(markup) }
}

// A live campaign with 5 shares (3 WhatsApp, 1 Facebook, 1 X) and an ended one with 1 SMS share.
async function seed(wsId: string) {
  const phoenix = await db.channel.create({ data: { key: 'phoenix', name: 'Phoenix', apiKeyHash: 'h', isLive: true } })
  const live = await mkCampaign(wsId, 'Buy 2 get 1', 'live')
  const ended = await mkCampaign(wsId, 'August multipack', 'ended', { country: 'KE', startsAt: at('2026-08-01T00:00:00Z'), endsAt: at('2026-08-15T00:00:00Z') })
  const link = (c: { id: string }, depth: number, via?: 'whatsapp' | 'facebook' | 'x' | 'sms', parentId?: string) =>
    db.shareLink.create({ data: { code: `L${next()}`, campaignId: c.id, channelId: phoenix.id, depth, sharerType: depth === 0 ? 'Root' : 'Channel', parentId, via, sharerSessionId: `s${next()}` } })
  const root = await link(live, 0)
  const sent = [] as { id: string }[]
  for (const via of ['whatsapp', 'whatsapp', 'whatsapp', 'facebook', 'x'] as const) sent.push(await link(live, 1, via, root.id))
  const rootE = await link(ended, 0)
  const sentE = await link(ended, 1, 'sms', rootE.id)
  await db.linkEvent.create({ data: { linkId: sent[0].id, type: 'Claim', visitorId: 'v-claim', ipHash: 'i', userAgent: 'u', at: at('2026-11-10T11:00:00Z') } })
  const opens = (linkId: string, n: number) =>
    db.linkEvent.createMany({ data: Array.from({ length: n }, () => ({ linkId, type: 'Open' as const, visitorId: `v${next()}`, ipHash: 'i', userAgent: 'u', at: at('2026-11-10T10:00:00Z') })) })
  const tunde = await db.consumer.create({ data: { phone: '+2348031234567', country: 'NG' } })
  await db.shareLink.update({ where: { id: sent[0].id }, data: { consumerId: tunde.id } })
  await opens(sent[0].id, 4)
  await opens(sentE.id, 2)
  const channelEvents = (c: { id: string }, type: 'Open', n: number) =>
    db.channelEvent.createMany({ data: Array.from({ length: n }, () => ({ campaignId: c.id, channelId: phoenix.id, type, sessionId: `s${next()}`, at: at('2026-11-10T10:00:00Z'), dedupeKey: `e${next()}` })) })
  await channelEvents(live, 'Open', 10)
  await channelEvents(ended, 'Open', 10)
  const payout = (c: { id: string }, linkId: string, status: 'paid' | 'pending', cents: number) =>
    db.rewardPayout.create({ data: { campaignId: c.id, workspaceId: wsId, shareLinkId: linkId, claimEventKey: `claim${next()}`, amountLocal: 50, amountCents: cents, status } })
  await payout(live, sent[0].id, 'paid', 30)
  await payout(live, sent[1].id, 'pending', 30)
  await payout(ended, sentE.id, 'paid', 40)
  for (const [c, cents] of [[live, -6000], [ended, -4000]] as const)
    await db.ledgerEntry.create({ data: { workspaceId: wsId, campaignId: c.id, kind: 'reward', amountCents: cents, at: at('2026-11-10T10:00:00Z'), description: 'x' } })
  await db.pointsLedger.createMany({ data: [{ campaignId: live.id, points: 20 }, { campaignId: ended.id, points: 10 }] })
  return { live, ended, tunde }
}

beforeEach(() => vi.clearAllMocks())

describe('Sharing page', () => {
  it('renders hero, segments, chains and the by-campaign table for a seeded workspace', async () => {
    const ws = await setup()
    const { live, ended } = await seed(ws.id)
    const { markup, text: t } = await page()
    expect(t).toContain('Kola Bright › Growth › Sharing')
    expect(t).toContain('Your network')
    expect(t).toContain('Your audience')
    expect(t).toContain('Chains')
    expect(t).toContain('Channels that convert')
    // The chain row: Tunde's FULL number (the brand's audience is never masked to it, 6 Dec) with the campaign.
    expect(t).toContain('+2348031234567 Buy 2 get 1')
    expect(t).toContain('Buy 2 get 1 Kola Bright · Nigeria 5 4 2 0.40 $60')
    expect(t).toContain('August multipack Kola Bright · Kenya 1 2 1 0.20 $40')
    // The full number IS the product: it must appear in the audience table and be searchable.
    expect(markup).toMatch(/8031234567/)
    expect(markup).toContain('Search by phone number')
    for (const c of [live, ended]) expect(markup).toContain(`data-href="/app/campaigns/${c.id}"`)
    // Section order, campaign first (6 Dec): head, hero, by campaign, audience (full width), then loop, chains | channels.
    const at = ['Your network', 'By campaign', 'Your audience', 'The loop', 'Chains', 'Channels that convert'].map((h) => t.indexOf(h))
    expect(at.every((n) => n >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
  })

  it('an empty workspace renders every empty state without NaN', async () => {
    await setup()
    const { markup, text: t } = await page()
    expect(markup).not.toContain('NaN')
    expect(t).toContain('Your network')
    expect(t).toContain('No chains yet.')
    expect(t).toContain('No named people yet.')
    expect(t).toContain('No shares yet.')
    expect(t).toContain('Campaign Shares Friend opens Friend claims Viral Rewards No shares yet. Shares start once a campaign is live on Phoenix. New campaign')
  })

  it('garbage searchParams fall back', async () => {
    const ws = await setup()
    await seed(ws.id)
    const { markup, text: t } = await page({ segment: 'nope', people: '-5' })
    // Nothing is pressed: the segment fell back to All and no campaign is selected.
    expect((markup.match(/aria-pressed="true"/g) ?? []).length).toBe(0)
    expect(t).toContain('All campaigns')
  })

  it('?person= opens the right-hand drawer with their story; a stranger is ignored', async () => {
    const ws = await setup()
    const { tunde } = await seed(ws.id)
    const { markup, text: t } = await page({ person: tunde.id })
    expect(markup).toContain('class="drawer"')
    expect(t).toContain('+2348031234567')
    expect(t).toContain('Named on')
    const none = await page({ person: 'nope' })
    expect(none.markup).not.toContain('class="drawer"')
  })

  it('a valid segment selects its pill', async () => {
    const ws = await setup()
    await seed(ws.id)
    const { markup } = await page({ segment: 'sharers' })
    expect(markup).toContain('Sharers')
    expect(markup).toMatch(/<button[^>]*aria-pressed="true"[^>]*>Sharers|<button[^>]*>Sharers[\s\S]{0,120}aria-pressed="true"/)
  })
})
