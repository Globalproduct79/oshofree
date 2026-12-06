import { Box, EmptyState } from '@/components/og'
import { SHARING } from '@/lib/copy-sharing'
import { fmt, usd } from '@/lib/format'
import type { Chain } from '@/lib/sharer-network'

const C = SHARING.chains

// Who brought friends, per campaign: friends brought, claims caused, reward earned.
export function Chains({ chains }: { chains: readonly Chain[] }) {
  return (
    <Box title={C.title} sub={C.sub}>
      {chains.length ? (
        <div className="shr">
          {chains.map((c, i) => (
            <div key={i} className="row">
              <span className="ph">{c.sharer.named ? c.sharer.phoneMasked : C.anon(c.sharer.phoneMasked)}</span>
              <small className="of">{c.campaignName}</small>
              <span className="v">{`${fmt(c.friendsBrought)} ${C.friends} · ${fmt(c.claimsCaused)} ${C.claims} · ${usd(c.rewardCents)}`}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState>{C.empty}</EmptyState>
      )}
    </Box>
  )
}
