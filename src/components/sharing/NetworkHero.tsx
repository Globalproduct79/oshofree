import { SHARING } from '@/lib/copy-sharing'
import { fmt } from '@/lib/format'
import type { NetworkSummary } from '@/lib/sharer-network'
import { tokens } from '@/lib/tokens'

const W = 160
const H = 56
const BW = W / 8

// The Sharing page's opening number: how many people the advertiser can reach, with this week's
// joiners, an 8-week trend (current week in the accent) and the points issued to them.
export function NetworkHero({ s }: { s: NetworkSummary }) {
  const weeks = s.weekly.slice(-8)
  const max = Math.max(...weeks, 1)
  return (
    <div className="hero" style={{ gridTemplateColumns: '1fr 1fr', padding: 28, gap: 24 }}>
      <div>
        <div style={{ fontSize: 56, fontWeight: 800, letterSpacing: '-.04em', lineHeight: 1 }}>{fmt(s.people)}</div>
        <h2 style={{ margin: '10px 0 4px' }}>{SHARING.network.title}</h2>
        <p style={{ margin: 0, color: tokens.ink2 }}>{SHARING.network.sentence}</p>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
        {s.joinedThisWeek > 0 && (
          <span style={{ background: tokens.accentSoft, color: tokens.accent, borderRadius: 999, padding: '4px 10px', fontWeight: 600, fontSize: 13 }}>
            {SHARING.network.delta(s.joinedThisWeek)}
          </span>
        )}
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
          {weeks.map((v, i) => {
            const h = (Math.max(0, v) / max) * (H - 4)
            return (
              <rect
                key={i}
                x={i * BW + 2}
                y={H - h}
                width={BW - 4}
                height={h}
                rx={3}
                fill={i === weeks.length - 1 ? tokens.accent : tokens.chartPast}
              />
            )
          })}
        </svg>
        <div style={{ fontSize: 13, color: tokens.ink3 }}>{SHARING.network.points(s.pointsIssued)}</div>
      </div>
    </div>
  )
}
