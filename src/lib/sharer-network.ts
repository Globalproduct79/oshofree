import { cache } from 'react'
import { Prisma, type ShareVia } from '@prisma/client'
import { db } from '@/lib/db'
import { MAX_SHARERS, PAGE } from '@/lib/activity'
import { localMidnight, ymd } from '@/lib/campaign-schema'
import { pointsIssued } from '@/lib/reports'

// The Sharing page's network: the named people (Consumer rows) who share a workspace's campaigns. Anonymous sharers,
// known only by a Phoenix session, never count toward a network number. A person's links are the ShareLinks that
// carry their consumerId; a link with a via is a share that went out on a medium, and the friends' Opens and Claims
// land on the sharer's link itself, so every figure is one level: a sharer and the events on their own links.

export type NetworkSummary = {
  people: number
  joinedThisWeek: number
  weekly: number[]
  pointsIssued: number
}
export type AudienceSegment = 'all' | 'sharers' | 'converters' | 'repeat'
export type AudienceRow = {
  consumerId: string
  // The full number: the brand pays for named, verified reach, so its own audience is never masked to it
  // (ruled 6 Dec 2026 — the mask stays only where no number exists, an anonymous Phoenix session).
  phone: string
  phoneMasked: string
  campaigns: number
  shares: number
  friendsBrought: number
  claimsCaused: number
  rewards: { pending: number; paid: number; held: number; blocked: number }
  lastActiveAt: Date | null
}
export type Chain = {
  sharer: { consumerId: string | null; phone: string | null; phoneMasked: string; named: boolean }
  campaignName: string
  friendsBrought: number
  claimsCaused: number
  rewardCents: number
}
export type ChannelRow = { via: string; shares: number; claims: number }

const WEEKS = 8
const DAY = 86_400_000
const SEGMENTS: AudienceSegment[] = ['all', 'sharers', 'converters', 'repeat']
const REWARD_STATUSES = ['pending', 'paid', 'held', 'blocked'] as const

// '···' and the last four digits: all the Sharing page ever shows of a number or a Phoenix session.
const tail = (s: string) => `···${s.replace(/\D/g, '').slice(-4) || s.slice(-4)}`

export const audienceSegment = (v: unknown): AudienceSegment =>
  SEGMENTS.includes(v as AudienceSegment) ? (v as AudienceSegment) : 'all'

// Show more asks for one more page of people each time, like sharersWanted: a whole number of pages, at least one.
export function peopleWanted(v: string | string[] | undefined): number {
  const n = Number(Array.isArray(v) ? v[0] : v)
  if (!Number.isFinite(n) || n < PAGE) return PAGE
  return Math.min(MAX_SHARERS, Math.ceil(n / PAGE) * PAGE)
}

type LinkRow = {
  id: string
  campaignId: string
  campaignName: string
  via: ShareVia | null
  createdAt: Date
  sessionId: string | null
  consumer: { id: string; phone: string; createdAt: Date } | null
  opens: number
  claims: number
  lastAt: Date | null
}

// Every sharer link of the workspace (the campaigns' own Root links are not sharers) with the friends it brought:
// distinct visitors that opened and distinct visitors that claimed. Two grouped queries, whatever the size.
const links = cache(async (workspaceId: string): Promise<{ rows: LinkRow[]; country: Prisma.WorkspaceGetPayload<{ select: { country: true } }>['country'] }> => {
  const [ws, found, stats] = await Promise.all([
    db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { country: true } }),
    db.shareLink.findMany({
      where: { campaign: { workspaceId }, depth: { gte: 1 }, sharerType: { not: 'Root' } },
      select: {
        id: true, campaignId: true, via: true, createdAt: true, sharerSessionId: true,
        campaign: { select: { name: true } },
        consumer: { select: { id: true, phone: true, createdAt: true } },
      },
    }),
    db.$queryRaw<{ id: string; opens: number; claims: number; lastAt: Date | null }[]>`
      SELECT l."id",
        (count(DISTINCT e."visitorId") FILTER (WHERE e."type" = 'Open' AND e."deduped" = false))::int AS "opens",
        (count(DISTINCT e."visitorId") FILTER (WHERE e."type" = 'Claim'))::int AS "claims",
        max(e."at") AS "lastAt"
      FROM "ShareLink" l
      JOIN "Campaign" c ON c."id" = l."campaignId"
      LEFT JOIN "LinkEvent" e ON e."linkId" = l."id"
      WHERE c."workspaceId" = ${workspaceId} AND l."depth" >= 1 AND l."sharerType" <> 'Root'
      GROUP BY l."id"`,
  ])
  const by = new Map(stats.map((s) => [s.id, s]))
  const rows = found.map((l): LinkRow => ({
    id: l.id, campaignId: l.campaignId, campaignName: l.campaign.name, via: l.via, createdAt: l.createdAt,
    sessionId: l.sharerSessionId, consumer: l.consumer,
    opens: by.get(l.id)?.opens ?? 0, claims: by.get(l.id)?.claims ?? 0, lastAt: by.get(l.id)?.lastAt ?? null,
  }))
  return { rows, country: ws.country }
})

