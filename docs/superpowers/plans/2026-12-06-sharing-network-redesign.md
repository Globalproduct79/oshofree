# Sharing Network Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Sharing page from a flat scorecard into the network/audience surface the design doc describes: hero, loop, chains, segmented audience table, channel conversion, by-campaign.

**Architecture:** One new server-side data module (`src/lib/sharer-network.ts`) built on grouped Prisma queries over the existing ShareLink tree / LinkEvent / Consumer / RewardPayout; five presentational server components under `src/components/sharing/`; the page re-assembled as a server component reading searchParams for segment/paging. No schema change, no client state beyond existing patterns.

**Tech Stack:** Next.js 15 app router (server components), Prisma, vitest (+ the repo's db-backed unit test pattern), og component library, copy modules + copy linters.

**Spec:** docs/superpowers/specs/2026-12-06-sharing-insight-redesign-design.md

## Global Constraints

- Identity rule: the network = named people only — distinct `Consumer` rows reachable via `ShareLink.consumerId` on the workspace's campaigns. Anonymous `sharerSessionId` links never count toward network numbers; they may appear only in Chains as "Phoenix user ···NNNN".
- Viral coefficient stays `sOpens / opens` (reports.ts); never a second formula.
- Joined-at = `Consumer.createdAt`; weekly buckets = calendar weeks in `MARKETS[ws.country].timezone` (helpers `ymd`/`localMidnight` in `src/lib/campaign-schema.ts`).
- Chains are one level down only (parent link → child links).
- Anonymised phone format: reuse the existing helper used by `workspaceSharers`/`topSharers` (`···` + last 4); no raw MSISDN in any payload reaching the client.
- No selection UI, no disabled buttons: the action seam is the `actions` slot on the audience Box header rendering `null`, plus segment count chips.
- All user-facing strings in `src/lib/copy-sharing.ts`; `npm run lint:copy` must pass (hedge-words ban); buttons only per the documented hierarchy in `Button.tsx`.
- Viewers (`can(role,...)` false) see everything; the page renders no mutating controls for anyone in v1.
- Keep `workspaceSharing`, `pointsIssued`, `workspaceSharers` untouched — other pages use them.

## Review Focus

- Empty workspace (no campaigns, no links): every section renders its empty state; no NaN from `x/0` (hero delta, conversion %, viral). → test in Task 5.
- Anonymous-only activity (links with `sharerSessionId`, `consumerId` null): network = 0, chains still render the session rows, audience table shows its empty state. → test in Task 1.
- Invalid searchParams (`?segment=nope`, `?people=-5` or past the end): falls back to All / clamps page, 200 not 500. → tests in Tasks 1 (parsers) and 5 (page).
- A consumer whose links span two campaigns in different markets buckets by the workspace timezone once, not per campaign (no double count in the trend). → test in Task 1.
- RewardPayout rows with `sharerSessionId` only (anonymous payouts) must not crash the audience rewards column join. → test in Task 1.

---

### Task 1: Data layer — `sharer-network.ts`

**Files:**
- Create: `src/lib/sharer-network.ts`
- Test: `tests/unit/sharer-network.test.ts` (db-backed, follow `tests/unit/landing.test.ts` setup pattern; build rows with the existing test fixtures/factories used there)

**Interfaces:**
- Consumes: `db`, `ymd`/`localMidnight` from `@/lib/campaign-schema`, `MARKETS` from `@/lib/markets`.
- Produces (exact exports later tasks import):

```ts
export type NetworkSummary = {
  people: number            // distinct named consumers on the ws's campaigns
  joinedThisWeek: number    // Consumer.createdAt in the current calendar week (ws tz)
  weekly: number[]          // 8 calendar weeks of joins, oldest first, current week last
  pointsIssued: number
}
export type AudienceSegment = 'all' | 'sharers' | 'converters' | 'repeat'
export type AudienceRow = {
  consumerId: string
  phoneMasked: string       // '···1234'
  campaigns: number
  shares: number            // Share events on their links
  friendsBrought: number    // distinct visitors that opened the person's own depth>=1 links (friend events land on the sharer's link; ruled 6 Dec)
  claimsCaused: number      // Claim events on those same links — child-link events would be two levels down
  rewards: { pending: number; paid: number; held: number; blocked: number } // counts
  lastActiveAt: Date | null
}
export type Chain = {
  sharer: { phoneMasked: string; named: boolean } // named=false → 'Phoenix user ···NNNN'
  campaignName: string
  friendsBrought: number
  claimsCaused: number
  rewardCents: number
}
export type ChannelRow = { via: string; shares: number; claims: number } // conversion = claims/shares, computed in UI

export function networkSummary(workspaceId: string, now?: Date): Promise<NetworkSummary>
export function audienceRows(workspaceId: string, opts: { segment: AudienceSegment; limit: number }): Promise<{ rows: AudienceRow[]; counts: Record<AudienceSegment, number> }>
export function topChains(workspaceId: string, limit?: number): Promise<Chain[]>   // ranked by claimsCaused desc, default 5
export function channelConversion(workspaceId: string): Promise<ChannelRow[]>
export function audienceSegment(v: unknown): AudienceSegment                        // invalid → 'all'
export function peopleWanted(v: string | string[] | undefined): number              // like sharersWanted: default 30, +30 steps, clamp ≥ 1
```

Segment definitions: `sharers` = rows with shares > 0; `converters` = claimsCaused > 0; `repeat` = shares on ≥ 2 distinct days (ws tz); `all` = every named consumer on the ws's campaigns (claimers included, zero share columns allowed).

- [ ] **Step 1: Write failing tests** in `tests/unit/sharer-network.test.ts`, one `describe` per export:
  - `networkSummary counts named consumers once across campaigns and buckets joins by the workspace week` — two campaigns (different markets) sharing one consumer → `people: 1`; consumer created 10 days ago → appears in `weekly[6]`, not `weekly[7]`; `weekly.length === 8`.
  - `networkSummary of an anonymous-only workspace is zero people` — links with `sharerSessionId` only → `{ people: 0, joinedThisWeek: 0 }`, no throw.
  - `audienceRows segments agree with their counts and never leak a full phone` — seed one sharer-with-claims, one claimer-only, one two-day sharer → `counts.all === 3`, `counts.sharers === 2` (claimer-only excluded), `counts.converters === 1`, `counts.repeat === 1`; every `phoneMasked` matches `/^···\d{4}$/`.
  - `audienceRows tolerates anonymous payouts` — a RewardPayout with only `sharerSessionId` → named rows still return, their reward counts unaffected.
  - `topChains ranks by claims and names the anonymous` — session sharer with 2 claims above named sharer with 1; `named:false` on the session row.
  - `channelConversion groups by via` — shares on whatsapp with 1 claim, sms with 0 → two rows with exact counts.
  - `audienceSegment and peopleWanted refuse garbage` — `audienceSegment('nope') === 'all'`; `peopleWanted('-5') === 30`.
- [ ] **Step 2: Run** `npx vitest run tests/unit/sharer-network.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** `src/lib/sharer-network.ts`. Approach notes: distinct consumers via `shareLink.findMany({ where: { campaign: { workspaceId }, consumerId: { not: null } }, distinct: ['consumerId'] })` or `groupBy`; per-consumer aggregates by grouping LinkEvents on the consumer's link ids and child-link ids (one level); keep it to a handful of grouped queries, no per-row loops.
- [ ] **Step 4: Run** the test file — expect PASS; then `npx tsc --noEmit`.
- [ ] **Step 5: Commit** `feat(sharing): sharer-network data layer — network, audience, chains, channel conversion`.

### Task 2: NetworkHero + copy

**Files:**
- Create: `src/components/sharing/NetworkHero.tsx`
- Modify: `src/lib/copy-sharing.ts` (add `SHARING.network` block)
- Test: `tests/unit/sharing-components.test.tsx` (new file, jsdom render pattern from existing component tests)

**Interfaces:**
- Consumes: `NetworkSummary` (Task 1).
- Produces: `export function NetworkHero({ s }: { s: NetworkSummary }): JSX.Element` — server component, no client code.

Layout: a `.hero`-style box: left — `fmt(s.people)` as the big number, title "Your network", value sentence under it; right — delta chip (`+N this week`, hidden when 0), 8-bar mini trend (inline SVG, bars from `s.weekly`, current week in `tokens.accent`), points substat line. Copy (exact, to `copy-sharing.ts`): title `Your network`, sentence `Named, reachable, built by your offers.`, delta `(n) => \`+${fmt(n)} this week\``, points `(n) => \`${fmt(n)} points issued\``.

- [ ] **Step 1: Write failing tests**: `NetworkHero prints the people number, the week delta and hides a zero delta` — render with `{people: 1204, joinedThisWeek: 86, weekly: [...], pointsIssued: 120}` → text `1.2k` (fmt) present... use exact `fmt(1204)` output; delta `+86 this week`; re-render with `joinedThisWeek: 0` → no `this week` text.
- [ ] **Step 2: Run** `npx vitest run tests/unit/sharing-components.test.tsx` — FAIL.
- [ ] **Step 3: Implement** component + copy block.
- [ ] **Step 4: Run** test file + `npm run lint:copy` — PASS both.
- [ ] **Step 5: Commit** `feat(sharing): network hero — the audience as the page's opening number`.

### Task 3: LoopPanel, Chains, ChannelsThatConvert + copy

**Files:**
- Create: `src/components/sharing/LoopPanel.tsx`, `src/components/sharing/Chains.tsx`, `src/components/sharing/Channels.tsx`
- Modify: `src/lib/copy-sharing.ts` (`SHARING.loop`, `SHARING.chains`, `SHARING.channels` blocks; keep the existing `how` strings — LoopPanel's disclosure reuses them verbatim)
- Test: extend `tests/unit/sharing-components.test.tsx`

**Interfaces:**
- Consumes: `workspaceSharing` result shape (`s.shares, s.sOpens, s.sClaims, s.opens`), `Chain[]`, `ChannelRow[]` (Task 1), og `Funnel`, `Box`.
- Produces:
  - `LoopPanel({ shares, sOpens, sClaims, opens }: { shares: number; sOpens: number; sClaims: number; opens: number })` — Funnel rows share→friend opens→friend claims; viral stated as copy `loop.viral(viral)` = `` `${x} of opens come from a friend's share` `` where x is the percent form of sOpens/opens; the "how a share works" steps inside a native `<details>` whose `<summary>` is `loop.how` = `How a share works`.
  - `Chains({ chains }: { chains: Chain[] })` — row per chain: sharer label (`chains.anon(mask)` = `` `Phoenix user ${mask}` `` when `named` false, else the mask), campaign name small, `fmt(friendsBrought)` friends, `fmt(claimsCaused)` claims, `usd(rewardCents)`; og `EmptyState` with `chains.empty` = `No chains yet. They appear when a friend claims through a share.` when empty.
  - `Channels({ rows }: { rows: ChannelRow[] })` — per row: via name, `fmt(shares)` shares, `fmt(claims)` claims, `pct(claims, shares)` conversion with an `HBarList`-style bar; empty → og `EmptyState` with `channels.empty` = `No shares yet.`
- [ ] **Step 1: Write failing tests**: `LoopPanel words the viral coefficient from opens` (opens 100, sOpens 20 → text `20% of opens come from a friend's share`; zero opens → `0%`, no NaN); `Chains labels anonymous sharers and shows the empty state`; `Channels computes conversion per row` (1 claim / 4 shares → `25%`).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** tests + `npm run lint:copy` — PASS. **Step 5: Commit** `feat(sharing): the loop, chains and channel conversion`.

### Task 4: AudienceTable + copy

**Files:**
- Create: `src/components/sharing/AudienceTable.tsx`
- Modify: `src/lib/copy-sharing.ts` (`SHARING.audience` block)
- Test: extend `tests/unit/sharing-components.test.tsx`

**Interfaces:**
- Consumes: `AudienceRow`, `AudienceSegment`, counts record (Task 1); og `Box`, `DataTable`, `FilterPills`, `StatusBadge`, `LinkButton`.
- Produces: `AudienceTable({ rows, counts, segment, shown }: { rows: AudienceRow[]; counts: Record<AudienceSegment, number>; segment: AudienceSegment; shown: number })` — server component. Segment tabs are `FilterPills` of links (`?segment=`, count chips from `counts`); columns per the design (person, campaigns, shares, friends, claims, rewards, last active); rewards cell = up to two `StatusBadge`-coloured counts, dominant first, `—` when all zero; `Show more` = `LinkButton` to `?people=${shown + 30}` (keeping segment), hidden when `rows.length >= counts[segment]`; Box `actions={null}` with the comment `// Action seam: push lands here (design doc 6 Dec 2026); no dead controls until it does.` Copy: title `Your audience`, tabs `All / Sharers / Converters / Repeat sharers`, empty `No named people yet. The audience grows as consumers claim and share.`, more `Show more`.
- [ ] **Step 1: Write failing tests**: `AudienceTable pills carry counts and the active segment`; `rewards cell shows counts by status and an em dash when empty`; `Show more keeps the segment and disappears at the end`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** + `npm run lint:copy` — PASS. **Step 5: Commit** `feat(sharing): the audience table — segments of named people`.

### Task 5: Page assembly

**Files:**
- Modify: `src/app/app/(console)/sharing/page.tsx` (full rewrite of the body), `src/lib/copy-sharing.ts` (retire `kpi` block if nothing else imports it; keep `byCampaign`, `how`, `points` strings that survive)
- Test: `tests/unit/sharing-page.test.ts` (exists — rewrite assertions to the new layout)

**Interfaces:**
- Consumes: everything above + existing `workspaceSharing`, `pointsIssued`, `requireMember`, `PageHead`.
- Produces: the page, order: PageHead → NetworkHero → two-column `.two`: left `LoopPanel` + `Chains` + `Channels`, right `AudienceTable` + by-campaign `DataTable` (existing rows code moved, visuals unchanged). searchParams: `{ segment?, people? }` through `audienceSegment`/`peopleWanted`.
- [ ] **Step 1: Rewrite the page test**: `renders hero, segments, chains and the by-campaign table for a seeded workspace` (seed via existing fixtures; assert `Your network`, `Your audience`, a chain row, campaign name in by-campaign); `an empty workspace renders every empty state without NaN` (assert no `NaN` substring in HTML); `garbage searchParams fall back` (`?segment=nope&people=-5` → 200, All pill active).
- [ ] **Step 2: Run** `npx vitest run tests/unit/sharing-page.test.ts` — FAIL (old layout assertions removed, new ones unmet).
- [ ] **Step 3: Implement** the page; delete now-unused imports (`Steps`, `MetricCard`, `HBarList`, `SharerList` if unreferenced — check `SharerList` usage elsewhere first; campaign pages may import it).
- [ ] **Step 4: Run** `npx vitest run tests/unit/sharing-page.test.ts tests/unit/sharing-components.test.tsx tests/unit/sharer-network.test.ts tests/unit/shell-pages.test.ts` + `npx tsc --noEmit` + `npm run lint:copy` — all PASS.
- [ ] **Step 5: Visual check** (dev server): screenshot `/app/sharing` signed in as `tunde@kolabright.demo` at desktop and 390px; confirm against the design doc's section order and the no-dead-controls rule.
- [ ] **Step 6: Commit** `feat(sharing): the network page — hero, loop, chains, audience, channels, by campaign`.

### Task 6: Full verification

- [ ] **Step 1:** `npx vitest run` (full suite) — expect green; fix any cross-page fallout (shell-pages, page-heads snapshots naming the old KPI titles).
- [ ] **Step 2:** `npx tsc --noEmit`, `npm run lint`, `npm run lint:copy` — all clean.
- [ ] **Step 3: Commit** any test-snapshot updates `test(sharing): update cross-page expectations for the network layout`.
