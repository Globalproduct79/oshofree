import Link from 'next/link'
import { Box, EmptyState } from '@/components/og'
import { SHARING } from '@/lib/copy-sharing'
import { fmt, usd } from '@/lib/format'
import type { Chain } from '@/lib/sharer-network'

const C = SHARING.chains

// Who brought friends, per campaign: friends brought, claims caused, reward earned. `reveal` shows a
// named sharer's full number (roles that act on campaigns); a Viewer sees the mask, and an anonymous
// Phoenix session is always its masked label — no number exists for it yet.
export function Chains({ chains, reveal }: { chains: readonly Chain[]; reveal: boolean }) {
  return (
    <Box title={C.title} sub={C.sub}>
      {chains.length ? (
        <div>
          {chains.map((c, i) => (
            <div key={i} className="lead">
              <span className="ph">
                {c.sharer.named && c.sharer.consumerId ? (
                  <Link href={`/app/sharing/${c.sharer.consumerId}`}>
                    {reveal && c.sharer.phone ? c.sharer.phone : c.sharer.phoneMasked}
                  </Link>
                ) : (
                  C.anon(c.sharer.phoneMasked)
                )}
              </span>
              <small style={{ color: 'var(--ink3)' }}>{c.campaignName}</small>
              <span className="v" style={{ whiteSpace: 'nowrap' }}>{`${fmt(c.friendsBrought)} ${C.friends} · ${fmt(c.claimsCaused)} ${C.claims} · ${usd(c.rewardCents)}`}</span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState>{C.empty}</EmptyState>
      )}
    </Box>
  )
}
