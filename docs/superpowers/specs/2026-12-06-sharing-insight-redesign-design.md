# Sharing redesign: from scorecard to network — design

**Date:** 6 Dec 2026 · **Status:** awaiting approval · **Owner:** Jide

## Intent and why

The Sharing page today is a flat scorecard: four KPI cards, a how-it-works explainer, channel bars. The user's words: "we just have numbers... that data we sit on should become a gold mine — a warehouse of people we can push things to." The real asset OshoFree creates for a brand is the **network of named, reachable people** its campaigns produce, and the **virality mechanics** (who shares, which shares convert, where the chains run). This redesign makes Sharing the page where that asset is visible, at the polish level of a top B2B product.

Decision (user, 6 Dec 2026): **insight first, designed so action can bolt on.** V1 ships read-only insight; the layout and data model leave explicit seams where activation (push an offer to a segment, re-engage sharers) lands later, through Phoenix, without a redesign.

## Goals

- Reframe the page from "shares happened" to "this is your audience": lead with the network's size, growth and named-reach.
- Make virality legible and provable: the share → open → claim funnel, viral coefficient with plain-words meaning, and real referral chains (sharer → friends → claims).
- A person-level audience table (anonymised phones, per existing pattern) with segments — the surface a future push action attaches to.
- Channel quality, not channel counts: conversion per channel.
- Ship entirely on existing data: `ShareLink` (the parent/child link tree **is** the referral graph), `LinkEvent`, `Consumer`, `RewardPayout`, `PointsLedger`. No schema change.

## Non-goals

- No push/messaging/export in v1 (consent and the Phoenix channel for it don't exist yet).
- No consumer-facing changes.
- No cross-workspace "platform warehouse" view (that's Global's world; this page is the brand's own network).

## Anti-goals

- Becoming a CRM clone with person profiles and raw phone numbers — phones stay anonymised (`+234 82•···5695`); the full warehouse is Phoenix's, per the platform boundary (see `src/lib/rewards.ts` header).
- A dramatic visual overhaul. Richness comes from data density, hierarchy and motion restraint inside the existing design system (tokens.ts, console.css, the three-tier button rule) — not new colours or frameworks.

## Constraints

- Design system: existing tokens (white/stone, `--phx` orange, status pills, `.box`/`.mgrid` patterns). Buttons per the documented hierarchy.
- Privacy: no raw MSISDNs in the UI; anonymisation helper already exists (campaign page's top sharers).
- Viewers see everything, act on nothing (existing permission pattern).
- Performance: sharer aggregation must be one or two grouped queries, not N+1 across links.

## Approaches considered

1. **Insight-only analytics page** — rich charts, no person-level table. Rejected: loses the "gold mine" framing; the audience table *is* the asset made visible.
2. **Full audience platform now** — segments plus push actions in v1. Rejected: push needs a consent-bearing channel through Phoenix that doesn't exist; would ship dead buttons.
3. **Insight first, action-ready (chosen)** — ship the audience surface and virality insight read-only; the table's selection model, segment tabs and a reserved action slot are the bolt-on seams.

## Who counts as the network (the page's identity rule)

The data holds three identity grades: named Consumers (phone-verified), anonymous Phoenix-session sharers (`sharerSessionId` only), and claiming friends known only by `visitorId`. **The network is named people only** — Consumers, whether they got named by sharing or by claiming. This follows the user's own framing ("a warehouse of numbers we can push things to": only a phone-verified person is reachable) and the diagram's Named Customer lane. The hero number, the audience table and its segment count chips all use this one rule, so they always agree. Anonymous sharers still appear where their activity is the point — inside Chains, as the existing "Phoenix user ···1234" treatment — but are never counted as network.

## The page (top to bottom)

1. **Network hero** — "Your network" lead: one big number (named people, per the rule above), growth delta ("+86 this week"), small 8-week trend, points issued as a substat, and a one-line value sentence ("Named, reachable, built by your offers"). Replaces the four flat KPI cards as the opener.
2. **The loop** — share → friend opens → friend claims funnel (reusing the `Funnel` og component), beside the **existing** viral coefficient (friend opens ÷ opens, `reports.ts` — unchanged, so this page and the campaign pages agree) worded honestly: "1 in 5 opens comes from a friend's share". The "how a share works" explainer collapses into a disclosure; it no longer occupies prime space.
3. **Chains** — top referral chains from the ShareLink parent→child tree, ranked by claims: sharer, friends brought, claims, rewards state. One level down only (the traceability rule). Expandable rows.
4. **The audience table** — segment tabs: All · Sharers · Converters (brought a claiming friend) · Repeat sharers — all segments of named people. Columns: person (anonymised), campaigns touched, shares, friends brought, claims caused, rewards (status pill), last active. Sortable; paged; pure server-rendered in v1. **Action seam:** a reserved slot in the table header and the segment-count chips only — **no checkboxes, no selection state, no disabled buttons in v1**; the selection model arrives with the first real action.
5. **Channels that convert** — per channel: shares, resulting claims, conversion %; bar + number, replacing count-only bars.
6. **By campaign** — the existing per-campaign table stays (it is Sharing's only drill-down into a campaign), restyled to match, keeping its empty-state and New-campaign affordance.

## Decided hows (user's calls and mine)

- **Mine:** new `src/lib/sharer-network.ts` with grouped Prisma queries (sharer aggregation, chain extraction from link tree, channel conversion); one server component page, sections as components under `src/components/sharing/`.
- **Mine:** anonymisation reuses the campaign-report helper; extracted to a shared lib if needed.
- **Mine:** the action seam ships behind nothing (no flag) — it's layout space and a selection model only; no dead buttons rendered.
- **Mine:** copy through `copy-sharing.ts` per the one-copy-module-per-page convention; voice follows the diagram ("A share earns nothing. Only a friend's claim creates a reward.").
- **User:** insight-first scope; top-B2B polish bar; the audience-as-asset framing.

## Builder-check resolutions (6 Dec 2026)

- **Identity rule** (above): derived from the user's stated vision; the one open item for the owner to veto.
- **Viral coefficient**: keep the existing formula and reword — my call, to avoid redefining a number brands already see on campaign pages.
- **Action seam**: layout space only, no selection UI in v1 — my call; checkboxes that trigger nothing are dead UI.
- **Kept sections**: by-campaign table stays (section 6), points issued folds into the hero — my call.
- **Joined-at** = `Consumer.createdAt` (the moment they became named); **weeks** = calendar weeks in the workspace country's timezone — my call.
- **Chains (deviation)**: shipped as flat rows ranked by claims; the spec's "expandable rows" per-chain event drill-down was dropped with the SharerList removal and is a named follow-up, expected to land with the action-seam work (controller ruling at final review).

## Left to the builder

- Exact Prisma groupings and pagination strategy for the audience table.
- Empty states (new workspace with no shares yet) using the og `EmptyState` component / `DataTable` `emptyText` conventions (this repo's pattern).
- Whether the 8-week trend is per-day or per-week buckets, by what the data makes legible.
