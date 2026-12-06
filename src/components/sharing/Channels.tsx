import { Box, EmptyState, HBarList } from '@/components/og'
import { SHARING } from '@/lib/copy-sharing'
import { fmt, pct } from '@/lib/format'
import type { ChannelRow } from '@/lib/sharer-network'

const C = SHARING.channels

// Share to claim conversion per platform. The bar is each platform's conversion against the best one.
export function Channels({ rows }: { rows: readonly ChannelRow[] }) {
  const best = Math.max(0, ...rows.map((r) => (r.shares > 0 ? r.claims / r.shares : 0)))
  return (
    <Box title={C.title} sub={C.sub}>
      {rows.length ? (
        <HBarList
          max={best}
          rows={rows.map((r) => ({
            label: r.via,
            value: r.shares > 0 ? r.claims / r.shares : 0,
            display: `${fmt(r.shares)} ${C.shares} · ${fmt(r.claims)} ${C.claims} · ${pct(r.claims, r.shares)}`,
          }))}
        />
      ) : (
        <EmptyState>{C.empty}</EmptyState>
      )}
    </Box>
  )
}
