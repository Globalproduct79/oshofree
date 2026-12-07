import { User } from 'lucide-react'
import { Box, EmptyState } from '@/components/og'
import { SHARING } from '@/lib/copy-sharing'
import type { SharerRow } from '@/lib/activity'
import { fmt, initials, longDate } from '@/lib/format'
import { MARKETS } from '@/lib/markets'
import type { Consumer } from '@prisma/client'

const P = SHARING.person

// One person's story, wherever it shows (the drawer over the audience, or their own page): the number
// (masked for a Viewer), when they became named, totals, and per campaign what they shared on, how
// their friends answered, and every friend event with the market's timestamp.
export function PersonStory({ consumer, rows, reveal }: { consumer: Consumer; rows: SharerRow[]; reveal: boolean }) {
  const shown = reveal ? consumer.phone : `···${consumer.phone.replace(/\D/g, '').slice(-4)}`
  const totals = {
    campaigns: rows.length,
    opened: rows.reduce((a, r) => a + r.opened, 0),
    claimed: rows.reduce((a, r) => a + r.claimed, 0),
    shares: rows.filter((r) => r.via).length,
  }
  return (
    <>
      <div className="pshead">
        {/* The name rides as an initials badge (full name on hover) so the head stays compact in the drawer;
            it is identity, so it masks with the number (the pages also strip it server-side). Unnamed people
            get a neutral person glyph — the head keeps its shape either way. */}
        <span className="av" title={reveal && consumer.name ? consumer.name : undefined}>
          {reveal && consumer.name ? initials(consumer.name) : <User size={18} aria-hidden="true" />}
        </span>
        <div>
          <b className="psnum">{shown}</b>
          <small>{P.joined(longDate(consumer.createdAt, MARKETS[consumer.country].timezone))}</small>
        </div>
      </div>
      <div className="psgrid">
        {(
          [
            [P.stats.campaigns, totals.campaigns],
            [P.stats.shares, totals.shares],
            [P.stats.friends, totals.opened],
            [P.stats.claims, totals.claimed],
          ] as const
        ).map(([t, v]) => (
          <div key={t} className="psfact">
            <small>{t}</small>
            <b>{fmt(v)}</b>
          </div>
        ))}
      </div>
      {rows.length === 0 && (
        <Box title={P.activity}>
          <EmptyState>{P.noLines}</EmptyState>
        </Box>
      )}
      {rows.map((r) => (
        <Box
          key={r.key}
          title={P.perCampaign(r.campaign)}
          sub={`${r.via ? P.sharedOn(r.via) : P.notSharedYet} · ${P.counts(r.opened, r.claimed)}${r.rewards ? ` · ${r.rewards}` : ''}`}
        >
          {r.lines.length ? (
            <div>
              {r.lines.map((l) => (
                <div key={l.key} className="lead" title={l.title ?? undefined}>
                  {l.text}
                </div>
              ))}
              {r.total > r.lines.length && <small style={{ color: 'var(--ink3)' }}>{P.moreLines(r.total - r.lines.length)}</small>}
            </div>
          ) : (
            <EmptyState>{P.noLines}</EmptyState>
          )}
        </Box>
      ))}
    </>
  )
}