// Monday of the week holding `day` ('YYYY-MM-DD'), moved by `weeks`.
function mondayOf(day: string, weeks: number): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setTime(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY + weeks * 7 * DAY)
  return d.toISOString().slice(0, 10)
}

export async function networkSummary(workspaceId: string, now = new Date()): Promise<NetworkSummary> {
  const { country } = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { country: true } })
  const [people, points] = await Promise.all([
    db.consumer.findMany({
      where: { shareLinks: { some: { campaign: { workspaceId } } } },
      select: { createdAt: true },
    }),
    pointsIssued(workspaceId),
  ])
  const today = ymd(now, country)
  const starts = Array.from({ length: WEEKS }, (_, i) => localMidnight(mondayOf(today, i - (WEEKS - 1)), country).getTime())
  const weekly = Array<number>(WEEKS).fill(0)
  for (const p of people) {
    const at = p.createdAt.getTime()
    for (let i = WEEKS - 1; i >= 0; i--) {
      if (at >= starts[i]) {
        if (at < starts[WEEKS - 1] + 7 * DAY) weekly[i]++
        break
      }
    }
  }
  return { people: people.length, joinedThisWeek: weekly[WEEKS - 1], weekly, pointsIssued: points }
}

export async function audienceRows(
  workspaceId: string,
  // `q` narrows to numbers containing its digits (ignored under 2 digits); `campaignId` scopes rows AND
  // the segment counts to one campaign, so the tab chips always agree with the table they sit over.
  opts: { segment: AudienceSegment; limit: number; q?: string; campaignId?: string },
): Promise<{ rows: AudienceRow[]; counts: Record<AudienceSegment, number> }> {
  const [{ rows: all, country }, payouts] = await Promise.all([
    links(workspaceId),
    db.rewardPayout.groupBy({
      by: ['sharerConsumerId', 'status'],
      where: { workspaceId, sharerConsumerId: { not: null } },
      _count: { _all: true },
    }),
  ])
  const people = new Map<string, AudienceRow & { days: Set<string>; campaignIds: Set<string> }>()
  for (const l of all) {
    if (!l.consumer) continue
    if (opts.campaignId && l.campaignId !== opts.campaignId) continue
    const p = people.get(l.consumer.id) ?? {
      consumerId: l.consumer.id, phone: l.consumer.phone, phoneMasked: tail(l.consumer.phone), campaigns: 0, shares: 0, friendsBrought: 0, claimsCaused: 0,
      rewards: { pending: 0, paid: 0, held: 0, blocked: 0 }, lastActiveAt: null, days: new Set<string>(), campaignIds: new Set<string>(),
    }
    p.campaignIds.add(l.campaignId)
    p.friendsBrought += l.opens
    p.claimsCaused += l.claims
    if (l.via) {
      p.shares++
      p.days.add(ymd(l.createdAt, country))
    }
    for (const at of [l.createdAt, l.lastAt]) if (at && (!p.lastActiveAt || at > p.lastActiveAt)) p.lastActiveAt = at
    people.set(l.consumer.id, p)
  }
  for (const r of payouts) {
    const p = people.get(r.sharerConsumerId!)
    if (p && (REWARD_STATUSES as readonly string[]).includes(r.status)) p.rewards[r.status as (typeof REWARD_STATUSES)[number]] += r._count._all
  }
  const digits = (opts.q ?? '').replace(/\D/g, '')
  const rows = [...people.values()]
    .map(({ days, campaignIds, ...r }) => ({ ...r, campaigns: campaignIds.size, repeat: days.size >= 2 }))
    .filter((r) => digits.length < 2 || r.phone.replace(/\D/g, '').includes(digits))
  const inSegment: Record<AudienceSegment, (r: (typeof rows)[number]) => boolean> = {
    all: () => true,
    sharers: (r) => r.shares > 0,
    converters: (r) => r.claimsCaused > 0,
    repeat: (r) => r.repeat,
  }
  const counts = Object.fromEntries(SEGMENTS.map((s) => [s, rows.filter(inSegment[s]).length])) as Record<AudienceSegment, number>
  const shown = rows
    .filter(inSegment[opts.segment])
    // The people who caused claims lead, then the active sharers, then the most recently seen; nulls last.
    .sort(
      (a, b) =>
        b.claimsCaused - a.claimsCaused ||
        b.shares - a.shares ||
        (b.lastActiveAt?.getTime() ?? 0) - (a.lastActiveAt?.getTime() ?? 0) ||
        a.consumerId.localeCompare(b.consumerId),
    )
    .slice(0, Math.max(0, opts.limit))
    .map((r): AudienceRow => ({
      consumerId: r.consumerId, phone: r.phone, phoneMasked: r.phoneMasked, campaigns: r.campaigns, shares: r.shares,
      friendsBrought: r.friendsBrought, claimsCaused: r.claimsCaused, rewards: r.rewards, lastActiveAt: r.lastActiveAt,
    }))
  return { rows: shown, counts }
}

