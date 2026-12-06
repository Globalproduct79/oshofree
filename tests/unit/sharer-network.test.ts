import type { Prisma } from '@prisma/client'
import { describe, expect, it } from 'vitest'
import { db } from '@/lib/db'
import { audienceRows, audienceSegment, channelConversion, networkSummary, peopleWanted, perWanted, topChains } from '@/lib/sharer-network'

let seq = 0
const next = () => ++seq
const DAY = 86_400_000
// A Friday midday: 10 days earlier is a Tuesday of the previous calendar week in every market.
const NOW = new Date('2026-12-11T12:00:00Z')
const ago = (days: number) => new Date(NOW.getTime() - days * DAY)

async function setup() {
  const ws = await db.workspace.create({ data: { name: `Net ${next()}`, type: 'Brand', country: 'NG', status: 'approved' } })
  const channel = await db.channel.create({ data: { key: `phoenix-${next()}`, name: 'Phoenix', apiKeyHash: 'h', isLive: true } })
  const campaign = (name: string, country: 'NG' | 'KE' = 'NG') =>
    db.campaign.create({
      data: {
        workspaceId: ws.id, name, brand: 'Kola Bright', country, category: 'Food & drink', headline: 'h', description: 'd',
        placement: 'card', redeemMethod: 'code', budgetUsd: 100, shareRewardLabel: 'r', status: 'live',
        startsAt: ago(30), endsAt: new Date(NOW.getTime() + 30 * DAY),
      },
    })
  const consumer = (last4: string, createdAt = NOW) =>
    db.consumer.create({ data: { phone: `+23480${String(next()).padStart(2, '0')}${last4}`, country: 'NG', createdAt } })
  const link = (campaignId: string, o: Partial<Prisma.ShareLinkUncheckedCreateInput> = {}) =>
    db.shareLink.create({
      data: { code: `N${next()}`, campaignId, channelId: channel.id, depth: 1, sharerType: 'Consumer', createdAt: NOW, ...o },
    })
  const event = (linkId: string, type: 'Open' | 'Claim', visitorId = `v${next()}`) =>
    db.linkEvent.create({ data: { linkId, type, visitorId, ipHash: 'i', userAgent: 'u', at: NOW } })
  return { ws, campaign, consumer, link, event }
}

describe('networkSummary', () => {
  it('counts named consumers once across campaigns and buckets joins by the workspace week', async () => {
    const t = await setup()
    const a = await t.campaign('A')
    const b = await t.campaign('B', 'KE')
    const c = await t.consumer('1111', ago(10))
    await t.link(a.id, { consumerId: c.id, via: 'whatsapp' })
    await t.link(b.id, { consumerId: c.id, via: 'sms' })
    const s = await networkSummary(t.ws.id, NOW)
    expect(s.people).toBe(1)
    expect(s.weekly).toHaveLength(8)
    expect(s.weekly[6]).toBe(1)
    expect(s.weekly[7]).toBe(0)
    expect(s.joinedThisWeek).toBe(0)
  })

  it('counts a consumer who joined this week', async () => {
    const t = await setup()
    const a = await t.campaign('A')
    const c = await t.consumer('2222', NOW)
    await t.link(a.id, { consumerId: c.id })
    const s = await networkSummary(t.ws.id, NOW)
    expect(s).toMatchObject({ people: 1, joinedThisWeek: 1 })
    expect(s.weekly[7]).toBe(1)
  })

  it('of an anonymous-only workspace is zero people', async () => {
    const t = await setup()
    const a = await t.campaign('A')
    await t.link(a.id, { sharerSessionId: 'sess-1234', via: 'whatsapp' })
    const s = await networkSummary(t.ws.id, NOW)
    expect(s).toMatchObject({ people: 0, joinedThisWeek: 0 })
    expect(s.weekly).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
  })
})

