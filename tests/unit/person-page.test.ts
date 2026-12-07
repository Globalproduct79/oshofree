import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PersonPage from '@/app/app/(console)/sharing/[consumerId]/page'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

vi.mock('@/lib/auth', () => ({ auth: vi.fn(), signOut: vi.fn() }))
const jar = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => jar }))

let seq = 0
const next = () => ++seq
const text = (m: string) => m.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

async function setup(role: 'Owner' | 'Viewer' = 'Owner') {
  const ws = await db.workspace.create({ data: { name: 'Kola Bright', type: 'Brand', country: 'NG', status: 'approved' } })
  const user = await db.user.create({ data: { email: `u${next()}@x.test`, name: 'T', passwordHash: 'x' } })
  await db.workspaceMember.create({ data: { userId: user.id, workspaceId: ws.id, role } })
  vi.mocked(auth).mockResolvedValue({ user: { id: user.id, isGlobalAdmin: false }, expires: '' } as never)
  jar.get.mockImplementation((k: string) => (k === 'of_ws' ? { value: ws.id } : undefined))
  return ws
}

// A named sharer on one campaign: one WhatsApp share link, one friend open and one claim on it.
async function seed(wsId: string) {
  const phoenix = await db.channel.create({ data: { key: 'phoenix', name: 'Phoenix', apiKeyHash: 'h', isLive: true } })
  const c = await db.campaign.create({
    data: {
      workspaceId: wsId, name: 'Eid Data', brand: 'B', country: 'NG', category: 'Food & drink', headline: 'h', description: 'd',
      placement: 'card', redeemMethod: 'code', budgetUsd: 100, shareRewardLabel: 'r', status: 'live',
      startsAt: new Date('2026-11-01T00:00:00Z'), endsAt: new Date('2026-12-20T00:00:00Z'),
    },
  })
  const sharer = await db.consumer.create({ data: { phone: '+2348031230009', country: 'NG', createdAt: new Date('2026-11-10T09:00:00Z') } })
  const l = await db.shareLink.create({
    data: { code: `L${next()}`, campaignId: c.id, channelId: phoenix.id, depth: 1, sharerType: 'Consumer', consumerId: sharer.id, via: 'whatsapp' },
  })
  await db.linkEvent.create({ data: { linkId: l.id, type: 'Open', visitorId: 'f1', ipHash: 'i', userAgent: 'u', at: new Date('2026-11-12T10:30:00Z') } })
  const claim = await db.linkEvent.create({ data: { linkId: l.id, type: 'Claim', visitorId: 'f1', ipHash: 'i', userAgent: 'u', at: new Date('2026-11-12T11:15:00Z') } })
  // A friend's claim counts once its payout is keyed by the claim event (the friendClaim join).
  await db.rewardPayout.create({
    data: {
      campaignId: c.id, workspaceId: wsId, shareLinkId: l.id, sharerConsumerId: sharer.id, claimEventKey: claim.id,
      amountLocal: 50, amountCents: 3, status: 'paid', createdAt: new Date('2026-11-12T11:15:00Z'),
    },
  })
  return { sharer, campaign: c }
}

const page = async (id: string) => text(renderToStaticMarkup(await PersonPage({ params: Promise.resolve({ consumerId: id }) })))

describe('Person page', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the full number, the joined date, the campaign line and timed friend events', async () => {
    const ws = await setup('Owner')
    const { sharer } = await seed(ws.id)
    const t = await page(sharer.id)
    expect(t).toContain('+2348031230009')
    expect(t).toContain('Named on 10 Nov 2026')
    expect(t).toContain('Eid Data')
    expect(t).toContain('Shared on WhatsApp')
    expect(t).toContain('1 friend opens · 1 claims')
    // Market-time stamps on the friends' events (Africa/Lagos is UTC+1).
    expect(t).toContain('12 Nov, 11:30')
    expect(t).toMatch(/50 airtime/)
  })

  it('a named person heads with an initials badge, never the written-out name', async () => {
    const ws = await setup('Owner')
    const { sharer } = await seed(ws.id)
    await db.consumer.update({ where: { id: sharer.id }, data: { name: 'Adaeze Obi' } })
    const m = renderToStaticMarkup(await PersonPage({ params: Promise.resolve({ consumerId: sharer.id }) }))
    expect(m).toContain('title="Adaeze Obi"') // the full name survives as the badge's hover
    expect(m).toContain('>AO<')
    expect(text(m)).not.toContain('Adaeze Obi')
  })

  it('a Viewer sees the number masked', async () => {
    const ws = await setup('Viewer')
    const { sharer } = await seed(ws.id)
    const t = await page(sharer.id)
    expect(t).toContain('···0009')
    expect(t).not.toContain('+2348031230009')
  })

  it("a consumer another workspace's campaigns reached is not found here", async () => {
    const ws = await setup('Owner')
    await seed(ws.id)
    const other = await db.workspace.create({ data: { name: 'Other', type: 'Brand', country: 'NG', status: 'approved' } })
    const theirs = await (async () => {
      const ch = await db.channel.findFirstOrThrow({ where: { key: 'phoenix' } })
      const c2 = await db.campaign.create({
        data: {
          workspaceId: other.id, name: 'X', brand: 'B', country: 'NG', category: 'Food & drink', headline: 'h', description: 'd',
          placement: 'card', redeemMethod: 'code', budgetUsd: 100, shareRewardLabel: 'r', status: 'live',
          startsAt: new Date('2026-11-01T00:00:00Z'), endsAt: new Date('2026-12-20T00:00:00Z'),
        },
      })
      const stranger = await db.consumer.create({ data: { phone: '+2348031230777', country: 'NG' } })
      await db.shareLink.create({
        data: { code: `L${next()}`, campaignId: c2.id, channelId: ch.id, depth: 1, sharerType: 'Consumer', consumerId: stranger.id, via: 'sms' },
      })
      return stranger
    })()
    await expect(page(theirs.id)).rejects.toThrow('NEXT_HTTP_ERROR_FALLBACK;404')
  })
})
