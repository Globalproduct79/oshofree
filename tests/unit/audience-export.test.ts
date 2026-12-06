import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/app/(console)/sharing/export/route'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

vi.mock('@/lib/auth', () => ({ auth: vi.fn(), signOut: vi.fn() }))
const jar = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), delete: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => jar }))

let seq = 0
const next = () => ++seq

async function setup(role: 'Owner' | 'Viewer') {
  const ws = await db.workspace.create({ data: { name: 'Kola Bright', type: 'Brand', country: 'NG', status: 'approved' } })
  const user = await db.user.create({ data: { email: `u${next()}@x.test`, name: 'T', passwordHash: 'x' } })
  await db.workspaceMember.create({ data: { userId: user.id, workspaceId: ws.id, role } })
  vi.mocked(auth).mockResolvedValue({ user: { id: user.id, isGlobalAdmin: false }, expires: '' } as never)
  jar.get.mockImplementation((k: string) => (k === 'of_ws' ? { value: ws.id } : undefined))
  return ws
}

// One campaign, one sharing consumer with a share and a claim.
async function seed(wsId: string) {
  const phoenix = await db.channel.create({ data: { key: 'phoenix', name: 'Phoenix', apiKeyHash: 'h', isLive: true } })
  const c = await db.campaign.create({
    data: {
      workspaceId: wsId, name: 'A', brand: 'B', country: 'NG', category: 'Food & drink', headline: 'h', description: 'd',
      placement: 'card', redeemMethod: 'code', budgetUsd: 100, shareRewardLabel: 'r', status: 'live',
      startsAt: new Date('2026-11-01T00:00:00Z'), endsAt: new Date('2026-12-20T00:00:00Z'),
    },
  })
  const sharer = await db.consumer.create({ data: { phone: '+2348031230001', country: 'NG' } })
  const l = await db.shareLink.create({
    data: { code: `L${next()}`, campaignId: c.id, channelId: phoenix.id, depth: 1, sharerType: 'Consumer', consumerId: sharer.id, via: 'whatsapp' },
  })
  await db.linkEvent.create({ data: { linkId: l.id, type: 'Claim', visitorId: 'v1', ipHash: 'i', userAgent: 'u' } })
  return c
}

const get = (qs = '') => GET(new Request(`http://x/app/sharing/export${qs}`))

describe('GET /app/sharing/export', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('downloads the audience as CSV with formula-guarded numbers', async () => {
    const ws = await setup('Owner')
    await seed(ws.id)
    const res = await get()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toContain('text/csv')
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="audience-all-\d{4}-\d{2}-\d{2}\.csv"/)
    const body = await res.text()
    const [head, row] = body.trim().split('\n')
    expect(head).toBe('Phone,Campaigns,Shares,Friends brought,Claims caused,Rewards pending,Rewards paid,Rewards held,Rewards blocked,Last active')
    // The leading quote stops a spreadsheet reading +234… as a formula.
    expect(row.startsWith("'+2348031230001,")).toBe(true)
  })

  it('applies the digit search, and an unknown campaign scope exports nobody', async () => {
    const ws = await setup('Owner')
    await seed(ws.id)
    const hit = await (await get('?q=0001')).text()
    expect(hit).toContain('0001')
    const miss = await (await get('?q=777777')).text()
    expect(miss.trim().split('\n')).toHaveLength(1)
    const foreign = await (await get('?c=not-ours')).text()
    expect(foreign.trim().split('\n')).toHaveLength(1)
  })

  it('a Viewer is refused', async () => {
    const ws = await setup('Viewer')
    await seed(ws.id)
    expect((await get()).status).toBe(403)
  })
})
