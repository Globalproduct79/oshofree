import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { NetworkHero } from '@/components/sharing/NetworkHero'
import { fmt } from '@/lib/format'
import type { NetworkSummary } from '@/lib/sharer-network'

// The Sharing page's opening section, as markup.

const summary: NetworkSummary = { people: 1204, joinedThisWeek: 86, weekly: [10, 20, 30, 40, 50, 60, 70, 86], pointsIssued: 120 }

describe('NetworkHero', () => {
  it('prints the people number, the week delta and hides a zero delta', () => {
    const m = renderToStaticMarkup(<NetworkHero s={summary} />)
    expect(m).toContain(fmt(1204))
    expect(m).toContain('Your network')
    expect(m).toContain('Named, reachable, built by your offers.')
    expect(m).toContain('+86 this week')
    expect(m).toContain(`${fmt(120)} points issued`)
    expect(m.match(/<rect /g)).toHaveLength(8)
    expect(renderToStaticMarkup(<NetworkHero s={{ ...summary, joinedThisWeek: 0 }} />)).not.toContain('this week')
  })
})
