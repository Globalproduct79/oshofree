import { Box, Funnel, Steps, TokenChip } from '@/components/og'
import { SHARING } from '@/lib/copy-sharing'

const L = SHARING.loop
const H = SHARING.how
const DEFAULT_POINTS = 10

// The sharing loop as three rows (shares, friend opens, friend claims), the viral share of opens in one sentence, and the
// "how a share works" steps folded into a native <details>.
export function LoopPanel({
  shares,
  sOpens,
  sClaims,
  opens,
  pointsPerShare = DEFAULT_POINTS,
}: {
  shares: number
  sOpens: number
  sClaims: number
  opens: number
  pointsPerShare?: number
}) {
  const viral = `${opens > 0 ? Math.round((sOpens / opens) * 100) : 0}%`
  const steps = [
    {
      title: H.shareTitle,
      body: (
        <>
          {H.share.before}
          <TokenChip>{H.share.token}</TokenChip>
          {H.share.after}
        </>
      ),
    },
    {
      title: H.claimTitle,
      body: (
        <>
          {H.claim.before}
          <TokenChip>{H.claim.token}</TokenChip>
          {H.claim.after}
        </>
      ),
    },
    { title: H.earnTitle, body: H.earn(pointsPerShare) },
  ]
  return (
    <Box title={L.title} sub={L.viral(viral)}>
      <Funnel
        base={shares}
        rows={[
          { label: L.rows.shares, value: shares },
          { label: L.rows.opens, value: sOpens },
          { label: L.rows.claims, value: sClaims },
        ]}
      />
      <details>
        <summary>{L.how}</summary>
        <p className="sub">{H.sub}</p>
        <Steps steps={steps} />
      </details>
    </Box>
  )
}