// The sharers whose links brought the most claims, one row per sharer per campaign; an anonymous one is its Phoenix
// session's last four digits.
export async function topChains(workspaceId: string, limit = 5): Promise<Chain[]> {
  const [{ rows: all }, rewards] = await Promise.all([
    links(workspaceId),
    db.rewardPayout.groupBy({
      by: ['shareLinkId'],
      where: { workspaceId, status: { notIn: ['blocked', 'rejected'] } },
      _sum: { amountCents: true },
    }),
  ])
  const cents = new Map(rewards.map((r) => [r.shareLinkId, r._sum.amountCents ?? 0]))
  const chains = new Map<string, Chain>()
  for (const l of all) {
    const who = l.consumer ? l.consumer.phone : (l.sessionId ?? l.id)
    const key = `${l.campaignId}|${l.consumer ? `c:${l.consumer.id}` : `s:${who}`}`
    const c = chains.get(key) ?? {
      sharer: { consumerId: l.consumer?.id ?? null, phone: l.consumer?.phone ?? null, phoneMasked: tail(who), named: l.consumer !== null }, campaignName: l.campaignName,
      friendsBrought: 0, claimsCaused: 0, rewardCents: 0,
    }
    c.friendsBrought += l.opens
    c.claimsCaused += l.claims
    c.rewardCents += cents.get(l.id) ?? 0
    chains.set(key, c)
  }
  return [...chains.values()]
    .filter((c) => c.friendsBrought > 0 || c.claimsCaused > 0)
    .sort((a, b) => b.claimsCaused - a.claimsCaused || b.friendsBrought - a.friendsBrought)
    .slice(0, Math.max(0, limit))
}

// Shares and the claims they caused, by the medium they went out on. Conversion is claims over shares, worked out in
// the page.
export async function channelConversion(workspaceId: string): Promise<ChannelRow[]> {
  const { rows } = await links(workspaceId)
  const by = new Map<string, ChannelRow>()
  for (const l of rows) {
    if (!l.via) continue
    const r = by.get(l.via) ?? { via: l.via, shares: 0, claims: 0 }
    r.shares++
    r.claims += l.claims
    by.set(l.via, r)
  }
  return [...by.values()].sort((a, b) => b.shares - a.shares || a.via.localeCompare(b.via))
}
