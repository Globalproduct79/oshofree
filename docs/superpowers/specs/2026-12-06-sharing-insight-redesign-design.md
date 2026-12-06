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

## The page (top to bottom)

1. **Network hero** — "Your network" lead: one big number (people reached by name = distinct sharers + claimed friends), growth delta ("+86 this week"), small 8-week area/bar trend, and a one-line value sentence ("Named, reachable, built by your offers"). Replaces the four flat KPI cards as the opener.
2. **The loop** — share → friend opens → friend claims funnel (reusing the `Funnel` og component), beside the viral coefficient stated in plain words ("every 100 sharers bring 20 new people") with a small trend. The "how a share works" explainer collapses into a ghost link/disclosure here; it no longer occupies prime space.
3. **Chains** — top referral chains from the ShareLink parent→child tree: sharer, friends brought, claims, rewards state. Expandable rows; each proves virality concretely.
4. **The audience table** — segment tabs: All · Sharers · Converters (brought a claiming friend) · Repeat sharers. Columns: person (anonymised), campaigns touched, shares, friends brought, claims caused, rewards (status pill), last active. Sortable; paged. **Action seam:** row checkboxes + a disabled-by-flag bulk-action slot in the table header, and a per-segment count chip — so push lands here later without layout change.
5. **Channels that convert** — per channel: shares, resulting claims, conversion %; bar + number, replacing count-only bars.

## Decided hows (user's calls and mine)

- **Mine:** new `src/lib/sharer-network.ts` with grouped Prisma queries (sharer aggregation, chain extraction from link tree, channel conversion); one server component page, sections as components under `src/components/sharing/`.
- **Mine:** anonymisation reuses the campaign-report helper; extracted to a shared lib if needed.
- **Mine:** the action seam ships behind nothing (no flag) — it's layout space and a selection model only; no dead buttons rendered.
- **Mine:** copy through `copy-sharing.ts` per the one-copy-module-per-page convention; voice follows the diagram ("A share earns nothing. Only a friend's claim creates a reward.").
- **User:** insight-first scope; top-B2B polish bar; the audience-as-asset framing.

## Left to the builder

- Exact Prisma groupings and pagination strategy for the audience table.
- Chain-depth cap (one level down only, per the traceability rule — the diagram is explicit: "one level down only").
- Empty states (new workspace with no shares yet) following the QueryState pattern.
- Whether the 8-week trend is per-day or per-week buckets, by what the data makes legible.