describe('audienceRows', () => {
  async function seedAudience() {
    const t = await setup()
    const a = await t.campaign('A')
    const sharer = await t.consumer('1001')
    const claimer = await t.consumer('1002')
    const twoDay = await t.consumer('1003')
    const l1 = await t.link(a.id, { consumerId: sharer.id, via: 'whatsapp' })
    await t.event(l1.id, 'Open', 'f1')
    await t.event(l1.id, 'Open', 'f2')
    await t.event(l1.id, 'Claim', 'f1')
    await t.link(a.id, { consumerId: claimer.id })
    await t.link(a.id, { consumerId: twoDay.id, via: 'sms', createdAt: ago(3) })
    await t.link(a.id, { consumerId: twoDay.id, via: 'x', createdAt: NOW })
    return { t, a, sharer, claimer, twoDay, l1 }
  }

  it('segments agree with their counts and never leak a full phone', async () => {
    const { t } = await seedAudience()
    const all = await audienceRows(t.ws.id, { segment: 'all', limit: 30 })
    expect(all.counts).toEqual({ all: 3, sharers: 2, converters: 1, repeat: 1 })
    expect(all.rows).toHaveLength(3)
    for (const r of all.rows) expect(r.phoneMasked).toMatch(/^···\d{4}$/)
    for (const seg of ['sharers', 'converters', 'repeat'] as const)
      expect((await audienceRows(t.ws.id, { segment: seg, limit: 30 })).rows).toHaveLength(all.counts[seg])
    const top = all.rows.find((r) => r.phoneMasked === '···1001')!
    expect(top).toMatchObject({ campaigns: 1, shares: 1, friendsBrought: 2, claimsCaused: 1 })
    const claimerRow = all.rows.find((r) => r.phoneMasked === '···1002')!
    expect(claimerRow).toMatchObject({ shares: 0, friendsBrought: 0, claimsCaused: 0 })
  })

  it('leads with the people who caused claims, then sharers, then the rest', async () => {
    const { t } = await seedAudience()
    const { rows } = await audienceRows(t.ws.id, { segment: 'all', limit: 30 })
    expect(rows.map((r) => r.phoneMasked)).toEqual(['···1001', '···1003', '···1002'])
  })

  it('carries the full number, narrows by a digit search, and scopes to one campaign', async () => {
    const { t } = await seedAudience()
    const all = await audienceRows(t.ws.id, { segment: 'all', limit: 30 })
    // The full number is the row's identity (the brand's audience is never masked to it, 6 Dec).
    for (const r of all.rows) expect(r.phone).toMatch(/^\+234\d+$/)
    // A digit search narrows the rows AND the counts to the matching numbers; dots and spaces are ignored.
    const found = await audienceRows(t.ws.id, { segment: 'all', limit: 30, q: ' 10-01' })
    expect(found.rows.map((r) => r.phoneMasked)).toEqual(['···1001'])
    expect(found.counts.all).toBe(1)
    // A one-digit search is too short to mean anything and filters nothing.
    expect((await audienceRows(t.ws.id, { segment: 'all', limit: 30, q: '1' })).counts.all).toBe(3)
    // A campaign the workspace does not have scopes to nobody; the real campaign scopes to its own people.
    expect((await audienceRows(t.ws.id, { segment: 'all', limit: 30, campaignIds: ['nope'] })).counts.all).toBe(0)
    const a = await db.campaign.findFirstOrThrow({ where: { workspaceId: t.ws.id, name: 'A' } })
    expect((await audienceRows(t.ws.id, { segment: 'all', limit: 30, campaignIds: [a.id] })).counts.all).toBe(3)
  })

  it('limits the rows but not the counts', async () => {
    const { t } = await seedAudience()
    const r = await audienceRows(t.ws.id, { segment: 'all', limit: 2 })
    expect(r.rows).toHaveLength(2)
    expect(r.counts.all).toBe(3)
  })

  it('tolerates anonymous payouts', async () => {
    const { t, a, sharer, l1 } = await seedAudience()
    await db.rewardPayout.create({ data: { campaignId: a.id, workspaceId: t.ws.id, shareLinkId: l1.id, sharerConsumerId: sharer.id, claimEventKey: `c${next()}`, amountLocal: 50, amountCents: 30, status: 'paid' } })
    const anon = await t.link(a.id, { sharerSessionId: 'anon-9999', via: 'sms' })
    await db.rewardPayout.create({ data: { campaignId: a.id, workspaceId: t.ws.id, shareLinkId: anon.id, sharerSessionId: 'anon-9999', claimEventKey: `c${next()}`, amountLocal: 50, amountCents: 30, status: 'pending' } })
    const { rows, counts } = await audienceRows(t.ws.id, { segment: 'all', limit: 30 })
    expect(counts.all).toBe(3)
    expect(rows.find((r) => r.phoneMasked === '···1001')!.rewards).toEqual({ pending: 0, paid: 1, held: 0, blocked: 0 })
    expect(rows.every((r) => r.rewards.pending === 0)).toBe(true)
  })
})

describe('topChains', () => {
  it('ranks by claims and names the anonymous', async () => {
    const t = await setup()
    const a = await t.campaign('Summer')
    const named = await t.consumer('7777')
    const one = await t.link(a.id, { consumerId: named.id, via: 'whatsapp' })
    await t.event(one.id, 'Open')
    await t.event(one.id, 'Claim')
    const two = await t.link(a.id, { sharerSessionId: 'sess-abc4321', via: 'sms' })
    await t.event(two.id, 'Open')
    await t.event(two.id, 'Claim')
    await t.event(two.id, 'Claim')
    await db.rewardPayout.create({ data: { campaignId: a.id, workspaceId: t.ws.id, shareLinkId: two.id, sharerSessionId: 'sess-abc4321', claimEventKey: `c${next()}`, amountLocal: 50, amountCents: 30, status: 'paid' } })
    const chains = await topChains(t.ws.id)
    expect(chains).toHaveLength(2)
    expect(chains[0]).toMatchObject({ sharer: { phoneMasked: '···4321', named: false }, campaignName: 'Summer', claimsCaused: 2, friendsBrought: 1, rewardCents: 30 })
    expect(chains[1]).toMatchObject({ sharer: { phoneMasked: '···7777', named: true }, claimsCaused: 1 })
    expect(await topChains(t.ws.id, 1)).toHaveLength(1)
  })
})

describe('channelConversion', () => {
  it('groups by via', async () => {
    const t = await setup()
    const a = await t.campaign('A')
    const w = await t.link(a.id, { sharerSessionId: 's1', via: 'whatsapp' })
    await t.event(w.id, 'Claim')
    await t.link(a.id, { sharerSessionId: 's2', via: 'sms' })
    const rows = await channelConversion(t.ws.id)
    expect(rows).toHaveLength(2)
    expect(rows).toContainEqual({ via: 'whatsapp', shares: 1, claims: 1 })
    expect(rows).toContainEqual({ via: 'sms', shares: 1, claims: 0 })
  })
})

describe('audienceSegment and peopleWanted', () => {
  it('refuse garbage', () => {
    expect(audienceSegment('nope')).toBe('all')
    expect(audienceSegment(undefined)).toBe('all')
    expect(audienceSegment('repeat')).toBe('repeat')
    expect(peopleWanted('-5')).toBe(20)
    expect(peopleWanted(undefined)).toBe(20)
    expect(peopleWanted('31')).toBe(40)
    expect(peopleWanted(['60'])).toBe(60)
    expect(peopleWanted('31', 50)).toBe(50)
    expect(perWanted('50')).toBe(50)
    expect(perWanted('37')).toBe(20)
  })
})
